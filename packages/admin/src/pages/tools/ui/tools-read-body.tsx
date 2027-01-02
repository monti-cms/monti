import { Banner, Button, LoadErrorBanner } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { queryReadState } from "../../../shared/api/query-read-state.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 도구 조회의 최초 오류, 로딩, 이전 목록을 유지하는 재조회 오류를 같은 모습으로 표시한다. */
export function ToolsReadBody({
	state,
	initialErrorTitle,
	onRetryInitial = state.retryFailed,
	children,
}: {
	state: ReturnType<typeof queryReadState>;
	initialErrorTitle: string;
	onRetryInitial?: () => void;
	children: ReactNode;
}) {
	const m = useMessages().list;
	if (state.initialError) {
		return (
			<div className="py-6">
				<Banner tone="error">
					<div className="flex items-center justify-between gap-3">
						<span>{initialErrorTitle}</span>
						<Button variant="secondary" size="sm" onClick={onRetryInitial}>
							{m.retry}
						</Button>
					</div>
				</Banner>
			</div>
		);
	}
	if (state.pending) {
		return (
			<output className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu">
				{m.loading}
			</output>
		);
	}
	return (
		<>
			{state.stale ? (
				<div className="pt-2">
					<LoadErrorBanner title={m.refreshErrorTitle} retryLabel={m.retry} onRetry={state.retryFailed} />
				</div>
			) : null}
			{children}
		</>
	);
}
