import { Button, EditorTopbar, EmptyState, FloatingPanel, StatusBar } from "@monti-cms/ui";
import { type ReactNode, useState } from "react";
import type { Entry } from "../../../data/types.ts";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { LocaleSwitcher } from "./locale-switcher.tsx";
import type { EditorToast } from "./notice-text.ts";
import { PlainSource } from "./source-content.tsx";
import { TopbarTitle } from "./topbar-title.tsx";
import { SourceFrame } from "./translation-frame.tsx";
import { useAddLocale } from "./use-add-locale.ts";

interface UntranslatedProps {
	/** 원문 작업본. */
	source: Entry;
	/** 아직 번역이 없는 언어. 사이트에서 쓰지 않는 언어일 수 있다. */
	locale: string;
	siteLocales: readonly string[];
	titleKey: string;
	onBack: () => void;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

/** 번역 시작 안내와 언어 메뉴. 번역은 사람이 누를 때만 만든다. 만들면 같은 화면이 그대로 편집 화면이 된다. */
function useStartTranslation({ source, locale, siteLocales, titleKey, onOpenEntry, pushToast }: UntranslatedProps) {
	const m = useMessages();
	const { translation: t } = m.editor;
	const { pending, add } = useAddLocale(source.id, pushToast);
	const open = (next: string) => onOpenEntry({ id: source.id, locale: next });
	const known = siteLocales.includes(locale);
	const start = known ? (
		<Button variant="primary" size="md" disabled={pending} onClick={() => void add(locale)}>
			{t.start}
		</Button>
	) : undefined;
	return {
		title: String(source.fields[titleKey] ?? "") || m.list.untitled,
		notice: <EmptyState title={known ? t.startTitle(localeName(locale, locale)) : t.unknownLocale} action={start} />,
		menu: (
			<LocaleSwitcher
				entry={source}
				value={locale}
				siteLocales={siteLocales}
				disabled={pending}
				onOpen={open}
				onAdd={(next) => void add(next, next === locale ? {} : { added: () => open(next) })}
			/>
		),
	};
}

/** 번역이 없는 언어로 연 글: 왼쪽에 원문, 오른쪽에 `번역 시작하기`. */
export function UntranslatedEntry({ aiLauncher, ...props }: UntranslatedProps & { aiLauncher?: ReactNode }) {
	const m = useMessages();
	const { title, notice, menu } = useStartTranslation(props);
	const [open, setOpen] = useState(true);
	const { source, onBack } = props;
	return (
		<div className={`flex h-full min-h-0 flex-1 flex-col bg-frame px-2 pt-2 ${aiLauncher ? "pb-0" : "pb-2"}`}>
			<div data-monti-surface="block" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-block bg-block">
				<EditorTopbar onBack={onBack} backLabel={m.editor.back} title={<TopbarTitle folders={[]} title={title} />} />
				<SourceFrame
					sourceLocale={source.source_locale}
					source={<PlainSource title={title} body={source.body} />}
					open={open}
					onOpenChange={setOpen}
					menu={menu}
				>
					<div className="flex flex-1 items-center justify-center p-8">{notice}</div>
				</SourceFrame>
			</div>
			{aiLauncher ? <StatusBar assistant={aiLauncher} /> : null}
		</div>
	);
}

/** 번역이 없는 언어로 연 본문 없는 항목: 상세 패널에 원문 제목과 `번역 시작하기`. */
export function UntranslatedSidePanel(props: UntranslatedProps) {
	const m = useMessages();
	const { title, notice, menu } = useStartTranslation(props);
	return (
		<FloatingPanel width="md" title={title} closeLabel={m.editor.panel.closeDetail} onClose={props.onBack}>
			{menu}
			<div className="flex justify-center py-8">{notice}</div>
		</FloatingPanel>
	);
}
