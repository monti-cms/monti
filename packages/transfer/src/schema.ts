import { MontiError } from "@monti-cms/core";
import { z } from "zod";
import type {
	ExportedCopy,
	ExportedEntry,
	ExportedEntryLocale,
	ExportedFolder,
	ExportedMedia,
	ExportedTemplate,
	TransferBundle,
} from "./types";

/** PostgreSQL `integer` 최대값: 크기·치수·`maxBytes`의 상한. */
const MAX_INTEGER = 2_147_483_647;

/** 번들 JSON 최대 중첩 깊이: 재귀 Zod 검증 전 스택 오버플로를 막는다. */
const MAX_BUNDLE_DEPTH = 64;

const uuid = z.uuid();
const isoTimestamp = z.iso.datetime({ offset: true });
const positiveInt = z.number().int().min(1).max(MAX_INTEGER);

/** `data.export` 입력 스키마(`z.toJSONSchema` 호환). */
export const exportInputSchema = z.object({
	collections: z.array(z.string()).optional(),
	includeMedia: z.boolean().optional(),
});

const folderSchema = z.object({
	id: uuid,
	scope: z.string().min(1),
	name: z.string().min(1),
	parent_id: uuid.nullable(),
});

const mediaSchema = z.object({
	id: uuid,
	folder_id: uuid.nullable(),
	filename: z.string().min(1),
	mime_type: z.string().min(1),
	size: z.number().int().min(0).max(MAX_INTEGER).optional(),
	width: positiveInt.nullable(),
	height: positiveInt.nullable(),
	url: z.string().optional(),
	file: z.string().optional(),
});

const templateSchema = z.object({
	id: uuid,
	collection: z.string().min(1),
	name: z.string().min(1),
	content: z.unknown(),
});

const copySchema = z.object({
	slug: z.string().nullable(),
	fields: z.record(z.string(), z.unknown()),
	body: z.unknown().optional(),
});

const entryLocaleSchema = z.object({
	draft: copySchema,
	published: z
		.object({
			published_at: isoTimestamp,
			copy: copySchema.optional(),
		})
		.optional(),
});

const entrySchema = z.object({
	id: uuid,
	collection: z.string().min(1),
	source_locale: z.string().min(1),
	folder_id: uuid.nullable(),
	locales: z.record(z.string(), entryLocaleSchema),
});

const bundleSchema = z.object({
	version: z.literal(1),
	exportedAt: isoTimestamp.optional(),
	site: z.object({ name: z.string().min(1) }).optional(),
	schema: z
		.object({
			locales: z.array(z.string()),
			collections: z.record(z.string(), z.unknown()),
		})
		.optional(),
	folders: z.array(folderSchema),
	media: z.array(mediaSchema),
	templates: z.array(templateSchema),
	entries: z.array(entrySchema),
});

/**
 * `data.import` 입력 스키마(`z.toJSONSchema` 호환). `bundle`은 깊이·NUL 사전 검사를 먼저 수행할 수 있도록
 * Operation 진입에서 `z.record(z.string(), z.unknown())` 또는 `bundleSchema`로 노출한다.
 */
export const importInputSchema = z.object({
	bundle: z.record(z.string(), z.unknown()),
	mediaKeys: z.record(z.string(), z.string()).optional(),
});

/** 반복 스택으로 객체·배열의 각 중첩 깊이와 NUL 문자(`\u0000`)를 사전 검사한다. */
export function assertSafeJsonValue(value: unknown, maxDepth = MAX_BUNDLE_DEPTH): void {
	const stack: Array<{ node: unknown; objDepth: number; arrDepth: number }> = [
		{ node: value, objDepth: 0, arrDepth: 0 },
	];
	while (stack.length > 0) {
		const current = stack.pop();
		if (current === undefined) continue;
		if (typeof current.node === "string") {
			if (current.node.includes("\u0000")) throw new MontiError("BAD_REQUEST", "번들 문자열에 NUL 문자를 쓸 수 없다");
			continue;
		}
		if (typeof current.node !== "object" || current.node === null) continue;
		const isArray = Array.isArray(current.node);
		const nextObj = isArray ? current.objDepth : current.objDepth + 1;
		const nextArr = isArray ? current.arrDepth + 1 : current.arrDepth;
		if (nextObj > maxDepth || nextArr > maxDepth) {
			throw new MontiError("BAD_REQUEST", `번들 중첩 깊이가 ${maxDepth}단계를 넘는다`);
		}
		pushChildren(stack, current.node, nextObj, nextArr);
	}
}

function pushChildren(
	stack: Array<{ node: unknown; objDepth: number; arrDepth: number }>,
	node: object,
	objDepth: number,
	arrDepth: number,
): void {
	if (Array.isArray(node)) {
		for (const item of node) stack.push({ node: item, objDepth, arrDepth });
		return;
	}
	for (const [key, child] of Object.entries(node)) {
		if (key.includes("\u0000")) throw new MontiError("BAD_REQUEST", "번들 키에 NUL 문자를 쓸 수 없다");
		if (key === "__proto__") throw new MontiError("BAD_REQUEST", '번들 키에 "__proto__"를 쓸 수 없다');
		stack.push({ node: child, objDepth, arrDepth });
	}
}

/** `raw`를 깊이·NUL 검사 후 `TransferBundle`로 검증·정규화한다(UUID 소문자화, `source_locale`·`published.copy.body` 일관성 검사). */
export function parseBundle(raw: unknown): TransferBundle {
	assertSafeJsonValue(raw);
	const parsed = bundleSchema.safeParse(raw);
	if (!parsed.success) throw new MontiError("BAD_REQUEST", "번들 형식이 올바르지 않다", parsed.error.issues);
	const data = parsed.data;
	const entries = data.entries.map(normalizeEntry);
	return {
		...data,
		schema: data.schema as TransferBundle["schema"],
		folders: data.folders.map(normalizeFolder),
		media: data.media.map(normalizeMedia),
		templates: data.templates.map(normalizeTemplate),
		entries,
	};
}

function normalizeFolder(folder: z.infer<typeof folderSchema>): ExportedFolder {
	return {
		...folder,
		id: folder.id.toLowerCase(),
		parent_id: folder.parent_id === null ? null : folder.parent_id.toLowerCase(),
	};
}

function normalizeMedia(item: z.infer<typeof mediaSchema>): ExportedMedia {
	return {
		...item,
		id: item.id.toLowerCase(),
		folder_id: item.folder_id === null ? null : item.folder_id.toLowerCase(),
	};
}

function normalizeTemplate(item: z.infer<typeof templateSchema>): ExportedTemplate {
	return { ...item, id: item.id.toLowerCase(), content: item.content as ExportedTemplate["content"] };
}

function normalizeEntry(item: z.infer<typeof entrySchema>): ExportedEntry {
	if (!Object.hasOwn(item.locales, item.source_locale)) {
		throw new MontiError("BAD_REQUEST", `글 "${item.id}"의 원문 언어("${item.source_locale}")가 locales에 없다`);
	}
	const locales: Record<string, ExportedEntryLocale> = {};
	for (const [locale, value] of Object.entries(item.locales)) {
		locales[locale] = checkEntryLocale(item.id, locale, value);
	}
	return {
		id: item.id.toLowerCase(),
		collection: item.collection,
		source_locale: item.source_locale,
		folder_id: item.folder_id === null ? null : item.folder_id.toLowerCase(),
		locales,
	};
}

function checkEntryLocale(
	entryId: string,
	locale: string,
	value: z.infer<typeof entryLocaleSchema>,
): ExportedEntryLocale {
	const draft = value.draft as ExportedCopy;
	const published = value.published;
	if (published?.copy?.body !== undefined && draft.body === undefined) {
		throw new MontiError(
			"BAD_REQUEST",
			`글 "${entryId}"(${locale})의 발행본에만 본문이 있고 작업본에는 본문이 없어 복원할 수 없다`,
		);
	}
	if (published === undefined) return { draft };
	const copy = published.copy as ExportedCopy | undefined;
	return {
		draft,
		published:
			copy === undefined ? { published_at: published.published_at } : { published_at: published.published_at, copy },
	};
}

/** 코드 단위 사전순 비교. */
export function compareText(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}
