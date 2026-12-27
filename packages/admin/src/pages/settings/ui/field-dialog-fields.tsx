import { Field, Input, Select, Switch } from "@monti-cms/ui";
import type { Schema } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { FieldFormDraft } from "./field-dialog-validation.ts";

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
