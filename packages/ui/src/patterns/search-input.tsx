import { Input as InputPrimitive } from "@base-ui/react/input";
import { Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { type FieldSize, Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";

// shadcn/ui(base-nova) input-group(InputGroup · InputGroupAddon · InputGroupInput · InputGroupButton)의 짜임.
// 초점 고리는 바깥 묶음이 칸이나 지우기 버튼에 초점이 있을 때만 그린다. 지우기 버튼은 바탕만 바꾸고,
// 고르기 칸(Chip·Button)은 제 고리를 그리므로 묶음 고리와 겹치지 않는다.

export interface SearchInputProps {
	value: string;
	onValueChange: (value: string) => void;
	placeholder?: string;
	/** 칸 높이. 목록 머리는 lg(36px)다. */
	size?: FieldSize;
	/** 모서리 모양. 알약 툴바 안 펼침 검색은 `"pill"`을 쓴다. */
	shape?: "rounded" | "pill";
	/** 칸 안 오른쪽에 서는 범위·폴더 고르기(`전체 ∨`, `모든 폴더 ∨`). */
	filters?: ReactNode;
	"aria-label"?: string;
	clearLabel?: string;
	maxLength?: number;
	autoFocus?: boolean;
	onBlur?: () => void;
}

/** 앞에 돋보기, 값이 있으면 지우기 `×`, 끝에 고르기 칸이 서는 검색칸. 칸 전체가 하나의 채운 면이다. */
export function SearchInput({
	value,
	onValueChange,
	placeholder = "찾기",
	size = "md",
	shape = "rounded",
	filters,
	clearLabel = "지우기",
	maxLength,
	autoFocus,
	onBlur,
	...rest
}: SearchInputProps) {
	const isPill = shape === "pill";
	return (
		<div
			data-slot="input-group"
			data-size={size}
			data-shape={shape}
			className={cn(
				"flex w-full min-w-0 items-center gap-1.5 border border-transparent bg-field text-label transition-colors hover:not-has-focus-visible:bg-field-hover has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:border-focus has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:bg-surface-1 has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-focus/16 dark:has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-focus/24",
				isPill
					? "h-7.5 rounded-full ps-3 pe-1.5"
					: "h-8 rounded-md ps-2.5 pe-1.5 data-[size=lg]:h-9 data-[size=sm]:h-7 data-[size=lg]:rounded-lg data-[size=sm]:rounded-control-sm",
			)}
		>
			<Icon icon={Search} size={isPill ? "sm" : "md"} />
			<InputPrimitive
				data-slot="input-group-control"
				type="search"
				value={value}
				placeholder={placeholder}
				maxLength={maxLength}
				autoFocus={autoFocus}
				onBlur={onBlur}
				aria-label={rest["aria-label"] ?? placeholder}
				onValueChange={(next) => onValueChange(next)}
				className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink text-type-menu outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:appearance-none"
			/>
			{value ? (
				<button
					type="button"
					data-slot="input-group-button"
					aria-label={clearLabel}
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => onValueChange("")}
					className={cn(
						"inline-flex size-6 flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-label outline-none hover:bg-chip-hover hover:text-ink focus-visible:bg-hover focus-visible:text-ink focus-visible:outline-none",
						isPill ? "rounded-full" : "rounded-sm",
					)}
				>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
			{filters ? (
				<span data-slot="input-group-addon" className="inline-flex flex-none items-center gap-1">
					{filters}
				</span>
			) : null}
		</div>
	);
}
