import { type Entry, type ListResult, MontiError, type ReadContext, type Schema } from "@monti-cms/core";
import { compareText } from "../schema";
import type {
	DataExportInput,
	ExportedCopy,
	ExportedEntry,
	ExportedEntryLocale,
	ExportedFolder,
	ExportedMedia,
	ExportedTemplate,
	TransferBundle,
} from "../types";

const PAGE_LIMIT = 200;

/** `collections` 옵션을 검증하고 내보낼 컬렉션 이름 목록(사전순)을 돌려준다. */
function selectCollections(schema: Schema, requested: string[] | undefined): string[] {
	if (requested === undefined) return Object.keys(schema.collections).sort(compareText);
	if (requested.length === 0) throw new MontiError("BAD_REQUEST", "collections는 비어 있을 수 없다");
	const seen = new Set<string>();
	for (const name of requested) {
		if (seen.has(name)) throw new MontiError("BAD_REQUEST", `collections에 중복된 이름이 있다: ${name}`);
		if (!Object.hasOwn(schema.collections, name))
			throw new MontiError("BAD_REQUEST", `스키마에 없는 컬렉션이다: ${name}`);
		seen.add(name);
	}
	return [...requested].sort(compareText);
}

/** 페이지네이션 목록을 끝까지 읽어 `id` 중복을 제거한다. 페이지 중간에 `total`이 바뀌면 `CONFLICT`를 던진다. */
async function pageAll<T extends { id: string }>(
	fetchPage: (offset: number, limit: number) => Promise<ListResult<T>>,
): Promise<T[]> {
	const items = new Map<string, T>();
	let expectedTotal: number | undefined;
	for (let offset = 0; ; offset += PAGE_LIMIT) {
		const page = await fetchPage(offset, PAGE_LIMIT);
		if (expectedTotal === undefined) expectedTotal = page.total;
		else if (page.total !== expectedTotal) {
			throw new MontiError("CONFLICT", "내보내는 도중 콘텐츠 개수가 바뀌어 일관된 스냅샷을 만들 수 없다");
		}
		for (const item of page.items) if (!items.has(item.id)) items.set(item.id, item);
		if (page.items.length < PAGE_LIMIT || offset + page.items.length >= page.total) break;
	}
	if (expectedTotal !== undefined && items.size !== expectedTotal) {
		throw new MontiError("CONFLICT", "내보내는 도중 콘텐츠가 변경되어 일부 항목을 누락할 수 없다");
	}
	return [...items.values()];
}

function copyOf(entry: Entry): ExportedCopy {
	return entry.body === undefined
		? { slug: entry.slug, fields: entry.fields }
		: { slug: entry.slug, fields: entry.fields, body: entry.body };
}

async function readEntryLocale(ctx: ReadContext, source: Entry, locale: string): Promise<ExportedEntryLocale> {
	const draftEntry =
		locale === source.locale ? source : await ctx.core.entries.get({ id: source.id, locale, status: "draft" });
	const liveState = Object.hasOwn(draftEntry.locales, locale) ? draftEntry.locales[locale] : undefined;
	if (liveState === undefined) {
		throw new MontiError("CONFLICT", `내보내기 도중 글 "${source.id}"(${locale}) 상태가 변경되었다`);
	}
	const draft = copyOf(draftEntry);
	if (liveState === "draft") return { draft };
	if (liveState === "published" && draftEntry.published_at !== null) {
		return { draft, published: { published_at: draftEntry.published_at.toISOString() } };
	}
	const pubEntry = await ctx.core.entries.get({ id: source.id, locale, status: "published" });
	if (
		liveState === "changed" &&
		draftEntry.published_at !== null &&
		pubEntry.published_at !== null &&
		pubEntry.published_at.getTime() !== draftEntry.published_at.getTime()
	) {
		throw new MontiError("CONFLICT", `내보내기 도중 글 "${source.id}"(${locale}) 발행본이 변경되었다`);
	}
	const published_at = (pubEntry.published_at ?? draftEntry.published_at ?? pubEntry.updated_at).toISOString();
	return liveState === "published"
		? { draft, published: { published_at } }
		: { draft, published: { published_at, copy: copyOf(pubEntry) } };
}

async function readEntriesOf(ctx: ReadContext, collection: string): Promise<ExportedEntry[]> {
	const list = await pageAll((offset, limit) =>
		ctx.core.entries.list({ collection, status: "draft", sort: "created_at", order: "asc", limit, offset }),
	);
	const out: ExportedEntry[] = [];
	for (const source of list) {
		const locales: Record<string, ExportedEntryLocale> = {};
		for (const locale of Object.keys(source.locales).sort(compareText)) {
			const exported = await readEntryLocale(ctx, source, locale);
			Object.defineProperty(locales, locale, { value: exported, enumerable: true, writable: true, configurable: true });
		}
		out.push({
			id: source.id,
			collection: source.collection,
			source_locale: source.source_locale,
			folder_id: source.folder_id,
			locales,
		});
	}
	return out;
}

async function readMedia(
	ctx: ReadContext,
	include: boolean,
): Promise<{ folders: ExportedFolder[]; media: ExportedMedia[] }> {
	if (!include) return { folders: [], media: [] };
	const rawFolders = await ctx.core.folders.list({ scope: "media" });
	const folders: ExportedFolder[] = rawFolders.map(({ id, scope, name, parent_id }) => ({
		id,
		scope,
		name,
		parent_id,
	}));
	const list = await pageAll((offset, limit) =>
		ctx.core.media.list({ sort: "created_at", order: "asc", limit, offset }),
	);
	const media: ExportedMedia[] = list.map((item) => ({
		id: item.id,
		folder_id: item.folder_id,
		filename: item.filename,
		mime_type: item.mime_type,
		size: item.size,
		width: item.width,
		height: item.height,
		url: item.url,
	}));
	return { folders, media };
}

async function readCollectionsData(ctx: ReadContext, collections: string[]) {
	const folders: ExportedFolder[] = [];
	const templates: ExportedTemplate[] = [];
	const entries: ExportedEntry[] = [];
	for (const collection of collections) {
		const rawFolders = await ctx.core.folders.list({ scope: collection });
		for (const { id, scope, name, parent_id } of rawFolders) folders.push({ id, scope, name, parent_id });
		const rawTemplates = await ctx.core.templates.list({ collection });
		for (const { id, name, content } of rawTemplates) templates.push({ id, collection, name, content });
		entries.push(...(await readEntriesOf(ctx, collection)));
	}
	return { folders, templates, entries };
}

/** `data.export` 실행: `ctx.core` 공개 읽기만으로 활성 콘텐츠 번들을 수집한다. */
export async function runExport(input: DataExportInput, ctx: ReadContext): Promise<TransferBundle> {
	const schema = await ctx.core.schema.get();
	const config = await ctx.core.config.get();
	const collections = selectCollections(schema, input.collections);
	const includeMedia = input.includeMedia !== false && config.storage !== undefined;
	const mediaPart = await readMedia(ctx, includeMedia);
	const contentPart = await readCollectionsData(ctx, collections);
	const trimmedSchema: Schema = {
		locales: [...schema.locales],
		collections: Object.fromEntries(collections.map((name) => [name, schema.collections[name]])),
	};
	return {
		version: 1,
		exportedAt: new Date().toISOString(),
		site: { name: config.name },
		schema: trimmedSchema,
		folders: [...mediaPart.folders, ...contentPart.folders],
		media: mediaPart.media,
		templates: contentPart.templates,
		entries: contentPart.entries,
	};
}
