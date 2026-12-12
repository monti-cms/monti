import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, within } from "storybook/test";
import { filterMedia } from "../../app/media-route.tsx";
import { StoryScreen, storyLauncher } from "../../app/story-kit.tsx";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { ALL_FOLDERS, type MediaLayout, MediaView } from "./view.tsx";

const fixtures = fixturesOf("default");
const folders = fixtures.folders.filter((folder) => folder.scope === "media");
const counts = Object.fromEntries([
	[ALL_FOLDERS, fixtures.media.length],
	...folders.map((folder) => [folder.id, filterMedia(fixtures.media, folder.id, "").length]),
]);

/** 미디어 하나: 폴더 · 찾는 말 · 보기 · 연 파일을 스스로 쥔다. 올리기 · 복사 · 삭제는 부른 것만 남긴다. */
function MediaStory({
	empty,
	startLayout,
	startFile,
	onUpload,
	onCopyUrl,
	onDelete,
}: {
	empty: boolean;
	startLayout: MediaLayout;
	startFile?: string;
	onUpload: () => void;
	onCopyUrl: () => void;
	onDelete: (id: string) => void;
}) {
	const files = empty ? [] : fixtures.media;
	const [folder, setFolder] = useState(ALL_FOLDERS);
	const [query, setQuery] = useState("");
	const [layout, setLayout] = useState(startLayout);
	const [file, setFile] = useState(startFile);
	const selected = files.find((item) => item.id === file);
	return (
		<StoryScreen>
			<MediaView
				items={filterMedia(files, folder, query)}
				total={files.length}
				folders={empty ? [] : folders}
				counts={empty ? {} : counts}
				folder={folder}
				onFolderChange={setFolder}
				query={query}
				onQueryChange={setQuery}
				layout={layout}
				onLayoutChange={setLayout}
				selected={selected}
				uses={(selected?.uses ?? []).map((use) => ({ id: use.source_id, title: "Monti를 시작하며", href: "#" }))}
				onSelect={setFile}
				onUpload={onUpload}
				onCopyUrl={onCopyUrl}
				onDelete={onDelete}
				headerEnd={storyLauncher}
			/>
		</StoryScreen>
	);
}

/** 미디어: 폴더 거르기, 파일 격자 · 목록, 오른쪽 `파일 상세` 패널과 삭제 확인 창, 빈 라이브러리. */
const meta = {
	title: "Screens/Media",
	component: MediaStory,
	args: { empty: false, startLayout: "grid", onUpload: fn(), onCopyUrl: fn(), onDelete: fn() },
	argTypes: { startLayout: { control: "inline-radio", options: ["grid", "list"] } },
} satisfies Meta<typeof MediaStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "격자" };
export const ListLayout: Story = { name: "목록", args: { startLayout: "list" } };

export const Detail: Story = {
	name: "파일 상세",
	args: { startFile: fixtures.media[0]?.id },
	play: async ({ args, canvas, userEvent }) => {
		const panel = canvas.getByRole("region", { name: "파일 상세" });
		await expect(panel).toHaveTextContent("Monti를 시작하며");
		await userEvent.click(within(panel).getByRole("button", { name: "삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
		await expect(args.onDelete).toHaveBeenCalledWith(fixtures.media[0]?.id);
	},
};

export const NoMatch: Story = {
	name: "맞는 파일 없음",
	play: async ({ canvas, userEvent }) => {
		await userEvent.type(canvas.getByRole("searchbox"), "없는 파일");
		await expect(canvas.getByText("맞는 파일이 없습니다")).toBeInTheDocument();
	},
};

export const Empty: Story = { name: "빈 라이브러리", args: { empty: true } };
