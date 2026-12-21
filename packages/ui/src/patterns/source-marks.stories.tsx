import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { LinkTargetBadge, SourceFace, SourceGutterSlot, SourceTitleHighlight } from "./source-marks.tsx";

const meta = {
	title: "Translation/SourceMarks",
	component: SourceFace,
	parameters: { layout: "padded" },
	args: { top: 0, left: 0, width: 0, height: 0 },
} satisfies Meta<typeof SourceFace>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Faces: Story = {
	name: "블록 강조 면 · 여백 칸 · 제목 강조",
	render: () => (
		<div className="flex flex-col gap-8 ps-24">
			<h1 className="relative isolate m-0 text-type-prose-h1">
				<SourceTitleHighlight />
				원문 제목
			</h1>
			<div className="relative isolate w-120 text-type-body">
				<SourceFace top={0} left={0} width={480} height={28} />
				<SourceFace top={44} left={0} width={480} height={28} linking />
				<p className="m-0 h-7">커서가 있는 번역 블록과 이어진 원문</p>
				<p className="m-0 mt-4 h-7">잇는 중인 원문</p>
				<SourceGutterSlot aria-label="미확인" place={{ top: 0, height: 28 }}>
					<LinkTargetBadge />
				</SourceGutterSlot>
			</div>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const faces = canvasElement.querySelectorAll<HTMLElement>('[data-slot="source-face"]');
		await expect([faces[0]?.offsetHeight, faces[1]?.hasAttribute("data-linking")]).toEqual([28, true]);
		await expect(canvas.getByRole("group", { name: "미확인" }).getBoundingClientRect().width).toBe(86);
	},
};
