import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { Button } from "./button.tsx";

// 번역의 원문 카드(FieldSource의 카드 · SourceBlock의 `바뀜` 카드)가 함께 쓰는 판과 세 구역. index.ts로 내보내지 않는다.
// 머리(이름 · 상태 · `×`) | 스크롤하는 몸 | 바닥(덧붙는 단추 · `확인`)이 `line-soft` 1px 선으로 나뉜다.

/** 카드 판. 떠 있는 판(`popover`)이고 폭 352px, 모서리는 안쪽 버튼 + 여백 12px이다. */
export const SOURCE_CARD =
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex w-88 max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-around-3 border border-line-soft bg-popover font-sans text-ink shadow-float outline-hidden duration-100 ease-out data-closed:animate-out data-open:animate-in motion-reduce:animate-none";

/** 몸에 원문 글을 그대로 보일 때의 채운 면. 비교(SourceDiff)는 제 상자가 있어 이 면에 담지 않는다. */
export function SourceCardText({ children }: { children: ReactNode }) {
	return <div className="rounded-control bg-fill px-3 py-2 text-ink text-type-body">{children}</div>;
}

interface SourceCardSectionsProps {
	/** 칸 이름. 상태 앞에 본 글자로 선다. */
	name?: ReactNode;
	/** 상태 글(`원문` · `원문이 바뀌었어요`). */
	status: ReactNode;
	/** 원문이 바뀐 카드면 상태 글이 `status-changed` 600이다. 아니면 흐린 글자다. */
	changed: boolean;
	closeLabel: string;
	onClose: () => void;
	/** 카드의 단추를 누를 때의 처리(편집기 초점을 지키는 카드는 누름의 기본 동작을 막는다). */
	onButtonMouseDown?: (event: MouseEvent) => void;
	/** 몸의 `data-slot`. 몸(`children`)이 없으면 머리와 바닥만 선다. */
	bodySlot: string;
	children: ReactNode;
	/** 바닥 오른쪽 끝의 단추들. */
	footer: ReactNode;
}

/** 카드의 세 구역. `PopoverPrimitive.Popup` 안에 둔다. 머리의 이름과 상태가 카드의 이름이 된다. */
export function SourceCardSections({
	name,
	status,
	changed,
	closeLabel,
	onClose,
	onButtonMouseDown,
	bodySlot,
	children,
	footer,
}: SourceCardSectionsProps) {
	return (
		<>
			<div className="flex min-h-10 items-center gap-2 border-line-soft border-b py-2 ps-3 pe-2">
				<PopoverPrimitive.Title className="m-0 flex min-w-0 flex-1 items-baseline gap-1.5 text-type-label">
					{name ? <span className="min-w-0 truncate font-semibold text-ink">{name}</span> : null}
					{name ? " " : null}
					<span className={cn("flex-none", changed ? "font-semibold text-status-changed" : "text-ink-soft")}>
						{status}
					</span>
				</PopoverPrimitive.Title>
				<Button
					variant="quiet"
					size="xs"
					iconOnly
					aria-label={closeLabel}
					onMouseDown={onButtonMouseDown}
					onClick={onClose}
				>
					<X className="size-4" strokeWidth={1.75} aria-hidden="true" />
				</Button>
			</div>
			{children == null ? null : (
				<div data-slot={bodySlot} className="wrap-anywhere max-h-64 overflow-y-auto border-line-soft border-b p-3">
					{children}
				</div>
			)}
			<div className="flex items-center justify-end gap-1.5 p-2">{footer}</div>
		</>
	);
}
