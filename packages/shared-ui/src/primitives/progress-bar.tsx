import { Progress as BaseProgress } from "@base-ui/react/progress";
import type { ReactNode } from "react";

export interface ProgressBarProps {
	/** 0~100. */
	value: number;
	/** 막대 위에 보이는 이름. 없으면 aria-label을 준다. */
	label?: ReactNode;
	"aria-label"?: string;
}

/** 확정 진행률 막대. 진행률을 모르면 Button의 loading처럼 돌고 있는 표시를 쓴다. */
export function ProgressBar({ value, label, ...rest }: ProgressBarProps) {
	return (
		<BaseProgress.Root {...rest} value={value} className="monti:flex monti:w-full monti:flex-col monti:gap-6">
			{label ? (
				<BaseProgress.Label className="monti:text-label monti:text-type-label">{label}</BaseProgress.Label>
			) : null}
			<BaseProgress.Track className="monti:h-4 monti:w-full monti:overflow-hidden monti:rounded-xs monti:bg-chip">
				<BaseProgress.Indicator className="monti:block monti:h-full monti:bg-primary" />
			</BaseProgress.Track>
		</BaseProgress.Root>
	);
}
