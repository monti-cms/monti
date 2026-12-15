import { Banner, Button } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 미디어 목록 조회 실패 배너와 다시 시도 버튼. */
export function MediaLoadError({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<Banner tone="error">
			<div className="flex items-center justify-between gap-3">
				<span>{m.media.loadErrorTitle}</span>
				<Button variant="secondary" size="sm" onClick={onRetry}>
					{m.list.retry}
				</Button>
			</div>
		</Banner>
	);
}
