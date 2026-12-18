import type { ReactNode } from "react";
import { cn } from "../../lib/utils.ts";

/** 체크박스·라디오·스위치와 그 이름을 한 덩어리로 감싼다. 이름을 눌러도 켜지고, 꺼진 컨트롤이면 통째로 흐려진다. */
export function ChoiceLabel({
	id,
	htmlFor,
	disabled,
	fullWidth = false,
	row = false,
	children,
}: {
	id?: string;
	htmlFor: string;
	disabled?: boolean;
	/** 팝오버·메뉴 행 안에서 행 전체를 클릭 영역으로 넓힌다. */
	fullWidth?: boolean;
	/** 설정 한 줄: 이름은 왼쪽 끝, 컨트롤은 오른쪽 끝. 이름은 칸의 라벨과 같은 글자다. */
	row?: boolean;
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
				fullWidth && "flex h-full flex-1 px-2 text-type-menu",
				row && "flex w-full flex-row-reverse justify-between gap-3 font-semibold text-type-label",
				!fullWidth && !row && "inline-flex",
			)}
		>
			{children}
		</label>
	);
}

/** 체크박스·라디오 공용 둥근 고르기 표시(`variant="badge"`): 카드 모서리에 서는 24px 원. 꺼지면 흰 바탕에 굵은 선, 켜지면 primary에 흰 체크. */
export const CHOICE_BADGE =
	"size-6 rounded-full border-line-strong bg-block text-on-primary data-checked:border-primary data-checked:bg-primary";

/** 둥근 고르기 표시 안 체크 아이콘의 크기. */
export const CHOICE_BADGE_ICON = "[&>svg]:size-3.5";

export type ChoiceVariant = "box" | "badge";
