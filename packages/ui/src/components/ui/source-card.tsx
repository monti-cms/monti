import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { Button } from "./button.tsx";
import { ScrollArea } from "./scroll-area.tsx";

// 번역의 원문 카드(FieldSource의 카드 · SourceMargin의 `바뀜` 카드 · RemovedSourcePopover)가 함께 쓰는 판과 세 구역. index.ts로 내보내지 않는다.
// 머리(이름 · 상태 · `×`) | 스크롤하는 몸 | 바닥(덧붙는 단추 · `확인`)을 선 없이 12px 여백으로만 나눈다. 판에도 테두리가 없다.
// 몸 안에 따로 채운 면을 두지 않는다. 글 · 비교 · 칩이 모두 판 위에 바로 서서 사방 16px 여백을 같이 쓴다(Monti의 제안 카드와 같은 문법).
// 판은 위아래 16px만 비우고, 좌우 16px은 세 구역이 저마다 둔다. 그래서 몸의 스크롤 막대가 글 위가 아니라 판의 오른쪽 끝에 선다.

/** 카드 판. 떠 있는 판(`popover`)이고 폭 352px, 위아래 안쪽 여백 16px이다(좌우 16px은 `SourceCardSections`가 둔다). */
export const SOURCE_CARD =
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex max-h-(--available-height) w-88 max-w-(--available-width) origin-(--transform-origin) flex-col gap-3 overflow-hidden rounded-around-3 bg-popover py-4 font-sans text-ink shadow-float outline-hidden duration-100 ease-out data-closed:animate-out data-open:animate-in motion-reduce:animate-none";

/** 몸에 원문 글을 그대로 보일 때. 면 없이 판 위에 바로 선다. */
export function SourceCardText({ children }: { children: ReactNode }) {
	return <div className="wrap-anywhere text-ink text-type-body">{children}</div>;
}

interface SourceCardSectionsProps {
	/** 칸 이름. 상태 앞에 본 글자로 선다. */
	name?: ReactNode;
	/** 상태 글(`원문` · `원문이 바뀌었어요` · `연결했던 원문이 삭제되었어요`). 없으면 이름만 제목으로 선다. */
	status?: ReactNode;
	/** 상태 글의 색. `neutral`(기본)은 흐린 글자, `changed`는 `status-changed`, `danger`는 `danger`다. */
	tone?: "neutral" | "changed" | "danger";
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

const TONE = { neutral: "text-ink-soft", changed: "text-status-changed", danger: "text-danger" } as const;

/** 카드의 세 구역. `PopoverPrimitive.Popup` 안에 둔다. 머리의 이름과 상태가 카드의 이름이 된다. */
export function SourceCardSections({
	name,
	status,
	tone = "neutral",
	closeLabel,
	onClose,
	onButtonMouseDown,
	bodySlot,
	children,
	footer,
}: SourceCardSectionsProps) {
	const hasStatus = status != null && status !== "";
	return (
		<>
			{/* 제목은 판의 16px 줄에 선다. `×`는 안쪽 여백만큼 바깥으로 당겨 그림이 바닥의 `확인`과 같은 오른쪽 끝에 맞는다. */}
			<div className="flex min-h-6 flex-none items-center justify-between gap-2 px-4">
				<PopoverPrimitive.Title className="m-0 flex min-w-0 flex-1 items-baseline gap-1.5">
					{name ? <span className="min-w-0 truncate font-semibold text-ink text-type-control">{name}</span> : null}
					{name && hasStatus ? " " : null}
					{hasStatus ? (
						<span
							className={cn(
								"flex-none font-semibold",
								// 이름이 없으면(SourceMargin) 상태 글이 홀로 제목이라 이름과 같은 크기로 선다.
								name ? "text-type-caption" : "text-type-control",
								TONE[tone],
							)}
						>
							{status}
						</span>
					) : null}
				</PopoverPrimitive.Title>
				<span className="-me-1 flex flex-none">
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
				</span>
			</div>
			{children == null ? null : (
				// 스크롤 칸은 판의 좌우 끝까지 닿고 글만 16px 안에 둔다. 떠 있는 막대는 판의 오른쪽 끝에서 5px 떨어져 서서 글을 덮지 않는다.
				// 몸은 448px까지 자라고, 판이 화면 끝에 닿으면 더 줄어든다.
				<div data-slot={bodySlot} className="wrap-anywhere flex max-h-112 min-h-0 flex-col">
					<ScrollArea corner="mark">
						<div className="flex min-w-0 flex-col px-4">{children}</div>
					</ScrollArea>
				</div>
			)}
			<div className="flex flex-none items-center justify-end gap-1.5 px-4 pt-0.5">{footer}</div>
		</>
	);
}
