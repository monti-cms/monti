import { Banner, ConfirmDialog, Field, Input, Switch, Textarea } from "@monti-cms/ui";
import { type ReactNode, useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { CollectionDraft, FieldDraft } from "../../model/schema-draft.ts";
import { suggestSchemaKey } from "../../model/schema-keys.ts";
import type { SchemaEditor } from "./use-schema-editor.ts";

// 컬렉션 폼과 필드 폼이 함께 쓰는 칸 · 확인 창.

interface EditorProps<D extends CollectionDraft | FieldDraft> {
	editor: SchemaEditor<D>;
}

/** 폼의 틀. 폼 밖(화면 머리 · 패널 바닥)에 서는 저장 버튼을 `id`로 잇는다. */
export function EditorForm<D extends CollectionDraft | FieldDraft>({
	editor,
	id,
	children,
}: EditorProps<D> & { id: string; children: ReactNode }) {
	return (
		<form ref={editor.formRef} id={id} className="flex flex-col gap-4" onSubmit={editor.submit} noValidate>
			{editor.message ? <Banner tone="error">{editor.message}</Banner> : null}
			{children}
		</form>
	);
}

/** 이름 · (새로 만들 때만) 키 · 설명 칸. 키는 직접 고치기 전까지 이름을 따라 제안한다. */
export function IdentityFields<D extends CollectionDraft | FieldDraft>({
	editor: { draft, errors, pending, change },
	withKey = false,
}: EditorProps<D> & { withKey?: boolean }) {
	const m = useMessages().settings.collections;
	const patch = change as (patch: Partial<CollectionDraft | FieldDraft>) => void;
	const [isKeyTyped, setKeyTyped] = useState(false);
	const rename = (label: string) => patch(withKey && !isKeyTyped ? { label, key: suggestSchemaKey(label) } : { label });
	return (
		<>
			<Field label={m.label}>
				<Input value={draft.label} disabled={pending} onChange={(event) => rename(event.target.value)} />
			</Field>
			{withKey ? (
				<Field label={m.key} error={errors.key && m.problems.key[errors.key]}>
					<Input
						value={draft.key}
						disabled={pending}
						spellCheck={false}
						autoComplete="off"
						placeholder={m.keyPlaceholder}
						onChange={(event) => {
							setKeyTyped(true);
							patch({ key: event.target.value });
						}}
					/>
				</Field>
			) : null}
			<Field label={m.description}>
				<Textarea
					rows={2}
					value={draft.description}
					disabled={pending}
					onChange={(event) => patch({ description: event.target.value })}
				/>
			</Field>
		</>
	);
}

/** 본문 사용 스위치. */
export function BodySwitch({ editor: { draft, pending, change } }: EditorProps<CollectionDraft>) {
	const m = useMessages().settings.collections;
	return (
		<Switch
			layout="row"
			label={m.body}
			checked={draft.body}
			disabled={pending}
			onCheckedChange={(body) => change({ body })}
		/>
	);
}

/** 저장하면 본문이나 분기의 값이 지워질 때 묻는 창. */
export function SaveConfirm<D extends CollectionDraft | FieldDraft>({ editor: { asking, answer } }: EditorProps<D>) {
	const m = useMessages();
	const { body, branches } = m.settings.collections.confirm;
	const isBranches = asking?.kind === "confirmBranches";
	const lost = isBranches ? asking.branches : [];
	return (
		<ConfirmDialog
			open={asking !== null}
			onOpenChange={(open) => {
				if (!open) answer(false);
			}}
			title={isBranches ? branches.title(lost.map(({ name }) => name)) : body.title}
			description={isBranches ? branches.note(lost.reduce((sum, { fields }) => sum + fields.length, 0)) : body.note}
			confirmLabel={isBranches ? m.settings.collections.remove : body.action}
			cancelLabel={m.cancel}
			danger
			onConfirm={() => answer(true)}
		/>
	);
}
