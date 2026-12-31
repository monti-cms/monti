import { DocumentCanvas, Textarea } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Doc } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { TITLE_ALIGN_KEY } from "../model/row-align.ts";
import { BodyEditor, type BodyEditorProps } from "./body-editor.tsx";
import { isOnLastLine } from "./title-caret.ts";

interface EditorCanvasProps
	extends Pick<
		BodyEditorProps,
		| "handleRef"
		| "onHistoryChange"
		| "onCursorChange"
		| "uploadTracker"
		| "linking"
		| "onPickBlock"
		| "linkable"
		| "removedBlocks"
		| "openRemovedId"
		| "onOpenRemovedChange"
		| "removedInitialFocus"
		| "onKeepRemoved"
		| "onDeleteRemoved"
		| "placeholders"
		| "blockLinks"
	> {
	title: string;
	/** 제목 바로 위에 서는 조용한 메타 줄(발행 상태 · 발행 시각). */
	meta?: ReactNode;
	/** 번역 글의 원문 제목. 제목이 비어 있는 동안 자리 표시로 보인다. */
	titlePlaceholder?: string;
	autoFocus: boolean;
	doc: Doc | undefined;
	/** 초안을 서버 값으로 통째로 바꾼 횟수. */
	docVersion: number;
	onTitleChange: (title: string) => void;
	onTitleFocusChange?: (focused: boolean) => void;
	onBodyChange: (body: Doc) => void;
}

/** 글을 쓰는 자리: 제목과 본문. */
export function EditorCanvas({
	title,
	meta,
	titlePlaceholder,
	autoFocus,
	doc,
	docVersion,
	handleRef,
	onTitleChange,
	onTitleFocusChange,
	onBodyChange,
	...bodyProps
}: EditorCanvasProps) {
	const m = useMessages();
	const titleField = (
		<div data-align-key={TITLE_ALIGN_KEY}>
			<Textarea
				variant="title"
				rows={1}
				autoFocus={autoFocus}
				value={title}
				placeholder={titlePlaceholder ?? m.editor.titlePlaceholder}
				aria-label={m.editor.title}
				onKeyDown={(event) => {
					if (isComposingKey(event)) return;
					const leaves = event.key === "ArrowDown" && !event.shiftKey && isOnLastLine(event.currentTarget);
					if (event.key === "Enter" || leaves) {
						event.preventDefault();
						handleRef?.current?.focusStart();
					}
				}}
				onFocus={() => onTitleFocusChange?.(true)}
				onBlur={() => onTitleFocusChange?.(false)}
				onChange={(event) => onTitleChange(event.target.value.replace(/\r?\n/g, " "))}
			/>
		</div>
	);
	return (
		<DocumentCanvas meta={meta} title={titleField}>
			<BodyEditor
				// 글을 새로 불러오면(최신본 · 발행본으로 되돌리기) 되돌리기 이력까지 새로 시작한다.
				key={docVersion}
				doc={doc ?? { blocks: [] }}
				handleRef={handleRef}
				onChange={onBodyChange}
				{...bodyProps}
			/>
		</DocumentCanvas>
	);
}
