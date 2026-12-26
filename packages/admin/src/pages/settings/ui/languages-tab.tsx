import {
	Badge,
	Banner,
	Button,
	ConfirmDialog,
	Divider,
	Field,
	Icon,
	Input,
	Menu,
	MenuItem,
	MenuSeparator,
	PageSection,
	Skeleton,
} from "@monti-cms/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ellipsis, Plus } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { configQueries, schemaQueries } from "../../../entities/schema/api/queries.ts";
import { isSameActiveSession, sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { useScopedWriteLock } from "../../../shared/lib/use-write-lock.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { addLocale, makeSourceLocale, moveLocale, removeLocale, validateNewLocale } from "../model/settings-model.ts";
import { reportSettingsWriteError, SettingsLoadError } from "./settings-load-error.tsx";

export interface LanguagesTabProps {
	onNotify: (message: string) => void;
}

function sameLocales(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((code, index) => code === b[index]);
}

function localeDisplayName(code: string, uiLocale: string): string | null {
	try {
		const names = new Intl.DisplayNames([uiLocale], { type: "language" });
		const label = names.of(code);
		return label && label.toLowerCase() !== code.toLowerCase() ? label : null;
	} catch {
		return null;
	}
}

/** 설정 > 언어 탭. 개발 서버(`config.dev === true`)에서만 언어 추가 · 보조 언어 순서 이동 · 원문 지정 · 빼기를 제공한다. */
export function LanguagesTab({ onNotify }: LanguagesTabProps) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages();
	const lock = useScopedWriteLock(queryClient, "settings.schema");
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);

	const schemaQuery = useQuery(schemaQueries.get(client));
	const configQuery = useQuery(configQueries.get(client));
	const [uiLocale] = usePref("language");
	const [newCode, setNewCode] = useState("");
	const [codeError, setCodeError] = useState<string | null>(null);
	const [serverError, setServerError] = useState<string | null>(null);
	const [sourceConfirm, setSourceConfirm] = useState<string | null>(null);
	const [removeConfirm, setRemoveConfirm] = useState<string | null>(null);

	if (schemaQuery.data === undefined) {
		if (schemaQuery.isError) {
			return <SettingsLoadError onRetry={() => void schemaQuery.refetch()} />;
		}
		return (
			<PageSection title={m.settings.languages.title}>
				<Skeleton corner="control" height="control" motion="delayed" />
			</PageSection>
		);
	}

	const schema = schemaQuery.data;
	const locales = schema.locales;
	const isDev = configQuery.data?.dev === true;
	const configLoadError = configQuery.data === undefined && configQuery.isError;

	const commitLocales = (transform: (latestLocales: readonly string[]) => string[], onSuccess?: () => void) => {
		if (!isDev) return;
		const epochAtStart = sessionEpochOf(queryClient);
		void lock.run(async () => {
			if (mountedRef.current) setServerError(null);
			try {
				const latest = await client.schema.get();
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				const nextLocales = transform(latest.locales);
				if (sameLocales(latest.locales, nextLocales)) {
					queryClient.setQueryData(schemaQueries.get(client).queryKey, latest);
					if (mountedRef.current) onSuccess?.();
					return;
				}
				const updated = await client.schema.update({ ...latest, locales: nextLocales });
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				queryClient.setQueryData(schemaQueries.get(client).queryKey, updated);
				await queryClient.invalidateQueries({ queryKey: schemaQueries.all });
				if (!isSameActiveSession(queryClient, epochAtStart)) return;
				if (mountedRef.current) onSuccess?.();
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

	const handleAdd = (event: React.FormEvent) => {
		event.preventDefault();
		if (!isDev || lock.pending) return;
		const checked = validateNewLocale(newCode, locales);
		if (!checked.ok) {
			const message =
				checked.reason === "empty"
					? m.settings.languages.codeEmpty
					: checked.reason === "duplicate"
						? m.settings.languages.codeDuplicate
						: m.settings.languages.codeInvalid;
			setCodeError(message);
			return;
		}
		setCodeError(null);
		commitLocales(
			(latestLocales) => {
				const rechecked = validateNewLocale(checked.code, latestLocales);
				return rechecked.ok ? addLocale(latestLocales, rechecked.code) : [...latestLocales];
			},
			() => setNewCode(""),
		);
	};

	return (
		<>
			<PageSection title={m.settings.languages.title}>
				{configLoadError ? (
					<Banner tone="error">
						<div className="flex items-center justify-between gap-2">
							<span>{m.settings.loadErrorTitle}</span>
							<Button variant="quiet" size="xs" onClick={() => void configQuery.refetch()}>
								{m.list.retry}
							</Button>
						</div>
					</Banner>
				) : null}
				{serverError ? <Banner tone="error">{serverError}</Banner> : null}
				<div className="flex flex-col">
					{locales.map((code, index) => {
						const label = localeDisplayName(code, uiLocale);
						const isSource = index === 0;
						return (
							<Fragment key={code}>
								{index > 0 ? <Divider /> : null}
								<div
									data-slot="settings-locale-row"
									data-locale={code}
									className="flex min-h-11 items-center justify-between gap-3 py-2"
								>
									<div className="flex min-w-0 items-center gap-2">
										<span className="truncate font-medium text-ink text-type-body">{label ?? code}</span>
										<span className="font-mono text-ink-soft text-type-caption">{code}</span>
										{isSource ? <Badge>{m.settings.languages.source}</Badge> : null}
									</div>
									{isDev ? (
										<Menu
											align="end"
											trigger={
												<Button
													variant="quiet"
													size="xs"
													iconOnly
													disabled={lock.pending}
													aria-label={m.settings.languages.more(code)}
												>
													<Icon icon={Ellipsis} size="sm" />
												</Button>
											}
										>
											<MenuItem
												disabled={lock.pending || index <= 1}
												onClick={() => commitLocales((latest) => moveLocale(latest, code, -1))}
											>
												{m.settings.languages.up}
											</MenuItem>
											<MenuItem
												disabled={lock.pending || isSource || index >= locales.length - 1}
												onClick={() => commitLocales((latest) => moveLocale(latest, code, 1))}
											>
												{m.settings.languages.down}
											</MenuItem>
											{isSource ? null : (
												<MenuItem disabled={lock.pending} onClick={() => setSourceConfirm(code)}>
													{m.settings.languages.makeSource}
												</MenuItem>
											)}
											<MenuSeparator />
											<MenuItem
												danger
												disabled={lock.pending || isSource || locales.length <= 1}
												onClick={() => setRemoveConfirm(code)}
											>
												{m.settings.languages.remove(code)}
											</MenuItem>
										</Menu>
									) : null}
								</div>
							</Fragment>
						);
					})}
				</div>

				{isDev ? (
					<form className="flex flex-col gap-3 pt-2" onSubmit={handleAdd} noValidate>
						<Field label={m.settings.languages.codeLabel} error={codeError ?? undefined}>
							<div className="flex items-center gap-2">
								<Input
									value={newCode}
									placeholder={m.settings.languages.codePlaceholder}
									disabled={lock.pending}
									onChange={(event) => {
										setNewCode(event.target.value);
										setCodeError(null);
										setServerError(null);
									}}
								/>
								<Button type="submit" variant="brand" disabled={lock.pending}>
									<Icon icon={Plus} size="sm" />
									{m.settings.languages.add}
								</Button>
							</div>
						</Field>
					</form>
				) : configQuery.data?.dev === false ? (
					<p className="m-0 text-ink-soft text-type-caption">{m.settings.devOnlyNote}</p>
				) : null}
			</PageSection>

			<ConfirmDialog
				open={sourceConfirm !== null}
				onOpenChange={(open) => {
					if (!open) setSourceConfirm(null);
				}}
				title={sourceConfirm ? m.settings.languages.makeSourceTitle(sourceConfirm) : ""}
				description={m.settings.languages.makeSourceNote}
				confirmLabel={m.settings.languages.makeSourceConfirm}
				cancelLabel={m.cancel}
				onConfirm={() => {
					const target = sourceConfirm;
					setSourceConfirm(null);
					if (target) commitLocales((latest) => makeSourceLocale(latest, target));
				}}
			/>

			<ConfirmDialog
				open={removeConfirm !== null}
				onOpenChange={(open) => {
					if (!open) setRemoveConfirm(null);
				}}
				title={removeConfirm ? m.settings.languages.removeTitle(removeConfirm) : ""}
				description={m.settings.languages.removeNote}
				confirmLabel={m.settings.languages.removeConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					const target = removeConfirm;
					setRemoveConfirm(null);
					if (target) commitLocales((latest) => removeLocale(latest, target));
				}}
			/>
		</>
	);
}
