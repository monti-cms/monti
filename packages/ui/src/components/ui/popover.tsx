import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { Check } from "lucide-react";
import { type ComponentProps, type ReactElement, type ReactNode, useRef } from "react";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { POPUP_POSITIONER } from "../../lib/popup.ts";
import { cn, focusRing } from "../../lib/utils.ts";

// shadcn/ui(base-nova) popover(PopoverTrigger · PopoverContent · PopoverTitle)를 한 부품으로 묶었다.

export interface PopoverItemProps extends Omit<ComponentProps<"button">, "className" | "style"> {
	/** 선택 상태를 강조하고 버튼의 눌림 상태로 알린다. */
	selected?: boolean;
	/** 현재 선택된 항목의 오른쪽 체크 표시. */
	indicator?: "check";
}

/** 둥근 사각 팝오버 안에서 쓰는 메뉴형 선택 항목(`rounded-control`, MenuItem과 같은 모서리). */
export function PopoverItem({ selected, indicator, type = "button", children, ...props }: PopoverItemProps) {
	return (
		<button
			type={type}
			data-slot="popover-item"
			data-selected={selected || undefined}
			aria-pressed={selected}
			className={cn(
				"state-layer flex h-8.5 w-full shrink-0 cursor-pointer select-none items-center gap-2 rounded-control px-2.5 text-start font-sans text-ink text-type-menu outline-none disabled:pointer-events-none disabled:opacity-40 data-[selected]:bg-fill data-[selected]:font-semibold",
				focusRing,
			)}
			{...props}
		>
			{children}
			{indicator === "check" ? (
				<span aria-hidden="true" className="ms-auto inline-flex w-4 shrink-0 justify-end">
					{selected ? <Check className="size-3.5" strokeWidth={1.75} aria-hidden="true" /> : null}
				</span>
			) : null}
		</button>
	);
}

/**
 * 팝오버 안의 고르기 줄(34px): 줄 폭을 채우는 체크박스(`Checkbox fullWidth`)와 끝의 작은 단추들. 올리거나 누르면 줄 전체에 채움이 선다.
 * 끝 단추 묶음의 오른쪽 여백은 부르는 쪽이 묶음에 준다.
 */
export function PopoverRow({ children }: { children: ReactNode }) {
	return (
		<div
			data-slot="popover-row"
			className="state-layer flex h-8.5 shrink-0 items-center justify-between gap-1 rounded-control"
		>
			{children}
		</div>
	);
}

export interface PopoverProps {
	/** 팝오버를 여는 버튼. Button 같은 요소 하나를 준다. */
	trigger: ReactElement;
	/** 팝오버 제목. 팝오버의 이름이 된다. */
	title?: ReactNode;
	/** 제목을 보이지 않을 때 팝오버의 이름. 여는 버튼이 이미 말한 것을 되풀이하지 않는다. */
	label?: string;
	children: ReactNode;
	align?: "start" | "center" | "end";
	/** 팝오버가 여는 버튼의 어느 쪽에 서는지. 기본 `"bottom"`. 자리가 모자라면 반대쪽으로 넘어간다. */
	side?: "top" | "bottom" | "left" | "right";
	/** `"md"`는 칸과 스위치를 담는 설정 판(너비 288px, 넉넉한 여백), `"list"`는 `PopupList` 전용 목록 판(4면 6px 여백 · `rounded-around-1.5`). 기본 `"sm"`은 내용만큼 넓어진다. */
	size?: "sm" | "md" | "list";
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** 닫힐 때 여는 버튼에 초점을 돌려준다(기본). `false`면 초점은 부르는 쪽이 옮긴다. */
	restoreFocus?: boolean;
	/**
	 * 열릴 때 초점이 가는 곳. 기본 `"first"`는 첫 칸이나 단추다. `"popup"`은 `PopoverItem`을 늘어놓은 판에 쓴다: 눌러서 열면 초점이 판에
	 * 머물러 첫 항목이 고른 것처럼 보이지 않고, 키보드로 열면 첫 항목으로 간다.
	 */
	initialFocus?: "first" | "popup";
}

const POPUP = {
	sm: "min-w-60 gap-2 rounded-around-3 p-3",
	md: "w-72 gap-3 rounded-around-4 p-4",
	list: "w-72 rounded-around-1.5 p-1.5",
};

/** 입력칸 한두 개로 끝나는 짧은 인라인 편집(링크 넣기 등). 떠 있는 판(popover)이다. Escape나 바깥 클릭으로 닫힌다. */
export function Popover({
	trigger,
	title,
	label,
	children,
	align = "start",
	side = "bottom",
	size = "sm",
	onOpenChange,
	restoreFocus = true,
	initialFocus = "first",
	...props
}: PopoverProps) {
	const host = useOverlayHost();
	const popup = useRef<HTMLDivElement>(null);
	return (
		<PopoverPrimitive.Root
			data-slot="popover"
			{...props}
			{...(host.open ? { open: true, modal: false } : null)}
			onOpenChange={(open) => onOpenChange?.(open)}
		>
			<PopoverPrimitive.Trigger data-slot="popover-trigger" render={trigger} />
			<PopoverPrimitive.Portal container={host.container}>
				<PopoverPrimitive.Positioner {...POPUP_POSITIONER} side={side} align={align} sideOffset={6} className="isolate">
					<PopoverPrimitive.Popup
						ref={popup}
						initialFocus={initialFocus === "popup" ? (type) => type === "keyboard" || popup.current : undefined}
						finalFocus={restoreFocus ? undefined : false}
						data-slot="popover-content"
						data-size={size}
						aria-label={title ? undefined : label}
						data-monti-surface="popover"
						className={`${POPUP[size]} data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex max-h-[min(24rem,var(--available-height))] origin-(--transform-origin) flex-col overflow-y-auto bg-popover font-sans text-ink text-type-body shadow-float outline-hidden ease-out motion-safe:duration-100 motion-safe:data-closed:animate-out motion-safe:data-open:animate-in`}
					>
						{title ? (
							<PopoverPrimitive.Title data-slot="popover-title" className="font-semibold text-type-body">
								{title}
							</PopoverPrimitive.Title>
						) : null}
						{children}
					</PopoverPrimitive.Popup>
				</PopoverPrimitive.Positioner>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	);
}
