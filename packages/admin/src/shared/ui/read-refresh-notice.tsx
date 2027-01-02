import { LoadErrorBanner } from "@monti-cms/ui";
import type { queryReadState } from "../api/query-read-state.ts";
import { useMessages } from "../i18n/i18n.tsx";

/** 목록을 바꾸지 않고, 실패한 조회만 다시 읽을 수 있게 안내한다. */
export function ReadRefreshNotice({ state }: { state: ReturnType<typeof queryReadState> }) {
	const m = useMessages().list;
	return state.stale ? (
		<div className="pt-2">
			<LoadErrorBanner title={m.refreshErrorTitle} retryLabel={m.retry} onRetry={state.retryFailed} />
		</div>
	) : null;
}
