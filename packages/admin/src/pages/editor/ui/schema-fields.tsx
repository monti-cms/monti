import { Field, Input, MultiSelect, Select, Switch } from "@monti-cms/ui";
import { useRef } from "react";
import type { Entry, Field as FieldSchema, MediaItem } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type ConditionalFieldValue, changeConditionalOption } from "../model/editor-model.ts";
import { datetimeLocalToIso, isoToDatetimeLocal, MediaFieldPreview } from "./schema-field-controls.tsx";

export interface SchemaFieldsProps {
	fields: Record<string, FieldSchema>;
	values: Record<string, unknown>;
	/** `body: true` 글에서 제목 필드는 캔버스에 표시하므로 패널에서 건너뛴다. */
	omitKey?: string;
	missingKeys?: readonly string[];
	prefixPath?: string;
	disabled?: boolean;
	relationsByCollection: Record<string, readonly Entry[]>;
	creatableCollections?: ReadonlySet<string>;
	creatingRelation?: boolean;
	onCreateRelation?: (collection: string, name: string) => Promise<string | null>;
	mediaById: ReadonlyMap<string, MediaItem>;
	onChange: (key: string, value: unknown) => void;
}

const NONE_VALUE = "__none__";

function ChoiceField({
	label,
	error,
	many,
	value,
	choices,
	disabled,
	noneLabel,
	creating = false,
	onCreateOption,
	onChange,
}: {
	label: string;
	error?: string;
	many?: boolean;
	value: unknown;
	choices: { value: string; label: string }[];
	disabled: boolean;
	noneLabel: string;
	creating?: boolean;
	onCreateOption?: (name: string) => Promise<string | null>;
	onChange: (next: unknown) => void;
}) {
	const m = useMessages();
	const arr = Array.isArray(value) ? value.map(String) : [];
	const latestArrRef = useRef(arr);
	latestArrRef.current = arr;
	if (many) {
		return (
			<Field label={label} error={error}>
				<MultiSelect
					size="md"
					aria-label={label}
					options={choices}
					value={arr}
					placeholder={noneLabel}
					searchPlaceholder={m.list.searchPlaceholder}
					emptyLabel={m.editor.panel.emptyOptions}
					openLabel={m.editor.panel.openOptions(label)}
					removeLabel={m.editor.panel.removeTag}
					createLabel={m.editor.panel.createOption}
					creating={creating}
					onCreateOption={
						onCreateOption
							? async (name) => {
									const createdId = await onCreateOption(name);
									if (!createdId) return false;
									const current = latestArrRef.current;
									if (!current.includes(createdId)) onChange([...current, createdId]);
									return true;
								}
							: undefined
					}
					disabled={disabled}
					invalid={Boolean(error)}
					onValueChange={(next) => onChange(next.length > 0 ? next : undefined)}
				/>
			</Field>
		);
	}
	return (
		<Field label={label} error={error}>
			<Select
				size="md"
				aria-label={label}
				disabled={disabled}
				invalid={Boolean(error)}
				value={typeof value === "string" ? value : NONE_VALUE}
				options={[{ value: NONE_VALUE, label: noneLabel }, ...choices]}
				onValueChange={(next) => onChange(next === NONE_VALUE ? undefined : next)}
			/>
		</Field>
	);
}

/** 컬렉션 스키마 정의에 따라 모든 필드 타입을 렌더링한다. */
export function SchemaFields({
	fields,
	values,
	omitKey,
	missingKeys = [],
	prefixPath = "",
	disabled = false,
	relationsByCollection,
	creatableCollections,
	creatingRelation = false,
	onCreateRelation,
	mediaById,
	onChange,
}: SchemaFieldsProps) {
	const m = useMessages();
	const missingSet = new Set(missingKeys);

	return (
		<div className="flex flex-col gap-4">
			{Object.entries(fields).map(([key, field]) => {
				if (key === omitKey) return null;
				const path = prefixPath === "" ? key : `${prefixPath}.${key}`;
				const label = field.label ?? key;
				const requiredError = missingSet.has(path) ? label : undefined;
				const value = values[key];

				if (field.type === "boolean") {
					return (
						<div key={key} className="flex items-center justify-between gap-3 py-1">
							<span className="font-semibold text-ink text-type-label">{label}</span>
							<Switch
								checked={Boolean(value)}
								disabled={disabled}
								aria-label={label}
								onCheckedChange={(checked) => onChange(key, checked)}
							/>
						</div>
					);
				}

				if (field.type === "text") {
					return (
						<Field key={key} label={label} error={requiredError}>
							<Input
								size="md"
								value={typeof value === "string" ? value : ""}
								disabled={disabled}
								aria-label={label}
								onChange={(event) => onChange(key, event.target.value)}
							/>
						</Field>
					);
				}

				if (field.type === "number") {
					return (
						<Field key={key} label={label} error={requiredError}>
							<Input
								size="md"
								type="number"
								value={typeof value === "number" ? String(value) : ""}
								disabled={disabled}
								aria-label={label}
								onChange={(event) => {
									const raw = event.target.value;
									onChange(key, raw === "" ? undefined : Number(raw));
								}}
							/>
						</Field>
					);
				}

				if (field.type === "date") {
					return (
						<Field key={key} label={label} error={requiredError}>
							<Input
								size="md"
								type="datetime-local"
								value={isoToDatetimeLocal(value)}
								disabled={disabled}
								aria-label={label}
								onChange={(event) => onChange(key, datetimeLocalToIso(event.target.value))}
							/>
						</Field>
					);
				}

				if (field.type === "select" || field.type === "relation") {
					const choices =
						field.type === "select"
							? field.options.map((opt) => ({ value: opt, label: opt }))
							: (relationsByCollection[field.to] ?? []).map((entry) => ({
									value: entry.id,
									label: titleOf(entry) || m.list.untitled,
								}));
					const canCreate =
						field.type === "relation" && Boolean(onCreateRelation) && Boolean(creatableCollections?.has(field.to));
					return (
						<ChoiceField
							key={key}
							label={label}
							error={requiredError}
							many={field.many}
							value={value}
							choices={choices}
							disabled={disabled}
							noneLabel={m.editor.panel.none}
							creating={creatingRelation}
							onCreateOption={canCreate && onCreateRelation ? (name) => onCreateRelation(field.to, name) : undefined}
							onChange={(next) => onChange(key, next)}
						/>
					);
				}

				if (field.type === "media") {
					return (
						<Field key={key} label={label} error={requiredError}>
							<MediaFieldPreview
								value={value}
								many={field.many}
								mediaById={mediaById}
								disabled={disabled}
								onChange={(next) => onChange(key, next)}
							/>
						</Field>
					);
				}

				if (field.type === "conditional") {
					const chosen = value as ConditionalFieldValue | undefined;
					const branchOptions = Object.keys(field.options).map((optKey) => ({
						value: optKey,
						label: optKey,
					}));
					const activeBranch = chosen ? field.options[chosen.option] : undefined;
					return (
						<div key={key} className="flex flex-col gap-3">
							<Field label={label} error={requiredError}>
								<Select
									size="md"
									aria-label={label}
									disabled={disabled}
									invalid={Boolean(requiredError)}
									value={chosen?.option ?? NONE_VALUE}
									options={[{ value: NONE_VALUE, label: m.editor.panel.none }, ...branchOptions]}
									onValueChange={(next) => onChange(key, changeConditionalOption(next === NONE_VALUE ? null : next))}
								/>
							</Field>
							{chosen && activeBranch ? (
								<div className="border-border border-s-2 ps-3.5">
									<SchemaFields
										fields={activeBranch.fields}
										values={chosen.fields ?? {}}
										missingKeys={missingKeys}
										prefixPath={path}
										disabled={disabled}
										relationsByCollection={relationsByCollection}
										creatableCollections={creatableCollections}
										onCreateRelation={onCreateRelation}
										mediaById={mediaById}
										onChange={(subKey, subValue) =>
											onChange(key, {
												option: chosen.option,
												fields: { ...(chosen.fields ?? {}), [subKey]: subValue },
											})
										}
									/>
								</div>
							) : null}
						</div>
					);
				}

				return null;
			})}
		</div>
	);
}
