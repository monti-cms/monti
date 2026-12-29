import { Button } from "@monti-cms/ui";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

// 폼 밖(화면 머리 · 패널 바닥)에 서는 변경 상태와 버튼들. 저장 버튼은 `form`으로 폼과 잇는다.

interface FormActionsProps {
	/** 저장할 폼의 id. */
	form: string;
	dirty: boolean;
	pending: boolean;
	size?: "sm" | "md";
}

function FormActions({
	form,
	dirty,
	pending,
	size = "md",
	submit,
	children,
}: FormActionsProps & { submit: string; children: ReactNode }) {
	const m = useMessages();
	return (
		<>
			{dirty ? <span className="me-auto text-ink-soft text-type-caption">{m.editor.unsaved}</span> : null}
			{children}
			<Button type="submit" form={form} variant="primary" size={size} disabled={!dirty || pending}>
				{submit}
			</Button>
		</>
	);
}

/** 고친 것이 있을 때만 켜지는 `되돌리기` · `저장`. */
export function SaveActions({ onRevert, ...props }: FormActionsProps & { onRevert: () => void }) {
	const m = useMessages().settings;
	return (
		<FormActions {...props} submit={m.save}>
			<Button variant="quiet" size={props.size} disabled={!props.dirty || props.pending} onClick={onRevert}>
				{m.revert}
			</Button>
		</FormActions>
	);
}

/** 새로 만드는 폼의 `취소` · `만들기`. */
export function CreateActions({ onCancel, ...props }: FormActionsProps & { onCancel: () => void }) {
	const m = useMessages();
	return (
		<FormActions {...props} submit={m.settings.collections.createConfirm}>
			<Button variant="quiet" size={props.size} disabled={props.pending} onClick={onCancel}>
				{m.cancel}
			</Button>
		</FormActions>
	);
}
