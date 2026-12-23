import { LocaleMenu, MenuItem, MenuSeparator, Submenu } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { localeItems } from "../model/translation-model.ts";
import type { EditorTranslation } from "./use-editor-translation.ts";

interface LocaleSwitcherProps {
	entry: Pick<Entry, "id" | "locales" | "source_locale">;
	/** 지금 보는 언어. 아직 번역하지 않은 언어일 수 있다. */
	value: string;
	siteLocales: readonly string[];
	disabled?: boolean;
	onOpen: (locale: string) => void;
	onAdd?: (locale: string) => void;
	onSetSource?: () => void;
	onRemove?: () => void;
}

/** 이 글의 언어 메뉴. 번역 언어마다 원문이 바뀐 곳의 수를 함께 보인다. */
export function LocaleSwitcher({ entry, value, siteLocales, onOpen, ...actions }: LocaleSwitcherProps) {
	const m = useMessages();
	const client = useAdminClient();
	const counts = useQuery(entryQueries.translationCounts(client, entry.id));
	return (
		<LocaleMenu
			locales={localeItems([...siteLocales], entry.locales, counts.data ?? [])}
			value={value}
			sourceLocale={entry.source_locale}
			onValueChange={onOpen}
			labels={m.editor.translation.menu}
			{...actions}
		/>
	);
}

/** 편집 중인 글의 언어 메뉴. 발행본 보기에서는 언어를 바꿔 보기만 한다. */
export function EditorLocaleMenu({ translation }: { translation: EditorTranslation }) {
	const { entry, locales, readOnly, siteLocales, actionPending } = translation;
	if (entry === null) return null;
	const manage = readOnly
		? {}
		: { onAdd: locales.addLocale, onSetSource: locales.askSetSource, onRemove: locales.askRemove };
	return (
		<LocaleSwitcher
			entry={entry}
			value={entry.locale}
			siteLocales={siteLocales}
			disabled={locales.adding || actionPending}
			onOpen={locales.openLocale}
			{...manage}
		/>
	);
}

/**
 * 본문 없는 항목 상세 패널의 발행 보조 메뉴에 서는 이 항목의 언어 관리: 없는 언어의 `언어 추가`, 번역 언어에서의
 * `원문 언어로 바꾸기` · `이 언어 지우기`와 뒤따르는 구분선. 보일 항목이 없으면 그리지 않는다. 언어 전환은 목록 상태 줄의 언어 메뉴가 맡는다. 확인 창은 언어 메뉴와 같다.
 */
export function SideLocaleMenuItems({ translation }: { translation: EditorTranslation }) {
	const m = useMessages();
	const { entry, locales, siteLocales, actionPending } = translation;
	if (entry === null) return null;
	const t = m.editor.translation.menu;
	const missing = siteLocales.filter((code) => entry.locales[code] === undefined);
	const busy = locales.adding || actionPending;
	const translated = entry.locale !== entry.source_locale;
	if (missing.length === 0 && !translated) return null;
	return (
		<>
			{missing.length > 0 ? (
				<Submenu label={t.add}>
					{missing.map((code) => (
						<MenuItem key={code} disabled={busy} onClick={() => void locales.addLocale(code)}>
							{localeName(code, code)}
						</MenuItem>
					))}
				</Submenu>
			) : null}
			{translated ? (
				<>
					<MenuItem disabled={busy} onClick={locales.askSetSource}>
						{t.setSource}
					</MenuItem>
					<MenuItem danger disabled={busy} onClick={locales.askRemove}>
						{t.remove}
					</MenuItem>
				</>
			) : null}
			<MenuSeparator />
		</>
	);
}
