import { Textarea } from "@monti-cms/ui";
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
		| "aligned"
		| "linking"
		| "onPickBlock"
		| "linkable"
		| "removedBlocks"
		| "openRemovedId"
		| "onOpenRemovedChange"
		| "onKeepRemoved"
		| "onDeleteRemoved"
	> {
	title: string;
	autoFocus: boolean;
	doc: Doc | undefined;
	/** 초안을 서버 값으로 통째로 바꾼 횟수. */
	docVersion: number;
	onTitleChange: (title: string) => void;
	onTitleFocusChange?: (focused: boolean) => void;
	onBodyChange: (body: Doc) => void;
	/** 다국어 원문 글의 언어 메뉴. 서브바 없이 제목 바로 위에 선다. */
	localeMenu?: ReactNode;
}

/** 글을 쓰는 자리: 제목과 본문. */
export function EditorCanvas({
	title,
	autoFocus,
	doc,
	docVersion,
	handleRef,
	onTitleChange,
	onTitleFocusChange,
	onBodyChange,
	localeMenu,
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
				placeholder={m.editor.titlePlaceholder}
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
		<div className="@container flex justify-center">
			<div className="flex w-full min-w-0 justify-center @[42rem]:px-20 py-12 ps-20 pe-6">
				<div className="flex w-full min-w-0 max-w-2xl flex-col gap-5">
					<TitleWithLocale localeMenu={localeMenu}>{titleField}</TitleWithLocale>
					<BodyEditor
						// 글을 새로 불러오면(최신본 · 발행본으로 되돌리기) 되돌리기 이력까지 새로 시작한다.
						key={docVersion}
						doc={doc ?? { blocks: [] }}
						handleRef={handleRef}
						onChange={onBodyChange}
						{...bodyProps}
					/>
				</div>
			</div>
		</div>
	);
}

/**
 * 제목 위에 언어 메뉴를 붙여 세운다. 본문과의 사이(`gap-5`)보다 좁게 묶어 메뉴가 제목에 딸린 것으로 읽힌다.
 * 메뉴가 없어도 같은 틀을 그려, 새 글이 처음 저장돼 메뉴가 나타날 때 제목 칸이 새로 만들어지지 않는다(초점 · 커서 유지).
 */
export function TitleWithLocale({ localeMenu, children }: { localeMenu?: ReactNode; children: ReactNode }) {
	return (
		<div data-slot="title-locale" className="flex flex-col items-start gap-2">
			{localeMenu}
			<div className="w-full min-w-0">{children}</div>
		</div>
	);
}
