import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import type { Entry, TrashItem } from "../data/types.ts";
import { countByCollection, folderSubtree, folderTree } from "../fixtures/query.ts";
import { FIXTURE_NOW, type Fixtures, fixturesOf, type Scenario } from "../fixtures/scenarios.ts";

// 데모 컨테이너가 데이터를 받는 곳: 고른 시나리오의 fixture 한 벌과, 화면의 쓰기(옮기기 · 발행 · 휴지통)가 바꾸는 그 사본.
// 화면(view)은 이것을 모르고 props만 받는다. 실제 앱에서는 이 자리에 core 호출이 온다(entries.update · publish · unpublish · trash.move).

/** 데모의 쓰기: 바뀐 사본을 돌려준다. 되돌리기는 앞의 사본으로 돌아간다. */
export interface DemoWrites {
	/** `entries.update({ ids, folder_id })`. */
	move: (ids: readonly string[], folderId: string | null) => void;
	/** `entries.publish`: 원문 언어를 발행한다. */
	publish: (ids: readonly string[]) => void;
	/** `entries.unpublish`: 원문 언어의 발행을 거둔다. */
	unpublish: (ids: readonly string[]) => void;
	/** `trash.move`: 글을 휴지통으로. 되돌리는 함수를 돌려준다. */
	trash: (ids: readonly string[]) => () => void;
	/** 폴더와 그 안의 것을 한 덩어리로 휴지통으로. 되돌리는 함수를 돌려준다. */
	trashFolder: (id: string) => () => void;
}

interface Store {
	fixtures: Fixtures;
	writes: DemoWrites;
}

const StoreContext = createContext<Store | null>(null);

const withState = (entry: Entry, state: "published" | "draft"): Entry => ({
	...entry,
	locales: { ...entry.locales, [entry.source_locale]: state },
	published_at: state === "published" ? (entry.published_at ?? FIXTURE_NOW) : null,
	updated_at: FIXTURE_NOW,
});

const trashed = (kind: TrashItem["kind"], id: string, name: string | null): TrashItem => ({
	kind,
	id,
	name,
	trashed_at: FIXTURE_NOW,
});

export function FixturesProvider({ scenario, children }: { scenario: Scenario; children: ReactNode }) {
	// 시나리오가 바뀌면 처음 사본으로 다시 연다.
	return (
		<StoreHolder key={scenario} scenario={scenario}>
			{children}
		</StoreHolder>
	);
}

function StoreHolder({ scenario, children }: { scenario: Scenario; children: ReactNode }) {
	const [fixtures, setFixtures] = useState(() => fixturesOf(scenario));
	const writes = useMemo<DemoWrites>(() => {
		const change = (ids: readonly string[], update: (entry: Entry) => Entry) =>
			setFixtures((current) => ({
				...current,
				entries: current.entries.map((entry) => (ids.includes(entry.id) ? update(entry) : entry)),
			}));
		const snapshot = (next: (current: Fixtures) => Fixtures) => {
			let before: Fixtures | undefined;
			setFixtures((current) => {
				before = current;
				return next(current);
			});
			return () => {
				if (before) setFixtures(before);
			};
		};
		return {
			move: (ids, folderId) => change(ids, (entry) => ({ ...entry, folder_id: folderId, updated_at: FIXTURE_NOW })),
			publish: (ids) => change(ids, (entry) => withState(entry, "published")),
			unpublish: (ids) => change(ids, (entry) => withState(entry, "draft")),
			trash: (ids) =>
				snapshot((current) => ({
					...current,
					entries: current.entries.filter((entry) => !ids.includes(entry.id)),
					trash: [
						...current.entries.filter((entry) => ids.includes(entry.id)).map((e) => trashed("entry", e.id, e.slug)),
						...current.trash,
					],
				})),
			trashFolder: (id) =>
				snapshot((current) => {
					const inside = folderSubtree(current.folders, id);
					const folder = current.folders.find((each) => each.id === id);
					return {
						...current,
						folders: current.folders.filter((each) => !inside.has(each.id)),
						entries: current.entries.filter((entry) => entry.folder_id === null || !inside.has(entry.folder_id)),
						trash: [trashed("folder", id, folder?.name ?? null), ...current.trash],
					};
				}),
		};
	}, []);
	return <StoreContext value={{ fixtures, writes }}>{children}</StoreContext>;
}

function useStore(): Store {
	const store = useContext(StoreContext);
	if (store === null) throw new Error("FixturesProvider 밖에서 데모 데이터를 읽었다");
	return store;
}

export const useFixtures = (): Fixtures => useStore().fixtures;
export const useDemoWrites = (): DemoWrites => useStore().writes;

/** 사이드바의 컬렉션 줄: 스키마의 차례, 보이는 이름(없으면 이름), 글 수. 연 컬렉션(`open`)은 폴더 트리를 함께 갖는다. */
export function collectionRows(fixtures: Fixtures, open?: string) {
	const counts = countByCollection(fixtures.entries);
	return Object.entries(fixtures.schema.collections).map(([name, collection]) => ({
		name,
		label: collection.label ?? name,
		count: counts[name] ?? 0,
		icon: fixtures.collectionIcons[name] ?? "document",
		folders: name === open ? folderTree(fixtures.folders.filter((folder) => folder.scope === name)) : undefined,
	}));
}
