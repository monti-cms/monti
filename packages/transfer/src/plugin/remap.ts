import { type CollectionSchema, type Doc, type FieldSchema, MontiError, type ValueFieldSchema } from "@monti-cms/core";
import { z } from "zod";
import type { ExportedCopy, ImportWarning } from "../types";

const MAX_DOC_DEPTH = 32;
const uuidString = z.uuid();
const timestampString = z.iso.datetime({ offset: true });

interface RefContext {
	target: "entry" | "template";
	id: string;
	collection: string;
	locale?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 블록 트리를 32단계까지만 순회하며 `allowedMediaIds`에 없는 `mediaId`·`mediaIds`를 제거하고 경고를 기록한다. */
export function stripUnmappedDocMedia(
	doc: unknown,
	allowedMediaIds: ReadonlySet<string>,
	info: RefContext,
	warnings: ImportWarning[],
): unknown {
	if (!isRecord(doc) || !Array.isArray(doc.blocks)) return doc;
	const blocks = doc.blocks.map((block) => stripBlockMedia(block, 1, allowedMediaIds, info, warnings));
	return { ...doc, blocks };
}

function stripBlockMedia(
	block: unknown,
	depth: number,
	allowed: ReadonlySet<string>,
	info: RefContext,
	warnings: ImportWarning[],
): unknown {
	if (depth > MAX_DOC_DEPTH || !isRecord(block)) return block;
	const attrs = isRecord(block.attrs) ? stripAttrsMedia(block.attrs, allowed, info, warnings) : block.attrs;
	const children = Array.isArray(block.children)
		? block.children.map((child) => stripBlockMedia(child, depth + 1, allowed, info, warnings))
		: block.children;
	return {
		...block,
		...(attrs !== undefined ? { attrs } : {}),
		...(children !== undefined ? { children } : {}),
	};
}

function stripAttrsMedia(
	attrs: Record<string, unknown>,
	allowed: ReadonlySet<string>,
	info: RefContext,
	warnings: ImportWarning[],
): Record<string, unknown> {
	const next: Record<string, unknown> = { ...attrs };
	const path = info.target === "template" ? "content" : "body";
	if (typeof next.mediaId === "string" && uuidString.safeParse(next.mediaId).success) {
		const lower = next.mediaId.toLowerCase();
		if (!allowed.has(lower)) {
			delete next.mediaId;
			warnings.push({ kind: "dropped_reference", ...info, path, refId: lower });
		}
	}
	if (Array.isArray(next.mediaIds)) {
		next.mediaIds = filterMediaIdList(next.mediaIds, allowed, info, path, warnings);
	}
	return next;
}

function filterMediaIdList(
	list: unknown[],
	allowed: ReadonlySet<string>,
	info: RefContext,
	path: string,
	warnings: ImportWarning[],
): unknown[] {
	const kept: unknown[] = [];
	for (const item of list) {
		if (typeof item !== "string" || !uuidString.safeParse(item).success) {
			kept.push(item);
			continue;
		}
		const lower = item.toLowerCase();
		if (allowed.has(lower)) kept.push(lower);
		else warnings.push({ kind: "dropped_reference", ...info, path, refId: lower });
	}
	return kept;
}

/** 검증 완료된 `Doc`의 `attrs.mediaId`·`attrs.mediaIds`를 새 미디어 ID로 치환한다. */
export function remapDocMedia(doc: Doc, mediaIdMap: ReadonlyMap<string, string>): Doc {
	return { ...doc, blocks: doc.blocks.map((block) => remapBlock(block, mediaIdMap)) };
}

function remapBlock(block: Doc["blocks"][number], mediaIdMap: ReadonlyMap<string, string>): Doc["blocks"][number] {
	const attrs = block.attrs === undefined ? undefined : remapAttrs(block.attrs, mediaIdMap);
	const children = block.children?.map((child) => remapBlock(child, mediaIdMap));
	return {
		...block,
		...(attrs !== undefined ? { attrs } : {}),
		...(children !== undefined ? { children } : {}),
	};
}

function remapAttrs(attrs: Record<string, unknown>, mediaIdMap: ReadonlyMap<string, string>): Record<string, unknown> {
	const next: Record<string, unknown> = { ...attrs };
	if (typeof next.mediaId === "string") {
		const mapped = mediaIdMap.get(next.mediaId.toLowerCase());
		if (mapped !== undefined) next.mediaId = mapped;
	}
	if (Array.isArray(next.mediaIds)) {
		next.mediaIds = next.mediaIds.map((id) => (typeof id === "string" ? (mediaIdMap.get(id.toLowerCase()) ?? id) : id));
	}
	return next;
}

/** 대상 컬렉션 스키마에서 사라진 필드·조건부 분기·하위 필드를 제거하고 `dropped_field` 경고를 기록한다. */
export function stripUnknownFields(
	collectionName: string,
	schema: CollectionSchema,
	fields: Record<string, unknown>,
	entryId: string,
	locale: string,
	warnings: ImportWarning[],
): Record<string, unknown> {
	const cleaned: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(fields)) {
		if (!Object.hasOwn(schema.fields, key)) {
			warnings.push({ kind: "dropped_field", collection: collectionName, entryId, locale, path: key });
			continue;
		}
		const field = schema.fields[key];
		if (field.type !== "conditional") {
			cleaned[key] = value;
			continue;
		}
		const branch = stripConditional(collectionName, key, field, value, entryId, locale, warnings);
		if (branch !== undefined) cleaned[key] = branch;
	}
	return cleaned;
}

function stripConditional(
	collectionName: string,
	key: string,
	field: Extract<FieldSchema, { type: "conditional" }>,
	value: unknown,
	entryId: string,
	locale: string,
	warnings: ImportWarning[],
): unknown {
	if (!isRecord(value) || typeof value.option !== "string") return value;
	if (!Object.hasOwn(field.options, value.option)) {
		warnings.push({
			kind: "dropped_field",
			collection: collectionName,
			entryId,
			locale,
			path: `${key}.${value.option}`,
		});
		return undefined;
	}
	if (!isRecord(value.fields)) return value;
	const subDefs = field.options[value.option].fields;
	const subCleaned: Record<string, unknown> = {};
	for (const [subKey, subValue] of Object.entries(value.fields)) {
		if (!Object.hasOwn(subDefs, subKey)) {
			warnings.push({
				kind: "dropped_field",
				collection: collectionName,
				entryId,
				locale,
				path: `${key}.${value.option}.${subKey}`,
			});
			continue;
		}
		subCleaned[subKey] = subValue;
	}
	return { option: value.option, fields: subCleaned };
}

/** 남아 있는 필드의 값 타입·제약을 검사해 어긋나면 문제 글 ID와 필드 경로를 담아 `BAD_REQUEST`를 던진다. */
export function assertFieldTypes(schema: CollectionSchema, fields: Record<string, unknown>, entryId: string): void {
	for (const [key, value] of Object.entries(fields)) {
		if (!Object.hasOwn(schema.fields, key) || value === undefined) continue;
		const def = schema.fields[key];
		if (def.type === "conditional") checkConditionalValue(def, value, entryId, key);
		else checkValueField(def, value, entryId, key);
	}
}

function checkConditionalValue(
	def: Extract<FieldSchema, { type: "conditional" }>,
	value: unknown,
	entryId: string,
	path: string,
): void {
	if (!isRecord(value) || typeof value.option !== "string" || !isRecord(value.fields)) {
		throw new MontiError("BAD_REQUEST", `글 "${entryId}"의 조건부 필드 "${path}" 형식이 올바르지 않다`);
	}
	const branch = Object.hasOwn(def.options, value.option) ? def.options[value.option] : undefined;
	if (branch === undefined) {
		throw new MontiError("BAD_REQUEST", `글 "${entryId}"의 조건부 필드 "${path}" 분기가 스키마에 없다`);
	}
	for (const [subKey, subValue] of Object.entries(value.fields)) {
		if (!Object.hasOwn(branch.fields, subKey) || subValue === undefined) continue;
		checkValueField(branch.fields[subKey], subValue, entryId, `${path}.${value.option}.${subKey}`);
	}
}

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

function checkValueField(def: ValueFieldSchema, value: unknown, entryId: string, path: string): void {
	const parsed = valueZod(def).safeParse(value);
	if (!parsed.success) {
		throw new MontiError(
			"BAD_REQUEST",
			`글 "${entryId}"의 필드 "${path}" 값이 대상 스키마와 맞지 않는다`,
			parsed.error.issues,
		);
	}
}

export interface AllowedRefs {
	mediaIds: ReadonlySet<string>;
	entryCollections: ReadonlyMap<string, string>;
}

function mapFieldValues(
	schema: CollectionSchema,
	fields: Record<string, unknown>,
	visit: (def: ValueFieldSchema, value: unknown, path: string) => unknown,
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(fields)) {
		if (!Object.hasOwn(schema.fields, key)) continue;
		const def = schema.fields[key];
		if (def.type === "conditional" && isRecord(value) && typeof value.option === "string" && isRecord(value.fields)) {
			if (!Object.hasOwn(def.options, value.option)) continue;
			const subDefs = def.options[value.option].fields;
			const subOut: Record<string, unknown> = {};
			for (const [subKey, subValue] of Object.entries(value.fields)) {
				if (!Object.hasOwn(subDefs, subKey)) continue;
				const mapped = visit(subDefs[subKey], subValue, `${key}.${value.option}.${subKey}`);
				if (mapped !== undefined) subOut[subKey] = mapped;
			}
			out[key] = { option: value.option, fields: subOut };
		} else if (def.type !== "conditional") {
			const mapped = visit(def, value, key);
			if (mapped !== undefined) out[key] = mapped;
		}
	}
	return out;
}

/** 글 필드에서 번들에 없거나 `relation.to` 컬렉션과 맞지 않는 참조를 제거하고 `dropped_reference` 경고를 남긴다. */
export function stripUnmappedFieldRefs(
	collectionName: string,
	schema: CollectionSchema,
	fields: Record<string, unknown>,
	entryId: string,
	locale: string,
	allowed: AllowedRefs,
	warnings: ImportWarning[],
): Record<string, unknown> {
	const info: RefContext = { target: "entry", id: entryId, collection: collectionName, locale };
	return mapFieldValues(schema, fields, (def, value, path) =>
		filterRefValue(def, value, allowed, info, path, warnings),
	);
}

function isAllowedRef(def: ValueFieldSchema, id: string, allowed: AllowedRefs): boolean {
	if (def.type === "media") return allowed.mediaIds.has(id);
	if (def.type === "relation") return allowed.entryCollections.get(id) === def.to;
	return true;
}

function filterRefValue(
	def: ValueFieldSchema,
	value: unknown,
	allowed: AllowedRefs,
	info: RefContext,
	path: string,
	warnings: ImportWarning[],
): unknown {
	if (def.type !== "media" && def.type !== "relation") return value;
	if (def.many) {
		const kept: string[] = [];
		for (const raw of value as string[]) {
			const lower = raw.toLowerCase();
			if (isAllowedRef(def, lower, allowed)) kept.push(lower);
			else warnings.push({ kind: "dropped_reference", ...info, path, refId: lower });
		}
		return kept;
	}
	const lower = (value as string).toLowerCase();
	if (isAllowedRef(def, lower, allowed)) return lower;
	warnings.push({ kind: "dropped_reference", ...info, path, refId: lower });
	return undefined;
}

/** `fields`의 미디어·관계 UUID를 새 ID로 치환한다. */
export function remapFieldRefs(
	schema: CollectionSchema,
	fields: Record<string, unknown>,
	mediaIdMap: ReadonlyMap<string, string>,
	entryIdMap: ReadonlyMap<string, string>,
): Record<string, unknown> {
	return mapFieldValues(schema, fields, (def, value) => remapValueRef(def, value, mediaIdMap, entryIdMap));
}

function remapValueRef(
	def: ValueFieldSchema,
	value: unknown,
	mediaIdMap: ReadonlyMap<string, string>,
	entryIdMap: ReadonlyMap<string, string>,
): unknown {
	if (def.type !== "media" && def.type !== "relation") return value;
	const map = def.type === "media" ? mediaIdMap : entryIdMap;
	if (def.many) return (value as string[]).map((id) => map.get(id.toLowerCase()) ?? id);
	return map.get((value as string).toLowerCase()) ?? value;
}

/** 발행본이 `entries.publish` 전제(슬러그 + 모든 `required` 필드·하위 필드)를 채웠는지 확인해 비어 있는 경로 목록을 돌려준다. */
export function missingPublishFields(schema: CollectionSchema, copy: ExportedCopy): string[] {
	const missing: string[] = [];
	if (copy.slug === null) missing.push("slug");
	collectEmptyRequired(schema.fields, copy.fields, "fields", missing);
	return missing;
}

function isEmptyValue(value: unknown): boolean {
	return value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
}

function collectEmptyRequired(
	defs: Record<string, FieldSchema>,
	values: Record<string, unknown>,
	prefix: string,
	out: string[],
): void {
	for (const [key, def] of Object.entries(defs)) {
		const value = Object.hasOwn(values, key) ? values[key] : undefined;
		const path = `${prefix}.${key}`;
		if (isEmptyValue(value)) {
			if (def.required) out.push(path);
			continue;
		}
		if (def.type === "conditional" && isRecord(value) && typeof value.option === "string" && isRecord(value.fields)) {
			const branch = Object.hasOwn(def.options, value.option) ? def.options[value.option] : undefined;
			if (branch !== undefined) collectEmptyRequired(branch.fields, value.fields, `${path}.fields`, out);
		}
	}
}
