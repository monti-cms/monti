import {
	type Block,
	type CollectionSchema,
	type Doc,
	type FieldSchema,
	type ValueFieldSchema,
	validateDoc,
	type WriteContext,
} from "@monti-cms/core";
import { z } from "zod";
import type { RestoreWarning } from "../types";

const MAX_DOC_DEPTH = 32;
const uuidString = z.uuid().overwrite((id) => id.toLowerCase());
const timestampString = z.iso.datetime({ offset: true });

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 값 필드 정의에 대응하는 Zod 검증기를 만든다. */
function valueZod(field: ValueFieldSchema): z.ZodType {
	switch (field.type) {
		case "text":
			return field.max === undefined ? z.string() : z.string().max(field.max);
		case "number":
			return z.number();
		case "boolean":
			return z.boolean();
		case "date":
			return timestampString;
		case "select":
			return field.many ? z.array(z.enum(field.options)) : z.enum(field.options);
		case "media":
		case "relation":
			return field.many ? z.array(uuidString) : uuidString;
	}
}

/** 단일 값 필드를 현재 스키마와 대조해 통과한 값만 돌려주고, 불일치면 경고를 남긴다. */
function reconcileValueField(
	field: ValueFieldSchema,
	value: unknown,
	path: string,
	warnings: RestoreWarning[],
): unknown {
	const parsed = valueZod(field).safeParse(value);
	if (parsed.success) return parsed.data;
	warnings.push({
		kind: "incompatible_field",
		path,
		reason: parsed.error.issues[0]?.message ?? "현재 스키마 제약과 맞지 않는다",
	});
	return undefined;
}

/** 조건부 필드의 선택 분기와 하위 필드를 현재 스키마에 맞춰 정리한다. */
function reconcileConditional(
	key: string,
	field: Extract<FieldSchema, { type: "conditional" }>,
	value: unknown,
	warnings: RestoreWarning[],
): Record<string, unknown> | undefined {
	if (!isRecord(value) || typeof value.option !== "string" || !isRecord(value.fields)) {
		warnings.push({ kind: "incompatible_field", path: key, reason: "조건부 필드 형식이 올바르지 않다" });
		return undefined;
	}
	if (!Object.hasOwn(field.options, value.option)) {
		warnings.push({ kind: "dropped_field", path: `${key}.${value.option}` });
		return undefined;
	}
	const subDefs = field.options[value.option].fields;
	const subOut: Record<string, unknown> = {};
	for (const [subKey, subVal] of Object.entries(value.fields)) {
		const path = `${key}.${value.option}.${subKey}`;
		if (!Object.hasOwn(subDefs, subKey)) {
			warnings.push({ kind: "dropped_field", path });
			continue;
		}
		const checked = reconcileValueField(subDefs[subKey], subVal, path, warnings);
		if (checked !== undefined) subOut[subKey] = checked;
	}
	return { option: value.option, fields: subOut };
}

/** 이력의 `fields`를 현재 컬렉션 스키마에 맞춰 보정한다(사라진 필드·호환 불가 필드 제외). */
export function reconcileFields(
	collection: CollectionSchema,
	rawFields: Record<string, unknown>,
	warnings: RestoreWarning[],
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(rawFields)) {
		if (!Object.hasOwn(collection.fields, key)) {
			warnings.push({ kind: "dropped_field", path: key });
			continue;
		}
		const def = collection.fields[key];
		const checked =
			def.type === "conditional"
				? reconcileConditional(key, def, value, warnings)
				: reconcileValueField(def, value, key, warnings);
		if (checked !== undefined) out[key] = checked;
	}
	return out;
}

/** 보정된 필드 값에서 모든 `media`·`relation` 참조 ID를 수집한다. */
function collectValueRef(def: ValueFieldSchema, value: unknown, media: Set<string>, entries: Set<string>): void {
	if (def.type !== "media" && def.type !== "relation") return;
	const target = def.type === "media" ? media : entries;
	const list = Array.isArray(value) ? value : [value];
	for (const id of list) if (typeof id === "string") target.add(id);
}

/** 본문 블록 트리에서 `attrs.mediaId`·`attrs.mediaIds` 참조를 32단계까지 수집한다. */
function collectBlockMedia(blocks: readonly Block[], depth: number, media: Set<string>): void {
	if (depth > MAX_DOC_DEPTH) return;
	for (const block of blocks) {
		const attrs = block.attrs;
		if (attrs !== undefined) {
			if (typeof attrs.mediaId === "string") media.add(attrs.mediaId.toLowerCase());
			if (Array.isArray(attrs.mediaIds)) {
				for (const item of attrs.mediaIds) if (typeof item === "string") media.add(item.toLowerCase());
			}
		}
		if (block.children !== undefined) collectBlockMedia(block.children, depth + 1, media);
	}
}

/** 필드와 본문에서 활성 여부를 확인할 모든 미디어·관계 참조 ID를 모은다. */
export function collectReferences(
	collection: CollectionSchema,
	fields: Record<string, unknown>,
	body: Doc | undefined,
): { media: Set<string>; entries: Set<string> } {
	const media = new Set<string>();
	const entries = new Set<string>();
	for (const [key, value] of Object.entries(fields)) {
		const def = collection.fields[key];
		if (def === undefined) continue;
		if (def.type !== "conditional") {
			collectValueRef(def, value, media, entries);
			continue;
		}
		const cond = value as { option: string; fields: Record<string, unknown> };
		const subDefs = def.options[cond.option].fields;
		for (const [subKey, subVal] of Object.entries(cond.fields)) {
			collectValueRef(subDefs[subKey], subVal, media, entries);
		}
	}
	if (collection.body === true && body !== undefined) collectBlockMedia(body.blocks, 1, media);
	return { media, entries };
}

/** 단일 `media`·`relation` 필드 값에서 비활성/대상 불일치 참조를 걸러낸다. */
function filterRefValue(
	def: ValueFieldSchema,
	value: unknown,
	path: string,
	activeMedia: ReadonlySet<string>,
	activeEntries: ReadonlyMap<string, string>,
	warnings: RestoreWarning[],
): unknown {
	if (def.type !== "media" && def.type !== "relation") return value;
	const isActive = (id: string) => (def.type === "media" ? activeMedia.has(id) : activeEntries.get(id) === def.to);
	if (!Array.isArray(value)) {
		const id = value as string;
		if (isActive(id)) return id;
		warnings.push({ kind: "dropped_reference", path, refId: id });
		return undefined;
	}
	const kept: string[] = [];
	for (const id of value as string[]) {
		if (isActive(id)) kept.push(id);
		else warnings.push({ kind: "dropped_reference", path, refId: id });
	}
	return kept.length > 0 ? kept : undefined;
}

/** 보정된 필드에서 비활성 미디어·관계 참조를 제거하고 `dropped_reference` 경고를 남긴다. */
export function filterFieldReferences(
	collection: CollectionSchema,
	fields: Record<string, unknown>,
	activeMedia: ReadonlySet<string>,
	activeEntries: ReadonlyMap<string, string>,
	warnings: RestoreWarning[],
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(fields)) {
		const def = collection.fields[key];
		if (def.type !== "conditional") {
			const kept = filterRefValue(def, value, key, activeMedia, activeEntries, warnings);
			if (kept !== undefined) out[key] = kept;
			continue;
		}
		const cond = value as { option: string; fields: Record<string, unknown> };
		const subDefs = def.options[cond.option].fields;
		const subOut: Record<string, unknown> = {};
		for (const [subKey, subVal] of Object.entries(cond.fields)) {
			const path = `${key}.${cond.option}.${subKey}`;
			const kept = filterRefValue(subDefs[subKey], subVal, path, activeMedia, activeEntries, warnings);
			if (kept !== undefined) subOut[subKey] = kept;
		}
		out[key] = { option: cond.option, fields: subOut };
	}
	return out;
}

/** 블록 속성에서 비활성 `mediaId`는 속성만 제거하고, `mediaIds`에서는 비활성 ID를 걸러낸다. */
function cleanBlockAttrs(
	attrs: Record<string, unknown>,
	activeMedia: ReadonlySet<string>,
	warnings: RestoreWarning[],
): Record<string, unknown> {
	const next: Record<string, unknown> = { ...attrs };
	if (typeof next.mediaId === "string") {
		const id = next.mediaId.toLowerCase();
		if (!activeMedia.has(id)) {
			delete next.mediaId;
			warnings.push({ kind: "dropped_reference", path: "body", refId: id });
		}
	}
	if (Array.isArray(next.mediaIds)) {
		const kept: unknown[] = [];
		for (const item of next.mediaIds) {
			if (typeof item === "string" && !activeMedia.has(item.toLowerCase())) {
				warnings.push({ kind: "dropped_reference", path: "body", refId: item.toLowerCase() });
			} else kept.push(item);
		}
		next.mediaIds = kept;
	}
	return next;
}

function cleanBlock(block: Block, depth: number, activeMedia: ReadonlySet<string>, warnings: RestoreWarning[]): Block {
	if (depth > MAX_DOC_DEPTH) return block;
	const attrs = block.attrs === undefined ? undefined : cleanBlockAttrs(block.attrs, activeMedia, warnings);
	const children = block.children?.map((child) => cleanBlock(child, depth + 1, activeMedia, warnings));
	return {
		...block,
		...(attrs !== undefined ? { attrs } : {}),
		...(children !== undefined ? { children } : {}),
	};
}

/** 이력의 본문을 현재 컬렉션 설정·활성 미디어·블록/마크 규칙에 맞춰 보정한다. `undefined`면 현재 작업본 본문 유지. */
export function reconcileBody(
	ctx: WriteContext,
	collection: CollectionSchema,
	revBody: Doc | undefined,
	currentBody: Doc | undefined,
	activeMedia: ReadonlySet<string>,
	warnings: RestoreWarning[],
): Doc | undefined {
	if (collection.body !== true) {
		if (revBody !== undefined) warnings.push({ kind: "dropped_body" });
		return undefined;
	}
	if (revBody === undefined) {
		if (currentBody !== undefined) warnings.push({ kind: "body_unchanged" });
		return undefined;
	}
	const cleaned: Doc = { blocks: revBody.blocks.map((block) => cleanBlock(block, 1, activeMedia, warnings)) };
	const issues = validateDoc(cleaned, { blocks: ctx.config.blocks, marks: ctx.config.marks });
	if (issues.length > 0) {
		warnings.push({ kind: "incompatible_body", issues });
		return undefined;
	}
	return cleaned;
}
