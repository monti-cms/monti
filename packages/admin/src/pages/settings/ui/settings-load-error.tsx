import { Button, EmptyState, MontiMotion } from "@monti-cms/ui";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface SettingsLoadErrorProps {
	onRetry: () => void;
}

/** 설정 탭의 초기 데이터 조회 실패 화면과 다시 시도 버튼. */
export function SettingsLoadError({ onRetry }: SettingsLoadErrorProps) {
	const m = useMessages();
	return (
		<div className="flex min-h-60 flex-1 items-center justify-center py-12">
			<EmptyState
				illustration={<MontiMotion state="problem" size="lg" />}
				title={m.settings.loadErrorTitle}
				description={m.errors.unknown}
				action={
					<Button variant="primary" onClick={onRetry}>
						{m.list.retry}
					</Button>
				}
			/>
		</div>
	);
}
