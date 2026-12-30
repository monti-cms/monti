import type { MarkDefinition } from "@monti-cms/core";
import type { Editor } from "@tiptap/react";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import type { EditorMarkEditorProps } from "../../../shared/lib/editor-marks.ts";
import { SiteFrame, siteComponent } from "../../../shared/ui/site-component.tsx";
import { initialAttrs } from "../model/zod-attrs.ts";
import type { CustomMark } from "./custom-mark.ts";
import { FocusFirst } from "./focus-first.tsx";

export interface MarkEditorFrameProps {
	editor: Editor;
	definition: MarkDefinition;
	mark: CustomMark;
	onDone: () => void;
	/** 그린 뒤 첫 칸으로 초점을 옮긴다. */
	takeFocus: boolean;
	/** 사이트의 컴포넌트가 오류를 던지거나 Promise를 돌려주면 대신 그릴 것. */
	fallback: ReactNode;
}

/** 사이트가 준 마크 편집 UI(`editorMarks`의 `Editor`)를 그린다. */
export function MarkEditorFrame({ editor, definition, mark, onDone, takeFocus, fallback }: MarkEditorFrameProps) {
	const first = useMemo(() => initialAttrs(definition).attrs, [definition]);
	/** 닫힌 창의 `Editor`가 늦게 부른 일은 그때 고른 엉뚱한 글자를 고치게 되므로 버린다. */
	const isOpen = useRef(true);
	useEffect(() => {
		isOpen.current = true;
		return () => {
			isOpen.current = false;
		};
	}, []);
	const Site = siteComponent(mark.Editor);
	const attrs = mark.attrs ?? first;
	const props: EditorMarkEditorProps = {
		type: definition.type,
		attrs,
		active: mark.active,
		// 창이 열린 채 거듭 고칠 수 있게 초점을 본문으로 옮기지 않는다.
		apply: (patch) => isOpen.current && mark.change(patch, { focus: false }) === null,
		remove: () => {
			if (!isOpen.current) return;
			mark.remove();
			onDone();
		},
		close: () => {
			if (!isOpen.current) return;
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
