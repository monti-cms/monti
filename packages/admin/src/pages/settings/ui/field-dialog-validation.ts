import type { Field as FieldSpec, Schema } from "../../../data/types.ts";
import type { Messages } from "../../../shared/i18n/ko.ts";
import {
	syncConditionalBranches,
	type ValueField,
	validateBranchName,
	validateFieldKey,
	validateFieldOptions,
} from "../model/schema-edit-model.ts";

export type FieldDialogState =
	| { openId: number; kind: "create"; collectionKey: string; baseCollections: Schema["collections"] }
	| {
			openId: number;
			kind: "edit";
			collectionKey: string;
			fieldKey: string;
			initial: FieldSpec;
			baseCollections: Schema["collections"];
	  }
	| {
			openId: number;
			kind: "createSub";
			collectionKey: string;
			fieldKey: string;
			branches: readonly string[];
			baseCollections: Schema["collections"];
	  }
	| {
			openId: number;
			kind: "editSub";
			collectionKey: string;
			fieldKey: string;
			branch: string;
			subKey: string;
			initial: ValueField;
			baseCollections: Schema["collections"];
	  }
	| null;

export interface FieldFormDraft {
	branch: string;
	type: FieldSpec["type"];
	key: string;
	label: string;
	description: string;
	required: boolean;
	maxText: string;
	optionsText: string;
	many: boolean;
	relationTo: string;
	branchesText: string;
}

export const EMPTY_FIELD_DRAFT: FieldFormDraft = {
	branch: "",
	type: "text",
	key: "",
	label: "",
	description: "",
	required: false,
	maxText: "",
	optionsText: "",
	many: false,
	relationTo: "",
	branchesText: "",
};

/** 대화창 열림 상태에서 초기 폼 초안을 만든다. 수정 시 변경분(dirty) 판별 기준에도 같이 쓴다. */
export function draftFromState(current: NonNullable<FieldDialogState>): FieldFormDraft {
	const colKeys = Object.keys(current.baseCollections);
	if (current.kind === "create" || current.kind === "createSub") {
		return {
			...EMPTY_FIELD_DRAFT,
			branch: current.kind === "createSub" ? (current.branches[0] ?? "") : "",
			relationTo: colKeys[0] ?? "",
		};
	}
	const init = current.initial;
	return {
		branch: current.kind === "editSub" ? current.branch : "",
		type: init.type,
		key: current.kind === "editSub" ? current.subKey : current.fieldKey,
		label: init.label ?? "",
		description: init.description ?? "",
		required: init.required === true,
		maxText: init.type === "text" && init.max !== undefined ? String(init.max) : "",
		optionsText: init.type === "select" ? init.options.join(", ") : "",
		many: init.type === "select" || init.type === "media" || init.type === "relation" ? init.many === true : false,
		relationTo: init.type === "relation" ? init.to : (colKeys[0] ?? ""),
		branchesText: init.type === "conditional" ? Object.keys(init.options).join(", ") : "",
	};
}

function splitTokens(raw: string): string[] {
	if (raw.trim().length === 0) return [];
	return raw.split(/[,\n]/).map((item) => item.trim());
}

function fieldKeyError(m: Messages, reason: string): string {
	const e = m.settings.collections.errors;
	if (reason === "empty") return e.keyEmpty;
	if (reason === "forbidden") return e.keyForbidden;
	if (reason === "reserved") return e.keyReserved;
	if (reason === "integer") return e.keyInteger;
	if (reason === "duplicate") return e.keyDuplicate;
	return e.keyTooLong;
}

function optionError(m: Messages, reason: string): string {
	const e = m.settings.collections.errors;
	if (reason === "invalidMax") return e.invalidMax;
	if (reason === "emptyOptions") return e.emptyOptions;
	if (reason === "blankOption") return e.blankOption;
	if (reason === "duplicateOption") return e.duplicateOption;
	if (reason === "missingRelation") return e.missingRelation;
	if (reason === "emptyBranches") return e.emptyBranches;
	if (reason === "forbidden") return e.branchForbidden;
	if (reason === "duplicate") return e.branchDuplicate;
	if (reason === "tooLong") return e.branchTooLong;
	return e.branchEmpty;
}

function optionalText(raw: string): string | undefined {
	const trimmed = raw.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

function fieldMany(field: FieldSpec): boolean {
	return field.type === "select" || field.type === "media" || field.type === "relation" ? field.many === true : false;
}

function sameFieldStructure(a: FieldSpec, b: FieldSpec): boolean {
	if (a.type !== b.type) return false;
	if (fieldMany(a) !== fieldMany(b)) return false;
	if (a.type === "relation" && b.type === "relation" && a.to !== b.to) return false;
	return true;
}

export type FieldValidationOutcome =
	| { ok: true; field: FieldSpec; targetKey: string; removedBranches: string[] }
	| { ok: false; keyError?: string; detailError?: string; submitError?: string };

function resolveTarget(
	state: NonNullable<FieldDialogState>,
	draft: FieldFormDraft,
	m: Messages,
): { ok: true; targetKey: string; latest: FieldSpec | null } | { ok: false; keyError?: string; submitError?: string } {
	const e = m.settings.collections.errors;
	const base = state.baseCollections;
	const collection = Object.hasOwn(base, state.collectionKey) ? base[state.collectionKey] : undefined;
	if (!collection) return { ok: false, submitError: e.targetChanged };

	if (state.kind === "create") {
		const checked = validateFieldKey(draft.key, Object.keys(collection.fields));
		return checked.ok
			? { ok: true, targetKey: checked.key, latest: null }
			: { ok: false, keyError: fieldKeyError(m, checked.reason) };
	}
	if (state.kind === "edit") {
		const latest = Object.hasOwn(collection.fields, state.fieldKey) ? collection.fields[state.fieldKey] : undefined;
		if (!latest || !sameFieldStructure(latest, state.initial)) return { ok: false, submitError: e.targetChanged };
		return { ok: true, targetKey: state.fieldKey, latest };
	}
	const parent = Object.hasOwn(collection.fields, state.fieldKey) ? collection.fields[state.fieldKey] : undefined;
	const branchName = state.kind === "editSub" ? state.branch : draft.branch;
	const branchSpec =
		parent?.type === "conditional" && Object.hasOwn(parent.options, branchName)
			? parent.options[branchName]
			: undefined;
	if (!branchSpec) return { ok: false, submitError: e.targetChanged };

	if (state.kind === "createSub") {
		const checked = validateFieldKey(draft.key, Object.keys(branchSpec.fields), `${state.fieldKey}__${branchName}__`);
		return checked.ok
			? { ok: true, targetKey: checked.key, latest: null }
			: { ok: false, keyError: fieldKeyError(m, checked.reason) };
	}
	const latestSub = Object.hasOwn(branchSpec.fields, state.subKey) ? branchSpec.fields[state.subKey] : undefined;
	if (!latestSub || !sameFieldStructure(latestSub, state.initial)) return { ok: false, submitError: e.targetChanged };
	return { ok: true, targetKey: state.subKey, latest: latestSub };
}

/** 필드 대화창 초안을 검사해 저장할 `FieldSpec`을 만든다. 수정 시에는 변경된 속성만 최신 정의 위에 합친다. */
export function buildValidatedField(
	state: NonNullable<FieldDialogState>,
	draft: FieldFormDraft,
	m: Messages,
): FieldValidationOutcome {
	const resolved = resolveTarget(state, draft, m);
	if (!resolved.ok) return resolved;

	const { targetKey, latest } = resolved;
	const initialDraft = latest ? draftFromState(state) : null;
	const meta = {
		label: initialDraft && draft.label === initialDraft.label ? latest?.label : optionalText(draft.label),
		description:
			initialDraft && draft.description === initialDraft.description
				? latest?.description
				: optionalText(draft.description),
		required: initialDraft && draft.required === initialDraft.required ? latest?.required : draft.required || undefined,
	};
	const colKeys = Object.keys(state.baseCollections);

	if (draft.type === "text") {
		if (latest?.type === "text" && initialDraft && draft.maxText === initialDraft.maxText) {
			return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: "text", max: latest.max } };
		}
		const max = draft.maxText.trim().length > 0 ? Number(draft.maxText.trim()) : undefined;
		const checked = validateFieldOptions({ type: "text", max }, colKeys);
		if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
		return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: "text", max } };
	}
	if (draft.type === "select") {
		if (latest?.type === "select" && initialDraft && draft.optionsText === initialDraft.optionsText) {
			const checked = validateFieldOptions({ type: "select", options: latest.options }, colKeys);
			if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
			return {
				ok: true,
				targetKey,
				removedBranches: [],
				field: { ...meta, type: "select", options: [...latest.options], many: latest.many },
			};
		}
		const opts = splitTokens(draft.optionsText);
		const checked = validateFieldOptions({ type: "select", options: opts }, colKeys);
		if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
		const many = latest?.type === "select" ? latest.many : draft.many || undefined;
		return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: "select", options: opts, many } };
	}
	if (draft.type === "media") {
		const many = latest?.type === "media" ? latest.many : draft.many || undefined;
		return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: "media", many } };
	}
	if (draft.type === "relation") {
		const to = latest?.type === "relation" ? latest.to : draft.relationTo;
		const many = latest?.type === "relation" ? latest.many : draft.many || undefined;
		const checked = validateFieldOptions({ type: "relation", to }, colKeys);
		if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
		return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: "relation", to, many } };
	}
	if (draft.type === "conditional") {
		if (latest?.type === "conditional" && initialDraft && draft.branchesText === initialDraft.branchesText) {
			const optCheck = validateFieldOptions({ type: "conditional", branches: Object.keys(latest.options) }, colKeys);
			if (!optCheck.ok) return { ok: false, detailError: optionError(m, optCheck.reason) };
			return {
				ok: true,
				targetKey,
				removedBranches: [],
				field: { ...meta, type: "conditional", options: structuredClone(latest.options) },
			};
		}
		const branchNames = splitTokens(draft.branchesText);
		const optCheck = validateFieldOptions({ type: "conditional", branches: branchNames }, colKeys);
		if (!optCheck.ok) return { ok: false, detailError: optionError(m, optCheck.reason) };
		const latestBranches = latest?.type === "conditional" ? latest.options : {};
		const seen: string[] = [];
		for (const name of branchNames) {
			const subs = Object.keys(latestBranches[name]?.fields ?? {});
			const bCheck = validateBranchName(name, seen, targetKey, subs);
			if (!bCheck.ok) return { ok: false, detailError: optionError(m, bCheck.reason) };
			seen.push(bCheck.name);
		}
		const initialNames =
			state.kind === "edit" && state.initial.type === "conditional" ? Object.keys(state.initial.options) : [];
		const userRemoved = new Set(initialNames.filter((name) => !seen.includes(name)));
		const latestNames = Object.keys(latestBranches);
		const userAdded = seen.filter((name) => !initialNames.includes(name) && !latestNames.includes(name));
		const finalNames =
			latest?.type === "conditional" ? [...latestNames.filter((name) => !userRemoved.has(name)), ...userAdded] : seen;
		const finalCheck = validateFieldOptions({ type: "conditional", branches: finalNames }, colKeys);
		if (!finalCheck.ok) return { ok: false, detailError: optionError(m, finalCheck.reason) };
		const removedBranches = latestNames.filter((name) => !finalNames.includes(name));
		return {
			ok: true,
			targetKey,
			removedBranches,
			field: { ...meta, type: "conditional", options: syncConditionalBranches(latestBranches, finalNames) },
		};
	}
	return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: draft.type } };
}
