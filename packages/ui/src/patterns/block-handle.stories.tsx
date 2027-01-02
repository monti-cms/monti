import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";
import { BLOCKS, BlockHandleDemo } from "../stories/block-handle-demo.tsx";
import { hitSize, Paper, StateRow } from "../stories/editor-demo.tsx";
import { BlockHandle, DropLine, HeldBlock } from "./block-handle.tsx";

const meta = {
	title: "Editor/BlockHandle",
	parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const BlockHandleShowcase: Story = {
	name: "블록 손잡이 · 끌어 옮기기",
	render: () => (
		<div className="flex flex-col gap-4">
			<BlockHandleDemo />
			<Paper label="상태">
				<div className="flex flex-col gap-4">
					<StateRow label="평소">
						<BlockHandle addLabel="추가 예시" gripLabel="손잡이 예시" onAdd={() => {}} />
					</StateRow>
					<StateRow label="다루는 중">
						<BlockHandle active addLabel="추가 예시" gripLabel="다루는 중인 손잡이" onAdd={() => {}} />
					</StateRow>
					<StateRow label="끄는 조각">
						<HeldBlock kind={BLOCKS[1]?.kind ?? ""} text={BLOCKS[1]?.text} />
					</StateRow>
					<StateRow label="놓을 자리">
						<DropLine />
					</StateRow>
				</div>
			</Paper>
		</div>
	),
	play: async ({ canvasElement, userEvent }) => {
		const grip = await screen.findByRole("button", { name: "옮기기 · 메뉴" });
		const add = screen.getByRole("button", { name: "아래에 블록 추가" });
		await expect(hitSize(grip)).toBeGreaterThanOrEqual(24);
		await expect(hitSize(add)).toBeGreaterThanOrEqual(24);

		// 손잡이는 첫 줄의 가운데에 선다.
		const block = canvasElement.querySelector('[data-block="b"]') as HTMLElement;
		const middle = (el: Element, height = el.getBoundingClientRect().height) =>
			el.getBoundingClientRect().top + height / 2;
		await waitFor(() => expect(Math.abs(middle(grip) - middle(block, 28))).toBeLessThanOrEqual(1));

		await userEvent.hover(grip);
		await waitFor(() => expect(document.querySelector('[data-slot="tooltip-content"]')).toBeVisible());

		// 누르는 순간에는 메뉴가 열리지 않아 끌 수 있고, 떼면 열린다.
		await userEvent.pointer({ keys: "[MouseLeft>]", target: grip });
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		await expect(screen.queryByRole("menu")).toBeNull();
		await userEvent.pointer({ keys: "[/MouseLeft]", target: grip });
		await waitFor(() => expect(screen.getByRole("menu")).toBeVisible());
		await expect(grip).toHaveAttribute("aria-expanded", "true");

		// 전환은 옆으로 펼쳐지고, 지금 종류에 체크가 붙는다. 고르면 글은 그대로 두고 종류만 바뀐다.
		screen.getByRole("menuitem", { name: "전환" }).focus();
		await userEvent.keyboard("{ArrowRight}");
		const heading = await screen.findByRole("menuitemradio", { name: "제목 3" });
		await waitFor(() => expect(heading).toBeVisible());
		await expect(screen.getByRole("menuitemradio", { name: "문단" })).toHaveAttribute("aria-checked", "true");
		heading.focus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		await expect(block.querySelector("h2")).toHaveTextContent(/^아침 일곱 시/);

		// 블록을 맨 아래로 끌어 옮긴 직후에도 손잡이가 사라지거나 늦지 않고 옮긴 블록 옆에 바로 선다.
		const lastBlock = canvasElement.querySelector('[data-block="d"]') as HTMLElement;
		const gripBox = grip.getBoundingClientRect();
		const targetY = lastBlock.getBoundingClientRect().bottom + 12;
		grip.dispatchEvent(
			new PointerEvent("pointerdown", { bubbles: true, clientX: gripBox.left + 8, clientY: gripBox.top + 8 }),
		);
		window.dispatchEvent(
			new PointerEvent("pointermove", { bubbles: true, clientX: gripBox.left + 8, clientY: targetY }),
		);
		window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: gripBox.left + 8, clientY: targetY }));
		await waitFor(
			() => {
				expect(grip).toBeVisible();
				expect(Math.abs(middle(grip) - middle(block, 28))).toBeLessThanOrEqual(2);
			},
			{ timeout: 300 },
		);
	},
};
