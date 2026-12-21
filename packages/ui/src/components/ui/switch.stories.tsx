import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";
import { FieldSource } from "./field-source.tsx";
import { Switch } from "./switch.tsx";

const meta = {
	title: "Components/Forms/Switch",
	component: Switch,
	args: { label: "댓글 받기" },
} satisfies Meta<typeof Switch>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		const control = canvas.getByRole("switch", { name: "댓글 받기" });
		await userEvent.click(control);
		await expect(control).toBeChecked();
	},
};

export const States: Story = {
	name: "상태",
	render: () => (
		<div className="flex flex-wrap items-center gap-4">
			<Switch label="꺼짐" />
			<Switch label="켜짐" defaultChecked />
			<Switch label="꺼진 컨트롤" disabled />
			<Switch label="오류" aria-invalid />
		</div>
	),
};

/** 설정 한 줄: 이름은 왼쪽 끝, 스위치는 오른쪽 끝. 이름을 눌러도 켜진다. */
export const Row: Story = {
	name: "설정 한 줄",
	args: { layout: "row", label: "상단 고정" },
	decorators: [(Story) => <div className="w-75">{Story()}</div>],
	play: async ({ canvas, canvasElement, userEvent }) => {
		const control = canvas.getByRole("switch", { name: "상단 고정" });
		await userEvent.click(canvas.getByText("상단 고정"));
		await expect(control).toBeChecked();
		// 이름(라벨)이 스위치 앞까지 줄을 다 채워, 빈 곳을 눌러도 켜고 끈다.
		const label = canvasElement.querySelector('[data-slot="choice-label"]') as HTMLElement;
		await expect(control.getBoundingClientRect().left - label.getBoundingClientRect().right).toBeLessThanOrEqual(12);
	},
};

/** [이름] [고리] [바뀜] … [거절 | 수락] [스위치]가 한 줄에 겹치지 않고 선다. 원문 단추는 이름(라벨) 밖이다. */
export const RowWithSourceAndProposal: Story = {
	name: "설정 한 줄 · 원문 단추 · AI 제안 (300px)",
	args: {
		layout: "row",
		label: "상단 고정",
		defaultChecked: true,
		proposal: { onAccept: fn(), onReject: fn() },
		source: (
			<FieldSource state="unseen" name="상단 고정" cardSide="bottom" onConfirm={fn()}>
				켬
			</FieldSource>
		),
	},
	decorators: [(Story) => <div className="w-75">{Story()}</div>],
	play: async ({ canvas, userEvent }) => {
		const control = canvas.getByRole("switch", { name: "상단 고정" });
		const trigger = canvas.getByRole("button", { name: "상단 고정 미확인" });
		const accept = canvas.getByRole("button", { name: "상단 고정 수락" });
		await expect(trigger.closest("label")).toBeNull();
		await expect(trigger.getBoundingClientRect().right).toBeLessThan(
			canvas.getByRole("button", { name: "상단 고정 거절" }).getBoundingClientRect().left,
		);
		await expect(accept.getBoundingClientRect().right).toBeLessThan(control.getBoundingClientRect().left);
		await userEvent.click(trigger);
		await expect(control).toBeChecked();
		// 카드가 열린 채 같은 줄의 스위치를 눌러도 카드는 닫히지 않는다.
		const card = await screen.findByRole("dialog", { name: "상단 고정 원문" });
		await waitFor(() => expect(card).toBeVisible());
		await userEvent.click(control);
		await expect(control).not.toBeChecked();
		await expect(card).toBeVisible();
	},
};

/** 이름이 길면 이름만 말줄임되고 스위치는 줄 끝에 그대로 선다. */
export const RowLongLabel: Story = {
	name: "설정 한 줄 · 긴 이름",
	args: {
		layout: "row",
		label: "검색 결과와 목록에서 이 글을 맨 위에 고정해 보이기",
		proposal: { onAccept: fn(), onReject: fn() },
		source: (
			<FieldSource state="outdated" onConfirm={fn()}>
				켬
			</FieldSource>
		),
	},
	decorators: [(Story) => <div className="w-75">{Story()}</div>],
	play: async ({ canvas, canvasElement }) => {
		const row = canvasElement.querySelector('[data-slot="switch-row"]') as HTMLElement;
		const control = canvas.getByRole("switch");
		await expect(control.getBoundingClientRect().right).toBeLessThanOrEqual(row.getBoundingClientRect().right);
		await expect(row.getBoundingClientRect().height).toBe(20);
	},
};
