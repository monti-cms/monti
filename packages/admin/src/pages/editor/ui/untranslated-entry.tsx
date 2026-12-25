import { Button, EditorShell, EditorTopbar, EmptyState, FloatingPanel, StatusDot } from "@monti-cms/ui";
import { useState } from "react";
import type { Collection, Entry, Schema } from "../../../data/types.ts";
import { StatusBarStart } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { LocaleSwitcher } from "./locale-switcher.tsx";
import type { EditorToast } from "./notice-text.ts";
import { EntryMetadataForm } from "./settings-panel.tsx";
import { PlainSource } from "./source-content.tsx";
import { SourceFrame, SourceHeader, SourceOpenButton, useSourcePane } from "./translation-frame.tsx";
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

/** 원문 제목과 `번역 시작하기`. 번역은 사람이 누를 때만 만든다. 만들면 같은 화면이 그대로 편집 화면이 된다. */
function useStartTranslation({ source, locale, siteLocales, titleKey, pushToast }: UntranslatedProps) {
	const m = useMessages();
	const { pending, add } = useAddLocale(source.id, pushToast, source);
	const known = siteLocales.includes(locale);
	return {
		title: String(source.fields[titleKey] ?? "") || m.list.untitled,
		/** 사이트에서 쓰는 언어인지. 아니면 번역을 시작할 수 없다. */
		known,
		start: known ? (
			<Button variant="primary" size="md" disabled={pending} onClick={() => void add(locale)}>
				{m.editor.translation.start}
			</Button>
		) : undefined,
		pending,
		add,
	};
}

/** 번역이 없는 언어로 연 글: 왼쪽에 원문, 오른쪽에 `번역 시작하기`, 하단 상태 줄에 언어 메뉴와 `미번역` 상태. */
export function UntranslatedEntry(props: UntranslatedProps) {
	const m = useMessages();
	const copy = usePublishCopy();
	const { translation: t } = m.editor;
	const { title, known, start, pending, add } = useStartTranslation(props);
	const [open, setOpen] = useState(true);
	const { source, locale, siteLocales, onBack, onOpenEntry } = props;
	const pane = useSourcePane(source.source_locale, setOpen);
	const openLocale = (next: string) => onOpenEntry({ id: source.id, locale: next });
	return (
		<EditorShell flushBottom>
			<StatusBarStart>
				<LocaleSwitcher
					entry={source}
					value={locale}
					siteLocales={siteLocales}
					disabled={pending}
					onOpen={openLocale}
					onAdd={(next) => void add(next, next === locale ? {} : { added: () => openLocale(next) })}
				/>
				{known ? <StatusDot status="untranslated" label={copy.statusLabels.untranslated} /> : null}
			</StatusBarStart>
			<EditorTopbar
				onBack={onBack}
				backLabel={m.editor.back}
				actions={open ? undefined : <SourceOpenButton {...pane.openProps} />}
			/>
			<SourceFrame
				source={<PlainSource title={title} body={source.body} />}
				header={<SourceHeader {...pane.closeProps} />}
				open={open}
			>
				<div className="flex flex-1 items-center justify-center p-8">
					<EmptyState title={known ? t.startTitle(localeName(locale, locale)) : t.unknownLocale} action={start} />
				</div>
			</SourceFrame>
		</EditorShell>
	);
}

const ignore = () => undefined;

/**
 * 번역이 없는 언어로 연 본문 없는 항목. 편집 폼(`EntrySideEditor`)과 같은 자리에 원문을 읽기 전용으로 보여, 번역을 시작해도 칸이 움직이지
 * 않는다: 글자 칸은 원문을 자리 표시로, 나머지 칸은 원문 값으로 채운다. 언어 전환은 목록 상태 줄의 언어 메뉴가 맡는다.
 */
export function UntranslatedSidePanel({
	schema,
	collection,
	relationsByCollection,
	...props
}: UntranslatedProps & {
	schema?: Schema;
	collection: Collection;
	relationsByCollection: Record<string, readonly Entry[]>;
}) {
	const m = useMessages();
	const copy = usePublishCopy();
	const { translation: t } = m.editor;
	const { title, known, start } = useStartTranslation(props);
	const { source, titleKey, onBack } = props;
	const values = Object.fromEntries(
		Object.entries(source.fields).map(([key, value]) => [key, collection.fields[key]?.type === "text" ? "" : value]),
	);
	return (
		<FloatingPanel
			width="md"
			title={title}
			closeLabel={m.editor.panel.closeDetail}
			onClose={onBack}
			headerActions={known ? <StatusDot status="untranslated" label={copy.statusLabels.untranslated} /> : undefined}
			footer={
				<div className="flex items-center justify-between gap-2">
					<span className="min-w-0 truncate text-ink-soft text-type-label">
						{t.sourceLabel(localeName(source.source_locale, source.source_locale))}
					</span>
					{start ?? <span className="text-ink-soft text-type-label">{t.unknownLocale}</span>}
				</div>
			}
		>
			<EntryMetadataForm
				schema={schema}
				collection={collection}
				slug={source.slug}
				fields={values}
				titleKey={titleKey}
				missingKeys={[]}
				relationsByCollection={relationsByCollection}
				disabled
				onSlugChange={ignore}
				onFieldChange={ignore}
				sourceValues={source.fields}
			/>
		</FloatingPanel>
	);
}
