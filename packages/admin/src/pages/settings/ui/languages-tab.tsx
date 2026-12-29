import { Badge, Button, Divider, Icon, Menu, MenuItem, MenuSeparator, PageSection, Skeleton } from "@monti-cms/ui";
import { Ellipsis } from "lucide-react";
import { Fragment, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { usePref } from "../../../shared/settings/prefs.ts";
import { localeDisplayName } from "../model/language-options.ts";
import { addLocale, makeSourceLocale, moveLocale, removeLocale } from "../model/settings-model.ts";
import { LanguageAdd } from "./language-add.tsx";
import { ConfigLoadBanner, SettingsLoadError } from "./settings-load-error.tsx";
import { SettingsTabBody } from "./settings-tab-body.tsx";
import type { SettingsWork } from "./use-settings-work.ts";

/** 설정 > 언어 탭. 개발 서버(`config.dev === true`)에서만 언어 추가 · 보조 언어 순서 이동 · 원문 지정 · 빼기를 제공한다. */
export function LanguagesTab({ work }: { work: SettingsWork }) {
	const m = useMessages().settings.languages;
	const { config, schema, isDev, pending, locales, changeLocales } = work;
	const [uiLocale] = usePref("language");
	const [isAdding, setAdding] = useState(false);

	if (schema.data === undefined) {
		if (schema.isError) return <SettingsLoadError onRetry={() => void schema.refetch()} />;
		return (
			<SettingsTabBody>
				<PageSection layout="split" title={m.title}>
					<Skeleton corner="control" height="control" motion="delayed" />
				</PageSection>
			</SettingsTabBody>
		);
	}

	return (
		<SettingsTabBody>
			<PageSection
				layout="split"
				title={m.title}
				actions={
					isDev ? (
						<LanguageAdd
							locales={locales}
							uiLocale={uiLocale}
							disabled={pending}
							open={isAdding}
							onOpenChange={setAdding}
							onAdd={(code) => {
								changeLocales((prev) => addLocale(prev, code));
								setAdding(false);
							}}
						/>
					) : undefined
				}
			>
				{config.data === undefined && config.isError ? (
					<ConfigLoadBanner onRetry={() => void config.refetch()} />
				) : null}
				<div className="flex flex-col">
					{locales.map((code, index) => {
						const isSource = index === 0;
						return (
							<Fragment key={code}>
								{index > 0 ? <Divider /> : null}
								<div
									data-slot="settings-locale-row"
									data-locale={code}
									// 읽기 전용이면 버튼 줄이 없어 첫 줄이 구역 제목과 나란히 선다.
									className={`flex items-center justify-between gap-3 ${isDev ? "min-h-11 py-2" : "py-3 first:pt-0"}`}
								>
									<div className="flex min-w-0 items-center gap-2">
										<span className="truncate font-medium text-ink text-type-control">
											{localeDisplayName(code, uiLocale) ?? code}
										</span>
										<span className="font-mono text-ink-soft text-type-caption">{code}</span>
										{isSource ? <Badge>{m.source}</Badge> : null}
									</div>
									{isDev ? (
										<Menu
											align="end"
											trigger={
												<Button variant="quiet" size="xs" iconOnly disabled={pending} aria-label={m.more(code)}>
													<Icon icon={Ellipsis} size="sm" />
												</Button>
											}
										>
											<MenuItem
												disabled={index <= 1}
												onClick={() => changeLocales((prev) => moveLocale(prev, code, -1))}
											>
												{m.up}
											</MenuItem>
											<MenuItem
												disabled={isSource || index >= locales.length - 1}
												onClick={() => changeLocales((prev) => moveLocale(prev, code, 1))}
											>
												{m.down}
											</MenuItem>
											{isSource ? null : (
												<MenuItem onClick={() => changeLocales((prev) => makeSourceLocale(prev, code))}>
													{m.makeSource}
												</MenuItem>
											)}
											<MenuSeparator />
											<MenuItem
												danger
												disabled={isSource || locales.length <= 1}
												onClick={() => changeLocales((prev) => removeLocale(prev, code))}
											>
												{m.remove(code)}
											</MenuItem>
										</Menu>
									) : null}
								</div>
							</Fragment>
						);
					})}
				</div>
			</PageSection>
		</SettingsTabBody>
	);
}
