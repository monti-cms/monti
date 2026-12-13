import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import type { ReactNode } from "react";

// shadcn/ui(base-nova) progress(Progress · ProgressLabel · ProgressTrack · ProgressIndicator)를 한 부품으로 묶었다.

export interface ProgressBarProps {
	/** 0~100. */
	value: number;
	/** 막대 위에 보이는 이름. 없으면 aria-label을 준다. */
	label?: ReactNode;
	"aria-label"?: string;
}

/** 확정 진행률 막대. 진행률을 모르면 Button의 loading처럼 돌고 있는 표시를 쓴다. */
export function ProgressBar({ value, label, ...props }: ProgressBarProps) {
	return (
		<ProgressPrimitive.Root value={value} data-slot="progress" className="flex w-full flex-col gap-1.5" {...props}>
			{label ? (
				<ProgressPrimitive.Label data-slot="progress-label" className="font-semibold text-ink text-type-label">
					{label}
				</ProgressPrimitive.Label>
			) : null}
			<ProgressPrimitive.Track
				data-slot="progress-track"
				className="relative flex h-1.5 w-full items-center overflow-x-hidden rounded-full bg-fill"
			>
				<ProgressPrimitive.Indicator data-slot="progress-indicator" className="h-full bg-primary transition-all" />
			</ProgressPrimitive.Track>
		</ProgressPrimitive.Root>
	);
}
