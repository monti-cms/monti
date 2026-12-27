import type { Collection, Field } from "../../../data/types.ts";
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
	fieldAt,
	fieldsAt,
	pathIn,
	withCollection,
	withField,
} from "./schema-edit.ts";
import { type KeyProblem, validateCollectionKey, validateFieldKey } from "./schema-keys.ts";
import {
	type DeletedBranch,
	deletedBranches,
	isDeletionWidened,
	mergeCollectionEdit,
	mergeFieldEdit,
} from "./schema-merge.ts";

// 초안을 저장해도 되는지 정하는 계산. 처음 저장과 충돌 뒤 다시 저장이 같은 검사를 거친다.

export interface DraftErrors {
	key?: KeyProblem;
	max?: "max";
	to?: "target";
	/** 추가 칸에 적은 이름의 문제(`KeyProblem`)나 목록이 비어 있음. */
	options?: KeyProblem | "noOptions" | "noBranches";
}

export type SavePlan =
	| { kind: "save"; collections: Collections }
	| { kind: "invalid"; errors: DraftErrors }
	/** 편집하던 것이 그사이 지워졌거나(`missing`) 고정된 구조가 바뀌었다(`structure`). */
	| { kind: "rejected"; reason: "missing" | "structure" }
	/** 값이 지워지는 저장이라 먼저 물어야 한다. */
	| { kind: "confirmBranches"; branches: DeletedBranch[] }
	| { kind: "confirmBody" };

const hasErrors = (errors: DraftErrors): boolean => Object.values(errors).some((problem) => problem !== undefined);

function optionErrors(input: Parameters<typeof validateFieldOptions>[0], collections: Collections): DraftErrors {
	const checked = validateFieldOptions(input, Object.keys(collections));
	if (checked.ok) return {};
	if (checked.reason === "max") return { max: checked.reason };
	return checked.reason === "target" ? { to: checked.reason } : { options: checked.reason };
}

/** 추가 칸에 남은 이름까지 담은 초안과 그 값들의 문제. */
function settleDraft(draft: FieldDraft, collections: Collections): { draft: FieldDraft; errors: DraftErrors } {
	const taken = draft.pending.trim() === "" ? { ok: true as const, draft } : takePending(draft);
	if (!taken.ok) return { draft, errors: { options: taken.reason } };
	return { draft: taken.draft, errors: optionErrors(taken.draft, collections) };
}

/** 새 필드 저장. */
export function planFieldCreate(latest: Collections, group: FieldGroup, written: FieldDraft): SavePlan {
	if (fieldsAt(latest, group) === undefined) return { kind: "rejected", reason: "missing" };
	const { draft, errors } = settleDraft(written, latest);
	const key = validateFieldKey(draft.key, latest, group);
	if (!key.ok) return { kind: "invalid", errors: { ...errors, key: key.reason } };
	if (hasErrors(errors)) return { kind: "invalid", errors };
	const place = { collection: group.collection, path: pathIn(group.branch, key.key) };
	return { kind: "save", collections: withField(latest, place, fieldFromDraft(draft)) };
}

/** 최신 필드에서 내가 뺀 분기들. */
function branchesToDelete(current: Field, base: Field, draft: FieldDraft): DeletedBranch[] {
	const before = base.type === "conditional" ? Object.keys(base.options) : [];
	return deletedBranches(
		current,
		before.filter((name) => !draft.options.includes(name)),
	);
}

/** 있던 필드 저장. `confirmed`는 사용자가 이미 지워도 된다고 답한 분기들이다. */
export function planFieldEdit(
	latest: Collections,
	place: FieldPlace,
	{ base, written, confirmed }: { base: Field; written: FieldDraft; confirmed: readonly DeletedBranch[] },
): SavePlan {
	const { draft, errors } = settleDraft(written, latest);
	// 관계 대상은 고칠 수 없는 값이라, 문제가 있으면 병합이 구조 변경으로 거절한다.
	const { to: _fixed, ...fixable } = errors;
	if (hasErrors(fixable)) return { kind: "invalid", errors: fixable };
	const merged = mergeFieldEdit(latest, place, { base, mine: fieldFromDraft(draft, base) });
	if (!merged.ok) return { kind: "rejected", reason: merged.reason };
	const emptied = optionErrors(merged.field, latest);
	if (emptied.options !== undefined) return { kind: "invalid", errors: emptied };
	const branches = branchesToDelete(fieldAt(latest, place) as Field, base, draft);
	if (isDeletionWidened(confirmed, branches)) return { kind: "confirmBranches", branches };
	return { kind: "save", collections: merged.collections };
}

/** 새 컬렉션 저장. */
export function planCollectionCreate(latest: Collections, draft: CollectionDraft): SavePlan {
	const key = validateCollectionKey(draft.key, latest);
	if (!key.ok) return { kind: "invalid", errors: { key: key.reason } };
	return { kind: "save", collections: withCollection(latest, key.key, collectionFromDraft(draft, {})) };
}

/** 컬렉션의 이름 · 설명 · 본문 사용 저장. */
export function planCollectionEdit(
	latest: Collections,
	key: string,
	{ base, written, bodyConfirmed }: { base: Collection; written: CollectionDraft; bodyConfirmed: boolean },
): SavePlan {
	const current = Object.hasOwn(latest, key) ? latest[key] : undefined;
	if (current === undefined) return { kind: "rejected", reason: "missing" };
	const next = mergeCollectionEdit(current, { base, mine: collectionFromDraft(written, base.fields) });
	if (current.body === true && next.body !== true && !bodyConfirmed) return { kind: "confirmBody" };
	return { kind: "save", collections: withCollection(latest, key, next) };
}
