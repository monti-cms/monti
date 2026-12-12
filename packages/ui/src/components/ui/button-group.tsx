import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.ts";
import { Separator } from "./separator.tsx";

// shadcn/ui(base-nova) button-group의 가로 묶음. 모서리는 `:last-child`가 아니라 "뒤에 [data-slot] 형제가 없는 칸"으로 고른다.
// 메뉴가 열리며 Base UI가 초점 보호 요소를 끼워 넣어도 모서리와 구분선이 흔들리지 않는다.

export function ButtonGroup({ className, ...props }: ComponentProps<"div">) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: shadcn과 같이 묶음 표시만 한다. fieldset은 양식 묶음(legend)의 뜻과 기본 테두리를 들여온다.
		<div
			role="group"
			data-slot="button-group"
			data-orientation="horizontal"
			className={cn(
				"flex w-fit items-stretch *:focus-visible:relative *:focus-visible:z-10 *:data-slot:rounded-r-none [&>[data-slot]:not(:has(~[data-slot]))]:rounded-r-lg! [&>[data-slot]~[data-slot]]:rounded-l-none [&>[data-slot]~[data-slot]]:border-l-0",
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
