import {
	type CollectionSchema,
	type Doc,
	type MontiConfig,
	MontiError,
	type Schema,
	validateDoc,
} from "@monti-cms/core";
import { z } from "zod";
import { compareText } from "../schema";
import type {
	ExportedCopy,
	ExportedEntry,
	ExportedEntryLocale,
	ExportedFolder,
	ExportedMedia,
	ExportedTemplate,
	ImportSkipped,
	ImportWarning,
	TransferBundle,
} from "../types";
import {
	type AllowedRefs,
	assertFieldTypes,
	missingPublishFields,
	stripUnknownFields,
	stripUnmappedDocMedia,
	stripUnmappedFieldRefs,
} from "./remap";

interface PlannedMedia {
	item: ExportedMedia;
	key: string;
}

interface PlannedEntryLocale {
	draft: ExportedCopy;
	published?: { published_at: string; copy?: ExportedCopy };
}

export interface PlannedEntry {
	id: string;
	collection: string;
	source_locale: string;
	folder_id: string | null;
	locales: Record<string, PlannedEntryLocale>;
}

export interface ImportPlan {
	foldersByScope: Map<string, ExportedFolder[]>;
	media: PlannedMedia[];
	templates: ExportedTemplate[];
	entries: PlannedEntry[];
	skipped: ImportSkipped[];
	warnings: ImportWarning[];
}

const uuid = z.uuid();

function assertUniqueIds(items: ReadonlyArray<{ id: string }>, label: string): void {
	const seen = new Set<string>();
	for (const item of items) {
		if (seen.has(item.id)) throw new MontiError("BAD_REQUEST", `${label}에 중복된 id가 있다: ${item.id}`);
		seen.add(item.id);
	}
}

/** 번들 폴더의 부모 참조·범위 일치·비순환을 검사하고 범위별 위상 정렬 결과를 돌려준다. */
function sortFoldersByScope(folders: ExportedFolder[]): Map<string, ExportedFolder[]> {
	const byId = new Map(folders.map((folder) => [folder.id, folder]));
	for (const folder of folders) {
		if (folder.parent_id === null) continue;
		const parent = byId.get(folder.parent_id);
		if (parent === undefined) throw new MontiError("BAD_REQUEST", `폴더 "${folder.id}"의 부모 폴더가 번들에 없다`);
		if (parent.scope !== folder.scope) {
			throw new MontiError("BAD_REQUEST", `폴더 "${folder.id}"의 부모가 다른 범위를 가리킨다`);
		}
	}
	const grouped = new Map<string, ExportedFolder[]>();
	for (const folder of folders) {
		const list = grouped.get(folder.scope) ?? [];
		list.push(folder);
		grouped.set(folder.scope, list);
	}
	const sorted = new Map<string, ExportedFolder[]>();
	for (const scope of [...grouped.keys()].sort(compareText)) {
		sorted.set(scope, topoSortFolders(grouped.get(scope) ?? []));
	}
	return sorted;
}

function topoSortFolders(folders: ExportedFolder[]): ExportedFolder[] {
	const byId = new Map(folders.map((folder) => [folder.id, folder]));
	const state = new Map<string, "visiting" | "done">();
	const out: ExportedFolder[] = [];
	const ordered = [...folders].sort((a, b) => compareText(a.id, b.id));
	for (const root of ordered) {
		if (state.get(root.id) === "done") continue;
		const stack: Array<{ folder: ExportedFolder; expanded: boolean }> = [{ folder: root, expanded: false }];
		while (stack.length > 0) {
			const top = stack.pop();
			if (top === undefined) continue;
			const mark = state.get(top.folder.id);
			if (top.expanded) {
				state.set(top.folder.id, "done");
				out.push(top.folder);
				continue;
			}
			if (mark === "done") continue;
			if (mark === "visiting") throw new MontiError("BAD_REQUEST", "폴더 부모 구조에 순환 참조가 있다");
			state.set(top.folder.id, "visiting");
			stack.push({ folder: top.folder, expanded: true });
			const parent = top.folder.parent_id === null ? undefined : byId.get(top.folder.parent_id);
			if (parent !== undefined) stack.push({ folder: parent, expanded: false });
		}
	}
	return out;
}

/** 미디어·글의 `folder_id`가 번들 안 같은 범위 폴더를 가리키는지 검사한다. */
function assertFolderRefs(bundle: TransferBundle): void {
	const scopeOf = new Map(bundle.folders.map((folder) => [folder.id, folder.scope]));
	for (const item of bundle.media) {
		if (item.folder_id !== null && scopeOf.get(item.folder_id) !== "media") {
			throw new MontiError("BAD_REQUEST", `미디어 "${item.id}"가 올바른 media 폴더를 가리키지 않는다`);
		}
	}
	for (const entry of bundle.entries) {
		if (entry.folder_id !== null && scopeOf.get(entry.folder_id) !== entry.collection) {
			throw new MontiError("BAD_REQUEST", `글 "${entry.id}"가 같은 컬렉션 폴더를 가리키지 않는다`);
		}
	}
}

/** `mediaKeys`를 소문자 UUID 키로 정규화하고 번들 미디어 존재·비어 있지 않은 키·스토리지 설정을 검증한다. */
function planMedia(
	bundle: TransferBundle,
	rawMediaKeys: Record<string, string> | undefined,
	config: MontiConfig,
): PlannedMedia[] {
	if (rawMediaKeys === undefined) return [];
	const entries = Object.entries(rawMediaKeys);
	if (entries.length === 0) return [];
	if (config.storage === undefined) throw new MontiError("BAD_REQUEST", "미디어 저장소가 설정되지 않았다");
	const byId = new Map(bundle.media.map((item) => [item.id, item]));
	const planned: PlannedMedia[] = [];
	const seen = new Set<string>();
	for (const [rawId, key] of entries) {
		if (!uuid.safeParse(rawId).success)
			throw new MontiError("BAD_REQUEST", `mediaKeys 키가 올바른 UUID가 아니다: ${rawId}`);
		const id = rawId.toLowerCase();
		if (seen.has(id)) throw new MontiError("BAD_REQUEST", `mediaKeys에 중복된 미디어 ID가 있다: ${id}`);
		seen.add(id);
		const item = byId.get(id);
		if (item === undefined) throw new MontiError("BAD_REQUEST", `mediaKeys의 미디어가 번들에 없다: ${id}`);
		if (typeof key !== "string" || key === "") throw new MontiError("BAD_REQUEST", `mediaKeys의 키가 비어 있다: ${id}`);
		planned.push({ item, key });
	}
	// 폴더 소속 미디어를 루트 미디어보다 먼저 등록해 media 범위 잠금을 첫 키 잠금보다 앞서 확보한다.
	return planned.sort(
		(a, b) => (a.item.folder_id === null ? 1 : 0) - (b.item.folder_id === null ? 1 : 0) || compareText(a.key, b.key),
	);
}

function planTemplates(
	templates: ExportedTemplate[],
	schema: Schema,
	config: MontiConfig,
	activeMediaIds: ReadonlySet<string>,
	skipped: ImportSkipped[],
	warnings: ImportWarning[],
): ExportedTemplate[] {
	const kept: ExportedTemplate[] = [];
	for (const tpl of templates) {
		if (!Object.hasOwn(schema.collections, tpl.collection)) {
			skipped.push({
				kind: "template",
				id: tpl.id,
				collection: tpl.collection,
				name: tpl.name,
				reason: "unknown_collection",
			});
			continue;
		}
		const localWarnings: ImportWarning[] = [];
		const cleaned = stripUnmappedDocMedia(
			tpl.content,
			activeMediaIds,
			{ target: "template", id: tpl.id, collection: tpl.collection },
			localWarnings,
		);
		const issues = validateDoc(cleaned, config);
		if (issues.length > 0) {
			skipped.push({
				kind: "template",
				id: tpl.id,
				collection: tpl.collection,
				name: tpl.name,
				reason: "invalid_body",
				issues,
			});
			continue;
		}
		warnings.push(...localWarnings);
		kept.push({ ...tpl, content: cleaned as Doc });
	}
	return kept.sort((a, b) => compareText(a.collection, b.collection) || compareText(a.id, b.id));
}

interface PreparedEntry {
	entry: PlannedEntry;
	warnings: ImportWarning[];
}

function prepareCopy(
	collectionName: string,
	colSchema: CollectionSchema,
	copy: ExportedCopy,
	entryId: string,
	locale: string,
	activeMediaIds: ReadonlySet<string>,
	config: MontiConfig,
	warnings: ImportWarning[],
): { copy: ExportedCopy; issues: ReturnType<typeof validateDoc> } {
	const fields = stripUnknownFields(collectionName, colSchema, copy.fields, entryId, locale, warnings);
	assertFieldTypes(colSchema, fields, entryId);
	if (copy.body === undefined) return { copy: { slug: copy.slug, fields }, issues: [] };
	if (colSchema.body !== true) {
		warnings.push({ kind: "dropped_body", collection: collectionName, entryId, locale });
		return { copy: { slug: copy.slug, fields }, issues: [] };
	}
	const cleanedBody = stripUnmappedDocMedia(
		copy.body,
		activeMediaIds,
		{ target: "entry", id: entryId, collection: collectionName, locale },
		warnings,
	);
	const issues = validateDoc(cleanedBody, config);
	return { copy: { slug: copy.slug, fields, body: cleanedBody as Doc }, issues };
}

function prepareEntry(
	entry: ExportedEntry,
	schema: Schema,
	config: MontiConfig,
	activeMediaIds: ReadonlySet<string>,
	skipped: ImportSkipped[],
): PreparedEntry | undefined {
	if (!Object.hasOwn(schema.collections, entry.collection)) {
		skipped.push({ kind: "entry", id: entry.id, collection: entry.collection, reason: "unknown_collection" });
		return undefined;
	}
	const allowedLocales = new Set(schema.locales);
	if (!allowedLocales.has(entry.source_locale)) {
		skipped.push({ kind: "entry", id: entry.id, collection: entry.collection, reason: "unknown_locale" });
		return undefined;
	}
	const colSchema = schema.collections[entry.collection];
	return collectPreparedLocales(entry, colSchema, allowedLocales, activeMediaIds, config, skipped);
}

function collectPreparedLocales(
	entry: ExportedEntry,
	colSchema: CollectionSchema,
	allowedLocales: ReadonlySet<string>,
	activeMediaIds: ReadonlySet<string>,
	config: MontiConfig,
	skipped: ImportSkipped[],
): PreparedEntry | undefined {
	const localWarnings: ImportWarning[] = [];
	const locales: Record<string, PlannedEntryLocale> = {};
	const allIssues: ReturnType<typeof validateDoc> = [];
	for (const [locale, value] of Object.entries(entry.locales)) {
		if (!allowedLocales.has(locale)) {
			localWarnings.push({ kind: "dropped_locale", collection: entry.collection, entryId: entry.id, locale });
			continue;
		}
		locales[locale] = prepareLocale(entry, colSchema, locale, value, activeMediaIds, config, localWarnings, allIssues);
	}
	if (allIssues.length > 0) {
		skipped.push({
			kind: "entry",
			id: entry.id,
			collection: entry.collection,
			reason: "invalid_body",
			issues: allIssues,
		});
		return undefined;
	}
	const planned: PlannedEntry = {
		id: entry.id,
		collection: entry.collection,
		source_locale: entry.source_locale,
		folder_id: entry.folder_id,
		locales,
	};
	return { entry: planned, warnings: localWarnings };
}

function prepareLocale(
	entry: ExportedEntry,
	colSchema: CollectionSchema,
	locale: string,
	value: ExportedEntryLocale,
	activeMediaIds: ReadonlySet<string>,
	config: MontiConfig,
	warnings: ImportWarning[],
	allIssues: ReturnType<typeof validateDoc>,
): PlannedEntryLocale {
	const draftResult = prepareCopy(
		entry.collection,
		colSchema,
		value.draft,
		entry.id,
		locale,
		activeMediaIds,
		config,
		warnings,
	);
	allIssues.push(...draftResult.issues);
	if (value.published === undefined) return { draft: draftResult.copy };
	if (value.published.copy === undefined) {
		return { draft: draftResult.copy, published: { published_at: value.published.published_at } };
	}
	const pubResult = prepareCopy(
		entry.collection,
		colSchema,
		value.published.copy,
		entry.id,
		locale,
		activeMediaIds,
		config,
		warnings,
	);
	allIssues.push(...pubResult.issues);
	return { draft: draftResult.copy, published: { published_at: value.published.published_at, copy: pubResult.copy } };
}

function finalizeEntryRefs(
	prepared: PreparedEntry[],
	schema: Schema,
	activeMediaIds: ReadonlySet<string>,
	warnings: ImportWarning[],
): PlannedEntry[] {
	const allowed: AllowedRefs = {
		mediaIds: activeMediaIds,
		entryCollections: new Map(prepared.map(({ entry }) => [entry.id, entry.collection])),
	};
	return prepared
		.map(({ entry, warnings: localWarnings }) => {
			warnings.push(...localWarnings);
			return cleanEntryReferences(entry, schema.collections[entry.collection], allowed, warnings);
		})
		.sort((a, b) => compareText(a.collection, b.collection) || compareText(a.id, b.id));
}

function cleanCopyRefs(
	entry: PlannedEntry,
	colSchema: CollectionSchema,
	locale: string,
	copy: ExportedCopy,
	allowed: AllowedRefs,
	warnings: ImportWarning[],
): ExportedCopy {
	return {
		...copy,
		fields: stripUnmappedFieldRefs(entry.collection, colSchema, copy.fields, entry.id, locale, allowed, warnings),
	};
}

function cleanLocaleReferences(
	entry: PlannedEntry,
	colSchema: CollectionSchema,
	locale: string,
	value: PlannedEntryLocale,
	allowed: AllowedRefs,
	warnings: ImportWarning[],
): PlannedEntryLocale {
	const draft = cleanCopyRefs(entry, colSchema, locale, value.draft, allowed, warnings);
	if (value.published === undefined) return { draft };
	const pubCopy =
		value.published.copy === undefined
			? draft
			: cleanCopyRefs(entry, colSchema, locale, value.published.copy, allowed, warnings);
	const missing = missingPublishFields(colSchema, pubCopy);
	if (missing.length > 0) {
		warnings.push({ kind: "downgraded_to_draft", collection: entry.collection, entryId: entry.id, locale, missing });
		return { draft };
	}
	const published =
		value.published.copy === undefined
			? { published_at: value.published.published_at }
			: { published_at: value.published.published_at, copy: pubCopy };
	return { draft, published };
}

function cleanEntryReferences(
	entry: PlannedEntry,
	colSchema: CollectionSchema,
	allowed: AllowedRefs,
	warnings: ImportWarning[],
): PlannedEntry {
	const locales: Record<string, PlannedEntryLocale> = {};
	for (const [locale, value] of Object.entries(entry.locales)) {
		locales[locale] = cleanLocaleReferences(entry, colSchema, locale, value, allowed, warnings);
	}
	return { ...entry, locales };
}

/** DB 쓰기 전에 번들 무결성·스키마 정리·본문 검사·참조 정리·발행 가능성을 모두 계획한다. */
export function planImport(
	bundle: TransferBundle,
	rawMediaKeys: Record<string, string> | undefined,
	schema: Schema,
	config: MontiConfig,
): ImportPlan {
	assertUniqueIds(bundle.folders, "folders");
	assertUniqueIds(bundle.media, "media");
	assertUniqueIds(bundle.templates, "templates");
	assertUniqueIds(bundle.entries, "entries");
	const allFoldersByScope = sortFoldersByScope(bundle.folders);
	assertFolderRefs(bundle);
	const media = planMedia(bundle, rawMediaKeys, config);
	const activeMediaIds = new Set(media.map((m) => m.item.id));
	const skipped: ImportSkipped[] = [];
	const warnings: ImportWarning[] = [];
	const foldersByScope = new Map<string, ExportedFolder[]>();
	for (const [scope, list] of allFoldersByScope) {
		if (scope !== "media" && !Object.hasOwn(schema.collections, scope)) {
			for (const folder of list) {
				skipped.push({
					kind: "folder",
					id: folder.id,
					scope: folder.scope,
					name: folder.name,
					reason: "unknown_collection",
				});
			}
		} else {
			foldersByScope.set(scope, list);
		}
	}
	const templates = planTemplates(bundle.templates, schema, config, activeMediaIds, skipped, warnings);
	const prepared: PreparedEntry[] = [];
	for (const entry of bundle.entries) {
		const item = prepareEntry(entry, schema, config, activeMediaIds, skipped);
		if (item !== undefined) prepared.push(item);
	}
	const entries = finalizeEntryRefs(prepared, schema, activeMediaIds, warnings);
	return { foldersByScope, media, templates, entries, skipped, warnings };
}
