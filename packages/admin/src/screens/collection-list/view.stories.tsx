import { MontiLauncher, Tooltip } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import { relationNames, shortDate, statusOf, titleOf } from "../../app/demo.tsx";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { CollectionListView, type ListRow, type PageSize, type StatusFilter } from "./view.tsx";

const fixtures = fixturesOf("default");
const posts = fixtures.entries.filter((entry) => entry.collection === "posts");
const top = posts.filter((entry) => entry.folder_id === null);

const toRow = (entry: (typeof posts)[number]): ListRow => ({
	id: entry.id,
	title: titleOf(entry),
	slug: entry.slug,
	href: `#/c/posts/${entry.id}`,
	cells: [
		relationNames(fixtures, entry.fields.tags).join(", "),
		relationNames(fixtures, entry.fields.author).join(", "),
	],
	locales: Object.entries(entry.locales).map(([code, status]) => ({ code, status })),
	updated: shortDate(entry.updated_at, "ko"),
});

const launcher = (
	<Tooltip label="Monti AI · ⌘J">
		<MontiLauncher size="lg" badgeCount={1} />
	</Tooltip>
);

/** 목록 하나: 찾는 말 · 상태 · 한 쪽 행 수를 스스로 쥔다. */
function ListStory({ inFolder, empty, query: startQuery }: { inFolder: boolean; empty: boolean; query: string }) {
	const [query, setQuery] = useState(startQuery);
	const [status, setStatus] = useState<StatusFilter>("all");
	const [pageSize, setPageSize] = useState<PageSize>(25);
	const scope = empty ? [] : inFolder ? posts.filter((entry) => entry.folder_id === fixtures.folders[0]?.id) : top;
	const found = scope.filter(
		(entry) => titleOf(entry).includes(query.trim()) && (status === "all" || statusOf(entry) === status),
	);
	const count = (value: StatusFilter) =>
		value === "all" ? scope.length : scope.filter((entry) => statusOf(entry) === value).length;
	const rows = found.slice(0, pageSize).map(toRow);
	const filtered = query !== "" || status !== "all";
	return (
		<div className="flex h-screen bg-surface-0 font-sans text-ink">
			<CollectionListView
				title="글"
				total={empty ? 0 : posts.length}
				query={query}
				onQueryChange={setQuery}
				status={status}
				statusCounts={{
					all: count("all"),
					published: count("published"),
					changed: count("changed"),
					draft: count("draft"),
				}}
				onStatusChange={setStatus}
				path={
					inFolder
						? [
								{ id: null, name: "글" },
								{ id: "f1", name: "안내" },
							]
						: [{ id: null, name: "글" }]
				}
				onFolderOpen={fn()}
				folders={
					empty || inFolder || filtered
						? []
						: [
								{ id: "f1", name: "안내", count: 4 },
								{ id: "f3", name: "소식", count: 4 },
							]
				}
				columns={["태그", "글쓴이"]}
				rows={rows}
				filtered={filtered}
				onClearFilters={() => {
					setQuery("");
					setStatus("all");
				}}
				templates={["공지 틀", "리뷰 틀"]}
				onCreate={fn()}
				moveTargets={[
					{ id: "f1", name: "안내" },
					{ id: "f3", name: "소식" },
				]}
				onBulk={fn()}
				range={{ from: rows.length === 0 ? 0 : 1, to: rows.length, total: found.length }}
				page={1}
				pages={Math.max(1, Math.ceil(found.length / pageSize))}
				onPageChange={fn()}
				pageSize={pageSize}
				onPageSizeChange={setPageSize}
				headerEnd={launcher}
			/>
		</div>
	);
}

/** 컬렉션 목록: 폴더 줄과 글 표, 빠른 상태 거르기, 고르면 뜨는 일괄 작업 막대, 빈 상태. */
const meta = {
	title: "Screens/Collection list",
	component: ListStory,
	args: { inFolder: false, empty: false, query: "" },
} satisfies Meta<typeof ListStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Selected: Story = {
	name: "여러 글 고름",
	play: async ({ canvas, userEvent }) => {
		const boxes = canvas.getAllByRole("checkbox");
		await userEvent.click(boxes[1] as HTMLElement);
		await userEvent.click(boxes[2] as HTMLElement);
		await expect(canvas.getByRole("toolbar", { name: "일괄 작업" })).toHaveTextContent("2개 선택");
	},
};

export const InFolder: Story = { name: "폴더 안", args: { inFolder: true } };
export const NoMatch: Story = { name: "맞는 글 없음", args: { query: "없는 제목" } };
export const Empty: Story = { name: "빈 컬렉션", args: { empty: true } };
