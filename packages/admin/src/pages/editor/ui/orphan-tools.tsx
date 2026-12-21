import { Anchored, RemovedSourcePopover } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { type ReactNode, useEffect, useState } from "react";
import type { Block } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { RemovedBlockStatus } from "../model/translation-model.ts";

export interface OrphanToolsProps {
	editor: Editor;
	removedBlocks: readonly RemovedBlockStatus[];
	/** 클릭 연결 모드인지. 그동안 블록 모양(위 36px 단추 자리)은 그대로 두고 `원문 삭제` 단추만 눌리지 않아, 블록을 눌러 연결 대상으로 고른다. */
	linking?: boolean;
	/** 팝오버가 열린 원문 삭제 기록(지워진 원문 블록 `id`). */
	openId?: string | null;
	onOpenChange?: (sourceId: string | null) => void;
	/** 열린 카드가 초점을 `번역 유지`로 옮길지. 바로 가기가 열면 `false`다. 기본 `true`. */
	initialFocus?: boolean;
	onKeep: (sourceId: string) => void;
	onDelete: (sourceId: string, targetBlockId: string) => void;
	/** 지워진 원문 블록의 미리보기. 본문 편집기가 제 읽기 전용 모습(`BodyEditor readOnly`)으로 그려 준다. */
	renderPreview: (block: Block) => ReactNode;
}

/**
 * 원문이 지워진 번역 블록 위 왼쪽 끝에 `원문 삭제` 팝오버를 세워 번역을 남길지 지울지 고르게 한다. 블록의 오류 모양(위 36px은 단추
 * 자리)은 편집기의 `data-orphan-block` 표시(`engine/orphan-decorations.ts`)와 `editor.css`가 그린다.
 */
export function OrphanTools({
	editor,
	removedBlocks,
	linking = false,
	openId,
	onOpenChange,
	initialFocus = true,
	onKeep,
	onDelete,
	renderPreview,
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

	return removedBlocks.map((item) => {
		const target = editor.view.dom.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(item.link)}"]`);
		if (!target) return null;
		const open = !linking && openId === item.id;
		return (
			<Anchored key={item.id} anchor={target} place="over-box">
				<div className="pointer-events-none flex h-full w-full items-start justify-start px-2 pt-1.5">
					<div className={linking ? undefined : "pointer-events-auto"} inert={linking || undefined}>
						<RemovedSourcePopover
							open={openId === undefined ? undefined : open}
							onOpenChange={(next) => onOpenChange?.(next ? item.id : open ? null : (openId ?? null))}
							initialFocus={initialFocus}
							onKeep={() => onKeep(item.id)}
							onRemove={() => onDelete(item.id, item.link)}
							labels={{
								badge: m.removedBadge,
								title: m.removedTitle,
								close: m.close,
								keep: m.keepTranslation,
								remove: m.deleteTranslation,
							}}
						>
							{renderPreview(item.seen_value)}
						</RemovedSourcePopover>
					</div>
				</div>
			</Anchored>
		);
	});
}
