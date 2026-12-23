import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, MoreHorizontal } from "lucide-react";
import { expect, fn, waitFor } from "storybook/test";
import { Button, ContextMenuItem, Icon, RadioGroup } from "../foundation.ts";
import { PickTile, TileCard, TileGrid } from "./tile-grid.tsx";

const more = (
	<Button variant="quiet" size="xs" iconOnly aria-label="더 보기">
		<Icon icon={MoreHorizontal} size="sm" />
	</Button>
);

const preview = (
	<span className="text-ink-soft">
		<Icon icon={FileText} size="lg" />
	</span>
);

function card(title: string, state: { selected?: boolean; active?: boolean; anySelected?: boolean } = {}) {
	return (
		<TileCard
			key={title}
			slot="demo-tile"
			preview={preview}
			title={title}
			href={`#/media/${title}`}
			onOpen={fn()}
			meta={<span className="text-ink-soft text-type-caption">PDF · 2.3 MB</span>}
			selected={state.selected ?? false}
			active={state.active}
			anySelected={state.anySelected ?? false}
			checkboxLabel={`${title} 고르기`}
			onToggleSelect={fn()}
			moreMenu={more}
			contextMenu={<ContextMenuItem>이름 바꾸기</ContextMenuItem>}
		/>
	);
}

const meta = {
	title: "Components/Display/TileCard",
	component: TileGrid,
	parameters: { layout: "padded" },
	args: { children: null },
} satisfies Meta<typeof TileGrid>;
export default meta;

type Story = StoryObj<typeof meta>;

export const States: Story = {
	name: "쉴 때 · 고름 · 열림",
	render: () => (
		<div className="w-200">
			<TileGrid>
				{card("보도 자료.pdf")}
				{card("고른 파일.pdf", { selected: true, anySelected: true })}
				{card("열린 파일.pdf", { active: true, anySelected: true })}
			</TileGrid>
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("checkbox", { name: "고른 파일.pdf 고르기" })).toBeChecked();
		await expect(canvas.getByRole("link", { name: "보도 자료.pdf" })).toHaveAttribute("href", "#/media/보도 자료.pdf");
	},
};

export const SelectingKeepsMenusQuiet: Story = {
	name: "회귀: 고르는 동안 모든 카드에 고르기 표시는 보이지만, `…` 단추는 가리킨 카드에만 보인다",
	render: () => (
		<div className="w-200">
			<TileGrid>
				{card("보도 자료.pdf", { anySelected: true })}
				{card("고른 파일.pdf", { selected: true, anySelected: true })}
			</TileGrid>
		</div>
	),
	play: async ({ canvas }) => {
		const shown = (control: HTMLElement) =>
			getComputedStyle(control.closest("span[class*=opacity]") as HTMLElement).opacity;
		await expect(canvas.getAllByRole("checkbox").map(shown)).toEqual(["1", "1"]);
		await expect(canvas.getAllByRole("button", { name: "더 보기" }).map(shown)).toEqual(["0", "0"]);
	},
};

export const FocusRing: Story = {
	name: "회귀: 카드 제목이 키보드 초점을 받으면 고른 카드도 틀이 초점 고리를 그린다",
	render: () => (
		<div className="w-200">
			<TileGrid>
				{card("보도 자료.pdf")}
				{card("고른 파일.pdf", { selected: true, anySelected: true })}
			</TileGrid>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		for (const name of ["보도 자료.pdf", "고른 파일.pdf"]) {
			const link = canvas.getByRole("link", { name });
			const frame = link.closest("article")?.firstElementChild as HTMLElement;
			await userEvent.keyboard("{Shift}");
			link.focus();
			await waitFor(() => expect(getComputedStyle(frame).boxShadow).toMatch(/0px 0px 0px 3px/));
			await expect(getComputedStyle(link).outlineStyle).toBe("none");
		}
	},
};

export const Pick: Story = {
	name: "고르기 카드(피커)",
	render: () => (
		<div className="w-200">
			<RadioGroup aria-label="그림" defaultValue="b">
				<TileGrid>
					<PickTile
						slot="pick"
						preview={preview}
						title="a.png"
						meta="PNG"
						pick={{ many: false, value: "a" }}
						checked={false}
					/>
					<PickTile slot="pick" preview={preview} title="b.png" meta="PNG" pick={{ many: false, value: "b" }} checked />
				</TileGrid>
			</RadioGroup>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByText("a.png"));
		await expect(canvas.getByRole("radio", { name: "a.png" })).toBeChecked();
	},
};
