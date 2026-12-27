import { Field, Input, Select, Switch } from "@monti-cms/ui";
import type { Field as FieldSpec, Schema } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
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

export type FieldValidationOutcome =
	| { ok: true; field: FieldSpec; targetKey: string; removedBranches: string[] }
	| { ok: false; keyError?: string; detailError?: string };

/** 필드 대화창 초안을 코어 규칙과 관리자 정책으로 검사해 저장할 `FieldSpec`을 만든다. */
export function buildValidatedField(
	state: NonNullable<FieldDialogState>,
	draft: FieldFormDraft,
	m: Messages,
): FieldValidationOutcome {
	const base = state.baseCollections;
	const collection = base[state.collectionKey];
	if (!collection) return { ok: false };

	let targetKey = draft.key.trim();
	if (state.kind === "create") {
		const checked = validateFieldKey(draft.key, Object.keys(collection.fields));
		if (!checked.ok) return { ok: false, keyError: fieldKeyError(m, checked.reason) };
		targetKey = checked.key;
	} else if (state.kind === "createSub") {
		const parent = collection.fields[state.fieldKey];
		const existingSubs = parent?.type === "conditional" ? Object.keys(parent.options[draft.branch]?.fields ?? {}) : [];
		const checked = validateFieldKey(draft.key, existingSubs, `${state.fieldKey}__${draft.branch}__`);
		if (!checked.ok) return { ok: false, keyError: fieldKeyError(m, checked.reason) };
		targetKey = checked.key;
	}

	const meta = {
		label: optionalText(draft.label),
		description: optionalText(draft.description),
		required: draft.required || undefined,
	};
	const colKeys = Object.keys(base);

	if (draft.type === "text") {
		const max = draft.maxText.trim().length > 0 ? Number(draft.maxText.trim()) : undefined;
		const checked = validateFieldOptions({ type: "text", max }, colKeys);
		if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
		return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: "text", max } };
	}
	if (draft.type === "select") {
		const opts = splitTokens(draft.optionsText);
		const checked = validateFieldOptions({ type: "select", options: opts }, colKeys);
		if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
		return {
			ok: true,
			targetKey,
			removedBranches: [],
			field: { ...meta, type: "select", options: opts, many: draft.many || undefined },
		};
	}
	if (draft.type === "media") {
		return {
			ok: true,
			targetKey,
			removedBranches: [],
			field: { ...meta, type: "media", many: draft.many || undefined },
		};
	}
	if (draft.type === "relation") {
		const checked = validateFieldOptions({ type: "relation", to: draft.relationTo }, colKeys);
		if (!checked.ok) return { ok: false, detailError: optionError(m, checked.reason) };
		return {
			ok: true,
			targetKey,
			removedBranches: [],
			field: { ...meta, type: "relation", to: draft.relationTo, many: draft.many || undefined },
		};
	}
	if (draft.type === "conditional") {
		const branchNames = splitTokens(draft.branchesText);
		const optCheck = validateFieldOptions({ type: "conditional", branches: branchNames }, colKeys);
		if (!optCheck.ok) return { ok: false, detailError: optionError(m, optCheck.reason) };
		const existingMap = state.kind === "edit" && state.initial.type === "conditional" ? state.initial.options : {};
		const seen: string[] = [];
		for (const name of branchNames) {
			const subs = Object.keys(existingMap[name]?.fields ?? {});
			const bCheck = validateBranchName(name, seen, targetKey, subs);
			if (!bCheck.ok) return { ok: false, detailError: optionError(m, bCheck.reason) };
			seen.push(bCheck.name);
		}
		const removedBranches = Object.keys(existingMap).filter((name) => !seen.includes(name));
		const currentField = collection.fields[targetKey];
		const latestBranches = currentField?.type === "conditional" ? currentField.options : existingMap;
		return {
			ok: true,
			targetKey,
			removedBranches,
			field: { ...meta, type: "conditional", options: syncConditionalBranches(latestBranches, seen) },
		};
	}
	return { ok: true, targetKey, removedBranches: [], field: { ...meta, type: draft.type } };
}

/** 필드 종류별 세부 옵션 입력 구역(`text.max` · `select.options` · `relation.to` · `many` · `conditional` 분기). */
export function FieldTypeSpecificInputs({
	draft,
	baseCollections,
	isEdit,
	pending,
	detailError,
	onChange,
	onClearDetailError,
}: {
	draft: FieldFormDraft;
	baseCollections: Schema["collections"];
	isEdit: boolean;
	pending: boolean;
	detailError: string | null;
	onChange: (patch: Partial<FieldFormDraft>) => void;
	onClearDetailError: () => void;
}) {
	const m = useMessages();
	const d = m.settings.collections.fieldDialog;
	const collectionOptions = Object.entries(baseCollections).map(([colKey, col]) => ({
		value: colKey,
		label: col.label ? `${col.label} (${colKey})` : colKey,
	}));

	return (
		<>
			{draft.type === "text" ? (
				<Field label={d.maxLabel} error={detailError ?? undefined}>
					<Input
						value={draft.maxText}
						placeholder={d.maxPlaceholder}
						disabled={pending}
						onChange={(event) => {
							onChange({ maxText: event.target.value });
							onClearDetailError();
						}}
					/>
				</Field>
			) : null}

			{draft.type === "select" ? (
				<Field label={d.optionsLabel} error={detailError ?? undefined}>
					<Input
						value={draft.optionsText}
						placeholder={d.optionsPlaceholder}
						disabled={pending}
						onChange={(event) => {
							onChange({ optionsText: event.target.value });
							onClearDetailError();
						}}
					/>
				</Field>
			) : null}

			{draft.type === "relation" ? (
				<Field label={d.relationToLabel} error={detailError ?? undefined}>
					<Select
						aria-label={d.relationToLabel}
						value={draft.relationTo || null}
						options={collectionOptions}
						disabled={isEdit || pending}
						onValueChange={(value) => {
							if (value) onChange({ relationTo: value });
							onClearDetailError();
						}}
					/>
				</Field>
			) : null}

			{draft.type === "select" || draft.type === "media" || draft.type === "relation" ? (
				<div className="flex items-center justify-between gap-3">
					<span className="font-semibold text-ink text-type-label">{d.manyLabel}</span>
					<Switch
						aria-label={d.manyLabel}
						checked={draft.many}
						disabled={isEdit || pending}
						onCheckedChange={(checked) => onChange({ many: checked })}
					/>
				</div>
			) : null}

			{draft.type === "conditional" ? (
				<Field label={d.branchesLabel} error={detailError ?? undefined}>
					<Input
						value={draft.branchesText}
						placeholder={d.branchesPlaceholder}
						disabled={pending}
						onChange={(event) => {
							onChange({ branchesText: event.target.value });
							onClearDetailError();
						}}
					/>
				</Field>
			) : null}
		</>
	);
}
