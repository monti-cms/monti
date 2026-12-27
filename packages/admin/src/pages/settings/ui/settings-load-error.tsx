import { Banner, Button, EmptyState, MontiMotion } from "@monti-cms/ui";
import type { QueryClient } from "@tanstack/react-query";
import { isSameActiveSession } from "../../../entities/session/api/queries.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";

/** 설정 쓰기 실패를 같은 세션 안에서만 보고한다. 탭이 아직 열려 있으면 배너로, 떠난 뒤면 상위 토스트로 알린다. */
export function reportSettingsWriteError(options: {
	queryClient: QueryClient;
	epochAtStart: number;
	mounted: boolean;
	error: unknown;
	messages: Messages;
	onBanner: (message: string) => void;
	onNotify: (message: string) => void;
}): void {
	if (!isSameActiveSession(options.queryClient, options.epochAtStart)) return;
	const message = errorMessage(options.messages, options.error);
	if (options.mounted) options.onBanner(message);
	else options.onNotify(message);
}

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

/** 스키마는 읽었지만 사이트 설정만 읽지 못해 편집을 열 수 없을 때, 읽기 전용 화면 위에 서는 안내와 다시 시도 버튼. */
export function ConfigLoadBanner({ onRetry }: SettingsLoadErrorProps) {
	const m = useMessages();
	return (
		<Banner tone="error">
			<div className="flex items-center justify-between gap-2">
				<span>{m.settings.loadErrorTitle}</span>
				<Button variant="quiet" size="xs" onClick={onRetry}>
					{m.list.retry}
				</Button>
			</div>
		</Banner>
	);
}
