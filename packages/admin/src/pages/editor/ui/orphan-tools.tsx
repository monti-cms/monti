import { Anchored, RemovedSourcePopover } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { readableDoc } from "../model/source-doc.ts";
import type { RemovedBlockStatus } from "../model/translation-model.ts";
import { SourceContent } from "./source-content.tsx";

export interface OrphanToolsProps {
	editor: Editor;
	removedBlocks: readonly RemovedBlockStatus[];
	/** 클릭 연결 모드인지. 그동안 블록 모양(위 36px 단추 자리)은 그대로 두고 `원문 삭제` 단추만 눌리지 않아, 블록을 눌러 연결 대상으로 고른다. */
	linking?: boolean;
	/** 팝오버가 열린 원문 삭제 기록(지워진 원문 블록 `id`). */
	openId?: string | null;
	onOpenChange?: (sourceId: string | null) => void;
	onKeep: (sourceId: string) => void;
	onDelete: (sourceId: string, targetBlockId: string) => void;
}

/**
 * 원문 삭제된 번역 블록마다의 오류 모양. 편집기 DOM을 직접 고치지 않고 블록 `id`로 고른 스타일만 깐다. 위 36px은 단추 자리다.
 * 맨 바깥 블록은 상자를 왼쪽으로만 테두리(1px)와 안쪽 여백만큼 내어 글이 옆 문단과 같은 왼쪽 끝에 선다(오른쪽으로 내면 편집 칸이
 * 가로로 넘친다). 인용 · 목록 안의 블록은 인용 선과 목록 표시를 덮지 않게 그 자리에 둔다.
 */
const orphanRule = (link: string) => {
	const id = CSS.escape(link);
	return [
		`.ma-editor-canvas .ProseMirror [data-block-id="${id}"] { background: var(--monti-danger-soft); border: 1px solid var(--monti-danger-line); border-radius: var(--monti-corner-control); padding: 2.25rem 0.75rem 0.5rem; margin-block: 0.5rem; }`,
		`.ma-editor-canvas .ProseMirror > [data-block-id="${id}"] { margin-inline-start: calc(-0.75rem - 1px); }`,
		// 연결 모드에서 마우스를 올려도 오류 상자는 그대로다. 연결할 곳이라는 표시는 왼쪽 여백의 연결 표시가 맡는다.
		`.ma-editor-canvas[data-linking][data-link-hit] .ProseMirror [data-block-id="${id}"]:not(:has([data-block-id])):hover { background: var(--monti-danger-soft); outline: none; }`,
	].join("\n");
};

/** 원문이 지워진 번역 블록에 오류 모양을 깔고, 그 위 왼쪽 끝에 `원문 삭제` 팝오버를 세워 번역을 남길지 지울지 고르게 한다. */
export function OrphanTools({
	editor,
	removedBlocks,
	linking = false,
	openId,
	onOpenChange,
	onKeep,
	onDelete,
}: OrphanToolsProps) {
	const m = useMessages().editor.translation.block;
	const [, setTick] = useState(0);

	// 문서가 바뀌면 번역 블록의 DOM을 다시 찾는다.
	useEffect(() => {
		const bump = () => setTick((n) => n + 1);
		editor.on("transaction", bump);
		return () => {
			editor.off("transaction", bump);
		};
	}, [editor]);

	useEffect(() => {
		if (removedBlocks.length === 0) return;
		const style = document.createElement("style");
		style.dataset.orphanBlocks = "";
		style.textContent = removedBlocks.map(({ link }) => orphanRule(link)).join("\n");
		document.head.append(style);
		return () => style.remove();
	}, [removedBlocks]);

	return removedBlocks.map((item) => {
		const target = editor.view.dom.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(item.link)}"]`);
		if (!target) return null;
		const before = readableDoc({ blocks: [item.seen_value] }).blocks[0] ?? item.seen_value;
		const open = !linking && openId === item.id;
		return (
			<Anchored key={item.id} anchor={target} place="over-box">
				<div className="pointer-events-none flex h-full w-full items-start justify-start px-2 pt-1.5">
					<div className={linking ? undefined : "pointer-events-auto"} inert={linking || undefined}>
						<RemovedSourcePopover
							open={openId === undefined ? undefined : open}
							onOpenChange={(next) => onOpenChange?.(next ? item.id : open ? null : (openId ?? null))}
							onKeep={() => onKeep(item.id)}
							onRemove={() => onDelete(item.id, item.link)}
							labels={{
								badge: m.removedBadge,
								title: m.removedTitle,
								before: m.removedBefore,
								keep: m.keepTranslation,
								remove: m.deleteTranslation,
							}}
						>
							<SourceContent block={before} prose={false} />
						</RemovedSourcePopover>
					</div>
				</div>
			</Anchored>
		);
	});
}
