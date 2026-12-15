import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

/** 체크박스·라디오·스위치와 그 이름을 한 덩어리로 감싼다. 이름을 눌러도 켜지고, 꺼진 컨트롤이면 통째로 흐려진다. */
export function ChoiceLabel({
	id,
	htmlFor,
	disabled,
	fullWidth = false,
	children,
}: {
	id?: string;
	htmlFor: string;
	disabled?: boolean;
	/** 팝오버·메뉴 행 안에서 행 전체를 클릭 영역으로 넓힌다. */
	fullWidth?: boolean;
	children: ReactNode;
}) {
	return (
		<label
			id={id}
			htmlFor={htmlFor}
			data-slot="choice-label"
			data-disabled={disabled || undefined}
			className={cn(
				"wrap-anywhere min-w-0 cursor-pointer items-center gap-2 text-ink text-type-body data-disabled:pointer-events-none data-disabled:opacity-40",
				fullWidth ? "flex h-full flex-1 px-2 text-type-menu" : "inline-flex",
			)}
		>
			{children}
		</label>
	);
}
