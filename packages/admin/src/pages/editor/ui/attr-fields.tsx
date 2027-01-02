import { Field, Input, Switch, Textarea } from "@monti-cms/ui";
import { NumberInput } from "../../../entities/field/ui/number-input.tsx";
import { OptionalSelect } from "../../../entities/field/ui/optional-select.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { type AttrErrors, type AttrField, typedValue } from "../model/zod-attrs.ts";
import { useComposedField } from "./engine/use-composed-field.ts";

interface AttrInputProps {
	field: AttrField;
	value: unknown;
	error: string | undefined;
	onChange: (value: unknown) => void;
}

/** 글자를 치는 칸. */
function TypedInput({ field, value, error, onChange }: AttrInputProps) {
	const shown = typeof value === "string" || typeof value === "number" ? String(value) : "";
	const typed = useComposedField(shown, (next) => onChange(typedValue(field, next)));
	return (
		<Field label={field.name} error={error}>
			{field.multiline ? <Textarea rows={4} {...typed} /> : <Input {...typed} />}
		</Field>
	);
}

/** 숫자 칸도 공통 입력을 쓰되 빈 값은 맞춤 속성의 규칙(null 또는 undefined)을 따른다. */
function NumberAttrInput({ field, value, error, onChange }: AttrInputProps) {
	return (
		<Field label={field.name} error={error}>
			<NumberInput
				value={value}
				label={field.name}
				onChange={(next) => onChange(next === undefined ? typedValue(field, "") : next)}
			/>
		</Field>
	);
}

/** 정해진 값에서 고르는 칸. 없어도 되는 속성은 `없음`으로 뺄 수 있다. */
function EnumInput({ field, value, error, onChange }: AttrInputProps) {
	const { none } = useMessages().editor.panel;
	const canSkip = !field.required && field.fallback === undefined;
	const options = (field.options ?? []).map((option) => ({ value: option, label: option }));
	return (
		<Field label={field.name} error={error}>
			<OptionalSelect
				aria-label={field.name}
				invalid={Boolean(error)}
				value={typeof value === "string" ? value : undefined}
				options={options}
				noneLabel={canSkip ? none : undefined}
				placeholder={none}
				onValueChange={onChange}
			/>
		</Field>
	);
}

function AttrInput(props: AttrInputProps) {
	const { field, value, error, onChange } = props;
	if (field.kind === "enum") return <EnumInput {...props} />;
	if (field.kind === "number") return <NumberAttrInput {...props} />;
	if (field.kind !== "boolean") return <TypedInput {...props} />;
	return (
		<Field error={error}>
			<Switch layout="row" label={field.name} checked={value === true} onCheckedChange={onChange} />
		</Field>
	);
}

export interface AttrFieldsProps {
	fields: readonly AttrField[];
	attrs: Readonly<Record<string, unknown>>;
	errors: AttrErrors | null;
	onChange: (name: string, value: unknown) => void;
}

/** 맞춤 블록의 속성 칸들. 칸이 없는 속성의 오류는 맨 아래에 선다. */
export function AttrFields({ fields, attrs, errors, onChange }: AttrFieldsProps) {
	return (
		<>
			{fields.map((field) => (
				<AttrInput
					key={field.name}
					field={field}
					value={attrs[field.name] === undefined ? field.fallback : attrs[field.name]}
					error={errors?.[field.name]}
					onChange={(value) => onChange(field.name, value)}
				/>
			))}
			{errors?.[""] ? (
				<p role="alert" className="m-0 text-danger text-type-caption">
					{errors[""]}
				</p>
			) : null}
		</>
	);
}
