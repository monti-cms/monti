import { Banner, DetailItem, DetailList, Field, Input, Skeleton } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { configQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession, sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { LeaveGuard } from "../../../shared/lib/leave-guard.ts";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { SaveActions } from "./form-actions.tsx";
import { reportSettingsWriteError, SettingsLoadError } from "./settings-load-error.tsx";
import { SettingsTabBody } from "./settings-tab-body.tsx";
import { InShell, type ShellSlot } from "./shell-slot.tsx";
import { useLeaveCheck } from "./use-leave-check.tsx";
import { useMountedRef } from "./use-mounted-ref.ts";

export interface SiteTabProps {
	onNotify: (message: string) => void;
	leaveGuard?: LeaveGuard;
	/** 화면 머리 오른쪽. 변경 상태와 `되돌리기` · `저장`이 선다. */
	headerSlot: ShellSlot;
}

/** 설정 > 사이트 탭. 개발 서버(`config.dev === true`)에서만 사이트 이름 수정·되돌리기·저장·이탈 보호를 연다. */
export function SiteTab({ onNotify, leaveGuard, headerSlot }: SiteTabProps) {
	const formId = useId();
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.config");
	const mountedRef = useMountedRef();
	const configQuery = useQuery(configQueries.get(client));

	const savedName = configQuery.data?.name ?? "";
	const isDev = configQuery.data?.dev === true;

	const [draft, setDraft] = useState(savedName);
	const [nameError, setNameError] = useState<string | null>(null);
	const [serverError, setServerError] = useState<string | null>(null);

	const prevSavedRef = useRef(savedName);
	const dirty = isDev && configQuery.data !== undefined && draft !== savedName;
	const leave = useLeaveCheck(leaveGuard, dirty && !lock.pending);

	useEffect(() => {
		if (prevSavedRef.current === savedName) return;
		const wasClean = draft === prevSavedRef.current;
		prevSavedRef.current = savedName;
		if (wasClean) setDraft(savedName);
	}, [draft, savedName]);

	if (configQuery.data === undefined) {
		if (configQuery.isError) {
			return <SettingsLoadError onRetry={() => void configQuery.refetch()} />;
		}
		return (
			<SettingsTabBody>
				<Skeleton corner="control" height="control" motion="delayed" />
			</SettingsTabBody>
		);
	}

	const handleSubmit = (event: React.FormEvent) => {
		event.preventDefault();
		if (!isDev || lock.pending) return;
		const trimmed = draft.trim();
		if (trimmed.length === 0) {
			setNameError(m.settings.site.nameRequired);
			return;
		}
		const epochAtStart = sessionEpochOf(queryClient);
		void lock.run(async () => {
			if (mountedRef.current) {
				setNameError(null);
				setServerError(null);
			}
			try {
				await client.config.update({ name: trimmed });
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				if (mountedRef.current) {
					prevSavedRef.current = trimmed;
					setDraft(trimmed);
					leave.discard();
				}
				queryClient.setQueryData(configQueries.get(client).queryKey, (prev) =>
					prev ? { ...prev, name: trimmed } : prev,
				);
				await queryClient.invalidateQueries({ queryKey: configQueries.all });
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				onNotify(m.settings.saved);
			} catch (error) {
				reportSettingsWriteError({
					queryClient,
					epochAtStart,
					mounted: mountedRef.current,
					error,
					messages: m,
					onBanner: setServerError,
					onNotify,
				});
			}
		});
	};

	const handleRevert = () => {
		if (lock.pending) return;
		setDraft(savedName);
		setNameError(null);
		setServerError(null);
	};

	if (!isDev) {
		return (
			<SettingsTabBody>
				<DetailList fit="page">
					<DetailItem label={m.settings.site.name}>
						<span data-slot="settings-site-name-readonly">{savedName}</span>
					</DetailItem>
				</DetailList>
			</SettingsTabBody>
		);
	}

	return (
		<SettingsTabBody>
			<InShell slot={headerSlot}>
				<SaveActions form={formId} dirty={dirty} pending={lock.pending} onRevert={handleRevert} />
			</InShell>
			<form id={formId} className="flex max-w-160 flex-col gap-4" onSubmit={handleSubmit} noValidate>
				{serverError ? <Banner tone="error">{serverError}</Banner> : null}
				<Field label={m.settings.site.name} error={nameError ?? undefined}>
					<Input
						value={draft}
						placeholder={m.settings.site.namePlaceholder}
						disabled={lock.pending}
						onChange={(event) => {
							setDraft(event.target.value);
							setNameError(null);
							setServerError(null);
						}}
					/>
				</Field>
			</form>
			{leave.dialog}
		</SettingsTabBody>
	);
}
