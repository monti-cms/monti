import type { LucideIcon } from "lucide-react";
import { Upload } from "lucide-react";
import { CountBadge, Icon } from "../foundation.ts";

// 끌어 놓기의 눈에 보이는 답: 끌고 있는 항목을 따라다니는 칩(`DragPreview`)과, 파일을 끌어 올 때 영역을 덮는 놓기 안내(`FileDropOverlay`).

export interface DragPreviewProps {
	/** 끌고 있는 항목의 종류 아이콘(폴더 · 글 · 플러그인). */
	icon?: LucideIcon;
	/** 끌고 있는 항목 이름. 길면 끝을 줄인다. */
	label: string;
	/** 함께 끌고 있는 항목 수. 2개 이상일 때만 주색 개수 알약이 선다. */
	count?: number;
	/** 시험 · 바깥 코드가 찾을 `data-slot`. 기본 `drag-preview`. */
	slot?: string;
}

/** 커서를 따라다니는 떠 있는 칩. 누름을 가로채지 않는다. */
export function DragPreview({ icon, label, count = 1, slot = "drag-preview" }: DragPreviewProps) {
	return (
		<div
			data-slot={slot}
			data-monti-surface="popover"
			className="pointer-events-none inline-flex max-w-64 items-center gap-2 rounded-control bg-popover px-3 py-2 font-medium text-ink text-type-menu shadow-float"
		>
			{icon ? (
				<span className="shrink-0 text-ink-soft">
					<Icon icon={icon} size="sm" />
				</span>
			) : null}
			<span className="truncate">{label}</span>
			{count > 1 ? <CountBadge tone="primary">{count}</CountBadge> : null}
		</div>
	);
}

export interface FileDropOverlayProps {
	/** 놓으면 무엇이 되는지 알리는 한 줄(`여기에 놓아 올리기`). */
	label: string;
}

/** 파일을 끌어 오는 동안 감싼 영역(가장 가까운 `relative` 조상)을 8px 안쪽에서 덮는 점선 안내. 누름을 가로채지 않는다. */
export function FileDropOverlay({ label }: FileDropOverlayProps) {
	return (
		<div
			data-slot="file-drop-overlay"
			className="pointer-events-none absolute inset-2 z-50 flex flex-col items-center justify-center gap-2 rounded-block border-2 border-focus border-dashed bg-selected/90 text-ink backdrop-blur-xs"
		>
			<Icon icon={Upload} size="lg" />
			<span className="font-semibold text-type-menu">{label}</span>
		</div>
	);
}
