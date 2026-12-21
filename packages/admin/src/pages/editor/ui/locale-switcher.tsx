import { LocaleMenu } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { localeItems } from "../model/translation-model.ts";
import type { EditorTranslation } from "./use-editor-translation.ts";

interface LocaleSwitcherProps {
	entry: Pick<Entry, "id" | "locales" | "source_locale">;
	/** 지금 보는 언어. 아직 번역하지 않은 언어일 수 있다. */
	value: string;
	siteLocales: readonly string[];
	size?: "sm" | "md";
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
export function EditorLocaleMenu({ translation, size = "sm" }: { translation: EditorTranslation; size?: "sm" | "md" }) {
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
			size={size}
			disabled={locales.adding || actionPending}
			onOpen={locales.openLocale}
			{...manage}
		/>
	);
}
