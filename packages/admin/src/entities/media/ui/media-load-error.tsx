import { LoadErrorBanner } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 미디어 목록 조회 실패 배너와 다시 시도 버튼. */
export function MediaLoadError({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<LoadErrorBanner variant="standard" title={m.media.loadErrorTitle} retryLabel={m.list.retry} onRetry={onRetry} />
	);
}
