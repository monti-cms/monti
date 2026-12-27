import { Banner, Button, Dialog, EmptyState, MontiMotion } from "@monti-cms/ui";
import type { QueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef } from "react";
import type { Schema } from "../../../data/types.ts";
import { schemaQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession } from "../../../entities/session/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";

/** `CONFLICT` 오류일 때 진행 중이던 이전 `schema.get`을 취소한 뒤 공유 쿼리로 최신 스키마를 다시 읽는다. */
export async function refreshSchemaOnConflict(
	client: AdminClient,
	queryClient: QueryClient,
	epochAtStart: number,
	error: unknown,
): Promise<Schema | null> {
	if (!(error instanceof AdminClientError) || error.code !== "CONFLICT") return null;
	if (!isSameActiveSession(queryClient, epochAtStart)) return null;
	const query = schemaQueries.get(client);
	await queryClient.cancelQueries({ queryKey: query.queryKey });
	if (!isSameActiveSession(queryClient, epochAtStart)) return null;
	const fresh = await queryClient.fetchQuery({ ...query, staleTime: 0 }).catch(() => null);
	if (!fresh || !isSameActiveSession(queryClient, epochAtStart)) return null;
	return fresh;
}

/** 컴포넌트 마운트 여부를 추적하는 Ref 훅. 비동기 저장 응답 후 닫힌 화면 갱신을 막는 데 쓴다. */
export function useMountedRef() {
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
	return mountedRef;
}

/** 컬렉션 · 필드 추가/수정 대화창의 공통 틀(취소/저장 버튼 줄과 submit 폼). */
export function SchemaEditDialog({
	open,
	title,
	submitLabel,
	pending,
	submitError,
	onClose,
	onSubmit,
	children,
}: {
	open: boolean;
	title: string;
	submitLabel: string;
	pending: boolean;
	submitError: string | null;
	onClose: () => void;
	onSubmit: () => void;
	children: ReactNode;
}) {
	const m = useMessages();
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={title}
			actions={
				<>
					<Button variant="quiet" size="md" onClick={onClose}>
						{m.cancel}
					</Button>
					<Button variant="primary" size="md" disabled={pending} onClick={onSubmit}>
						{submitLabel}
					</Button>
				</>
			}
		>
			<form
				noValidate
				className="flex flex-col gap-3.5 overflow-y-auto"
				onSubmit={(event) => {
					event.preventDefault();
					onSubmit();
				}}
			>
				{submitError ? <Banner tone="error">{submitError}</Banner> : null}
				{children}
			</form>
		</Dialog>
	);
}

/** `config.get` 초기 조회가 실패했을 때 읽기 전용 화면 상단에 표시하는 재시도 배너. */
export function ConfigLoadErrorBanner({ onRetry }: { onRetry: () => void }) {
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
