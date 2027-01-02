import { Button, EmptyState, MontiMotion, LoadErrorBanner as SharedLoadErrorBanner } from "@monti-cms/ui";
import { useAi } from "./ai-context.tsx";

interface LoadErrorProps {
	title: string;
	onRetry: () => void;
}

/** 화면 하나를 통째로 불러오지 못했을 때의 안내와 `다시 시도`. */
export function LoadError({ title, onRetry }: LoadErrorProps) {
	const { m } = useAi();
	return (
		<div role="alert" className="flex min-h-60 flex-1 items-center justify-center py-12">
			<EmptyState
				illustration={<MontiMotion state="problem" size="lg" />}
				title={title}
				action={
					<Button variant="primary" onClick={onRetry}>
						{m.retry}
					</Button>
				}
			/>
		</div>
	);
}

/** 화면의 한 곳만 불러오지 못했을 때의 한 줄 안내와 `다시 시도`. */
export function LoadErrorBanner({ title, onRetry }: LoadErrorProps) {
	const { m } = useAi();
	return <SharedLoadErrorBanner title={title} retryLabel={m.retry} onRetry={onRetry} />;
}
