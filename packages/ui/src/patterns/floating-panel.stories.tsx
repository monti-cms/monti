import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowLeft } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Button, Field, Icon, Input, Select, Textarea } from "../foundation.ts";
import { FloatingPanel } from "./floating-panel.tsx";

const meta = {
	title: "Components/Layout/FloatingPanel",
	component: FloatingPanel,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-140 justify-end bg-frame p-3">
				<Story />
			</div>
		),
	],
	args: {
		title: "속성",
		onClose: fn(),
		children: (
			<div className="flex flex-col gap-4">
				<Field label="주소">
					<Input defaultValue="api-key" />
				</Field>
				<Field label="요약">
					<Textarea rows={3} defaultValue="관리 화면에서 API 키를 넣는 길을 안내한다." />
				</Field>
			</div>
		),
	},
} satisfies Meta<typeof FloatingPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "속성 패널",
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole("region", { name: "속성" })).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "닫기" }));
		await expect(args.onClose).toHaveBeenCalledOnce();
	},
};

export const Narrow: Story = { name: "좁은 너비", args: { width: "sm" } };

export const WithLeadingAction: Story = {
	name: "앞쪽 단추(뒤로 가기)",
	args: {
		title: "찾기",
		leadingAction: (
			<Button variant="quiet" size="sm" iconOnly aria-label="뒤로">
				<Icon icon={ArrowLeft} size="sm" />
			</Button>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "뒤로" })).toBeVisible();
		await expect(canvas.getByRole("heading", { name: "찾기" })).toBeVisible();
	},
};

/** 읽는 글은 흰 종이에, 머리와 바닥의 단추는 틀 바탕에 선다. 글을 내려도 바닥 줄은 제자리다. */
export const PaperBody: Story = {
	name: "흰 종이 본문(떠 있는 창에서 글 읽기)",
	args: {
		title: "인박스와 초안의 경계",
		surface: "floating",
		body: "paper",
		width: "sm",
		children: (
			<div className="flex flex-col gap-3 text-type-body">
				{Array.from({ length: 12 }, (_, index) => index + 1).map((line) => (
					<p key={line} className="m-0">
						{line}. 모은 다음에 고르고, 고른 다음에 쓴다.
					</p>
				))}
			</div>
		),
		footer: (
			<Button variant="secondary" size="sm">
				본문에 넣기
			</Button>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "본문에 넣기" })).toBeVisible();
	},
};

export const TakesFocus: Story = {
	name: "드나드는 패널 · 서면 초점을 받고 Escape로 닫힌다",
	args: {
		takesFocus: true,
		children: (
			<Field label="종류">
				<Select value="text" options={[{ value: "text", label: "텍스트" }]} onValueChange={fn()} />
			</Field>
		),
	},
	play: async ({ args, canvas, userEvent }) => {
		await waitFor(() => expect(canvas.getByRole("region", { name: "속성" })).toHaveFocus());
		const select = canvas.getByRole("combobox", { name: "종류" });
		await userEvent.click(select);
		await screen.findByRole("option", { name: "텍스트" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
		await expect(args.onClose).not.toHaveBeenCalled();
		await waitFor(() => expect(select).toHaveFocus());
		// 닫으면서 뜬 확인 창이 같은 Escape를 받아 바로 닫히지 않게, 패널이 쓴 키는 `document`까지 올라가지 않는다.
		const reached = fn();
		document.addEventListener("keydown", reached);
		await userEvent.keyboard("{Escape}");
		document.removeEventListener("keydown", reached);
		await expect(args.onClose).toHaveBeenCalledOnce();
		await expect(reached).not.toHaveBeenCalled();
	},
};
