import { Select as SelectPrimitive } from "@base-ui/react/select";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useOverlayHost } from "../../lib/overlay-host.tsx";
import { MENU_SCROLL, POPUP_POSITIONER } from "../../lib/popup.ts";
import { cn, fieldFocus, fieldInvalid } from "../../lib/utils.ts";
import type { FieldSize } from "./input.tsx";

// shadcn/ui(base-nova) select(SelectTrigger · SelectContent · SelectItem)와 그 위의 Monti Select(보기 목록 API).

const popupAnimation =
	"duration-100 ease-out data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none";

/** `∨`의 가운데는 다른 칸 끝 아이콘(태그 칸의 `∨` · 날짜 칸의 달력 · 비밀 값 칸의 눈)과 같이 칸 끝에서 16px(sm은 14px)에 선다. */
function SelectTrigger({
	size,
	wrap,
	children,
	...props
}: SelectPrimitive.Trigger.Props & { size: FieldSize /** 값이 길면 자르지 않고 줄을 늘린다. */; wrap: boolean }) {
	return (
		<SelectPrimitive.Trigger
			data-slot="select-trigger"
			data-size={size}
			className={cn(
				"state-layer flex w-full cursor-pointer select-none items-center justify-between gap-1.5 whitespace-nowrap rounded-control border border-transparent bg-fill ps-3 pe-1.75 text-left text-ink text-type-menu outline-none",
				fieldFocus,
				fieldInvalid,
				"disabled:cursor-not-allowed disabled:opacity-40 data-[size=sm]:ps-2.5 data-[size=sm]:pe-1.25 data-[size=sm]:text-type-label *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex-1 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
				wrap
					? "wrap-anywhere whitespace-normal py-1 data-[size=md]:min-h-8 data-[size=sm]:min-h-7"
					: "data-[size=md]:h-8 data-[size=sm]:h-7 *:data-[slot=select-value]:truncate",
			)}
			{...props}
		>
			{children}
			<SelectPrimitive.Icon
				render={<ChevronDownIcon className="pointer-events-none size-4 text-ink-soft" strokeWidth={1.75} />}
			/>
		</SelectPrimitive.Trigger>
	);
}

function SelectContent({ children }: { children: ReactNode }) {
	const host = useOverlayHost();
	return (
		<SelectPrimitive.Portal container={host.container}>
			<SelectPrimitive.Positioner {...POPUP_POSITIONER} sideOffset={6} alignItemWithTrigger={false} className="isolate">
				<SelectPrimitive.Popup
					data-slot="select-content"
					data-monti-surface="popover"
					className={cn(
						"relative isolate w-(--anchor-width) min-w-45 origin-(--transform-origin) rounded-around-1.5 bg-popover p-1.5 font-sans text-ink text-type-menu shadow-float outline-none",
						MENU_SCROLL,
						popupAnimation,
					)}
				>
					<SelectPrimitive.ScrollUpArrow
						data-slot="select-scroll-up-button"
						className="top-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4"
					>
						<ChevronUpIcon strokeWidth={1.75} />
					</SelectPrimitive.ScrollUpArrow>
					<SelectPrimitive.List>{children}</SelectPrimitive.List>
					<SelectPrimitive.ScrollDownArrow
						data-slot="select-scroll-down-button"
						className="bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4"
					>
						<ChevronDownIcon strokeWidth={1.75} />
					</SelectPrimitive.ScrollDownArrow>
				</SelectPrimitive.Popup>
			</SelectPrimitive.Positioner>
		</SelectPrimitive.Portal>
	);
}

function SelectItem({ children, ...props }: SelectPrimitive.Item.Props) {
	return (
		<SelectPrimitive.Item
			data-slot="select-item"
			className="state-layer relative flex h-8.5 w-full cursor-pointer select-none items-center gap-2 rounded-control pr-8 pl-2.5 outline-hidden data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0"
			{...props}
		>
			<SelectPrimitive.ItemText className="min-w-0 flex-1 truncate">{children}</SelectPrimitive.ItemText>
			<SelectPrimitive.ItemIndicator
				render={
					<span className="pointer-events-none absolute right-2.5 flex size-4 items-center justify-center text-ink-soft" />
				}
			>
				<CheckIcon className="pointer-events-none size-3.5" strokeWidth={1.75} />
			</SelectPrimitive.ItemIndicator>
		</SelectPrimitive.Item>
	);
}

export interface SelectOption {
	value: string;
	label: string;
	/** 접힌 버튼에 따로 표시할 짧은 이름(예: 트리 들여쓰기를 뺀 폴더 이름). 생략하면 `label`을 쓴다. */
	displayLabel?: string;
}

export interface SelectProps {
	options: readonly SelectOption[];
	value?: string | null;
	defaultValue?: string | null;
	onValueChange?: (value: string) => void;
	placeholder?: ReactNode;
	size?: FieldSize;
	disabled?: boolean;
	invalid?: boolean;
	/** Monti의 제안: 지금 값과 제안한 값(`DiffRemoved` · `DiffAdded`). 접힌 칸에 고른 이름 대신 보이고, 길면 칸이 줄을 늘린다. 값은 제안한 값으로 준다. */
	diff?: ReactNode;
	"aria-label"?: string;
}

/** 목록에서 하나를 고른다. 접힌 쪽 끝에 Lucide 쐐기 아이콘이 선다. */
export function Select({ options, placeholder, size = "md", invalid, diff, onValueChange, ...rest }: SelectProps) {
	const host = useOverlayHost();
	return (
		<SelectPrimitive.Root
			open={host.open}
			modal={host.open ? false : undefined}
			items={options as SelectOption[]}
			onValueChange={(next) => {
				if (typeof next === "string") onValueChange?.(next);
			}}
			disabled={rest.disabled}
			value={rest.value}
			defaultValue={rest.defaultValue}
		>
			<SelectTrigger
				size={size}
				wrap={diff != null}
				aria-invalid={invalid || undefined}
				aria-label={rest["aria-label"]}
			>
				<SelectPrimitive.Value data-slot="select-value" className="text-left">
					{(selected: string | null) => {
						if (diff != null) return diff;
						if (!selected) return <span className="text-ink-soft">{placeholder}</span>;
						const found = options.find((option) => option.value === selected);
						return found?.displayLabel ?? found?.label ?? selected;
					}}
				</SelectPrimitive.Value>
			</SelectTrigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</SelectPrimitive.Root>
	);
}
