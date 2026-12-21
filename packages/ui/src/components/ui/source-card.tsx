import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { Button } from "./button.tsx";
import { ScrollArea } from "./scroll-area.tsx";

// 번역의 원문 카드(FieldSource의 카드 · SourceBlock의 `바뀜` 카드)가 함께 쓰는 판과 세 구역. index.ts로 내보내지 않는다.
// 머리(이름 · 상태 · `×`) | 스크롤하는 몸 | 바닥(덧붙는 단추 · `확인`)을 선 없이 여백(14px)으로만 나눈다. 판에도 테두리가 없다.
// 글은 모두 판 가장자리에서 18px(판 여백 8px + 안쪽 10px) 줄에 선다: 머리 제목, 채운 면 안의 글, 비교의 두 줄 이름과 내용.

/** 카드 판. 떠 있는 판(`popover`)이고 폭 352px, 안쪽 여백 8px, 모서리는 안쪽 컨트롤 + 여백 8px(`Menu`와 같다)이다. */
export const SOURCE_CARD =
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex max-h-(--available-height) w-88 max-w-(--available-width) origin-(--transform-origin) flex-col gap-3.5 overflow-hidden rounded-around-2 bg-popover p-2 font-sans text-ink shadow-float outline-hidden duration-100 ease-out data-closed:animate-out data-open:animate-in motion-reduce:animate-none";

/** 몸에 원문 글을 그대로 보일 때의 채운 면. 글이 머리 제목과 같은 18px 줄에 선다. 비교(SourceDiff)와 칩 · 미디어 미리보기는 제 면이 있어 이 면에 담지 않는다. */
export function SourceCardText({ children }: { children: ReactNode }) {
	return <div className="rounded-control bg-fill px-2.5 py-2 text-ink text-type-body">{children}</div>;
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
			{/* 제목은 18px 줄에, `×`는 바닥의 `확인`과 같은 오른쪽 끝에 선다. */}
			<div className="flex min-h-7 flex-none items-center gap-2 ps-2.5 pe-1.5 pt-1.5">
				<PopoverPrimitive.Title className="m-0 flex min-w-0 flex-1 items-baseline gap-1.5">
					{name ? <span className="min-w-0 truncate font-semibold text-ink text-type-control">{name}</span> : null}
					{name ? " " : null}
					<span
						className={cn(
							"flex-none font-semibold",
							// 이름이 없으면(SourceBlock) 상태 글이 홀로 제목이라 이름과 같은 크기로 선다.
							name ? "text-type-caption" : "text-type-control",
							changed ? "text-status-changed" : "text-ink-soft",
						)}
					>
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
				// 떠 있는 스크롤 막대라 글 폭을 먹지 않아 좌우 여백이 그대로다. 몸은 448px까지 자라고, 판이 화면 끝에 닿으면 더 줄어든다.
				<div data-slot={bodySlot} className="wrap-anywhere flex max-h-112 min-h-0 flex-col">
					<ScrollArea corner="control">{children}</ScrollArea>
				</div>
			)}
			<div className="flex flex-none items-center justify-end gap-1.5 px-1.5 pb-1">{footer}</div>
		</>
	);
}
