import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.ts";
import { Separator } from "./separator.tsx";

// shadcn/ui(base-nova) button-group의 가로 묶음. 맞닿는 안쪽 모서리만 펴고 바깥 모서리는 각 버튼 크기를 따른다.

export function ButtonGroup({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			data-slot="button-group"
			data-orientation="horizontal"
			className={cn(
				"flex w-fit items-stretch *:focus-visible:relative *:focus-visible:z-10 [&>[data-slot]:has(~[data-slot])]:rounded-r-none [&>[data-slot]~[data-slot]]:rounded-l-none [&>[data-slot]~[data-slot]]:border-l-0",
				className,
			)}
			{...props}
		/>
	);
}

/** 두 버튼 사이의 1px 선. 위아래 8px을 비우고, 자리를 차지하지 않도록 오른쪽 버튼의 왼쪽 끝에 겹쳐 선다. */
export function ButtonGroupSeparator({ className, ...props }: ComponentProps<typeof Separator>) {
	return (
		<Separator
			data-slot="button-group-separator"
			orientation="vertical"
			className={cn("relative z-10 my-2 -mr-px bg-on-primary/30", className)}
			{...props}
		/>
	);
}
