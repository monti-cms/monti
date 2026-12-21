import { type ReactNode, useState } from "react";
import { Button, Popover } from "../foundation.ts";

// 번역 칸에서 이어 둔 원문 블록이 지워진 번역 블록의 `원문 삭제` 단추와 그 단추가 여는 팝오버.
// 지워진 이전 원문을 오류 모양(옅은 위험 면 + `danger-line` 테두리)에 취소선으로 보이고, 번역을 남길지 지울지 고르게 한다.

export interface RemovedSourcePopoverLabels {
	/** 여는 단추 글. 기본 `원문 삭제`. */
	badge: string;
	/** 팝오버 제목. 기본 `연결했던 원문이 삭제되었어요`. */
	title: string;
	/** 지워진 원문 상자의 이름. 기본 `삭제된 이전 원문`. */
	before: string;
	/** 기본 `번역 유지`. */
	keep: string;
	/** 기본 `번역 삭제`. */
	remove: string;
}

export interface RemovedSourcePopoverProps {
	/** 지워진 이전 원문. */
	children: ReactNode;
	/** 팝오버가 열렸는지. 주면 바깥이 정하고, 없으면 `defaultOpen`에서 시작해 스스로 기억한다. */
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 번역을 남긴다(부르는 쪽이 지워진 연결을 정리한다). 누르면 팝오버가 닫힌다. */
	onKeep: () => void;
	/** 번역 블록을 지운다. 누르면 팝오버가 닫힌다. */
	onRemove: () => void;
	labels?: Partial<RemovedSourcePopoverLabels>;
}

/** `원문 삭제`(빨간 글자 24px 단추)와, 위로 열리는 팝오버. 초점은 안전한 `번역 유지`에 먼저 선다. */
export function RemovedSourcePopover({
	children,
	open: openProp,
	defaultOpen = false,
	onOpenChange,
	onKeep,
	onRemove,
	labels,
}: RemovedSourcePopoverProps) {
	const {
		badge = "원문 삭제",
		title = "연결했던 원문이 삭제되었어요",
		before = "삭제된 이전 원문",
		keep = "번역 유지",
		remove = "번역 삭제",
	} = labels ?? {};
	const [innerOpen, setInnerOpen] = useState(defaultOpen);
	const open = openProp ?? innerOpen;
	const setOpen = (next: boolean) => {
		if (openProp === undefined) setInnerOpen(next);
		onOpenChange?.(next);
	};
	const act = (callback: () => void) => () => {
		callback();
		setOpen(false);
	};
	return (
		<Popover
			trigger={
				<Button variant="danger" size="xs">
					{badge}
				</Button>
			}
			title={title}
			side="top"
			align="start"
			size="md"
			open={open}
			onOpenChange={setOpen}
		>
			<div
				data-slot="removed-source"
				className="wrap-anywhere flex flex-col gap-0.5 rounded-control border border-danger-line bg-danger-soft px-3 py-2"
			>
				<span className="font-semibold text-danger text-type-caption">{before}</span>
				<div className="text-ink-soft text-type-body line-through">{children}</div>
			</div>
			<div className="flex items-center justify-end gap-1.5">
				<Button variant="secondary" size="sm" onClick={act(onKeep)}>
					{keep}
				</Button>
				<Button variant="danger" size="sm" onClick={act(onRemove)}>
					{remove}
				</Button>
			</div>
		</Popover>
	);
}
