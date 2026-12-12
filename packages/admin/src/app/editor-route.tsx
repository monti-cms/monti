import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { EditorNotFound, EditorView } from "../screens/editor/view.tsx";
import { useFixtures } from "./demo.tsx";
import { DEMO_CHAT, demoSuggestions, demoSummary } from "./demo-ai.ts";
import { shortDate } from "./format.ts";

const LANGUAGE_NAMES: Record<string, string> = { ko: "한국어", en: "English", ja: "日本語", de: "Deutsch" };

/** 편집기의 데모 컨테이너: 주소의 글과 언어를 fixture에서 찾고, 데모 AI 상태를 붙여 화면에 준다. */
export function EditorRoute() {
	const fixtures = useFixtures();
	const { collection, id } = useParams({ from: "/frame/c/$collection/$id" });
	const search = useSearch({ from: "/frame/c/$collection/$id" });
	const navigate = useNavigate({ from: "/c/$collection/$id" });
	const backHref = `#/c/${encodeURIComponent(collection)}`;
	const entry = fixtures.entries.find((item) => item.id === id && item.collection === collection);
	if (entry === undefined) return <EditorNotFound backHref={backHref} />;
	const locale = search.locale ?? entry.source_locale;
	const schemaFields = fixtures.schema.collections[collection]?.fields ?? {};
	const nameOf = (other: string) => {
		const found = fixtures.entries.find((item) => item.id === other);
		return String(found?.fields.title ?? found?.fields.name ?? "");
	};
	const people = fixtures.entries.filter((item) => item.collection === "people");
	const cover = fixtures.media.find((file) => file.id === entry.fields.cover);
	const tags = Array.isArray(entry.fields.tags) ? (entry.fields.tags as string[]) : [];
	const summarySuggestion = entry.fields.summary ? undefined : demoSummary(entry);
	return (
		<EditorView
			key={entry.id + locale}
			title={String(entry.fields.title ?? entry.fields.name ?? "")}
			backHref={backHref}
			locales={fixtures.schema.locales.map((code) => ({
				code,
				label: LANGUAGE_NAMES[code] ?? code.toUpperCase(),
				note: entry.locales[code] === undefined ? "번역 전" : undefined,
			}))}
			locale={locale}
			onLocale={(code) => navigate({ search: { locale: code === entry.source_locale ? undefined : code } })}
			doc={locale === entry.source_locale ? entry.body : undefined}
			media={fixtures.media}
			publishedOn={entry.published_at ? shortDate(entry.published_at) : undefined}
			suggestions={locale === entry.source_locale ? demoSuggestions(entry.body) : []}
			chat={DEMO_CHAT}
			slug={entry.slug ?? ""}
			slugPrefix={`/${collection}/`}
			urlHelp={`/${locale}/${collection}/${entry.slug ?? ""}`}
			cover={cover ? { src: cover.url, alt: cover.filename } : undefined}
			summary={String(entry.fields.summary ?? "")}
			summarySuggestion={"summary" in schemaFields ? summarySuggestion : undefined}
			folder={entry.folder_id ?? "none"}
			folders={[
				{ value: "none", label: "폴더 없음" },
				...fixtures.folders
					.filter((folder) => folder.scope === collection)
					.map((folder) => ({ value: folder.id, label: folder.name })),
			]}
			author={String(entry.fields.author ?? "")}
			authors={people.map((person) => ({ value: person.id, label: String(person.fields.name ?? "") }))}
			tags={tags.map((tag, index) => ({
				id: tag,
				label: nameOf(tag),
				ai: index === tags.length - 1 && !entry.fields.summary,
			}))}
		/>
	);
}
