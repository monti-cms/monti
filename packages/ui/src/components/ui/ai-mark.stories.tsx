import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import loop from "../../assets/monti-loop.json";
import { withMotion } from "../../stories/reduced-motion.ts";
import { AiMark, loopInk } from "./ai-mark.tsx";

const meta = {
	title: "AI/AiMark",
	component: AiMark,
} satisfies Meta<typeof AiMark>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 나타날 때 0.7초에 걸쳐 한 번 그어지고, 다 그으면 원래 그림과 같다. */
export const Default: Story = {
	name: "기본",
	beforeEach: withMotion,
	play: async ({ canvasElement }) => {
		const path = canvasElement.querySelector('[data-slot="ai-mark"] path');
		await waitFor(() => expect(path).toHaveAttribute("d", loop.d), { timeout: 3000 });
	},
};

const FRAMES = Array.from({ length: 14 }, (_, i) => (i + 1) / 14);

/** 긋는 도중의 모습. 어느 때든 펜이 지나간 자리에만 잉크가 있고, 나중에 교차할 획은 미리 보이지 않는다. */
export const Drawing: Story = {
	name: "긋는 차례",
	render: () => (
		<div className="grid w-fit grid-cols-7 gap-4 text-brand">
			{FRAMES.map((progress) => (
				<svg
					key={progress}
					aria-hidden="true"
					viewBox={loop.viewBox}
					fill="currentColor"
					className="h-14 w-24"
					data-progress={progress}
				>
					<path d={loopInk(progress).d} />
				</svg>
			))}
		</div>
	),
	play: async ({ canvasElement }) => {
		const [, , width, height] = loop.viewBox.split(" ").map(Number);
		for (const svg of canvasElement.querySelectorAll<SVGSVGElement>("svg[data-progress]")) {
			const path = svg.querySelector("path") as SVGPathElement;
			const progress = Number(svg.dataset.progress);
			const passed = Array.from({ length: 201 }, (_, i) => loopInk((progress * i) / 200));
			const early: string[] = [];
			for (let x = 0; x <= width; x += 0.2)
				for (let y = 0; y <= height; y += 0.2) {
					const inked = path.isPointInFill(new DOMPoint(x, y));
					if (inked && !passed.some((pen) => Math.hypot(pen.x - x, pen.y - y) <= pen.radius + 0.2))
						early.push(`${x.toFixed(1)},${y.toFixed(1)}`);
				}
			await expect(early).toEqual([]);
			await expect(path.isPointInFill(new DOMPoint(passed[200].x, passed[200].y))).toBe(true);
		}
	},
};
