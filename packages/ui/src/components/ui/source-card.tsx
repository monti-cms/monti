import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { X } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../../lib/utils.ts";
import { Button } from "./button.tsx";
import { ScrollArea } from "./scroll-area.tsx";

// 번역의 원문 카드(FieldSource의 카드 · SourceMargin의 `바뀜` 카드 · RemovedSourcePopover)가 함께 쓰는 판과 세 구역. index.ts로 내보내지 않는다.
// 머리(이름 · 상태 · `×`) | 원문 값이 담긴 우물 | 바닥(덧붙는 단추 · `확인`)을 10px 사이로 쌓는다. 판에는 테두리가 없다.
// 몸은 판의 좌우 12px 안쪽에 선 `fill` 우물이다. 옅은 테두리와 바탕이 원문 값을 카드의 말 · 단추와 갈라, 어디까지가 원문인지 바로 보인다.
// 긴 비교는 우물 안에서 스크롤한다. 머리와 바닥의 좌우 여백은 16px이다.

/** 카드 판. 떠 있는 판(`popover`)이고 폭 352px, 위아래 안쪽 여백 12px이다(좌우 여백은 `SourceCardSections`가 둔다). */
export const SOURCE_CARD =
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex max-h-(--available-height) w-88 max-w-(--available-width) origin-(--transform-origin) flex-col gap-2.5 overflow-hidden rounded-around-3 bg-popover py-3 font-sans text-ink shadow-float outline-hidden motion-safe:duration-100 ease-out motion-safe:data-closed:animate-out motion-safe:data-open:animate-in";

/** 몸에 원문 글을 그대로 보일 때. */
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
				// 스크롤 칸은 우물의 테두리까지 닿고 글만 안쪽 여백을 둔다. 떠 있는 막대가 글을 덮지 않는다.
				// 우물은 448px까지 자라고, 판이 화면 끝에 닿으면 더 줄어든다.
				<div
					data-slot={bodySlot}
					className="wrap-anywhere mx-3 flex max-h-112 min-h-0 flex-col overflow-hidden rounded-control border border-line-soft bg-fill"
				>
					<ScrollArea corner="none">
						<div className="flex min-w-0 flex-col px-3 py-2.5">{children}</div>
					</ScrollArea>
				</div>
			)}
			<div className="flex flex-none items-center justify-end gap-1.5 px-4">{footer}</div>
		</>
	);
}
