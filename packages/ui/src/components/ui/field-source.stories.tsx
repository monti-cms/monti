import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Chip } from "../../primitives/chip.tsx";
import { SourceDiff } from "../../primitives/source-diff.tsx";
import { Field } from "./field.tsx";
import { FieldSource } from "./field-source.tsx";
import { Input } from "./input.tsx";
import { Switch } from "./switch.tsx";
import { Textarea } from "./textarea.tsx";

const meta = {
	title: "Translation/FieldSource",
	tags: ["autodocs"],
	component: FieldSource,
	args: { state: "unseen", onConfirm: fn(), name: "요약", children: "API 키를 만들고 넣는 방법." },
	render: (args) => (
		<Field label="요약">
			<Input defaultValue="How to create and add an API key." />
			<FieldSource {...args} />
		</Field>
	),
	decorators: [
		(Story) => (
			<div className="w-80">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FieldSource>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Unseen: Story = {
	name: "확인 안 함",
	play: async ({ args, canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "요약" });
		const description = document.getElementById(input.getAttribute("aria-describedby") ?? "");
		await expect(description).toHaveTextContent("API 키를 만들고 넣는 방법.");
		await userEvent.click(canvas.getByRole("button", { name: "요약 확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

export const Outdated: Story = {
	name: "원문 바뀜 · 비교 카드",
	args: {
		state: "outdated",
		cardSide: "bottom",
		children: "API 키를 만들고 안전하게 넣는 방법.",
		diff: (
			<SourceDiff
				parts={[
					{ text: "API 키를 " },
					{ text: "만들고 ", change: "removed" },
					{ text: "만들고 안전하게 ", change: "added" },
					{ text: "넣는 방법." },
				]}
			/>
		),
	},
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.queryByRole("button", { name: "요약 확인" })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "요약 바뀜" }));
		// 카드 머리에 칸 이름과 상태가 서고, 몸에는 이전 · 현재 원문 비교가 선다.
		const card = await screen.findByRole("dialog", { name: "요약 원문이 바뀌었어요" });
		await waitFor(() => expect(card).toBeVisible());
		await expect(card).toHaveTextContent("이전 원문");
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

export const OutdatedMedia: Story = {
	name: "원문 바뀜 · 미디어 이름",
	args: {
		state: "outdated",
		name: "대표 이미지",
		cardSide: "bottom",
		children: "cover-2026-winter.png",
		diff: (
			<SourceDiff
				parts={[
					{ text: "cover-2025-autumn.png", change: "removed" },
					{ text: " " },
					{ text: "cover-2026-winter.png", change: "added" },
				]}
			/>
		),
	},
	render: (args) => (
		<div className="flex flex-col gap-1.5">
			<span className="font-semibold text-ink text-type-label">대표 이미지</span>
			<div className="flex h-14 items-center rounded-control bg-fill px-3 text-ink-soft text-type-label">
				cover-2025-autumn.png
			</div>
			<FieldSource {...args} />
		</div>
	),
};

/** 원문 값이 글이 아닐 때(태그 칸): 1줄에는 칩이 서고, 카드는 `detail`로 펼친 모습을 보인다. */
export const RichValue: Story = {
	name: "칩 값 · 펼친 모습",
	args: {
		name: "태그",
		cardSide: "bottom",
		children: (
			<span className="inline-flex gap-1">
				<Chip>보안</Chip>
				<Chip>API</Chip>
				<Chip>설정</Chip>
			</span>
		),
		detail: (
			<span className="flex flex-wrap gap-1">
				<Chip>보안</Chip>
				<Chip>API</Chip>
				<Chip>설정</Chip>
				<Chip>처음 쓰는 사람</Chip>
			</span>
		),
	},
	render: (args) => (
		<Field label="태그">
			<Input defaultValue="security, api" />
			<FieldSource {...args} />
		</Field>
	),
	play: async ({ canvas, userEvent }) => {
		const preview = canvas.getByRole("button", { name: "태그 원문" });
		await expect(preview.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
		await userEvent.click(preview);
		const card = await screen.findByRole("dialog", { name: "태그 원문" });
		await expect(card).toHaveTextContent("처음 쓰는 사람");
	},
};

export const EmptySource: Story = {
	name: "빈 원문",
	args: { children: "비어 있음" },
};

export const LongSource: Story = {
	name: "긴 원문 · 카드 열기",
	args: {
		cardSide: "bottom",
		children:
			"관리자 화면에서 API 키를 만들고, 그 키를 서버의 환경 변수에 넣은 뒤 다시 시작하면 Monti가 모델을 부를 수 있다. 키는 만든 직후 한 번만 보이므로 바로 안전한 곳에 적어 둔다.",
	},
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "요약 원문" }));
		await waitFor(() => expect(screen.getByText("원문")).toBeVisible());
		// 같은 Field의 입력칸을 눌러 타이핑해도 원문 카드는 닫히지 않는다.
		await userEvent.click(canvas.getByRole("textbox", { name: "요약" }));
		await expect(screen.getByText("원문")).toBeVisible();
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

export const WithProposalAndTrail: Story = {
	name: "AI 제안 · 글자 수 · 오류와 함께",
	args: { state: "outdated", children: "API 키를 넣는 방법." },
	render: (args) => (
		<Field label="요약" trail="31 / 80" error="80자 안으로 써 주세요" proposal={{ onAccept: fn(), onReject: fn() }}>
			<Textarea defaultValue="How to add an API key." />
			<FieldSource {...args} />
		</Field>
	),
};

export const UnderSwitch: Story = {
	name: "Field 밖 · 스위치 줄 아래",
	args: { name: "목차 보이기", children: "켬" },
	render: (args) => (
		<div className="flex flex-col gap-1.5">
			<Switch layout="row" label="목차 보이기" />
			<FieldSource {...args} />
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "목차 보이기 확인" })).toBeEnabled();
	},
};

export const SettingsWidth: Story = {
	name: "글 설정 폭 (300px)",
	args: { state: "outdated", children: "Monti로 API 키를 넣는 방법 · 처음 쓰는 사람을 위한 안내" },
	decorators: [
		(Story) => (
			<div className="w-75">
				<Story />
			</div>
		),
	],
};

export const Disabled: Story = {
	name: "꺼짐",
	args: { disabled: true },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "요약 확인" })).toBeDisabled();
	},
};
