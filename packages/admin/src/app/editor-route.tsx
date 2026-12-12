import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { Block, Doc, Entry, PublicationState } from "../data/types.ts";
import { useMessages } from "../i18n/i18n.tsx";
import { type EditorSuggestion, EntryEditorView, type EntrySettings } from "../screens/entry-editor/view.tsx";
import { PlaceholderView } from "../screens/placeholder/view.tsx";
import { AiLauncher } from "./ai-dock.tsx";
import {
	blankEntry,
	blockText,
	editorBlocks,
	latestOf,
	localeName,
	NEW_ENTRY,
	relationNames,
	titleOf,
	useFixtures,
	withText,
} from "./demo.tsx";

// 글 편집의 데모 컨테이너: fixture의 글 하나로 편집 상태를 열고, 발행 · 되돌리기 · AI 제안 · 충돌 비교를 이 화면 안에서 흉내 낸다.
// 저장은 하지 않는다(서버가 오면 Operation이 맡는다). 언어는 주소(`?locale`)에 둔다.

const TOAST_MS = 2400;
const ROOT_FOLDER = "root";

export function EntryEditorRoute() {
	const fixtures = useFixtures();
	const messages = useMessages();
	const { collection, id } = useParams({ from: "/c/$collection/$id" });
	const search = useSearch({ from: "/c/$collection/$id" });
	const entry =
		id === NEW_ENTRY
			? blankEntry(fixtures, collection, search.template)
			: fixtures.entries.find((candidate) => candidate.id === id && candidate.collection === collection);
	if (entry === undefined) return <PlaceholderView title={messages.pages.entry} note={messages.errors.NOT_FOUND} />;
	return <EntryEditor key={`${entry.id}:${search.template ?? ""}`} entry={entry} />;
}

function EntryEditor({ entry }: { entry: Entry }) {
	const fixtures = useFixtures();
	const messages = useMessages();
	const t = messages.editor;
	const navigate = useNavigate();
	const search = useSearch({ from: "/c/$collection/$id" });
	const original = entry.body ?? { blocks: [] };

	const [title, setTitle] = useState(titleOf(entry));
	const [blocks, setBlocks] = useState<Block[]>(original.blocks);
	const [states, setStates] = useState<Record<string, PublicationState>>(entry.locales);
	const [mode, setMode] = useState<"edit" | "preview">("edit");
	const [settingsOpen, setSettingsOpen] = useState(true);
	const [conflict, setConflict] = useState<{ mine: Doc; latest: Doc } | undefined>(undefined);
	const [settings, setSettings] = useState<EntrySettings>(() => settingsOf(fixtures, entry));
	const [suggestion, setSuggestion] = useState<EditorSuggestion | undefined>(() =>
		entry.id === NEW_ENTRY ? undefined : suggestionOf(original.blocks, t.suggestionLabel),
	);
	const [toast, setToast] = useState<string | undefined>(undefined);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const locale = search.locale !== undefined && search.locale in states ? search.locale : entry.source_locale;
	const status = states[locale] ?? "draft";
	const notify = (message: string) => {
		setToast(message);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setToast(undefined), TOAST_MS);
	};
	/** 발행본이 있는 언어를 고치면 `바뀜`이 된다. */
	const touched = () => setStates((prev) => (prev[locale] === "published" ? { ...prev, [locale]: "changed" } : prev));
	const setLocale = (code: string) =>
		navigate({
			to: "/c/$collection/$id",
			params: { collection: entry.collection, id: entry.id },
			search: { ...search, locale: code === entry.source_locale ? undefined : code },
		});
	const nextLocale = fixtures.schema.locales.find((code) => !(code in states));
	const images = fixtures.media.filter((file) => file.mime_type.startsWith("image/"));

	return (
		<EntryEditorView
			title={title}
			onTitleChange={(next) => {
				setTitle(next);
				touched();
			}}
			status={status}
			savedHint={t.saved}
			locales={Object.entries(states).map(([code, state]) => ({
				code,
				label: localeName(code, code),
				status: state,
			}))}
			locale={locale}
			onLocaleChange={setLocale}
			onAddLocale={
				nextLocale === undefined
					? undefined
					: () => {
							setStates((prev) => ({ ...prev, [nextLocale]: "draft" }));
							setLocale(nextLocale);
						}
			}
			blocks={editorBlocks(blocks)}
			onBlockChange={(blockId, text) => {
				setBlocks((prev) => prev.map((block) => (block.id === blockId ? withText(block, text) : block)));
				touched();
			}}
			preview={{ blocks }}
			media={fixtures.media}
			mode={mode}
			onModeChange={setMode}
			settingsOpen={settingsOpen}
			onSettingsOpenChange={setSettingsOpen}
			settings={settings}
			onSettingsChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
			folderOptions={[
				{ value: ROOT_FOLDER, label: t.panel.noFolder },
				...fixtures.folders
					.filter((folder) => folder.scope === entry.collection)
					.map((folder) => ({ value: folder.id, label: folder.name })),
			]}
			authorOptions={fixtures.entries
				.filter((person) => person.collection === "people")
				.map((person) => ({ value: person.id, label: titleOf(person) }))}
			onCoverChange={
				images.length === 0
					? undefined
					: () => {
							const at = images.findIndex((file) => file.url === settings.cover?.url);
							const next = images[(at + 1) % images.length];
							if (next !== undefined)
								setSettings((prev) => ({ ...prev, cover: { url: next.url, name: next.filename } }));
						}
			}
			suggestion={suggestion}
			onSuggestionApply={() => {
				if (suggestion === undefined) return;
				setBlocks((prev) =>
					prev.map((block) => (block.id === suggestion.blockId ? withText(block, suggestion.after) : block)),
				);
				setSuggestion(undefined);
				touched();
				notify(t.applied);
			}}
			onSuggestionReject={() => setSuggestion(undefined)}
			conflict={conflict}
			onConflictOpen={() => setConflict({ mine: { blocks }, latest: latestOf({ blocks: original.blocks }) })}
			onConflictResolve={(choice) => {
				if (choice === "latest" && conflict !== undefined) setBlocks(conflict.latest.blocks);
				if (choice === "mine") notify(t.saved);
				setConflict(undefined);
			}}
			onPublish={() => {
				setStates((prev) => ({ ...prev, [locale]: "published" }));
				notify(t.published);
			}}
			onRevert={() => {
				setBlocks(original.blocks);
				setTitle(titleOf(entry));
				setStates((prev) => ({ ...prev, [locale]: entry.locales[locale] === "changed" ? "published" : prev[locale] }));
				notify(t.reverted);
			}}
			onBack={() => navigate({ to: "/c/$collection", params: { collection: entry.collection } })}
			toast={toast}
			headerEnd={<AiLauncher />}
		/>
	);
}

/** 글의 칸들로 `글 설정` 패널의 처음 값을 만든다. 태그에는 AI가 권하는 태그 하나가 덧붙는다. */
function settingsOf(fixtures: ReturnType<typeof useFixtures>, entry: Entry): EntrySettings {
	const summary = String(entry.fields.summary ?? "");
	const cover = fixtures.media.find((file) => file.id === entry.fields.cover);
	const tagIds = Array.isArray(entry.fields.tags) ? (entry.fields.tags as string[]) : [];
	const tags = tagIds.map((tagId) => ({ id: tagId, name: relationNames(fixtures, tagId)[0] ?? tagId }));
	const suggested = fixtures.entries.find((tag) => tag.collection === "tags" && !tagIds.includes(tag.id));
	return {
		slug: entry.slug ?? "",
		cover: cover === undefined ? null : { url: cover.url, name: cover.filename },
		summary,
		summaryAi: summary !== "",
		folder: entry.folder_id ?? ROOT_FOLDER,
		author: typeof entry.fields.author === "string" ? entry.fields.author : "",
		tags:
			entry.collection === "posts" && suggested !== undefined
				? [...tags, { id: suggested.id, name: titleOf(suggested), ai: true }]
				: tags,
		seoTitle: titleOf(entry),
		seoDescription: summary,
		hidden: false,
	};
}

/** 데모의 AI 제안: 첫 문단에 한 문장을 덧붙인다. 문단이 없으면 제안도 없다. */
function suggestionOf(blocks: readonly Block[], label: string): EditorSuggestion | undefined {
	const first = blocks.find((block) => block.type === "paragraph");
	if (first === undefined) return undefined;
	const before = blockText(first);
	return { blockId: first.id, label, before, after: `${before} 처음 읽는 사람도 따라올 수 있게 차근차근 적었습니다.` };
}
