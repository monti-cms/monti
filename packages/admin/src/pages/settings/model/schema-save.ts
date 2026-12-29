import {
	type CollectionDraft,
	collectionFromDraft,
	type FieldDraft,
	fieldFromDraft,
	takePending,
	validateFieldOptions,
} from "./schema-draft.ts";
import {
	type Collections,
	type FieldGroup,
	type FieldPlace,
	fieldsAt,
	pathIn,
	withCollection,
	withField,
} from "./schema-edit.ts";
import { type KeyProblem, validateCollectionKey, validateFieldKey } from "./schema-keys.ts";
import type { MergeProblem } from "./schema-merge.ts";

// 폼 하나의 값을 검사하고, 새로 만든 것을 초안에 넣는 계산.

export interface DraftErrors {
	key?: KeyProblem;
	max?: "max";
	to?: "target";
	/** 추가 칸에 적은 이름의 문제(`KeyProblem`)나 목록이 비어 있음. */
	options?: KeyProblem | "noOptions" | "noBranches";
	/** 칸이 아니라 항목 전체의 문제. */
	item?: MergeProblem;
}

export type CreatePlan<Created> =
	| { kind: "create"; collections: Collections; created: Created }
	| { kind: "invalid"; errors: DraftErrors };

export const hasErrors = (errors: DraftErrors): boolean =>
	Object.values(errors).some((problem) => problem !== undefined);

/** 고친 칸의 문제와 항목 전체의 문제를 지운다. 항목의 문제는 다시 저장할 때 새로 검사한다. 종류를 바꾸면 딸린 칸이 모두 새로 서므로 다 지운다. */
export function problemsLeft(errors: DraftErrors, patch: object): DraftErrors {
	if ("type" in patch) return {};
	const isTouched = (name: string) => name in patch || name === "item" || (name === "options" && "pending" in patch);
	return Object.fromEntries(Object.entries(errors).filter(([name]) => !isTouched(name)));
}

function optionErrors(input: Parameters<typeof validateFieldOptions>[0], collections: Collections): DraftErrors {
	const checked = validateFieldOptions(input, Object.keys(collections));
	if (checked.ok) return {};
	if (checked.reason === "max") return { max: checked.reason };
	return checked.reason === "target" ? { to: checked.reason } : { options: checked.reason };
}

/** 추가 칸에 남은 이름까지 담은 초안과 그 값들의 문제. */
export function settleDraft(draft: FieldDraft, collections: Collections): { draft: FieldDraft; errors: DraftErrors } {
	const taken = draft.pending.trim() === "" ? { ok: true as const, draft } : takePending(draft);
	if (!taken.ok) return { draft, errors: { options: taken.reason } };
	return { draft: taken.draft, errors: optionErrors(taken.draft, collections) };
}

/** 새 필드를 초안에 넣는다. `saved`는 마지막으로 저장된 스키마다. */
export function planFieldCreate(
	{ collections, saved }: { collections: Collections; saved: Collections },
	group: FieldGroup,
	written: FieldDraft,
): CreatePlan<FieldPlace> {
	if (fieldsAt(collections, group) === undefined) return { kind: "invalid", errors: { item: "missing" } };
	const { draft, errors } = settleDraft(written, collections);
	const key = validateFieldKey(draft.key, collections, group, saved);
	if (!key.ok) return { kind: "invalid", errors: { ...errors, key: key.reason } };
	if (hasErrors(errors)) return { kind: "invalid", errors };
	const created = { collection: group.collection, path: pathIn(group.branch, key.key) };
	return { kind: "create", collections: withField(collections, created, fieldFromDraft(draft)), created };
}

/** 새 컬렉션을 초안에 넣는다. `saved`는 마지막으로 저장된 스키마다. */
export function planCollectionCreate(
	{ collections, saved }: { collections: Collections; saved: Collections },
	draft: CollectionDraft,
): CreatePlan<string> {
	const key = validateCollectionKey(draft.key, collections, saved);
	if (!key.ok) return { kind: "invalid", errors: { key: key.reason } };
	return {
		kind: "create",
		collections: withCollection(collections, key.key, collectionFromDraft(draft)),
		created: key.key,
	};
}
