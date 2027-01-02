import { LoadErrorBanner, ReadFailure } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface SettingsLoadErrorProps {
	onRetry: () => void;
}

/** 설정 탭의 초기 데이터 조회 실패 화면과 다시 시도 버튼. */
export function SettingsLoadError({ onRetry }: SettingsLoadErrorProps) {
	const m = useMessages();
	return (
		<div className="flex min-h-60 flex-1 items-center justify-center py-12">
			<ReadFailure
				title={m.settings.loadErrorTitle}
				description={m.errors.unknown}
				retryLabel={m.list.retry}
				onRetry={onRetry}
			/>
		</div>
	);
}

/** 스키마는 읽었지만 사이트 설정만 읽지 못해 편집을 열 수 없을 때, 읽기 전용 화면 위에 서는 안내와 다시 시도 버튼. */
export function ConfigLoadBanner({ onRetry }: SettingsLoadErrorProps) {
	const m = useMessages();
	return <LoadErrorBanner title={m.settings.loadErrorTitle} retryLabel={m.list.retry} onRetry={onRetry} />;
}
