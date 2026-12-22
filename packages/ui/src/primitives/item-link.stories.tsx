import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Folder, FolderUp } from "lucide-react";
import { expect, fn } from "storybook/test";
import { CompactTile } from "./compact-tile.tsx";
import { Icon } from "./icon.tsx";
import { ItemLink } from "./item-link.tsx";

const open = fn();
const keep = (event: { preventDefault: () => void }) => {
	event.preventDefault();
	open();
};

const meta = {
	title: "Components/Navigation/ItemLink",
	component: ItemLink,
	args: { href: "#/c/posts/1", children: "봄 신상품 안내", onClick: keep },
} satisfies Meta<typeof ItemLink>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Cell: Story = {
	name: "표 칸 · 글결",
	render: () => (
		<div className="flex w-72 flex-col items-start gap-2 text-type-menu">
			<ItemLink href="#/c/posts/1" onClick={keep}>
				봄 신상품 안내
			</ItemLink>
			<ItemLink href="#/c/posts/2" tone="soft" onClick={keep}>
				제목 없음
			</ItemLink>
			<ItemLink href="#/c/posts" tone="nav" icon={<Icon icon={FolderUp} size="sm" />} onClick={keep}>
				상위 폴더로
			</ItemLink>
			<ItemLink href="#/c/posts?folder=a" icon={<Icon icon={Folder} size="sm" />} onClick={keep}>
				아주 긴 폴더 이름이 칸 폭을 넘으면 끝을 줄여서 보인다
			</ItemLink>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const link = canvas.getByRole("link", { name: "봄 신상품 안내" });
		await expect(link.offsetHeight).toBeGreaterThanOrEqual(24);
		await userEvent.click(link);
		await expect(open).toHaveBeenCalled();
	},
};

export const Cover: Story = {
	name: "타일 덮개 · 타일 어디를 눌러도 열린다",
	render: () => (
		<div className="w-60">
			<CompactTile icon={<Icon icon={FileText} size="sm" />}>
				<ItemLink fit="cover" href="#/media/1" onClick={keep}>
					cover.png
				</ItemLink>
			</CompactTile>
		</div>
	),
	play: async ({ canvas }) => {
		const link = canvas.getByRole("link", { name: "cover.png" });
		await expect(getComputedStyle(link, "::after").position).toBe("absolute");
	},
};

export const Row: Story = {
	name: "목록 줄 · 줄 전체가 링크",
	render: () => (
		<div className="flex w-72 flex-col">
			<ItemLink fit="row" tone="medium" icon={<Icon icon={FileText} size="sm" />} href="#/c/posts/1" onClick={keep}>
				봄 신상품 안내
			</ItemLink>
			<ItemLink fit="row" tone="soft" icon={<Icon icon={FileText} size="sm" />} href="#/c/posts/2" onClick={keep}>
				제목 없음
			</ItemLink>
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("link", { name: "봄 신상품 안내" }).offsetHeight).toBe(28);
	},
};
