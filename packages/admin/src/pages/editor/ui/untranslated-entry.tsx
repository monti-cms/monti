import { Button, EditorTopbar, EmptyState, FloatingPanel, StatusBar } from "@monti-cms/ui";
import { type ReactNode, useState } from "react";
import type { Collection, Entry } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMediaNames } from "../../../entities/media/ui/media-library.tsx";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { mediaIdsInValue, sourceValueText } from "../model/source-value.ts";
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
function useStartTranslation(
	{ source, locale, siteLocales, titleKey, onOpenEntry, pushToast }: UntranslatedProps,
	menuSize: "sm" | "md" = "sm",
) {
	const m = useMessages();
	const { translation: t } = m.editor;
	const { pending, add } = useAddLocale(source.id, pushToast);
	const open = (next: string) => onOpenEntry({ id: source.id, locale: next });
	const known = siteLocales.includes(locale);
	const targetName = localeName(locale, locale);
	const start = known ? (
		<Button variant="primary" size="md" disabled={pending} onClick={() => void add(locale)}>
			{t.start}
		</Button>
	) : undefined;
	return {
		title: String(source.fields[titleKey] ?? "") || m.list.untitled,
		notice: <EmptyState title={known ? t.startTitle(targetName) : t.unknownLocale} action={start} />,
		menu: (
			<LocaleSwitcher
				entry={source}
				value={locale}
				siteLocales={siteLocales}
				size={menuSize}
				disabled={pending}
				onOpen={open}
				onAdd={(next) => void add(next, next === locale ? {} : { added: () => open(next) })}
			/>
		),
	};
}

/** 번역이 없는 언어로 연 글: 상단바에 언어 메뉴, 왼쪽에 원문, 오른쪽에 `번역 시작하기`. */
export function UntranslatedEntry({ aiLauncher, ...props }: UntranslatedProps & { aiLauncher?: ReactNode }) {
	const m = useMessages();
	const { title, notice, menu } = useStartTranslation(props, "md");
	const [open, setOpen] = useState(true);
	const { source, onBack } = props;
	return (
		<div className={`flex h-full min-h-0 flex-1 flex-col bg-frame px-2 pt-2 ${aiLauncher ? "pb-0" : "pb-2"}`}>
			<div data-monti-surface="block" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-block bg-block">
				<EditorTopbar
					onBack={onBack}
					backLabel={m.editor.back}
					title={<TopbarTitle folders={[]} title={title} />}
					actions={menu}
				/>
				<SourceFrame
					sourceLocale={source.source_locale}
					source={<PlainSource title={title} body={source.body} />}
					open={open}
					onOpenChange={setOpen}
				>
					<div className="flex flex-1 items-center justify-center p-8">{notice}</div>
				</SourceFrame>
			</div>
			{aiLauncher ? <StatusBar assistant={aiLauncher} /> : null}
		</div>
	);
}

/** 번역이 없는 언어로 연 본문 없는 항목: 패널 헤더에 언어 메뉴, 본문에 원문 내용 요약 카드 + 번역 시작 안내. */
export function UntranslatedSidePanel({
	collection,
	relationsByCollection = {},
	...props
}: UntranslatedProps & { collection?: Collection; relationsByCollection?: Record<string, readonly Entry[]> }) {
	const m = useMessages();
	const { translation: t } = m.editor;
	const { title, notice, menu } = useStartTranslation(props);
	const sourceLocaleName = localeName(props.source.source_locale, props.source.source_locale);
	const fieldEntries = Object.entries(collection?.fields ?? {});
	const mediaIds = fieldEntries.flatMap(([key, field]) => mediaIdsInValue(field, props.source.fields[key]));
	const mediaNames = useMediaNames(mediaIds);
	const relatedEntries = Object.values(relationsByCollection).flat();
	const words = {
		yes: m.list.booleanYes,
		no: m.list.booleanNo,
		empty: t.emptyValue,
		missingEntry: t.missingEntry,
		missingMedia: m.media.missing,
		date: t.dateTime,
		entryTitles: new Map(relatedEntries.map((entry) => [entry.id, titleOf(entry) || m.list.untitled])),
		mediaNames,
	};
	const fieldRows = fieldEntries.map(([key, field]) => ({
		key,
		label: field.label ?? key,
		value: sourceValueText(field, props.source.fields[key], words),
	}));

	return (
		<FloatingPanel
			width="md"
			title={title}
			headerActions={menu}
			closeLabel={m.editor.panel.closeDetail}
			onClose={props.onBack}
		>
			<div className="flex flex-col gap-4">
				<div className="flex flex-col gap-2.5 rounded-around-2 border border-line-soft bg-fill p-3.5">
					<div className="flex items-center justify-between gap-2">
						<span className="font-semibold text-ink-soft text-type-caption">{t.sourcePreview(sourceLocaleName)}</span>
						<span className="text-ink-soft text-type-caption">{t.readOnlyLabel}</span>
					</div>
					<dl className="m-0 flex flex-col gap-2">
						{fieldRows.map((row) => (
							<div key={row.key} className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-2">
								<dt className="truncate text-ink-soft text-type-caption">{row.label}</dt>
								<dd className="m-0 break-words font-medium text-ink text-type-body">{row.value}</dd>
							</div>
						))}
						{props.source.slug ? (
							<div className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-2">
								<dt className="truncate text-ink-soft text-type-caption">{m.editor.panel.slug}</dt>
								<dd className="m-0 break-words font-mono text-ink-soft text-type-caption">{props.source.slug}</dd>
							</div>
						) : null}
					</dl>
				</div>

				{notice}
			</div>
		</FloatingPanel>
	);
}
