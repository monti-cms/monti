import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, within } from "storybook/test";
import { StoryScreen, storyLauncher } from "../../app/story-kit.tsx";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { TrashView } from "./view.tsx";

const items = fixturesOf("default").trash;

/** 휴지통 하나: 고른 것을 스스로 쥔다. 복원 · 영구 삭제 · 비우기는 부른 것만 남긴다. */
function TrashStory({
	empty,
	onRestore,
	onDeleteForever,
	onEmptyTrash,
}: {
	empty: boolean;
	onRestore: (ids: readonly string[]) => void;
	onDeleteForever: (ids: readonly string[]) => void;
	onEmptyTrash: () => void;
}) {
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	return (
		<StoryScreen>
			<TrashView
				items={empty ? [] : items}
				selected={selected}
				onSelectedChange={setSelected}
				onRestore={onRestore}
				onDeleteForever={onDeleteForever}
				onEmptyTrash={onEmptyTrash}
				headerEnd={storyLauncher}
			/>
		</StoryScreen>
	);
}

/** 휴지통: 지운 것의 표, 고르면 뜨는 일괄 작업 막대, 영구 삭제 · 비우기의 확인 창, 빈 휴지통. */
const meta = {
	title: "Screens/Trash",
	component: TrashStory,
	args: { empty: false, onRestore: fn(), onDeleteForever: fn(), onEmptyTrash: fn() },
} satisfies Meta<typeof TrashStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Selected: Story = {
	name: "여러 개 고름",
	play: async ({ args, canvas, userEvent }) => {
		const boxes = canvas.getAllByRole("checkbox");
		await userEvent.click(boxes[1] as HTMLElement);
		await userEvent.click(boxes[2] as HTMLElement);
		const bar = canvas.getByRole("toolbar", { name: "일괄 작업" });
		await expect(bar).toHaveTextContent("2개 선택");
		await userEvent.click(within(bar).getByRole("button", { name: "복원" }));
		await expect(args.onRestore).toHaveBeenCalledWith([items[0]?.id, items[1]?.id]);
	},
};

export const ConfirmEmpty: Story = {
	name: "비우기 확인",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "휴지통 비우기" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "휴지통 비우기" }));
		await expect(args.onEmptyTrash).toHaveBeenCalledOnce();
	},
};

export const Empty: Story = { name: "빈 휴지통", args: { empty: true } };
