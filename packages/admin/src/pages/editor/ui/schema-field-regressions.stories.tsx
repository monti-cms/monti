import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { AdminClient } from "../../../shared/api/client.ts";
import { DRAFT_ID, makeBaseSchema, seedFixtures } from "./story-fixtures.ts";
import { EditorHarness, isSaved, pressSave, retypeNumber } from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Schema Field Regressions",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

let numberClient: AdminClient;
let selectClient: AdminClient;
let conditionalClient: AdminClient;

function fieldClient() {
	return seedFixtures((fixtures) => {
		fixtures.schema = makeBaseSchema({
			decimal: { type: "number", label: "수치" },
			category: { type: "select", label: "분류", options: ["일반", "__none__", "__none___"] },
			source: {
				type: "conditional",
				label: "출처",
				options: { external: { fields: { mode: { type: "select", label: "방식", options: ["__none__", "일반"] } } } },
			},
		});
	});
}

export const DecimalTyping: Story = {
	name: "회귀: 소수점을 직접 입력해 저장해도 숫자 값이 바뀌지 않는다",
	render: () => {
		numberClient = fieldClient();
		return <EditorHarness client={numberClient} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const input = canvas.getByRole("spinbutton", { name: "수치" });
		for (const value of [0.05, 1.05]) {
			await retypeNumber(input, String(value));
			await expect(input).toHaveValue(value);
			await pressSave(canvasElement);
			await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
			const saved = await numberClient.entries.get({ id: DRAFT_ID, draft: true });
			await expect(saved.fields.decimal).toBe(value);
		}
	},
};

export const LiteralChoice: Story = {
	name: "회귀: 실제 선택지 __none__은 저장과 발행에서 보존되고 없음을 고를 때만 비워진다",
	render: () => {
		selectClient = fieldClient();
		return <EditorHarness client={selectClient} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const select = canvas.getByRole("combobox", { name: "분류" });
		await userEvent.click(select);
		await userEvent.click(await body.findByRole("option", { name: /^__none__$/ }));
		await expect(select).toHaveTextContent("__none__");
		await pressSave(canvasElement);
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
		const draft = await selectClient.entries.get({ id: DRAFT_ID, draft: true });
		await expect(draft.fields.category).toBe("__none__");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(async () => {
			const published = await selectClient.entries.get({ id: DRAFT_ID, draft: false });
			expect(published.fields.category).toBe("__none__");
		});
		await userEvent.click(select);
		await userEvent.click(await body.findByRole("option", { name: /^__none___$/ }));
		await expect(select).toHaveTextContent("__none___");
		await userEvent.click(select);
		await userEvent.click(await body.findByRole("option", { name: /^없음$/ }));
		await pressSave(canvasElement);
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
		const cleared = await selectClient.entries.get({ id: DRAFT_ID, draft: true });
		await expect(cleared.fields.category).toBeUndefined();
	},
};

export const ConditionalLiteralChoice: Story = {
	name: "회귀: 조건부 분기 안의 실제 선택지 __none__은 저장되고 분기의 없음은 하위 값도 지운다",
	render: () => {
		conditionalClient = fieldClient();
		return <EditorHarness client={conditionalClient} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const branch = canvas.getByRole("combobox", { name: "출처" });
		await userEvent.click(branch);
		await userEvent.click(await body.findByRole("option", { name: "external" }));
		const nested = await canvas.findByRole("combobox", { name: "방식" });
		await userEvent.click(nested);
		await userEvent.click(await body.findByRole("option", { name: /^__none__$/ }));
		await expect(nested).toHaveTextContent("__none__");
		await pressSave(canvasElement);
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
		const draft = await conditionalClient.entries.get({ id: DRAFT_ID, draft: true });
		await expect(draft.fields.source).toEqual({ option: "external", fields: { mode: "__none__" } });
		await userEvent.click(branch);
		await userEvent.click(await body.findByRole("option", { name: /^없음$/ }));
		await expect(canvas.queryByRole("combobox", { name: "방식" })).not.toBeInTheDocument();
		await pressSave(canvasElement);
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
		const cleared = await conditionalClient.entries.get({ id: DRAFT_ID, draft: true });
		await expect(cleared.fields.source).toBeUndefined();
	},
};
