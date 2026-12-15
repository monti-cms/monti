import { defineWrite, type Entry, MontiError, type WriteContext } from "@monti-cms/core";
import type { z } from "zod";
import { findRevisionById } from "../db/queries";
import type { RestoreResult, RestoreWarning, Revision, RevisionSummary } from "../types";
import { restoreInput } from "./inputs";
import { collectReferences, filterFieldReferences, reconcileBody, reconcileFields } from "./reconcile";

/** `NOT_FOUND`는 `undefined`로 바꾸고 그 외 오류는 그대로 전파한다. */
async function findOrUndefined<T>(run: () => Promise<T>): Promise<T | undefined> {
	try {
		return await run();
	} catch (error) {
		if (error instanceof MontiError && error.code === "NOT_FOUND") return undefined;
		throw error;
	}
}

/** `storage` 미설정 사이트에서도 동작하도록 `media` 테이블에서 활성 미디어 ID 집합을 직접 조회한다. */
async function activeMediaSet(ctx: WriteContext, ids: ReadonlySet<string>): Promise<Set<string>> {
	if (ids.size === 0) return new Set();
	const rows = await ctx.db
		.selectFrom("media")
		.select("id")
		.where("id", "in", [...ids])
		.where("trashed_at", "is", null)
		.execute();
	return new Set(rows.map((row) => row.id));
}

/** `ctx.core.entries.get`으로 활성 글과 그 컬렉션 키를 조회한다. */
async function activeEntryCollections(ctx: WriteContext, ids: ReadonlySet<string>): Promise<Map<string, string>> {
	const map = new Map<string, string>();
	for (const id of ids) {
		const found = await findOrUndefined(() => ctx.core.entries.get({ id, draft: true }));
		if (found !== undefined) map.set(id, found.collection);
	}
	return map;
}

/** 다른 활성 글이 이력의 슬러그를 작업본으로 쓰고 있으면 `slug_conflict` 경고를 남기고 현재 슬러그를 유지한다. */
async function resolveSlug(
	ctx: WriteContext,
	rev: Revision,
	current: Entry,
	warnings: RestoreWarning[],
): Promise<string | undefined> {
	const taken = await findOrUndefined(() =>
		ctx.core.entries.get({ collection: rev.collection, locale: rev.locale, slug: rev.slug, draft: true }),
	);
	if (taken !== undefined && taken.id !== rev.entry_id) {
		warnings.push({ kind: "slug_conflict", requested: rev.slug, kept: current.slug });
		return undefined;
	}
	return rev.slug;
}

function summaryOf(rev: Revision): RevisionSummary {
	return {
		id: rev.id,
		entry_id: rev.entry_id,
		collection: rev.collection,
		locale: rev.locale,
		version: rev.version,
		slug: rev.slug,
		published_at: rev.published_at,
		created_at: rev.created_at,
	};
}

async function runRestore(input: z.infer<typeof restoreInput>, ctx: WriteContext): Promise<RestoreResult> {
	const rev = await findRevisionById(ctx.db, input.id);
	if (rev === undefined || !Object.hasOwn(ctx.schema.collections, rev.collection)) {
		throw new MontiError("NOT_FOUND", "이력을 찾을 수 없다");
	}
	const current = await ctx.core.entries.get({ id: rev.entry_id, locale: rev.locale, draft: true });
	const collection = ctx.schema.collections[rev.collection];
	const warnings: RestoreWarning[] = [];
	const typedFields = reconcileFields(collection, rev.fields, warnings);
	const refs = collectReferences(collection, typedFields, rev.body);
	const activeMedia = await activeMediaSet(ctx, refs.media);
	const activeEntries = await activeEntryCollections(ctx, refs.entries);
	const fields = filterFieldReferences(collection, typedFields, activeMedia, activeEntries, warnings);
	const body = reconcileBody(ctx, collection, rev.body, current.body, activeMedia, warnings);
	const slug = await resolveSlug(ctx, rev, current, warnings);
	const entry = (await ctx.core.entries.update({
		id: rev.entry_id,
		locale: rev.locale,
		fields,
		...(slug !== undefined ? { slug } : {}),
		...(body !== undefined ? { body } : {}),
		...(input.expected_updated_at !== undefined ? { expected_updated_at: input.expected_updated_at } : {}),
	})) as Entry;
	return { entry, revision: summaryOf(rev), warnings };
}

/** `revisions.restore`: 선택한 발행 이력을 현재 스키마·참조에 맞춰 작업본에만 복원한다. */
export const restoreOperation = defineWrite({ input: restoreInput, run: runRestore });
