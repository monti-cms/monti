import { Banner, Button, ConfirmDialog, Field, Input, Switch, Textarea } from "@monti-cms/ui";
import type { ReactNode } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { CollectionDraft, FieldDraft } from "../../model/schema-draft.ts";
import type { SchemaEditor } from "./use-schema-editor.ts";

// 컬렉션 폼과 필드 폼이 함께 쓰는 칸 · 버튼 · 확인 창.

interface EditorProps<D extends CollectionDraft | FieldDraft> {
	editor: SchemaEditor<D>;
}

/** 폼의 틀. 저장 버튼이 폼 밖(패널 바닥)에 서면 `id`로 잇는다. */
export function EditorForm<D extends CollectionDraft | FieldDraft>({
	editor,
	id,
	children,
}: EditorProps<D> & { id?: string; children: ReactNode }) {
	return (
		<form ref={editor.formRef} id={id} className="flex flex-col gap-4" onSubmit={editor.submit} noValidate>
			{editor.message ? <Banner tone="error">{editor.message}</Banner> : null}
			{children}
		</form>
	);
}

/** 이름 · (새로 만들 때만) 키 · 설명 칸. */
export function IdentityFields<D extends CollectionDraft | FieldDraft>({
	editor: { draft, errors, pending, change },
	withKey = false,
}: EditorProps<D> & { withKey?: boolean }) {
	const m = useMessages().settings.collections;
	const patch = change as (patch: Partial<CollectionDraft | FieldDraft>) => void;
	return (
		<>
			<Field label={m.label}>
				<Input value={draft.label} disabled={pending} onChange={(event) => patch({ label: event.target.value })} />
			</Field>
			{withKey ? (
				<Field label={m.key} error={errors.key && m.problems.key[errors.key]}>
					<Input
						value={draft.key}
						disabled={pending}
						spellCheck={false}
						autoComplete="off"
						onChange={(event) => patch({ key: event.target.value })}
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

/** 고친 것이 있을 때만 켜지는 `저장` · `되돌리기`. */
export function SaveButtons<D extends CollectionDraft | FieldDraft>({
	editor: { dirty, pending, revert },
	form,
}: EditorProps<D> & { form?: string }) {
	const m = useMessages();
	const size = form === undefined ? "md" : "sm";
	const off = !dirty || pending;
	const save = (
		<Button type="submit" form={form} variant="primary" size={size} disabled={off}>
			{m.settings.save}
		</Button>
	);
	const undo = (
		<Button variant="quiet" size={size} disabled={off} onClick={revert}>
			{m.settings.revert}
		</Button>
	);
	const status = <span className="text-ink-soft text-type-caption">{dirty ? m.editor.unsaved : ""}</span>;
	if (form === undefined) {
		return (
			<div className="flex items-center gap-2">
				{save}
				{undo}
				{status}
			</div>
		);
	}
	return (
		<div className="flex items-center gap-2 ps-2">
			<span className="flex min-w-0 flex-1">{status}</span>
			{undo}
			{save}
		</div>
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
