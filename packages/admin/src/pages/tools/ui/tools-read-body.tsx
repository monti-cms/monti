import { LoadErrorBanner, ReadLoading } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { queryReadState } from "../../../shared/api/query-read-state.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ReadRefreshNotice } from "../../../shared/ui/read-refresh-notice.tsx";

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
				<LoadErrorBanner variant="standard" title={initialErrorTitle} retryLabel={m.retry} onRetry={onRetryInitial} />
			</div>
		);
	}
	if (state.pending) {
		return <ReadLoading label={m.loading} />;
	}
	return (
		<>
			<ReadRefreshNotice state={state} />
			{children}
		</>
	);
}
