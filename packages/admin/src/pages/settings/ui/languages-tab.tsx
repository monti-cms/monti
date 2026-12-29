import {
	Badge,
	Banner,
	Button,
	ConfirmDialog,
	Divider,
	Icon,
	Menu,
	MenuItem,
	MenuSeparator,
	PageSection,
	Skeleton,
} from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Ellipsis } from "lucide-react";
import { Fragment, useState } from "react";
import { configQueries, schemaQueries } from "../../../entities/schema/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { localeDisplayName } from "../model/language-options.ts";
import { addLocale, makeSourceLocale, moveLocale, removeLocale } from "../model/settings-model.ts";
import { LanguageAdd } from "./language-add.tsx";
import { ConfigLoadBanner, SettingsLoadError } from "./settings-load-error.tsx";
import { SettingsTabBody } from "./settings-tab-body.tsx";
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

/** 설정 > 언어 탭. 개발 서버(`config.dev === true`)에서만 언어 추가 · 보조 언어 순서 이동 · 원문 지정 · 빼기를 제공한다. */
export function LanguagesTab({ onNotify }: LanguagesTabProps) {
	const client = useAdminClient();
	const m = useMessages();
	const { pending, write } = useSchemaWrite(onNotify);

	const schemaQuery = useQuery(schemaQueries.get(client));
	const configQuery = useQuery(configQueries.get(client));
	const [uiLocale] = usePref("language");
	const [isAdding, setAdding] = useState(false);
	const [serverError, setServerError] = useState<string | null>(null);
	const [sourceConfirm, setSourceConfirm] = useState<LocaleConfirm | null>(null);
	const [removeConfirm, setRemoveConfirm] = useState<LocaleConfirm | null>(null);

	if (schemaQuery.data === undefined) {
		if (schemaQuery.isError) {
			return <SettingsLoadError onRetry={() => void schemaQuery.refetch()} />;
		}
		return (
			<SettingsTabBody>
				<PageSection title={m.settings.languages.title}>
					<Skeleton corner="control" height="control" motion="delayed" />
				</PageSection>
			</SettingsTabBody>
		);
	}

	const schema = schemaQuery.data;
	const locales = schema.locales;
	const isDev = configQuery.data?.dev === true;
	const configLoadError = configQuery.data === undefined && configQuery.isError;

	/** `base`는 사용자가 보고 고친 목록이다. 그사이 다른 수정이 먼저 저장됐으면 서버가 `CONFLICT`로 거절한다. */
	const commitLocales = (base: readonly string[], next: string[], onSaved?: () => void) => {
		if (!isDev || sameLocales(base, next)) return;
		void write({ locales: next, expected: { locales: [...base] } }, { onSaved, onError: setServerError });
	};

	return (
		<SettingsTabBody>
			<PageSection
				title={m.settings.languages.title}
				actions={
					isDev ? (
						<LanguageAdd
							locales={locales}
							uiLocale={uiLocale}
							pending={pending}
							serverError={serverError}
							open={isAdding}
							onOpenChange={(open) => {
								setAdding(open);
								setServerError(null);
							}}
							onAdd={(code) => commitLocales(locales, addLocale(locales, code), () => setAdding(false))}
						/>
					) : undefined
				}
			>
				{configLoadError ? <ConfigLoadBanner onRetry={() => void configQuery.refetch()} /> : null}
				{serverError && !isAdding ? <Banner tone="error">{serverError}</Banner> : null}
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
										<span className="truncate font-medium text-ink text-type-control">{label ?? code}</span>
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
		</SettingsTabBody>
	);
}
