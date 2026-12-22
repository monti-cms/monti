import type { Meta, StoryObj } from "@storybook/react-vite";
import { Folder, FolderUp, MoreHorizontal } from "lucide-react";
import { expect, waitFor } from "storybook/test";
import { Button } from "../components/ui/button.tsx";
import { CompactTile } from "./compact-tile.tsx";
import { Icon } from "./icon.tsx";
import { ItemLink } from "./item-link.tsx";

const meta = {
	title: "Components/Display/CompactTile",
	component: CompactTile,
	args: { icon: <Icon icon={Folder} size="sm" />, children: "보도 자료" },
} satisfies Meta<typeof CompactTile>;
export default meta;

type Story = StoryObj<typeof meta>;

const more = (
	<Button variant="quiet" size="xs" iconOnly aria-label="더 보기">
		<Icon icon={MoreHorizontal} size="sm" />
	</Button>
);

export const Shelf: Story = {
	name: "선반 · 채운 타일과 점선 이동 타일",
	render: () => (
		<div className="grid w-140 grid-cols-3 gap-x-4">
			<CompactTile variant="dashed" icon={<Icon icon={FolderUp} size="sm" />}>
				<ItemLink fit="cover" tone="nav" href="#/c/posts">
					상위 폴더로
				</ItemLink>
			</CompactTile>
			<CompactTile icon={<Icon icon={Folder} size="sm" />} trailing={more}>
				<ItemLink fit="cover" tone="medium" href="#/c/posts?folder=a">
					보도 자료
				</ItemLink>
			</CompactTile>
			<CompactTile icon={<Icon icon={Folder} size="sm" />} dropTarget>
				<ItemLink fit="cover" tone="medium" href="#/c/posts?folder=b">
					놓을 수 있는 폴더
				</ItemLink>
			</CompactTile>
		</div>
	),
	play: async ({ canvasElement, canvas }) => {
		const tiles = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="compact-tile"]')];
		await expect(tiles.map((tile) => tile.offsetHeight)).toEqual([44, 44, 44]);
		await expect(tiles[2]).toHaveAttribute("data-drop-target");
		await expect(canvas.getByRole("button", { name: "더 보기" })).toBeInTheDocument();
	},
};

export const FocusRing: Story = {
	name: "회귀: 이름 링크가 키보드 초점을 받으면 글자가 아니라 타일이 초점 고리를 그린다",
	render: () => (
		<div className="w-60">
			<CompactTile icon={<Icon icon={Folder} size="sm" />}>
				<ItemLink fit="cover" tone="medium" href="#/c/posts?folder=a">
					보도 자료
				</ItemLink>
			</CompactTile>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const link = canvas.getByRole("link", { name: "보도 자료" });
		const tile = link.closest("article") as HTMLElement;
		const resting = getComputedStyle(tile).borderColor;
		await userEvent.tab();
		await expect(link).toHaveFocus();
		await waitFor(() => expect(getComputedStyle(tile).boxShadow).toMatch(/0px 0px 0px 3px/));
		await expect(getComputedStyle(tile).borderColor).not.toBe(resting);
		await expect(getComputedStyle(link).outlineStyle).toBe("none");
	},
};
