import { Banner, Button, ConfirmDialog, Field, Input, PageSection, Skeleton } from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { configQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession, sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { LeaveCheck, LeaveGuard } from "../../../shared/lib/leave-guard.ts";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { reportSettingsWriteError, SettingsLoadError } from "./settings-load-error.tsx";

export interface SiteTabProps {
	onNotify: (message: string) => void;
	leaveGuard?: LeaveGuard;
}

/** 설정 > 사이트 탭. 개발 서버(`config.dev === true`)에서만 사이트 이름 수정·되돌리기·저장·이탈 보호를 연다. */
export function SiteTab({ onNotify, leaveGuard }: SiteTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.config");
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
	const configQuery = useQuery(configQueries.get(client));

	const savedName = configQuery.data?.name ?? "";
	const isDev = configQuery.data?.dev === true;

	const [draft, setDraft] = useState(savedName);
	const [nameError, setNameError] = useState<string | null>(null);
	const [serverError, setServerError] = useState<string | null>(null);
	const [leaveOpen, setLeaveOpen] = useState(false);

	const prevSavedRef = useRef(savedName);
	const dirty = isDev && configQuery.data !== undefined && draft !== savedName;
	const dirtyRef = useRef(dirty && !lock.pending);
	dirtyRef.current = dirty && !lock.pending;

	useEffect(() => {
		if (prevSavedRef.current === savedName) return;
		const wasClean = draft === prevSavedRef.current;
		prevSavedRef.current = savedName;
		if (wasClean) setDraft(savedName);
	}, [draft, savedName]);

	const leaveWaiting = useRef<{ promise: Promise<boolean>; resolve: (ok: boolean) => void } | null>(null);
	useEffect(() => () => leaveWaiting.current?.resolve(false), []);

	const confirmLeave = useCallback(() => {
		if (!dirtyRef.current) return Promise.resolve(true);
		if (!leaveWaiting.current) {
			let resolve: (ok: boolean) => void = () => undefined;
			const promise = new Promise<boolean>((done) => {
				resolve = done;
			});
			leaveWaiting.current = { promise, resolve };
			setLeaveOpen(true);
		}
		return leaveWaiting.current.promise;
	}, []);

	const answerLeave = (leave: boolean) => {
		setLeaveOpen(false);
		if (leave) dirtyRef.current = false;
		const pending = leaveWaiting.current;
		leaveWaiting.current = null;
		pending?.resolve(leave);
	};

	const leaveCheck = useMemo<LeaveCheck>(() => ({ losesWork: () => dirtyRef.current, confirmLeave }), [confirmLeave]);
	useEffect(() => (leaveGuard ? leaveGuard.watch(leaveCheck) : undefined), [leaveGuard, leaveCheck]);

	if (configQuery.data === undefined) {
		if (configQuery.isError) {
			return <SettingsLoadError onRetry={() => void configQuery.refetch()} />;
		}
		return (
			<PageSection title={m.settings.site.nameTitle}>
				<Skeleton corner="control" height="control" motion="delayed" />
			</PageSection>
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
					dirtyRef.current = false;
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

	return (
		<>
			<PageSection title={m.settings.site.nameTitle}>
				{isDev ? (
					<form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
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
						<div className="flex items-center gap-2">
							<Button type="submit" variant="brand" disabled={!dirty || lock.pending}>
								{m.settings.save}
							</Button>
							<Button type="button" variant="quiet" disabled={!dirty || lock.pending} onClick={handleRevert}>
								{m.settings.revert}
							</Button>
						</div>
					</form>
				) : (
					<div className="flex flex-col gap-1.5">
						<p data-slot="settings-site-name-readonly" className="m-0 font-medium text-ink text-type-body">
							{savedName}
						</p>
						<p className="m-0 text-ink-soft text-type-caption">{m.settings.devOnlyNote}</p>
					</div>
				)}
			</PageSection>
			<ConfirmDialog
				open={leaveOpen}
				onOpenChange={(open) => {
					if (!open) answerLeave(false);
				}}
				title={m.editor.leaveTitle}
				description={m.editor.leaveNote}
				confirmLabel={m.editor.leaveConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => answerLeave(true)}
			/>
		</>
	);
}
