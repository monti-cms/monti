import type { RenderComponents } from "@monti-cms/render";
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

/** 플러그인의 좁은 패널(340px)에서 읽는 본문. */
export const Compact: StoryObj<typeof meta> = {
	args: { compact: true },
	render: (args) => (
		<div className="w-85 p-4">
			<ReadingDoc {...args} />
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByRole("heading", { name: "들어가며" })).toBeVisible();
		const body = canvasElement.querySelector(".ma-reading");
		const { fontSize, wordBreak } = getComputedStyle(body ?? canvasElement);
		await expect([fontSize, wordBreak]).toEqual(["14px", "keep-all"]);
	},
};

const broken = () => {
	throw new Error("직접 준 컴포넌트의 오류");
};
const brokenOverrides = { quote: broken, note: broken } as RenderComponents;

export const RegressionIsolatesOverrides: StoryObj<typeof meta> = {
	name: "회귀: 직접 준 컴포넌트가 오류를 던져도 그 자리에 안의 글만 남고 나머지 본문은 그대로다",
	// React는 오류 경계가 받은 오류도 콘솔에 적으므로 의도한 오류 메시지만 허용한다.
	parameters: { layoutLint: { allowConsoleError: ["직접 준 컴포넌트의 오류"] } },
	args: {
		doc: {
			blocks: [
				{ id: "code", type: "codeBlock", content: [{ type: "text", text: "const a = 1;" }] },
				{
					id: "quote",
					type: "quote",
					children: [{ id: "q-1", type: "paragraph", content: [{ type: "text", text: "인용 글" }] }],
				},
				{
					id: "p-1",
					type: "paragraph",
					content: [
						{ type: "text", text: "멀쩡한 문단과 " },
						{ type: "text", text: "표시한 글", marks: [{ type: "note" }] },
					],
				},
			],
		},
		codeBlock: broken,
		components: brokenOverrides,
	},
	play: async ({ canvasElement }) => {
		const body = canvasElement.querySelector(".ma-reading");
		await expect(body?.textContent).toBe("const a = 1;인용 글멀쩡한 문단과 표시한 글");
		await expect(body?.querySelector("p:last-of-type")).toBeVisible();
	},
};
