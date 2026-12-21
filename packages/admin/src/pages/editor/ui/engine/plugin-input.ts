import type { PluginKey } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useEffect, useMemo, useRef } from "react";
import type { RemovedBlockStatus } from "../../model/translation-model.ts";
import { orphanBlocksKey } from "./orphan-decorations.ts";
import { type SourceMark, sourceMarksKey } from "./source-decorations.ts";
import { type SourcePlaceholders, sourcePlaceholderKey } from "./source-placeholder.ts";

const NO_IDS: ReadonlySet<string> = new Set();
const NO_PLACEHOLDERS: SourcePlaceholders = new Map();
const NO_MARKS: ReadonlyMap<string, SourceMark> = new Map();

/**
 * 화면의 값을 편집기 플러그인에 메타 트랜잭션으로 건넨다. `signature`가 바뀔 때만 보내, 글쇠마다 트랜잭션을 더하지 않는다
 * (한글 조합 중에 끼어들지 않게).
 */
function usePluginInput<T>(editor: Editor | null, key: PluginKey, value: T, signature: string): void {
	const sent = useRef<{ editor: Editor; signature: string } | null>(null);
	useEffect(() => {
		if (!editor || editor.isDestroyed) return;
		if (sent.current?.editor === editor && sent.current.signature === signature) return;
		sent.current = { editor, signature };
		const { view } = editor;
		view.dispatch(view.state.tr.setMeta(key, value).setMeta("addToHistory", false));
	});
}

/**
 * 번역 편집의 본문 표시: 원문 삭제된 번역 블록과 빈 번역 블록의 원문 자리 표시(고치는 편집기만), 원문 블록의 확인 상태 · 강조
 * (읽기 전용 원문 칸만).
 */
export function useTranslationMarks(
	editor: Editor | null,
	readOnly: boolean,
	removedBlocks: readonly RemovedBlockStatus[] | undefined,
	placeholders: SourcePlaceholders | undefined,
	sourceMarks?: ReadonlyMap<string, SourceMark>,
): void {
	const orphanIds = useMemo(
		() => (readOnly || !removedBlocks?.length ? NO_IDS : new Set(removedBlocks.map(({ link }) => link))),
		[readOnly, removedBlocks],
	);
	const hints = readOnly || !placeholders ? NO_PLACEHOLDERS : placeholders;
	usePluginInput(editor, orphanBlocksKey, orphanIds, [...orphanIds].join("\n"));
	usePluginInput(editor, sourcePlaceholderKey, hints, JSON.stringify([...hints]));
	const marks = readOnly && sourceMarks ? sourceMarks : NO_MARKS;
	usePluginInput(editor, sourceMarksKey, marks, JSON.stringify([...marks]));
}
