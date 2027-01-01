import { Badge, Branch, Field, Input, Select, Switch } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Entry, Field as FieldSchema, Schema } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { titleOf } from "../../entry/model/entry.ts";
import {
	type ConditionalFieldValue,
	changeConditionalOption,
	sourceBranchValues,
	sourcePlaceholders,
} from "../model/field-value.ts";
import { ChoiceField, NONE_VALUE } from "./choice-field.tsx";
import { DateField } from "./date-field.tsx";
import { MediaField, MediaFieldPreview } from "./media-field.tsx";

/** 모든 칸이 함께 쓰는 값. 조건부 필드는 안쪽 칸에도 그대로 넘긴다. */
interface SharedFieldProps {
	schema?: Schema;
	missingKeys?: readonly string[];
	disabled?: boolean;
	/** 관계 필드가 고를 글들. 없으면 고를 것 없이 선다. */
	relationsByCollection?: Record<string, readonly Entry[]>;
	creatableCollections?: ReadonlySet<string>;
	creatingRelation?: boolean;
	onCreateRelation?: (collection: string, name: string) => Promise<string | null>;
	/** 폼 미리보기: 미디어 칸을 파일을 읽지도 고르지도 않는 빈 칸으로 세운다. */
	preview?: boolean;
}

export interface SchemaFieldsProps extends SharedFieldProps {
	fields: Record<string, FieldSchema>;
	values: Record<string, unknown>;
	/** `body: true` 글에서 제목 필드는 캔버스에 표시하므로 패널에서 건너뛴다. */
	omitKey?: string;
	prefixPath?: string;
	onChange: (key: string, value: unknown) => void;
	/** 번역 글에서 칸 이름 옆에 설 원문 상태 단추. 조건부 필드의 안쪽 값은 바깥 칸의 원문에 함께 나온다. */
	renderSource?: (key: string, label: string) => ReactNode;
	/** 번역 글의 원문 값. 빈 `text` 칸에 자리 표시로 보인다. */
	sourceValues?: Record<string, unknown>;
}

/** 컬렉션 스키마 정의에 따라 모든 필드 타입을 렌더링한다. */
export function SchemaFields({
	fields,
	values,
	omitKey,
	prefixPath = "",
	onChange,
	renderSource,
	sourceValues,
	...shared
}: SchemaFieldsProps) {
	const placeholders = sourcePlaceholders(fields, sourceValues);
	return (
		<div className="flex flex-col gap-4">
			{Object.entries(fields).map(([key, field]) => {
				if (key === omitKey) return null;
				const path = prefixPath === "" ? key : `${prefixPath}.${key}`;
				const label = field.label ?? key;
				return (
					// 바로 가기가 이 이름으로 칸을 찾아 초점을 준다.
					<div key={key} data-field-key={path} className="flex flex-col gap-2">
						<SchemaField
							{...shared}
							field={field}
							path={path}
							label={label}
							value={values[key]}
							source={renderSource?.(key, label)}
							placeholder={placeholders[key]}
							sourceValue={sourceValues?.[key]}
							onChange={(next) => onChange(key, next)}
						/>
					</div>
				);
			})}
		</div>
	);
}

interface SchemaFieldProps extends SharedFieldProps {
	field: FieldSchema;
	path: string;
	label: string;
	value: unknown;
	source: ReactNode;
	placeholder?: string;
	/** 원문의 값. 조건부 필드가 안쪽 칸의 자리 표시를 여기서 찾는다. */
	sourceValue: unknown;
	onChange: (next: unknown) => void;
}

/** 스키마 필드 하나. `필수`와 원문 상태 단추(`source`)는 모든 종류에서 칸 이름 바로 옆에 선다. */
function SchemaField({
	field,
	path,
	label,
	value,
	source: sourceNote,
	placeholder,
	sourceValue,
	onChange,
	...shared
}: SchemaFieldProps) {
	const m = useMessages();
	const { disabled = false, missingKeys = [], relationsByCollection, creatableCollections, onCreateRelation } = shared;
	const error = missingKeys.includes(path) ? label : undefined;
	const help = field.description;
	const source = field.required ? (
		<span className="flex items-center gap-1">
			<Badge>{m.editor.panel.required}</Badge>
			{sourceNote}
		</span>
	) : (
		sourceNote
	);
	const frame = { label, error, help, source };
	const choice = { ...frame, value, disabled, noneLabel: m.editor.panel.none, onChange };

	switch (field.type) {
		case "boolean":
			return (
				<Field error={error} help={help}>
					<Switch
						layout="row"
						label={label}
						source={source}
						checked={Boolean(value)}
						disabled={disabled}
						aria-invalid={Boolean(error) || undefined}
						onCheckedChange={onChange}
					/>
				</Field>
			);
		case "text": {
			const text = typeof value === "string" ? value : "";
			return (
				<Field
					{...frame}
					trail={field.max === undefined ? undefined : `${text.length} / ${field.max}`}
					trailTone={field.max !== undefined && text.length > field.max ? "danger" : undefined}
				>
					<Input
						size="md"
						value={text}
						placeholder={placeholder}
						disabled={disabled}
						aria-label={label}
						onChange={(event) => onChange(event.target.value)}
					/>
				</Field>
			);
		}
		case "number":
			return (
				<Field {...frame}>
					<Input
						size="md"
						type="number"
						value={typeof value === "number" ? String(value) : ""}
						disabled={disabled}
						aria-label={label}
						onChange={(event) => {
							const raw = event.target.value;
							onChange(raw === "" ? undefined : Number(raw));
						}}
					/>
				</Field>
			);
		case "date":
			return <DateField {...frame} value={value} disabled={disabled} onChange={onChange} />;
		case "select":
			return (
				<ChoiceField
					{...choice}
					many={field.many}
					choices={field.options.map((option) => ({ value: option, label: option }))}
				/>
			);
		case "relation":
			return (
				<ChoiceField
					{...choice}
					many={field.many}
					choices={(relationsByCollection?.[field.to] ?? []).map((entry) => ({
						value: entry.id,
						label: titleOf(entry, shared.schema).trim() || entry.slug || m.list.untitled,
					}))}
					creating={shared.creatingRelation}
					onCreateOption={
						onCreateRelation && creatableCollections?.has(field.to)
							? (name) => onCreateRelation(field.to, name)
							: undefined
					}
				/>
			);
		case "media":
			if (shared.preview) return <MediaFieldPreview {...frame} />;
			return <MediaField {...frame} value={value} many={field.many} disabled={disabled} onChange={onChange} />;
		case "conditional":
			return (
				<ConditionalField
					{...shared}
					options={field.options}
					path={path}
					frame={frame}
					chosen={value as ConditionalFieldValue | undefined}
					sourceValue={sourceValue}
					onChange={onChange}
				/>
			);
	}
}

interface ConditionalFieldProps extends SharedFieldProps {
	options: Extract<FieldSchema, { type: "conditional" }>["options"];
	path: string;
	frame: { label: string; error?: string; help?: string; source?: ReactNode };
	chosen: ConditionalFieldValue | undefined;
	sourceValue: unknown;
	onChange: (next: unknown) => void;
}

/** 조건부 필드: 고른 선택지에 딸린 칸들이 그 아래에 이어진다. */
function ConditionalField({ options, path, frame, chosen, sourceValue, onChange, ...shared }: ConditionalFieldProps) {
	const m = useMessages();
	const branch = chosen ? options[chosen.option] : undefined;
	return (
		<div className="flex flex-col gap-3">
			<Field {...frame}>
				<Select
					size="md"
					aria-label={frame.label}
					disabled={shared.disabled}
					invalid={Boolean(frame.error)}
					value={chosen?.option ?? NONE_VALUE}
					options={[
						{ value: NONE_VALUE, label: m.editor.panel.none },
						...Object.keys(options).map((option) => ({ value: option, label: option })),
					]}
					onValueChange={(next) => onChange(changeConditionalOption(next === NONE_VALUE ? null : next))}
				/>
			</Field>
			{chosen && branch ? (
				<Branch>
					<SchemaFields
						{...shared}
						fields={branch.fields}
						values={chosen.fields ?? {}}
						prefixPath={path}
						sourceValues={sourceBranchValues(sourceValue, chosen.option)}
						onChange={(key, next) =>
							onChange({ option: chosen.option, fields: { ...(chosen.fields ?? {}), [key]: next } })
						}
					/>
				</Branch>
			) : null}
		</div>
	);
}
