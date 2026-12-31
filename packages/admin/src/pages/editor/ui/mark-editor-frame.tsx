import type { MarkDefinition } from "@monti-cms/core";
import type { Editor } from "@tiptap/react";
import { type ReactNode, useMemo } from "react";
import type { EditorMarkEditorProps } from "../../../shared/lib/editor-marks.ts";
import { SiteFrame, siteComponent } from "../../../shared/ui/site-component.tsx";
import { initialAttrs, validAttrs } from "../model/zod-attrs.ts";
import type { CustomMark } from "./custom-mark.ts";
import { FocusFirst } from "./focus-first.tsx";
import type { EditSession } from "./use-edit-session.ts";

export interface MarkEditorFrameProps {
	editor: Editor;
	definition: MarkDefinition;
	mark: CustomMark;
	/** 이 편집 UI가 선 창. 닫혔으면 `null`이다. */
	session: EditSession | null;
	onDone: () => void;
	/** 그린 뒤 첫 칸으로 초점을 옮긴다. */
	takeFocus: boolean;
	/** 사이트의 컴포넌트가 오류를 던지거나 Promise를 돌려주면 대신 그릴 것. */
	fallback: ReactNode;
}

/** 사이트가 준 마크 편집 UI(`editorMarks`의 `Editor`)를 그린다. */
export function MarkEditorFrame({
	editor,
	definition,
	mark,
	session,
	onDone,
	takeFocus,
	fallback,
}: MarkEditorFrameProps) {
	// 깨진 채 저장된 속성을 넘기면 `Editor`가 받기로 한 타입과 달라 읽다가 오류가 난다.
	const attrs = useMemo(
		() => (mark.attrs ? validAttrs(definition, mark.attrs) : initialAttrs(definition).attrs),
		[definition, mark.attrs],
	);
	/** 닫힌 창의 `Editor`가 늦게 부른 일은 그때 고른 엉뚱한 글자를 고치게 되므로 버린다. */
	const isLive = () => session?.isLive === true;
	const Site = siteComponent(mark.Editor);
	const props: EditorMarkEditorProps = {
		type: definition.type,
		attrs,
		active: mark.active,
		// 창이 열린 채 거듭 고칠 수 있게 초점을 본문으로 옮기지 않는다.
		apply: (patch, { removeEmpty } = {}) => isLive() && mark.change(patch, { focus: false, removeEmpty }) === null,
		remove: () => {
			if (!isLive()) return;
			mark.remove();
			onDone();
		},
		close: () => {
			if (!isLive()) return;
			onDone();
			editor.commands.focus();
		},
	};
	return Site ? (
		<SiteFrame site={mark.Editor} attrs={attrs} failed={fallback} pending={null}>
			<FocusFirst active={takeFocus}>
				<Site {...props} />
			</FocusFirst>
		</SiteFrame>
	) : (
		fallback
	);
}
