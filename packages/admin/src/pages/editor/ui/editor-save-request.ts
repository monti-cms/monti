import type { Collection, Entry } from "../../../data/types.ts";
import { NEW_ENTRY } from "../../../entities/entry/model/entry.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { type ConflictDiff, diffConflict, draftFromEntry, type EditorDraft } from "../model/editor-model.ts";

export interface ConflictState {
	latestEntry: Entry;
	diff: ConflictDiff;
}

export type SaveAttemptOutcome =
	| { kind: "created"; entry: Entry }
	| { kind: "updated"; entry: Entry }
	| { kind: "slugConflict" }
	| { kind: "staleConflict"; conflict: ConflictState }
	| { kind: "error"; error: unknown };

/** `entries.create` 또는 `entries.update` 1회를 실행하고 `CONFLICT`(동시 수정 vs 슬러그 중복)를 구분해 돌려준다. */
export async function executeSaveRequest({
	client,
	collectionKey,
	collection,
	hasBody,
	currentEntry,
	currentDraft,
	overrideExpected,
}: {
	client: AdminClient;
	collectionKey: string;
	collection: Collection | undefined;
	hasBody: boolean;
	currentEntry: Entry;
	currentDraft: EditorDraft;
	overrideExpected?: Date;
}): Promise<SaveAttemptOutcome> {
	if (currentEntry.id === NEW_ENTRY) {
		try {
			const created = await client.entries.create({
				collection: collectionKey,
				locale: currentEntry.locale,
				slug: currentDraft.slug,
				folder_id: currentDraft.folder_id,
				fields: currentDraft.fields,
				...(hasBody ? { body: currentDraft.body } : {}),
			});
			return { kind: "created", entry: created };
		} catch (error) {
			if (error instanceof AdminClientError && error.code === "CONFLICT") return { kind: "slugConflict" };
			return { kind: "error", error };
		}
	}

	const expectedAt = overrideExpected ?? currentEntry.updated_at;
	try {
		const result = await client.entries.update({
			id: currentEntry.id,
			locale: currentEntry.locale,
			slug: currentDraft.slug,
			folder_id: currentDraft.folder_id,
			fields: currentDraft.fields,
			...(hasBody ? { body: currentDraft.body } : {}),
			expected_updated_at: expectedAt.toISOString(),
		});
		return { kind: "updated", entry: Array.isArray(result) ? currentEntry : result };
	} catch (error) {
		if (error instanceof AdminClientError && error.code === "CONFLICT") {
			try {
				const latest = await client.entries.get({ id: currentEntry.id, locale: currentEntry.locale, draft: true });
				if (latest.updated_at.getTime() === expectedAt.getTime()) return { kind: "slugConflict" };
				if (collection) {
					return {
						kind: "staleConflict",
						conflict: {
							latestEntry: latest,
							diff: diffConflict(currentDraft, draftFromEntry(latest, hasBody), collection),
						},
					};
				}
			} catch {
				return { kind: "error", error };
			}
		}
		return { kind: "error", error };
	}
}
