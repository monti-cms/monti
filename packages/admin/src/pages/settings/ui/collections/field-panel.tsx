import {
	Button,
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
import { emptyFieldDraft, type FieldDraft, fieldDraftOf, hasMany, withType } from "../../model/schema-draft.ts";
import {
	type Collections,
	type FieldGroup,
	type FieldPlace,
	type FieldType,
	fieldAt,
	pathIn,
	splitPlace,
} from "../../model/schema-edit.ts";
import { planFieldCreate, planFieldEdit } from "../../model/schema-save.ts";
import { SaveActions } from "../form-actions.tsx";
import { EditorForm, IdentityFields, SaveConfirm } from "./editor-parts.tsx";
import { OptionEditor } from "./option-editor.tsx";
import { type CollectionsEditing, type SchemaEditor, useSchemaEditor } from "./use-schema-editor.ts";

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
			<DetailItem label={m.type}>{m.types[field.type]}</DetailItem>
			{field.type === "relation" ? <DetailItem label={m.target}>{nameOf(collections, field.to)}</DetailItem> : null}
			{hasMany(field.type) ? (
				<DetailItem label={m.many}>{"many" in field && field.many ? m.yes : m.no}</DetailItem>
			) : null}
		</DetailList>
	);
}

function RequiredSwitch({ editor: { draft, pending, change } }: { editor: SchemaEditor<FieldDraft> }) {
	const m = useMessages().settings.collections;
	return (
		<Switch
			layout="row"
			label={m.required}
			checked={draft.required}
			disabled={pending}
			onCheckedChange={(required) => change({ required })}
		/>
	);
}

/** 종류에 딸린 칸: 최대 글자 · 선택지 · 분기. */
function TypeFields({ editor, isNew }: { editor: SchemaEditor<FieldDraft>; isNew: boolean }) {
	const m = useMessages().settings.collections;
	const { draft, errors, pending, change } = editor;
	if (draft.type === "text") {
		return (
			<Field label={m.max} error={errors.max && m.problems.max}>
				<Input
					inputMode="numeric"
					value={draft.max}
					disabled={pending}
					onChange={(event) => change({ max: event.target.value })}
				/>
			</Field>
		);
	}
	if (draft.type !== "select" && draft.type !== "conditional") return null;
	return (
		<OptionEditor
			key={draft.type}
			kind={draft.type === "select" ? "option" : "branch"}
			keepsLast={!isNew}
			editor={editor}
		/>
	);
}

interface FieldPanelProps {
	place: FieldPlace;
	/** 머리 줄의 `…` 메뉴. */
	menu?: ReactNode;
	onClose: () => void;
}

/** 있는 필드를 고치는 패널. */
export function FieldEditPanel({ editing, place, menu, onClose }: FieldPanelProps & { editing: CollectionsEditing }) {
	const formId = useId();
	const { key } = splitPlace(place);
	const editor = useSchemaEditor<FieldDraft>(editing, {
		read: (collections) => {
			const field = fieldAt(collections, place);
			return field && fieldDraftOf(key, field);
		},
		plan: ({ base, expected, written }, confirmed) =>
			planFieldEdit(expected, place, {
				base: fieldAt(base, place) as SchemaField,
				written,
				confirmed: confirmed?.kind === "confirmBranches" ? confirmed.branches : [],
			}),
	});
	const field = fieldAt(editing.collections, place);
	return (
		<FloatingPanel
			title={field?.label || key}
			takesFocus
			headerActions={menu}
			onClose={onClose}
			footer={
				<div className="flex items-center justify-end gap-2 ps-2">
					<SaveActions form={formId} size="sm" dirty={editor.dirty} pending={editor.pending} onRevert={editor.revert} />
				</div>
			}
		>
			<SectionStack>
				<StackSection>
					<EditorForm editor={editor} id={formId}>
						<IdentityFields editor={editor} />
						<RequiredSwitch editor={editor} />
						<TypeFields editor={editor} isNew={false} />
					</EditorForm>
				</StackSection>
				{field ? (
					<StackSection>
						<FixedDetails fieldKey={key} field={field} collections={editing.collections} />
					</StackSection>
				) : null}
			</SectionStack>
			<SaveConfirm editor={editor} />
		</FloatingPanel>
	);
}

/** 새 필드 패널. `group.branch`가 있으면 그 분기의 하위 필드를 만든다. */
export function FieldCreatePanel({
	editing,
	group,
	onClose,
	onCreated,
}: {
	editing: CollectionsEditing;
	group: FieldGroup;
	onClose: () => void;
	onCreated: (path: string) => void;
}) {
	const m = useMessages().settings.collections;
	const formId = useId();
	const editor = useSchemaEditor<FieldDraft>(editing, {
		read: (collections) => emptyFieldDraft(Object.keys(collections)[0] ?? ""),
		plan: ({ expected, written }) => planFieldCreate(expected, group, written),
		onSaved: (_updated, written) => onCreated(pathIn(group.branch, written.key.trim())),
	});
	const { draft, errors, dirty, pending, change } = editor;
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
				<div className="flex justify-end">
					<Button type="submit" form={formId} variant="primary" size="sm" disabled={!dirty || pending}>
						{branchName === undefined ? m.addField : m.addSubfield}
					</Button>
				</div>
			}
		>
			<EditorForm editor={editor} id={formId}>
				<Field label={m.type}>
					<Select
						value={draft.type}
						disabled={pending}
						options={types.map((type) => ({ value: type, label: m.types[type] }))}
						onValueChange={(type) => change(withType(draft, type as FieldType))}
					/>
				</Field>
				<IdentityFields editor={editor} withKey />
				<RequiredSwitch editor={editor} />
				{draft.type === "relation" ? (
					<Field label={m.target} error={errors.to && m.problems.target}>
						<Select
							value={draft.to}
							disabled={pending}
							options={Object.keys(editing.collections).map((key) => ({
								value: key,
								label: nameOf(editing.collections, key),
							}))}
							onValueChange={(to) => change({ to })}
						/>
					</Field>
				) : null}
				<TypeFields editor={editor} isNew />
				{hasMany(draft.type) ? (
					<Switch
						layout="row"
						label={m.many}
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
					{field.description ? <p className="m-0 text-type-control">{field.description}</p> : null}
					<DetailList>
						<DetailItem label={m.required}>{field.required ? m.yes : m.no}</DetailItem>
						{field.type === "text" && field.max !== undefined ? (
							<DetailItem label={m.max}>{m.maxChars(field.max)}</DetailItem>
						) : null}
						{field.type === "select" ? <DetailItem label={m.option.list}>{field.options.join(", ")}</DetailItem> : null}
						{field.type === "conditional" ? (
							<DetailItem label={m.branch.list}>{Object.keys(field.options).join(", ")}</DetailItem>
						) : null}
					</DetailList>
				</StackSection>
				<StackSection>
					<FixedDetails fieldKey={key} field={field} collections={collections} />
				</StackSection>
			</SectionStack>
		</FloatingPanel>
	);
}
