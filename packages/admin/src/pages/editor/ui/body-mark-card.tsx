import type { MarkDefinition } from "@monti-cms/core";
import { Anchored, MarkCard } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { BodyRange } from "../../../shared/lib/editor-body.ts";
import type { EditorMarkCardProps } from "../../../shared/lib/editor-marks.ts";
import { useSiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { SiteFrame, siteComponent } from "../../../shared/ui/site-component.tsx";
import { markSummary } from "../model/mark-form.ts";
import { type CustomMark, useCustomMark } from "./custom-mark.ts";
import { useBodySession, whileLive } from "./engine/body-session.tsx";
import { textAnchor } from "./engine/floating-position.ts";
import { markAround } from "./engine/mark-edits.ts";
import { useFloatingEscape } from "./engine/use-dismiss.ts";
import { MarkEditCard } from "./mark-edit-card.tsx";
import { useEditSession } from "./use-edit-session.ts";

export interface BodyMarkCardProps {
	editor: Editor;
	/** 마크가 걸린 글자의 자리. */
	pos: number;
	definition: MarkDefinition;
	onClose: () => void;
}

const NO_ATTRS: Record<string, unknown> = {};

interface SiteCardProps {
	type: string;
	range: BodyRange;
	mark: CustomMark;
	onClose: () => void;
	/** 사이트의 카드가 오류를 던지거나 Promise를 돌려주면 대신 그릴 것. */
	fallback: ReactNode;
}

interface LiveSiteCardProps {
	Card: NonNullable<ReturnType<typeof siteComponent>>;
	type: string;
	range: BodyRange;
	attrs: Record<string, unknown>;
	mark: CustomMark;
	onClose: () => void;
}

/** `SiteFrame` 안에서 실제 카드와 같은 수명으로 쓰기 권한을 관리한다. 카드가 오류로 떨어지면 즉시 쓰기가 닫힌다. */
function LiveSiteCard({ Card, type, range, attrs, mark, onClose }: LiveSiteCardProps) {
	const site = useSiteBlocks();
	const session = useBodySession();
	const shown = useRef(false);
	useLayoutEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	const body = useMemo(() => whileLive(session, () => shown.current), [session]);
	const close = (edit?: () => void) => {
		if (!shown.current) return;
		shown.current = false;
		edit?.();
		onClose();
	};
	const props: EditorMarkCardProps = {
		type,
		range,
		attrs,
		body,
		site,
		remove: () => close(mark.remove),
		close: () => close(),
	};
	return <Card {...props} />;
}

/** 사이트가 준 카드(`editorMarks`의 `Card`). 카드가 사라지거나 오류로 떨어진 뒤에 부른 일은 받지 않는다. */
function SiteCard({ type, range, mark, onClose, fallback }: SiteCardProps) {
	const attrs = mark.attrs ?? NO_ATTRS;
	const Card = siteComponent(mark.Card);
	if (!Card) return fallback;
	return (
		<SiteFrame site={mark.Card} attrs={attrs} failed={fallback} pending={null}>
			<LiveSiteCard Card={Card} type={type} range={range} attrs={attrs} mark={mark} onClose={onClose} />
		</SiteFrame>
	);
}

/** 커서가 놓인 맞춤 마크의 카드. `수정`을 누르면 그 자리에서 속성을 고친다. 고칠 방법이 없는 마크면 속성을 보고 빼기만 한다. 사이트가 준 `Card`가 있으면 그것이 대신한다. */
export function BodyMarkCard({ editor, pos, definition, onClose }: BodyMarkCardProps) {
	const m = useMessages().editor.custom;
	const { session, open, close } = useEditSession(editor);
	const range = useEditorState({ editor, selector: ({ editor: now }) => markAround(now.state, pos, definition.type) });
	const mark = useCustomMark(editor, definition, pos);
	useFloatingEscape(editor, () => {
		if (session) close();
		else onClose();
		editor.commands.focus();
	});
	if (!range) return null;
	const card = (
		<MarkCard
			icon={mark.icon}
			name={mark.label}
			value={markSummary(mark.form, mark.attrs ?? {})}
			labels={{ edit: m.editMark, remove: m.removeMark }}
			onEdit={mark.form.canEdit ? open : undefined}
			onRemove={mark.remove}
		/>
	);
	const closeToBody = () => {
		onClose();
		editor.commands.focus();
	};
	return (
		<Anchored
			key={session ? "edit" : "card"}
			anchor={textAnchor(editor.view, range.from, range.to)}
			place="below-start"
			within={editor.view.dom.parentElement}
		>
			{session ? (
				<MarkEditCard editor={editor} definition={definition} at={pos} session={session} onDone={close} />
			) : (
				<SiteCard type={definition.type} range={range} mark={mark} onClose={closeToBody} fallback={card} />
			)}
		</Anchored>
	);
}
