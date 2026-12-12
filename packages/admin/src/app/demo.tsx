import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Block, Entry, Folder, PublicationState } from "../data/types.ts";
import { countByCollection } from "../fixtures/query.ts";
import { type Fixtures, fixturesOf, type Scenario } from "../fixtures/scenarios.ts";

// 데모 앱이 데이터를 받는 곳: 고른 시나리오의 fixture 한 벌과, 화면이 쓰는 작은 도우미들.
// 화면이 글 · 미디어 · 휴지통 · 키 · 설정을 바꾸면 앱 한 벌의 상태가 새 값을 쥐므로 사이드바의 개수도 함께 바뀐다.
// 시나리오의 원본(`fixturesOf`)은 고치지 않는다.

type UpdateFixtures = (change: (prev: Fixtures) => Fixtures) => void;

const FixturesContext = createContext<{ fixtures: Fixtures; update: UpdateFixtures }>({
	fixtures: fixturesOf("default"),
	update: () => {},
});

export function FixturesProvider({ scenario, children }: { scenario: Scenario; children: ReactNode }) {
	const [fixtures, setFixtures] = useState(() => fixturesOf(scenario));
	const value = useMemo(() => ({ fixtures, update: setFixtures }), [fixtures]);
	return <FixturesContext value={value}>{children}</FixturesContext>;
}

export const useFixtures = (): Fixtures => useContext(FixturesContext).fixtures;

/** 데모 데이터를 바꾸는 함수(서버가 오면 Operation이 맡는다). */
export const useUpdateFixtures = (): UpdateFixtures => useContext(FixturesContext).update;

/** 토스트가 떠 있는 시간(ms). */
const TOAST_MS = 2400;

/** 토스트 상태(메시지 + 선택적 실행 버튼: 실행 취소 · 열기). */
export interface ToastState {
	message: string;
	action?: { label: string; onClick: () => void };
}

/** 잠깐 뜨는 완료 알림: 지금 상태와 띄우는 함수. 액션 버튼이 있으면 4.5초간 머문다. */
export function useToast(): [
	ToastState | undefined,
	(message: string, action?: { label: string; onClick: () => void }) => void,
] {
	const [toast, setToast] = useState<ToastState | undefined>(undefined);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	const notify = useCallback((message: string, action?: { label: string; onClick: () => void }) => {
		const wrappedAction = action
			? {
					label: action.label,
					onClick: () => {
						clearTimeout(timer.current);
						setToast(undefined);
						action.onClick();
					},
				}
			: undefined;
		setToast({ message, action: wrappedAction });
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setToast(undefined), action ? 4500 : TOAST_MS);
	}, []);
	return [toast, notify];
}

/** 새 글의 편집 주소에 쓰는 id(`#/c/posts/new`). 저장하기 전의 글이다. */
export const NEW_ENTRY = "new";

type CollectionIcon = "document" | "tag" | "person";

const ICONS: Record<string, CollectionIcon> = { tags: "tag", people: "person" };

/** 사이드바의 폴더 줄(맨 위 폴더는 깊이 1, 그 안의 폴더는 2). */
interface FrameFolder {
	id: string;
	name: string;
	depth: 1 | 2;
	count: number;
}

/** 주어진 폴더 목록을 깊이 1–2 사이드바 차례로 펼친다. */
function buildFolderTree(folders: readonly Folder[], count: (id: string) => number): FrameFolder[] {
	return folders
		.filter((folder) => folder.parent_id === null)
		.flatMap((top) => [
			{ id: top.id, name: top.name, depth: 1 as const, count: count(top.id) },
			...folders
				.filter((child) => child.parent_id === top.id)
				.map((child) => ({ id: child.id, name: child.name, depth: 2 as const, count: count(child.id) })),
		]);
}

/** 컬렉션이 지닌 폴더를 사이드바 차례(맨 위 폴더 · 그 안의 폴더)로, 두 단계까지. */
function folderItems(fixtures: Fixtures, collection: string): FrameFolder[] {
	return buildFolderTree(
		fixtures.folders.filter((folder) => folder.scope === collection),
		(id) => fixtures.entries.filter((entry) => entry.folder_id === id).length,
	);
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

/** 미디어 폴더를 사이드바 차례(깊이 1–2)로. */
export function mediaFolderItems(fixtures: Fixtures): FrameFolder[] {
	return buildFolderTree(
		fixtures.folders.filter((folder) => folder.scope === "media"),
		(id) => fixtures.media.filter((file) => file.folder_id === id).length,
	);
}

/** 컬렉션의 제목 필드 키(`title`이 있으면 `title`, 아니면 `name`, 둘 다 없으면 `title`). */
export function titleFieldKey(fixtures: Fixtures, collection: string): string {
	const fields = fixtures.schema.collections[collection]?.fields ?? {};
	if ("title" in fields) return "title";
	if ("name" in fields) return "name";
	return "title";
}

/** 중첩 블록 트리(`bulletList` · `orderedList` · `quote` 자식 포함) 안에서 id가 일치하는 블록을 찾는다. */
export function findBlockInTree(blocks: readonly Block[], blockId: string): Block | undefined {
	for (const block of blocks) {
		if (block.id === blockId) return block;
		if (block.children?.length) {
			const found = findBlockInTree(block.children, blockId);
			if (found) return found;
		}
	}
	return undefined;
}

/** 중첩 블록 트리에서 `blockId`가 속한 형제 배열을 찾아 `transform`으로 바꾼다(분할 · 병합 · 슬래시 교체에 쓴다). */
export function mutateBlockListInTree(
	blocks: readonly Block[],
	blockId: string,
	transform: (list: readonly Block[], index: number) => Block[],
): { blocks: Block[]; changed: boolean } {
	const direct = blocks.findIndex((item) => item.id === blockId);
	if (direct !== -1) return { blocks: transform(blocks, direct), changed: true };
	let changed = false;
	const next = blocks.map((block) => {
		if (!block.children?.length) return block;
		const sub = mutateBlockListInTree(block.children, blockId, transform);
		if (!sub.changed) return block;
		changed = true;
		return { ...block, children: sub.blocks };
	});
	return { blocks: changed ? next : [...blocks], changed };
}

/** 중첩 블록 트리에서 모든 텍스트 줄을 뽑는다(충돌 비교 등에 쓴다). */
export function collectBlockTexts(blocks: readonly Block[]): string[] {
	const lines: string[] = [];
	for (const block of blocks) {
		const text = blockText(block).trim();
		if (text) lines.push(text);
		if (block.children?.length) lines.push(...collectBlockTexts(block.children));
	}
	return lines;
}

/** 블록 트리 안에 특정 `mediaId`를 참조하는 그림 블록이 있는지 본다. */
function blocksUseMedia(blocks: readonly Block[] | undefined, mediaId: string): boolean {
	if (!blocks) return false;
	for (const block of blocks) {
		if (block.type === "image" && block.attrs?.mediaId === mediaId) return true;
		if (blocksUseMedia(block.children, mediaId)) return true;
	}
	return false;
}

/** 특정 미디어 파일을 현재 쓰고 있는 글 목록(필드 · 본문 그림 블록 · 초기 `uses`를 모두 반영). */
export function mediaUsesOf(fixtures: Fixtures, mediaId: string): Entry[] {
	const file = fixtures.media.find((item) => item.id === mediaId);
	const staticIds = new Set((file?.uses ?? []).map((use) => use.source_id));
	return fixtures.entries.filter((entry) => {
		if (staticIds.has(entry.id)) return true;
		const schemaFields = fixtures.schema.collections[entry.collection]?.fields ?? {};
		for (const [key, field] of Object.entries(schemaFields)) {
			if (field.type === "media" && entry.fields[key] === mediaId) return true;
		}
		return blocksUseMedia(entry.body?.blocks, mediaId);
	});
}

/** 발행 전 검증: 제목(이름)이 비었거나 같은 컬렉션 안에서 주소가 겹치면 원인을 돌려준다. */
export function validateEntryForPublish(fixtures: Fixtures, entry: Entry): "title" | "slug" | null {
	if (titleOf(entry).trim() === "") return "title";
	if (entry.slug) {
		const dup = fixtures.entries.some(
			(item) => item.collection === entry.collection && item.id !== entry.id && item.slug === entry.slug,
		);
		if (dup) return "slug";
	}
	return null;
}

/** 중첩 블록 트리(`bulletList` · `orderedList` · `quote` 자식 포함) 안에서 id가 일치하는 블록을 바꾼다. */
export function updateBlockInTree(
	blocks: readonly Block[],
	blockId: string,
	updater: (block: Block) => Block,
): Block[] {
	return blocks.map((block) => {
		if (block.id === blockId) return updater(block);
		if (block.children && block.children.length > 0) {
			const nextChildren = updateBlockInTree(block.children, blockId, updater);
			if (nextChildren !== block.children) return { ...block, children: nextChildren };
		}
		return block;
	});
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

/** 블록의 글자를 바꾼다: 문단 · 제목은 마크 없는 글자 하나가 된다. */
export const withText = (block: Block, text: string): Block => ({ ...block, content: [{ type: "text", text }] });

/** 아직 저장하지 않은 새 글: 원문 언어의 초안, 템플릿·폴더가 있으면 그대로 시작한다. */
export function blankEntry(fixtures: Fixtures, collection: string, templateId?: string, folderId?: string): Entry {
	const source = fixtures.schema.locales[0] ?? "ko";
	const template = fixtures.templates.find((item) => item.id === templateId && item.collection === collection);
	const now = new Date();
	return {
		id: NEW_ENTRY,
		collection,
		locale: source,
		source_locale: source,
		folder_id: folderId ?? null,
		slug: null,
		published_at: null,
		created_at: now,
		updated_at: now,
		locales: { [source]: "draft" },
		fields: {},
		body: template?.content ?? { blocks: [{ id: `${NEW_ENTRY}-1`, type: "paragraph", content: [] }] },
	};
}
