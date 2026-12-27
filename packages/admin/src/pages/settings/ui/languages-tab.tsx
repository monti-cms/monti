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
import { useQuery } from "@tanstack/react-query";
import { Ellipsis, Plus } from "lucide-react";
import { Fragment, useState } from "react";
import { configQueries, schemaQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { addLocale, makeSourceLocale, moveLocale, removeLocale, validateNewLocale } from "../model/settings-model.ts";
import { ConfigLoadBanner, SettingsLoadError } from "./settings-load-error.tsx";
import { useSchemaWrite } from "./use-schema-write.ts";

export interface LanguagesTabProps {
	onNotify: (message: string) => void;
}

/** 확인 창이 물은 언어와, 창을 열 때 보던 목록. */
interface LocaleConfirm {
	code: string;
	locales: readonly string[];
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
	const m = useMessages();
	const { pending, write } = useSchemaWrite(onNotify);

	const schemaQuery = useQuery(schemaQueries.get(client));
	const configQuery = useQuery(configQueries.get(client));
	const [uiLocale] = usePref("language");
	const [newCode, setNewCode] = useState("");
	const [codeError, setCodeError] = useState<string | null>(null);
	const [serverError, setServerError] = useState<string | null>(null);
	const [sourceConfirm, setSourceConfirm] = useState<LocaleConfirm | null>(null);
	const [removeConfirm, setRemoveConfirm] = useState<LocaleConfirm | null>(null);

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

	/** `base`는 사용자가 보고 고친 목록이다. 그사이 다른 수정이 먼저 저장됐으면 서버가 `CONFLICT`로 거절한다. */
	const commitLocales = (base: readonly string[], next: string[], onSaved?: () => void) => {
		if (!isDev || sameLocales(base, next)) return;
		write({ locales: next, expected: { locales: [...base] } }, { onSaved, onError: setServerError });
	};

	const handleAdd = (event: React.FormEvent) => {
		event.preventDefault();
		if (!isDev || pending) return;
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
		commitLocales(locales, addLocale(locales, checked.code), () => setNewCode(""));
	};

	return (
		<>
			<PageSection title={m.settings.languages.title}>
				{configLoadError ? <ConfigLoadBanner onRetry={() => void configQuery.refetch()} /> : null}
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
													disabled={pending}
													aria-label={m.settings.languages.more(code)}
												>
													<Icon icon={Ellipsis} size="sm" />
												</Button>
											}
										>
											<MenuItem
												disabled={pending || index <= 1}
												onClick={() => commitLocales(locales, moveLocale(locales, code, -1))}
											>
												{m.settings.languages.up}
											</MenuItem>
											<MenuItem
												disabled={pending || isSource || index >= locales.length - 1}
												onClick={() => commitLocales(locales, moveLocale(locales, code, 1))}
											>
												{m.settings.languages.down}
											</MenuItem>
											{isSource ? null : (
												<MenuItem disabled={pending} onClick={() => setSourceConfirm({ code, locales })}>
													{m.settings.languages.makeSource}
												</MenuItem>
											)}
											<MenuSeparator />
											<MenuItem
												danger
												disabled={pending || isSource || locales.length <= 1}
												onClick={() => setRemoveConfirm({ code, locales })}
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
									disabled={pending}
									onChange={(event) => {
										setNewCode(event.target.value);
										setCodeError(null);
										setServerError(null);
									}}
								/>
								<Button type="submit" variant="brand" disabled={pending}>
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
				title={sourceConfirm ? m.settings.languages.makeSourceTitle(sourceConfirm.code) : ""}
				description={m.settings.languages.makeSourceNote}
				confirmLabel={m.settings.languages.makeSourceConfirm}
				cancelLabel={m.cancel}
				onConfirm={() => {
					const target = sourceConfirm;
					setSourceConfirm(null);
					if (target) commitLocales(target.locales, makeSourceLocale(target.locales, target.code));
				}}
			/>

			<ConfirmDialog
				open={removeConfirm !== null}
				onOpenChange={(open) => {
					if (!open) setRemoveConfirm(null);
				}}
				title={removeConfirm ? m.settings.languages.removeTitle(removeConfirm.code) : ""}
				description={m.settings.languages.removeNote}
				confirmLabel={m.settings.languages.removeConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={() => {
					const target = removeConfirm;
					setRemoveConfirm(null);
					if (target) commitLocales(target.locales, removeLocale(target.locales, target.code));
				}}
			/>
		</>
	);
}
