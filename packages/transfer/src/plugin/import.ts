import type { CollectionSchema, Entry, Schema, WriteContext } from "@monti-cms/core";
import { compareText, parseBundle } from "../schema";
import type { ExportedCopy, ExportedFolder, ImportResult } from "../types";
import { type ImportPlan, type PlannedEntry, planImport } from "./plan";
import { remapDocMedia, remapFieldRefs } from "./remap";

interface WriteState {
	folderIdMap: Map<string, string>;
	mediaIdMap: Map<string, string>;
	templateIdMap: Map<string, string>;
	entryIdMap: Map<string, string>;
	foldersCreated: number;
	foldersReused: number;
}

function folderKey(parentId: string | null, name: string): string {
	return `${parentId ?? ""}\u0000${name}`;
}

async function syncScopeFolders(
	ctx: WriteContext,
	scope: string,
	folders: ExportedFolder[],
	state: WriteState,
): Promise<void> {
	if (folders.length === 0) return;
	const existing = await ctx.core.folders.list({ scope });
	const byKey = new Map(existing.map((folder) => [folderKey(folder.parent_id, folder.name), folder.id]));
	for (const folder of folders) {
		const parent_id = folder.parent_id === null ? null : (state.folderIdMap.get(folder.parent_id) ?? null);
		const reused = byKey.get(folderKey(parent_id, folder.name));
		if (reused !== undefined) {
			state.folderIdMap.set(folder.id, reused);
			state.foldersReused += 1;
			continue;
		}
		const created = await ctx.core.folders.create({ scope, name: folder.name, parent_id });
		state.folderIdMap.set(folder.id, created.id);
		byKey.set(folderKey(parent_id, folder.name), created.id);
		state.foldersCreated += 1;
	}
}

async function createEntryShells(ctx: WriteContext, entries: PlannedEntry[], state: WriteState): Promise<void> {
	for (const entry of entries) {
		const folder_id = entry.folder_id === null ? null : (state.folderIdMap.get(entry.folder_id) ?? null);
		const created = await ctx.core.entries.create({
			collection: entry.collection,
			locale: entry.source_locale,
			slug: null,
			folder_id,
		});
		state.entryIdMap.set(entry.id, created.id);
		for (const locale of Object.keys(entry.locales).sort(compareText)) {
			if (locale === entry.source_locale) continue;
			await ctx.core.entries.addLocale({ id: created.id, locale, slug: null });
		}
	}
}

/** 모든 범위(`"media"`와 컬렉션)를 단일 사전순으로 처리해 교착(`40P01`)을 차단한다. */
async function runScopePhase(ctx: WriteContext, plan: ImportPlan, state: WriteState): Promise<void> {
	const entriesByCollection = new Map<string, PlannedEntry[]>();
	for (const entry of plan.entries) {
		const list = entriesByCollection.get(entry.collection) ?? [];
		list.push(entry);
		entriesByCollection.set(entry.collection, list);
	}
	const scopes = new Set<string>([...plan.foldersByScope.keys(), ...entriesByCollection.keys()]);
	if (plan.media.length > 0) scopes.add("media");
	for (const scope of [...scopes].sort(compareText)) {
		await syncScopeFolders(ctx, scope, plan.foldersByScope.get(scope) ?? [], state);
		if (scope === "media") {
			for (const { item, key } of plan.media) {
				const folder_id = item.folder_id === null ? null : (state.folderIdMap.get(item.folder_id) ?? null);
				const created = await ctx.core.media.create({
					folder_id,
					key,
					filename: item.filename,
					width: item.width,
					height: item.height,
				});
				state.mediaIdMap.set(item.id, created.id);
			}
		} else {
			await createEntryShells(ctx, entriesByCollection.get(scope) ?? [], state);
		}
	}
}

function remappedCopy(colSchema: CollectionSchema, copy: ExportedCopy, state: WriteState) {
	const fields = remapFieldRefs(colSchema, copy.fields, state.mediaIdMap, state.entryIdMap);
	const body = copy.body === undefined ? undefined : remapDocMedia(copy.body, state.mediaIdMap);
	return body === undefined ? { slug: copy.slug, fields } : { slug: copy.slug, fields, body };
}

async function runPublishPhase(ctx: WriteContext, plan: ImportPlan, schema: Schema, state: WriteState): Promise<void> {
	for (const entry of plan.entries) {
		const id = state.entryIdMap.get(entry.id) as string;
		const colSchema = schema.collections[entry.collection];
		for (const locale of Object.keys(entry.locales).sort(compareText)) {
			const loc = entry.locales[locale];
			if (loc.published === undefined) continue;
			const pubSource = loc.published.copy ?? loc.draft;
			const saved = (await ctx.core.entries.update({
				id,
				locale,
				...remappedCopy(colSchema, pubSource, state),
			})) as Entry;
			await ctx.core.entries.publish({
				id,
				locale,
				expected_updated_at: saved.updated_at.toISOString(),
				expected_published: null,
				published_at: loc.published.published_at,
			});
			if (loc.published.copy !== undefined) {
				await ctx.core.entries.update({ id, locale, slug: null });
			}
		}
	}
}

async function runDraftPhase(ctx: WriteContext, plan: ImportPlan, schema: Schema, state: WriteState): Promise<void> {
	for (const entry of plan.entries) {
		const id = state.entryIdMap.get(entry.id) as string;
		const colSchema = schema.collections[entry.collection];
		for (const locale of Object.keys(entry.locales).sort(compareText)) {
			const loc = entry.locales[locale];
			if (loc.published !== undefined && loc.published.copy === undefined) continue;
			await ctx.core.entries.update({ id, locale, ...remappedCopy(colSchema, loc.draft, state) });
		}
	}
}

function buildImportResult(plan: ImportPlan, state: WriteState): ImportResult {
	return {
		counts: {
			foldersCreated: state.foldersCreated,
			foldersReused: state.foldersReused,
			media: state.mediaIdMap.size,
			templates: state.templateIdMap.size,
			entries: state.entryIdMap.size,
		},
		skipped: plan.skipped,
		warnings: plan.warnings,
		idMap: {
			folders: Object.fromEntries(state.folderIdMap),
			media: Object.fromEntries(state.mediaIdMap),
			templates: Object.fromEntries(state.templateIdMap),
			entries: Object.fromEntries(state.entryIdMap),
		},
	};
}

/** `data.import` 실행: `ctx.core` 공개 작업만으로 단일 트랜잭션에서 복원한다. */
export async function runImport(
	input: { bundle: unknown; mediaKeys?: Record<string, string> },
	ctx: WriteContext,
): Promise<ImportResult> {
	const bundle = parseBundle(input.bundle);
	const schema = await ctx.core.schema.get();
	const config = await ctx.core.config.get();
	const plan = planImport(bundle, input.mediaKeys, schema, config);
	const state: WriteState = {
		folderIdMap: new Map(),
		mediaIdMap: new Map(),
		templateIdMap: new Map(),
		entryIdMap: new Map(),
		foldersCreated: 0,
		foldersReused: 0,
	};
	await runScopePhase(ctx, plan, state);
	for (const tpl of plan.templates) {
		const created = await ctx.core.templates.create({
			collection: tpl.collection,
			name: tpl.name,
			content: remapDocMedia(tpl.content, state.mediaIdMap),
		});
		state.templateIdMap.set(tpl.id, created.id);
	}
	await runPublishPhase(ctx, plan, schema, state);
	await runDraftPhase(ctx, plan, schema, state);
	return buildImportResult(plan, state);
}
