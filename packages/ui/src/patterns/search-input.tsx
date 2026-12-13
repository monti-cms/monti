import { Input as InputPrimitive } from "@base-ui/react/input";
import { Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { type FieldSize, Icon } from "../foundation.ts";
import { cn } from "../lib/utils.ts";

// 브랜드 시안(list-brand.html) 검색칸: 채운 면(fill), 스쿼클 모서리(sm 28/r8 · md 32/r10 · lg 40/r12).

export interface SearchInputProps {
	value: string;
	onValueChange: (value: string) => void;
	placeholder?: string;
	/** 칸 높이. 목록 머리는 lg(40px)다. */
	size?: FieldSize;
	/** 모서리 모양(하위 호환용; 브랜드 시안은 모두 스쿼클을 쓴다). */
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
	return (
		<div
			data-slot="input-group"
			data-size={size}
			data-shape={shape}
			className={cn(
				"flex w-full min-w-0 items-center gap-2 border border-transparent bg-fill text-muted transition-colors hover:not-has-focus-visible:bg-fill-hover has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:border-focus has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:bg-surface-1 has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-focus/16 dark:has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-focus/24",
				size === "sm" && "h-7 rounded-md ps-2.5 pe-1.5",
				size === "md" && "h-8 rounded-lg ps-3 pe-1.5",
				size === "lg" && "h-10 rounded-xl ps-3.5 pe-2",
			)}
		>
			<Icon icon={Search} size={size === "lg" ? "md" : "sm"} />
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
					className="inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-label outline-none hover:bg-fill-hover hover:text-ink focus-visible:bg-hover focus-visible:text-ink focus-visible:outline-none"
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
