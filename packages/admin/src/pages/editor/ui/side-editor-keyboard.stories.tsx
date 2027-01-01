// 본문 없는 항목의 상세 패널을 키보드로 쓰는 회귀 스토리: 저장이 끝난 뒤의 초점과 Escape로 닫기.

import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { AdminClient } from "../../../shared/api/client.ts";
import { seedFixtures, TAG_ID } from "./story-fixtures.ts";
import { isPanelSaved, SideEditorHarness } from "./story-harness.tsx";

const meta: Meta<typeof SideEditorHarness> = {
	title: "Tests/Editor/SideKeyboard",
	component: SideEditorHarness,
	parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof SideEditorHarness>;

const panel = () => screen.getByRole("region");

export const SaveKeepsFocusInPanel: Story = {
	name: "회귀: 상세 패널의 저장 단추에서 Enter로 저장해 단추가 사라져도 초점이 패널에 남는다",
	render: () => <SideEditorHarness client={seedFixtures()} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.type(await canvas.findByRole("textbox", { name: "이름" }), "!");
		(await canvas.findByRole("button", { name: "저장" })).focus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(isPanelSaved(canvasElement)).toBe(true));
		expect(document.activeElement).toBe(panel());
	},
};

const held: { started: number; answer: () => void } = { started: 0, answer: () => undefined };

/** 저장 요청을 `held.answer()`를 부를 때까지 붙잡는 클라이언트. */
function heldSaves(): AdminClient {
	const base = seedFixtures();
	held.started = 0;
	return {
		...base,
		entries: {
			...base.entries,
			update: async (input) => {
				await new Promise<void>((resolve) => {
					held.answer = resolve;
					held.started += 1;
				});
				return base.entries.update(input);
			},
		},
	};
}

export const AutosaveMovesOnlyLostFocus: Story = {
	name: "회귀: 자동 저장이 끝날 때 초점이 저장 단추에 있었으면 패널에 남고, 입력칸에 있었으면 그대로 둔다",
	render: () => <SideEditorHarness client={heldSaves()} collection="tags" id={TAG_ID} autosaveDelayMs={100} />,
	play: async ({ canvas, canvasElement }) => {
		const input = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.type(input, "!");
		await waitFor(() => expect(held.started).toBe(1));
		canvas.getByRole("button", { name: "저장" }).focus();
		held.answer();
		await waitFor(() => expect(isPanelSaved(canvasElement)).toBe(true));
		expect(document.activeElement).toBe(panel());

		await userEvent.type(input, "?");
		await waitFor(() => expect(held.started).toBe(2));
		held.answer();
		await waitFor(() => expect(isPanelSaved(canvasElement)).toBe(true));
		expect(document.activeElement).toBe(input);
	},
};

const closed = fn();

export const EscapeClosesPanel: Story = {
	name: "회귀: 상세 패널 안에서 Escape를 누르면 닫히고, 한글 조합 중이거나 열린 고르기가 쓴 Escape로는 닫히지 않는다",
	render: () => {
		closed.mockClear();
		const client = seedFixtures(({ schema }) => {
			const fields = schema.collections.tags?.fields;
			if (fields) fields.related = { type: "relation", to: "tags", many: true, label: "관련 태그" };
		});
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} onClose={closed} />;
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "이름" });
		expect(document.activeElement).toBe(panel());
		input.focus();
		fireEvent.keyDown(input, { key: "Escape", isComposing: true });
		// Safari는 조합을 끝내는 글쇠를 keyCode 229로만 알린다.
		fireEvent.keyDown(input, { key: "Escape", keyCode: 229 });

		await userEvent.click(canvas.getByRole("combobox", { name: "관련 태그" }));
		await screen.findAllByRole("option");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("option")).toBeNull());

		await userEvent.click(canvas.getByRole("button", { name: "공개 및 항목 작업" }));
		await screen.findByRole("menu");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		expect(closed).not.toHaveBeenCalled();

		input.focus();
		await userEvent.keyboard("{Escape}");
		expect(closed).toHaveBeenCalledOnce();
	},
};

export const EscapeAsksBeforeLosingEdits: Story = {
	name: "회귀: 저장하지 않은 상세 패널에서 Escape를 누르면 닫기 단추처럼 나갈지 먼저 묻는다",
	render: () => {
		closed.mockClear();
		const client = seedFixtures();
		return (
			<SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} onClose={closed} />
		);
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.type(input, "!");
		await userEvent.keyboard("{Escape}");
		const dialog = await screen.findByRole("alertdialog");
		await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
		// 확인 창의 Escape는 창만 닫는다.
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect([closed.mock.calls.length, (input as HTMLInputElement).value]).toEqual([0, "리뷰!"]);
		expect(document.activeElement).toBe(input);

		await userEvent.keyboard("{Escape}");
		await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "나가기" }));
		await waitFor(() => expect(closed).toHaveBeenCalledOnce());
	},
};

export const CancelLeaveAfterAutosaveKeepsFocus: Story = {
	name: "회귀: 저장 단추에서 연 이탈 확인 창이 떠 있는 동안 자동 저장이 끝나도, 취소하면 초점이 패널에 있어 Escape로 닫힌다",
	render: () => {
		closed.mockClear();
		return (
			<SideEditorHarness client={heldSaves()} collection="tags" id={TAG_ID} autosaveDelayMs={100} onClose={closed} />
		);
	},
	play: async ({ canvas, canvasElement }) => {
		const input = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.type(input, "!");
		await waitFor(() => expect(held.started).toBe(1));
		canvas.getByRole("button", { name: "저장" }).focus();
		await userEvent.keyboard("{Escape}");
		const dialog = await screen.findByRole("alertdialog");
		await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
		held.answer();
		await waitFor(() => expect(canvasElement.textContent).toContain("저장됨"));
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(document.activeElement).toBe(panel());
		await userEvent.keyboard("{Escape}");
		expect(closed).toHaveBeenCalledOnce();
	},
};
