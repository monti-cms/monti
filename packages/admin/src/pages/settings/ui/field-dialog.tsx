import { ConfirmDialog, Field, Input, Select, Switch } from "@monti-cms/ui";
import { useEffect, useRef, useState } from "react";
import type { Field as FieldSpec, Schema } from "../../../data/types.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import {
	upsertCollection,
	upsertConditionalSubfield,
	upsertField,
	type ValueField,
} from "../model/schema-edit-model.ts";
import { FieldTypeSpecificInputs } from "./field-dialog-fields.tsx";
import {
	buildValidatedField,
	draftFromState,
	EMPTY_FIELD_DRAFT,
	type FieldDialogState,
	type FieldFormDraft,
} from "./field-dialog-validation.ts";
import { SchemaEditDialog } from "./settings-load-error.tsx";

export type { FieldDialogState };

const ALL_TYPES: readonly FieldSpec["type"][] = [
	"text",
	"number",
	"boolean",
	"date",
	"select",
	"media",
	"relation",
	"conditional",
];
const VALUE_TYPES: readonly ValueField["type"][] = ["text", "number", "boolean", "date", "select", "media", "relation"];

interface FieldDialogProps {
	state: FieldDialogState;
	pending: boolean;
	onClose: () => void;
	onCommit: (nextCollections: Schema["collections"], expectedCollections: Schema["collections"]) => Promise<void>;
}

/** 최상위 필드 및 조건부 하위 필드 추가·수정 대화창. 수정 시 키·종류·`many`·`relation.to`는 고정하고 분기 제거는 확인을 거친다. */
export function FieldDialog({ state, pending, onClose, onCommit }: FieldDialogProps) {
	const m = useMessages();
	const d = m.settings.collections.fieldDialog;
	const openId = state?.openId ?? 0;
	const isEdit = state?.kind === "edit" || state?.kind === "editSub";
	const isSub = state?.kind === "createSub" || state?.kind === "editSub";

	const [draft, setDraft] = useState<FieldFormDraft>(EMPTY_FIELD_DRAFT);
	const [keyError, setKeyError] = useState<string | null>(null);
	const [detailError, setDetailError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [removedBranchesConfirm, setRemovedBranchesConfirm] = useState<string[] | null>(null);
	const stateRef = useRef(state);
	stateRef.current = state;

	useEffect(() => {
		const current = stateRef.current;
		if (openId === 0 || current === null) {
			setRemovedBranchesConfirm(null);
			return;
		}
		setDraft(draftFromState(current));
		setKeyError(null);
		setDetailError(null);
		setSubmitError(null);
		setRemovedBranchesConfirm(null);
	}, [openId]);

	const patchDraft = (patch: Partial<FieldFormDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

	const runCommit = async (built: { field: FieldSpec; targetKey: string }) => {
		if (state === null || pending) return;
		const base = state.baseCollections;
		const col = Object.hasOwn(base, state.collectionKey) ? base[state.collectionKey] : undefined;
		if (!col) {
			setSubmitError(m.settings.collections.errors.targetChanged);
			return;
		}
		const nextCol =
			state.kind === "createSub" || state.kind === "editSub"
				? upsertConditionalSubfield(
						col,
						state.fieldKey,
						state.kind === "editSub" ? state.branch : draft.branch,
						built.targetKey,
						built.field as ValueField,
					)
				: upsertField(col, built.targetKey, built.field);
		try {
			await onCommit(upsertCollection(base, state.collectionKey, nextCol), base);
		} catch (error) {
			setSubmitError(errorMessage(m, error));
		}
	};

	const applyValidationErrors = (built: { keyError?: string; detailError?: string; submitError?: string }) => {
		if (built.keyError) setKeyError(built.keyError);
		if (built.detailError) setDetailError(built.detailError);
		if (built.submitError) setSubmitError(built.submitError);
	};

	const handleSubmit = () => {
		if (state === null || pending) return;
		setKeyError(null);
		setDetailError(null);
		setSubmitError(null);
		const built = buildValidatedField(state, draft, m);
		if (!built.ok) {
			applyValidationErrors(built);
			return;
		}
		if (built.removedBranches.length > 0) {
			setRemovedBranchesConfirm(built.removedBranches);
			return;
		}
		void runCommit(built);
	};

	const title =
		state?.kind === "createSub"
			? d.createSubTitle
			: state?.kind === "editSub"
				? d.editSubTitle
				: isEdit
					? d.editTitle
					: d.createTitle;
	const typeOptions = (isSub ? VALUE_TYPES : ALL_TYPES).map((value) => ({
		value,
		label: m.settings.collections.types[value],
	}));
	const latestBranches =
		state?.kind === "createSub"
			? (() => {
					const parent = state.baseCollections[state.collectionKey]?.fields[state.fieldKey];
					return parent?.type === "conditional" ? Object.keys(parent.options) : state.branches;
				})()
			: [];
	const branchOptions = latestBranches.map((name) => ({ value: name, label: name }));

	return (
		<>
			<SchemaEditDialog
				open={state !== null}
				title={title}
				submitLabel={isEdit ? m.settings.collections.submitSave : m.settings.collections.submitAdd}
				pending={pending}
				submitError={submitError}
				onClose={onClose}
				onSubmit={handleSubmit}
			>
				{state?.kind === "createSub" ? (
					<Field label={d.branchLabel}>
						<Select
							aria-label={d.branchLabel}
							value={draft.branch || null}
							options={branchOptions}
							disabled={pending}
							onValueChange={(value) => {
								if (value) patchDraft({ branch: value });
								setKeyError(null);
							}}
						/>
					</Field>
				) : null}

				<Field label={d.typeLabel}>
					<Select
						aria-label={d.typeLabel}
						value={draft.type}
						options={typeOptions}
						disabled={isEdit || pending}
						onValueChange={(value) => {
							if (value) patchDraft({ type: value as FieldSpec["type"] });
							setDetailError(null);
						}}
					/>
				</Field>

				<Field label={d.keyLabel} error={keyError ?? undefined}>
					<Input
						value={draft.key}
						placeholder={d.keyPlaceholder}
						readOnly={isEdit}
						disabled={isEdit || pending}
						onChange={(event) => {
							patchDraft({ key: event.target.value });
							setKeyError(null);
							setSubmitError(null);
						}}
					/>
				</Field>

				<Field label={d.nameLabel}>
					<Input
						value={draft.label}
						placeholder={d.namePlaceholder}
						disabled={pending}
						onChange={(event) => patchDraft({ label: event.target.value })}
					/>
				</Field>

				<Field label={d.descriptionLabel}>
					<Input
						value={draft.description}
						placeholder={d.descriptionPlaceholder}
						disabled={pending}
						onChange={(event) => patchDraft({ description: event.target.value })}
					/>
				</Field>

				<div className="flex items-center justify-between gap-3">
					<span className="font-semibold text-ink text-type-label">{d.requiredLabel}</span>
					<Switch
						aria-label={d.requiredLabel}
						checked={draft.required}
						disabled={pending}
						onCheckedChange={(checked) => patchDraft({ required: checked })}
					/>
				</div>

				<FieldTypeSpecificInputs
					draft={draft}
					baseCollections={state?.baseCollections ?? {}}
					isEdit={isEdit}
					pending={pending}
					detailError={detailError}
					onChange={patchDraft}
					onClearDetailError={() => setDetailError(null)}
				/>
			</SchemaEditDialog>

			<ConfirmDialog
				open={removedBranchesConfirm !== null}
				onOpenChange={(open) => {
					if (!open) setRemovedBranchesConfirm(null);
				}}
				title={d.removeBranchTitle}
				description={removedBranchesConfirm ? d.removeBranchNote(removedBranchesConfirm.join(", ")) : ""}
				confirmLabel={d.removeBranchConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					setRemovedBranchesConfirm(null);
					if (state === null) return;
					const built = buildValidatedField(state, draft, m);
					if (built.ok) void runCommit(built);
					else applyValidationErrors(built);
				}}
			/>
		</>
	);
}
