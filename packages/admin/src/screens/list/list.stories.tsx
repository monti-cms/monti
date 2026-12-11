import { Box, type ScreenMode, Toaster } from "@monti-cms/shared-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { collectionRows, FixturesProvider, useFixtures } from "../../app/demo.tsx";
import { AdminFrameView } from "../../app/frame-view.tsx";
import { ListDemo } from "../../app/list-demo.tsx";
import type { ListSearch } from "../../app/search.ts";
import { fixturesOf, SCENARIOS, type Scenario } from "../../fixtures/scenarios.ts";

/** 스토리 안의 목록: 주소 대신 상태를 쥐고, 쓰기는 데모 사본을 바꿔 사이드바의 수가 따라온다. */
function Screen({ start, selected, searchOpen }: { start: ListSearch; selected?: number; searchOpen?: boolean }) {
	const fixtures = useFixtures();
	const [state, setState] = useState(start);
	const [mode, setMode] = useState<ScreenMode>("system");
	const [rail, setRail] = useState(false);
	const ids = fixtures.entries.filter((entry) => entry.collection === "posts" && entry.folder_id === null);
	return (
		<Box height="screen">
			<AdminFrameView
				siteName={fixtures.siteName}
				collections={collectionRows(fixtures, "posts")}
				trashCount={fixtures.trash.length}
				place={{ kind: "collection", collection: "posts", folder: state.folder }}
				rail={rail}
				onRailChange={setRail}
				screenMode={mode}
				onScreenModeChange={setMode}
			>
				<ListDemo
					collection="posts"
					state={state}
					onState={setState}
					entryHref={(id) => `#/c/posts/${id}`}
					folderHref={(id) => (id === null ? "#/c/posts" : `#/c/posts?folder=${id}`)}
					onNew={() => {}}
					defaultSelected={selected ? ids.slice(1, 1 + selected).map((entry) => entry.id) : undefined}
					defaultSearchOpen={searchOpen}
				/>
			</AdminFrameView>
			<Toaster />
		</Box>
	);
}

interface Args {
	scenario: Scenario;
	state?: ListSearch;
	/** 처음 고른 글 수(맨 위의 글 몇 개). */
	selected?: number;
	searchOpen?: boolean;
}

function ListStory({ scenario, state = {}, selected, searchOpen }: Args) {
	return (
		<FixturesProvider scenario={scenario}>
			<Screen start={state} selected={selected} searchOpen={searchOpen} />
		</FixturesProvider>
	);
}

/** 글 목록의 상태들(#564 Screens/List: List, ListFilter, ListExtreme, ListEmpty). 1440×900에서 #564와 견준다. */
const meta = {
	title: "Screens/List",
	component: ListStory,
	args: { scenario: "default" },
	argTypes: { scenario: { control: "inline-radio", options: SCENARIOS } },
} satisfies Meta<typeof ListStory>;
export default meta;
type Story = StoryObj<typeof meta>;

const guide = fixturesOf("default").folders[0].id;

export const Default: Story = {};
export const Extreme: Story = { args: { scenario: "extreme" } };
export const Empty: Story = { args: { scenario: "empty" } };
/** 상태 열의 필터(칩)와 수정한 날 필터: 제목 옆 "5 / 26편", 표 아래 "필터 2개 · 모두 지우기". */
export const Filtered: Story = { args: { state: { status: "draft", date: "30d" } } };
/** 글쓴이(관계 필드)와 언어로 거른다. */
export const FilteredByRelation: Story = {
	args: {
		state: {
			rel: { author: fixturesOf("default").entries.find((e) => e.collection === "people")?.id ?? "" },
			locale: "en",
		},
	},
};
/** 제목 오름차순(정렬된 열의 이름은 잉크, ↑). */
export const SortedByTitle: Story = { args: { state: { sort: "title", order: "asc" } } };
/** 고른 글 셋과 페이지 아래에 뜬 일괄 막대. */
export const Selected: Story = { args: { selected: 3 } };
export const ExtremeSelected: Story = { args: { scenario: "extreme", selected: 3, state: { page: 2 } } };
/** 폴더 안: 경로가 제목이고 첫 행은 "상위 폴더로". */
export const InFolder: Story = { args: { state: { folder: guide } } };
/** 검색 상자가 열린 채(찾을 곳 칩), 검색어가 있다. */
export const Searching: Story = { args: { state: { q: "글", in: "title" }, searchOpen: true } };
/** 폴더 안 검색: 칩이 폴더를 말한다. */
export const SearchingInFolder: Story = { args: { state: { folder: guide, q: "글" }, searchOpen: true } };
/** 거르기 때문에 맞는 글이 없다(빈 상태가 아니다). */
export const NoMatch: Story = { args: { state: { q: "없는 말", status: "changed" }, searchOpen: true } };
/** 마지막 쪽(1,000편, 50개씩). */
export const ExtremeLastPage: Story = { args: { scenario: "extreme", state: { page: 20 } } };

const open =
	(label: string) =>
	async ({ canvasElement }: { canvasElement: HTMLElement }) => {
		const button = [...canvasElement.querySelectorAll<HTMLElement>("thead button")].find((each) =>
			each.textContent?.includes(label),
		);
		button?.click();
	};
/** 수정한 날 열의 메뉴: 최근부터 · 오래전부터 │ 모든 날짜 · 오늘 · 최근 7일 · 최근 30일 │ 열 숨기기. */
export const DateMenu: Story = { play: open("수정한 날") };
/** 상태 열의 메뉴. */
export const StatusMenu: Story = { args: { state: { status: "draft" } }, play: open("초안") };
/** 행의 ⋯ 메뉴. */
export const RowMenu: Story = {
	play: async ({ canvasElement }) => {
		canvasElement.querySelectorAll<HTMLElement>("tbody .mt-table-actions button")[3]?.click();
	},
};
