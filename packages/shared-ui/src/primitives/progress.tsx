import { Progress as BaseProgress } from "@base-ui/react/progress";

export interface ProgressProps {
	value: number;
	label: string;
	inline?: boolean;
}

/** 0부터 100까지 잰 진행 정도를 3px 막대로 보여 준다. */
export function Progress({ value, label, inline = false }: ProgressProps) {
	return (
		<BaseProgress.Root className="mt-progress" data-inline={inline || undefined} value={value} aria-label={label}>
			<BaseProgress.Track className="mt-progress-track">
				<BaseProgress.Indicator className="mt-progress-indicator" />
			</BaseProgress.Track>
		</BaseProgress.Root>
	);
}
