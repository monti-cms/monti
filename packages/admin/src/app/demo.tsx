import { createContext, type ReactNode, useContext } from "react";
import type { Block, Doc, Entry, Folder, PublicationState } from "../data/types.ts";
import { countByCollection } from "../fixtures/query.ts";
import { type Fixtures, fixturesOf, type Scenario } from "../fixtures/scenarios.ts";
import type { EditorBlock } from "../screens/entry-editor/view.tsx";
import type { CollectionIcon, FrameFolder } from "./frame-view.tsx";

// 데모 컨테이너가 데이터를 받는 곳: 고른 시나리오의 fixture 한 벌과, 그것을 화면(view)의 props 모양으로 옮기는 도우미.
// 화면(view)은 이것을 모르고 props만 받는다.

const FixturesContext = createContext<Fixtures>(fixturesOf("default"));

export function FixturesProvider({ scenario, children }: { scenario: Scenario; children: ReactNode }) {
	return <FixturesContext value={fixturesOf(scenario)}>{children}</FixturesContext>;
}

export const useFixtures = (): Fixtures => useContext(FixturesContext);

/** 새 글의 편집 주소에 쓰는 id(`#/c/posts/new`). 저장하기 전의 글이다. */
export const NEW_ENTRY = "new";

const ICONS: Record<string, CollectionIcon> = { tags: "tag", people: "person" };

/** 컬렉션이 지닌 폴더를 사이드바 차례(맨 위 폴더 · 그 안의 폴더)로, 두 단계까지. */
function folderItems(fixtures: Fixtures, collection: string): FrameFolder[] {
	const folders = fixtures.folders.filter((folder) => folder.scope === collection);
	const count = (id: string) => fixtures.entries.filter((entry) => entry.folder_id === id).length;
	return folders
		.filter((folder) => folder.parent_id === null)
		.flatMap((top) => [
			{ id: top.id, name: top.name, depth: 1 as const, count: count(top.id) },
			...folders
				.filter((child) => child.parent_id === top.id)
				.map((child) => ({ id: child.id, name: child.name, depth: 2 as const, count: count(child.id) })),
		]);
}

/** 사이드바의 컬렉션 줄: 스키마의 차례, 보이는 이름(없으면 이름), 아이콘, 글 수, 폴더. */
export function collectionRows(fixtures: Fixtures) {
	const counts = countByCollection(fixtures.entries);
	return Object.entries(fixtures.schema.collections).map(([name, collection]) => ({
		name,
		label: collection.label ?? name,
		icon: ICONS[name] ?? ("document" as const),
		count: counts[name] ?? 0,
		folders: folderItems(fixtures, name),
	}));
}

/** 글의 보이는 제목: `title`, 없으면 `name`. 빈 글자면 빈 글자. */
export const titleOf = (entry: Entry): string => String(entry.fields.title ?? entry.fields.name ?? "");

/** 원문 언어의 발행 상태. */
export const statusOf = (entry: Entry): PublicationState => entry.locales[entry.source_locale] ?? "draft";

/** 언어 코드를 그 언어의 이름으로(`ko` → `한국어`). */
export function localeName(code: string, display: string): string {
	try {
		return new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
	} catch {
		return display;
	}
}

/** 목록 · 편집의 날짜(`12. 10`). */
export const shortDate = (date: Date, language: string): string =>
	new Intl.DateTimeFormat(language, { month: "2-digit", day: "2-digit" }).format(date);

/** 폴더 하나에서 맨 위까지의 길(맨 위가 앞). */
export function folderPath(folders: readonly Folder[], id: string | undefined): Folder[] {
	const path: Folder[] = [];
	let current = folders.find((folder) => folder.id === id);
	while (current !== undefined) {
		path.unshift(current);
		const parent = current.parent_id;
		current = parent === null ? undefined : folders.find((folder) => folder.id === parent);
	}
	return path;
}

/** 다른 글을 가리키는 칸(태그 · 글쓴이)의 이름. */
export function relationNames(fixtures: Fixtures, value: unknown): string[] {
	const ids = Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
	return ids.flatMap((id) => {
		const found = fixtures.entries.find((entry) => entry.id === id);
		return found === undefined ? [] : [titleOf(found)];
	});
}

/** 블록의 글자만 이어 붙인다(마크 · 각주 표시는 버린다). */
export function blockText(block: Block): string {
	return (block.content ?? []).map((inline) => (inline.type === "text" ? inline.text : "")).join("");
}

/** 본문 블록을 편집 칸으로: 문단 · 제목(단계와 함께)은 글 칸, 나머지는 읽기 그림. */
export const editorBlocks = (blocks: readonly Block[]): EditorBlock[] =>
	blocks.map((block) =>
		block.type === "paragraph"
			? { id: block.id, kind: "paragraph", text: blockText(block) }
			: block.type === "heading"
				? { id: block.id, kind: "heading", level: Number(block.attrs?.level ?? 2), text: blockText(block) }
				: { id: block.id, kind: "other", doc: { blocks: [block] } },
	);

/** 블록의 글자를 바꾼다: 문단 · 제목은 마크 없는 글자 하나가 된다. */
export const withText = (block: Block, text: string): Block => ({ ...block, content: [{ type: "text", text }] });

/** 데모의 다른 저장본: 첫 문단을 그사이 다른 곳에서 고친 본문(충돌 비교). */
export function latestOf(doc: Doc): Doc {
	let changed = false;
	return {
		...doc,
		blocks: doc.blocks.map((block) => {
			if (changed || block.type !== "paragraph") return block;
			changed = true;
			return withText(block, `${blockText(block)} 그사이 다른 곳에서 이 문장을 덧붙였습니다.`);
		}),
	};
}

/** 아직 저장하지 않은 새 글: 원문 언어의 초안, 템플릿이 있으면 그 본문으로 시작한다. */
export function blankEntry(fixtures: Fixtures, collection: string, templateId?: string): Entry {
	const source = fixtures.schema.locales[0] ?? "ko";
	const template = fixtures.templates.find((item) => item.id === templateId && item.collection === collection);
	const now = new Date();
	return {
		id: NEW_ENTRY,
		collection,
		locale: source,
		source_locale: source,
		folder_id: null,
		slug: null,
		published_at: null,
		created_at: now,
		updated_at: now,
		locales: { [source]: "draft" },
		fields: {},
		body: template?.content ?? { blocks: [{ id: `${NEW_ENTRY}-1`, type: "paragraph", content: [] }] },
	};
}
