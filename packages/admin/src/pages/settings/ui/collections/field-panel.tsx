import {
	DetailItem,
	DetailList,
	Field,
	FloatingPanel,
	Input,
	SectionStack,
	Select,
	StackSection,
	Switch,
} from "@monti-cms/ui";
import { type ReactNode, useId } from "react";
import type { Field as SchemaField } from "../../../../data/types.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { fieldAttributes } from "../../model/field-attributes.ts";
import { emptyFieldDraft, type FieldDraft, hasMany, withType } from "../../model/schema-draft.ts";
import {
	type Collections,
	type FieldGroup,
	type FieldPlace,
	type FieldType,
	fieldAt,
	splitPlace,
} from "../../model/schema-edit.ts";
import { planFieldCreate } from "../../model/schema-save.ts";
import { CreateActions } from "../form-actions.tsx";
import type { FormEditor, SettingsWork } from "../use-settings-work.ts";
import { EditorForm, IdentityFields } from "./editor-parts.tsx";
import { OptionEditor } from "./option-editor.tsx";
import { useCreateForm } from "./use-create-form.ts";

// 오른쪽 패널: 있는 필드 고치기 · 새 필드 만들기 · 운영 서버의 읽기 전용 보기.

const nameOf = (collections: Collections, key: string) => collections[key]?.label || key;

/** 만든 뒤에는 바꿀 수 없는 것: 키 · 종류 · 대상 · 여러 개. */
function FixedDetails({
	fieldKey,
	field,
	collections,
}: {
	fieldKey: string;
	field: SchemaField;
	collections: Collections;
}) {
	const m = useMessages().settings.collections;
	return (
		<DetailList>
			<DetailItem label={m.key} mono>
				{fieldKey}
			</DetailItem>
			<DetailItem label={m[fieldAttributes.type.labelKey]}>{m.types[field.type]}</DetailItem>
			{field.type === "relation" ? (
				<DetailItem label={m[fieldAttributes.to.labelKey]}>{nameOf(collections, field.to)}</DetailItem>
			) : null}
			{hasMany(field.type) ? (
				<DetailItem label={m[fieldAttributes.many.labelKey]}>{"many" in field && field.many ? m.yes : m.no}</DetailItem>
			) : null}
		</DetailList>
	);
}

function RequiredSwitch({ editor: { draft, pending, change } }: { editor: FormEditor<FieldDraft> }) {
	const m = useMessages().settings.collections;
	return (
		<Switch
			layout="row"
			label={m[fieldAttributes.required.labelKey]}
			checked={draft.required}
			disabled={pending}
			onCheckedChange={(required) => change({ required })}
		/>
	);
}

/** 선택지나 분기의 목록. 그런 종류가 아니면 아무것도 그리지 않는다. */
function OptionFields({ editor, isNew }: { editor: FormEditor<FieldDraft>; isNew: boolean }) {
	const { type } = editor.draft;
	if (type !== "select" && type !== "conditional") return null;
	return <OptionEditor key={type} kind={type === "select" ? "option" : "branch"} keepsLast={!isNew} editor={editor} />;
}

/** 텍스트 필드의 최대 글자 칸. */
function MaxField({ editor: { draft, errors, pending, change } }: { editor: FormEditor<FieldDraft> }) {
	const m = useMessages().settings.collections;
	if (draft.type !== "text") return null;
	return (
		<Field label={m[fieldAttributes.max.labelKey]} error={errors.max && m.problems.max}>
			<Input
				inputMode="numeric"
				value={draft.max}
				disabled={pending}
				onChange={(event) => change({ max: event.target.value })}
			/>
		</Field>
	);
}

interface FieldPanelProps {
	place: FieldPlace;
	/** 머리 줄의 `…` 메뉴. */
	menu?: ReactNode;
	onClose: () => void;
}

/** 있는 필드를 고치는 패널. 고친 것은 바로 통합 초안에 담겨 패널에는 저장 줄이 없다. */
export function FieldEditPanel({ work, place, menu, onClose }: FieldPanelProps & { work: SettingsWork }) {
	const { key } = splitPlace(place);
	const editor = work.fieldEditor(place);
	const field = fieldAt(work.collections, place);
	if (editor === undefined || field === undefined) return null;
	return (
		<FloatingPanel title={field.label || key} takesFocus headerActions={menu} onClose={onClose}>
			<SectionStack>
				<StackSection>
					<FixedDetails fieldKey={key} field={field} collections={work.collections} />
				</StackSection>
				<StackSection>
					<EditorForm editor={editor} onSubmit={work.save}>
						<IdentityFields editor={editor} />
						<OptionFields editor={editor} isNew={false} />
						<RequiredSwitch editor={editor} />
						<MaxField editor={editor} />
					</EditorForm>
				</StackSection>
			</SectionStack>
		</FloatingPanel>
	);
}

/** 새 필드 패널. `group.branch`가 있으면 그 분기의 하위 필드를 만든다. */
export function FieldCreatePanel({
	work,
	group,
	onClose,
	onCreated,
}: {
	work: SettingsWork;
	group: FieldGroup;
	onClose: () => void;
	onCreated: (path: string) => void;
}) {
	const m = useMessages().settings.collections;
	const formId = useId();
	const { collections } = work;
	const { editor, dirty, submit } = useCreateForm(work, emptyFieldDraft(Object.keys(collections)[0] ?? ""), {
		kind: "field",
		plan: (schema, draft) => planFieldCreate(schema, group, draft),
		onCreated: ({ path }) => onCreated(path),
	});
	const { draft, errors, pending, change } = editor;
	const types = (Object.keys(m.types) as FieldType[]).filter(
		// 분기 안에는 조건부 필드를 다시 둘 수 없다.
		(type) => group.branch === undefined || type !== "conditional",
	);
	const branchName = group.branch?.split(".")[1];
	return (
		<FloatingPanel
			takesFocus
			title={branchName === undefined ? m.newField : m.newFieldIn(branchName)}
			onClose={onClose}
			footer={
				<CreateActions
					form={formId}
					submit={branchName === undefined ? m.addField : m.addSubfield}
					dirty={dirty}
					pending={pending}
					onCancel={onClose}
				/>
			}
		>
			<EditorForm editor={editor} id={formId} hasTargetField onSubmit={submit}>
				<Field label={m[fieldAttributes.type.labelKey]}>
					<Select
						value={draft.type}
						disabled={pending}
						options={types.map((type) => ({ value: type, label: m.types[type] }))}
						onValueChange={(type) => change(withType(draft, type as FieldType))}
					/>
				</Field>
				<IdentityFields editor={editor} withKey />
				{draft.type === "relation" ? (
					<Field label={m[fieldAttributes.to.labelKey]} error={errors.to && m.problems.target}>
						<Select
							value={draft.to}
							disabled={pending}
							options={Object.keys(collections).map((key) => ({ value: key, label: nameOf(collections, key) }))}
							onValueChange={(to) => change({ to })}
						/>
					</Field>
				) : null}
				<OptionFields editor={editor} isNew />
				<RequiredSwitch editor={editor} />
				<MaxField editor={editor} />
				{hasMany(draft.type) ? (
					<Switch
						layout="row"
						label={m[fieldAttributes.many.labelKey]}
						checked={draft.many}
						disabled={pending}
						onCheckedChange={(many) => change({ many })}
					/>
				) : null}
			</EditorForm>
		</FloatingPanel>
	);
}

/** 고칠 수 없을 때의 패널. 값을 읽을 수만 있다. */
export function FieldReadPanel({
	collections,
	place,
	onClose,
}: Omit<FieldPanelProps, "menu"> & { collections: Collections }) {
	const m = useMessages().settings.collections;
	const { key } = splitPlace(place);
	const field = fieldAt(collections, place);
	if (field === undefined) return null;
	return (
		<FloatingPanel takesFocus title={field.label || key} onClose={onClose}>
			<SectionStack>
				<StackSection>
					<FixedDetails fieldKey={key} field={field} collections={collections} />
				</StackSection>
				<StackSection>
					{field.description ? <p className="m-0 text-type-control">{field.description}</p> : null}
					<DetailList>
						<DetailItem label={m[fieldAttributes.required.labelKey]}>{field.required ? m.yes : m.no}</DetailItem>
						{field.type === "text" && field.max !== undefined ? (
							<DetailItem label={m[fieldAttributes.max.labelKey]}>{m.maxChars(field.max)}</DetailItem>
						) : null}
						{field.type === "select" ? (
							<DetailItem label={m[fieldAttributes.options.labelKey].list}>{field.options.join(", ")}</DetailItem>
						) : null}
						{field.type === "conditional" ? (
							<DetailItem label={m[fieldAttributes.options.branchLabelKey].list}>
								{Object.keys(field.options).join(", ")}
							</DetailItem>
						) : null}
					</DetailList>
				</StackSection>
			</SectionStack>
		</FloatingPanel>
	);
}
