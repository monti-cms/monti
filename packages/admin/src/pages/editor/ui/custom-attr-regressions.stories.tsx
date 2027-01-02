import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import { site } from "../../../fixtures/custom-components.tsx";
import {
	bodyScene,
	EditorHarness,
	EMPTY_PARAGRAPH,
	findBody,
	press,
	pressEscape,
	retypeNumber,
	saveBody,
} from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Custom Attribute Regressions",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const probeSite = {
	...site,
	blocks: (site.blocks ?? []).map((block) =>
		block.type === "metric"
			? {
					...block,
					attrs: z.object({
						value: z.number(),
						label: z.string(),
						nullable: z.number().nullable(),
						optional: z.number().optional(),
						mode: z.enum(["일반", "__none__", "__none___"]).optional(),
					}),
				}
			: block,
	),
};
const seed = { value: 42, label: "예시", nullable: 7, optional: 8, mode: "일반" };
const scene = () =>
	bodyScene([{ id: "metric-1", type: "metric", attrs: seed }, EMPTY_PARAGRAPH], [], { site: probeSite });
const decimal = scene();
const enumChoice = scene();

async function openMetric(canvasElement: HTMLElement) {
	const body = await findBody(canvasElement);
	await userEvent.click(within(body).getByText(/^예시:/));
	await press("속성 편집");
	return within(await screen.findByRole("dialog", { name: "metric" }));
}

async function closeMetric() {
	pressEscape();
	await waitFor(() => {
		if (screen.queryByRole("dialog", { name: "metric" })) throw new Error("속성 창이 아직 열려 있다");
	});
}

function metricAttrs(blocks: Awaited<ReturnType<typeof saveBody>>) {
	return blocks.find((block) => block.type === "metric")?.attrs;
}

export const DecimalAndBlankContract: Story = {
	name: "회귀: 맞춤 블록 숫자는 소수를 유지하고 필수·nullable·선택 속성의 빈 값 규칙을 지킨다",
	render: decimal.render,
	play: async ({ canvasElement }) => {
		const attrs = await openMetric(canvasElement);
		const input = attrs.getByRole("spinbutton", { name: "value" });
		for (const value of [0.05, 1.05]) {
			await retypeNumber(input, String(value));
			await expect(input).toHaveValue(value);
			await waitFor(() => expect(screen.getByText(`예시: ${value}`)).toBeVisible());
		}
		await retypeNumber(input, "");
		await waitFor(() => expect(attrs.getByText("값을 입력해 주세요")).toBeVisible());
		await retypeNumber(attrs.getByRole("spinbutton", { name: "nullable" }), "");
		await retypeNumber(attrs.getByRole("spinbutton", { name: "optional" }), "");
		await closeMetric();
		const blocks = await saveBody(canvasElement, decimal);
		await expect(metricAttrs(blocks)).toEqual({ value: 1.05, label: "예시", nullable: null, mode: "일반" });
	},
};

export const LiteralEnumChoice: Story = {
	name: "회귀: 맞춤 블록 열거형 실제 __none__과 없음을 구분하여 저장한다",
	render: enumChoice.render,
	play: async ({ canvasElement }) => {
		const attrs = await openMetric(canvasElement);
		const select = attrs.getByRole("combobox", { name: "mode" });
		await userEvent.click(select);
		await userEvent.click(await screen.findByRole("option", { name: /^__none__$/ }));
		await expect(select).toHaveTextContent("__none__");
		await closeMetric();
		const chosen = await saveBody(canvasElement, enumChoice);
		await expect(metricAttrs(chosen)?.mode).toBe("__none__");

		const reopened = await openMetric(canvasElement);
		const again = reopened.getByRole("combobox", { name: "mode" });
		await expect(again).toHaveTextContent("__none__");
		await userEvent.click(again);
		await userEvent.click(await screen.findByRole("option", { name: /^__none___$/ }));
		await expect(again).toHaveTextContent("__none___");
		await userEvent.click(again);
		await userEvent.click(await screen.findByRole("option", { name: /^없음$/ }));
		await closeMetric();
		const cleared = await saveBody(canvasElement, enumChoice);
		await expect(metricAttrs(cleared)?.mode).toBeUndefined();
	},
};
