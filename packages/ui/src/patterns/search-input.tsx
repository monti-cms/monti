import { Input as InputPrimitive } from "@base-ui/react/input";
import { Search, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { type FieldSize, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { cn } from "../lib/utils.ts";

// 검색칸: 채운 면(fill), 모든 크기에서 control 모서리.

export interface SearchInputProps {
	value: string;
	onValueChange: (value: string) => void;
	placeholder?: string;
	/** 칸 높이. 기본 md(32px)다. */
	size?: FieldSize;
	/** 모서리 모양(`data-shape`로만 남고 그리는 모양은 바꾸지 않는다. 모두 control 모서리다). */
	shape?: "rounded" | "pill";
	"aria-label"?: string;
	name?: string;
	clearLabel?: string;
	maxLength?: number;
	autoFocus?: boolean;
	onBlur?: () => void;
	/** 검색칸에서 목록으로 내려가는 화살표처럼, 부르는 쪽이 쓰는 키. */
	onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/** 앞에 돋보기, 값이 있으면 지우기 `×`, 끝에 고르기 칸이 서는 검색칸. 칸 전체가 하나의 채운 면이다. */
export function SearchInput(inputProps: SearchInputProps) {
	const uiText = useUiMessages();
	const {
		value,
		onValueChange,
		placeholder = uiText.search,
		size = "md",
		shape = "rounded",
		clearLabel = uiText.clear,
		name = "search",
		maxLength,
		autoFocus,
		onBlur,
		onKeyDown,
		...rest
	} = inputProps;

	return (
		<div
			data-slot="input-group"
			data-size={size}
			data-shape={shape}
			className={cn(
				"flex w-full min-w-0 items-center gap-2 border border-transparent bg-fill text-ink has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:border-focus has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-focus/16 dark:has-[[data-slot=input-group-button]:focus-visible,[data-slot=input-group-control]:focus-visible]:ring-focus/24",
				"state-layer",
				size === "sm" && "h-7 rounded-control ps-2.5 pe-1.5 has-[button]:pe-0.25",
				size === "md" && "h-8 rounded-control ps-3 pe-1.5 has-[button]:pe-0.75",
			)}
		>
			<Icon icon={Search} size="sm" soft />
			<InputPrimitive
				data-slot="input-group-control"
				type="search"
				name={name}
				value={value}
				placeholder={placeholder}
				maxLength={maxLength}
				autoFocus={autoFocus}
				onBlur={onBlur}
				onKeyDown={onKeyDown}
				aria-label={rest["aria-label"] ?? placeholder}
				onValueChange={(next) => onValueChange(next)}
				className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink text-type-menu outline-none placeholder:text-ink-soft [&::-webkit-search-cancel-button]:appearance-none"
			/>
			{value ? (
				<button
					type="button"
					data-slot="input-group-button"
					aria-label={clearLabel}
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => onValueChange("")}
					className="state-layer inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-control border-0 bg-transparent p-0 text-ink-soft outline-none hover:text-ink focus-visible:text-ink focus-visible:outline-none"
				>
					<Icon icon={X} size="sm" />
				</button>
			) : null}
		</div>
	);
}
