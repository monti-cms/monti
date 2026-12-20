import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { ReadingDoc } from "./reading-doc.tsx";

const { entries, media } = fixturesOf("default");
const doc = entries.find((entry) => entry.body?.blocks.some((block) => block.type === "heading"))?.body ?? {
	blocks: [],
};

/** 읽기 전용 본문: fixture의 `Doc`을 @monti-cms/render로 그리고 관리자 토큰의 읽기 타이포를 입힌다. */
const meta = {
	title: "Tests/Shared/Reading Doc",
	component: ReadingDoc,
	args: { doc, media, idPrefix: "preview-", backLabel: "본문으로" },
	render: (args) => (
		<div className="mx-auto max-w-170 px-8 py-8">
			<ReadingDoc {...args} />
		</div>
	),
} satisfies Meta<typeof ReadingDoc>;
export default meta;

export const AllBlocks: StoryObj<typeof meta> = {
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByRole("heading", { name: "들어가며" })).toBeVisible();
		await expect(canvas.getByText("그림의 캡션")).toBeVisible();
		await expect(canvasElement.querySelector("blockquote")).not.toBeNull();
		await expect(canvasElement.querySelector("[data-monti-footnotes]")).not.toBeNull();
	},
};
