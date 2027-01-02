import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import { FileRow } from "../../primitives/file-row.tsx";
import { SourceDiff } from "../../primitives/source-diff.tsx";
import { SourceDiffTags, SourceTags } from "../../primitives/source-diff-values.tsx";
import { Button } from "./button.tsx";
import { Field } from "./field.tsx";
import { FieldSource } from "./field-source.tsx";
import { Input } from "./input.tsx";
import { Switch } from "./switch.tsx";
import { Textarea } from "./textarea.tsx";

const DIFF = (
	<SourceDiff
		parts={[
			{ text: "API 키를 " },
			{ text: "만들고 ", change: "removed" },
			{ text: "만들고 안전하게 ", change: "added" },
			{ text: "넣는 방법." },
		]}
	/>
);

/** 카드는 95%에서 커지며 열린다. 다 열린 뒤에 자리를 재도록 기다린다. */
const settled = (card: HTMLElement) => waitFor(() => expect(card.getAnimations()).toEqual([]));

const meta = {
	title: "Translation/FieldSource",
	tags: ["autodocs"],
	component: FieldSource,
	args: { state: "unseen", onConfirm: fn(), name: "요약", cardSide: "bottom", children: "API 키를 만들고 넣는 방법." },
	render: (args) => (
		<Field label="요약" source={<FieldSource {...args} />}>
			<Input defaultValue="How to create and add an API key." />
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

/** 이름 줄에 `미확인` 단추만 서고, 컨트롤 아래에는 아무것도 서지 않는다. 누르면 원문 카드가 열린다. */
export const Unseen: Story = {
	name: "미확인",
	play: async ({ args, canvas, canvasElement, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "요약 미확인" });
		const label = canvasElement.querySelector('[data-slot="field-label"]') as HTMLElement;
		const input = canvas.getByRole("textbox", { name: "요약" });
		// 단추는 이름 바로 뒤, 입력칸 위에 선다.
		await expect(trigger.getBoundingClientRect().left).toBeGreaterThan(label.getBoundingClientRect().right);
		await expect(trigger.getBoundingClientRect().bottom).toBeLessThanOrEqual(input.getBoundingClientRect().top);
		await expect(trigger.closest("label")).toBeNull();
		await userEvent.click(trigger);
		const card = await screen.findByRole("dialog", { name: "요약" });
		await waitFor(() => expect(card).toBeVisible());
		await expect(card).toHaveTextContent("API 키를 만들고 넣는 방법.");
		// 단추를 눌러도 칸에 초점이 가지 않는다(라벨 밖).
		await expect(input).not.toHaveFocus();
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

export const Outdated: Story = {
	name: "바뀜 · 비교 카드",
	args: { state: "outdated", children: "API 키를 만들고 안전하게 넣는 방법.", diff: DIFF },
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "요약 바뀜" }));
		// 카드 머리에 칸 이름과 상태가 서고, 몸의 우물에는 줄 이름 없이 한 문단 비교가 선다.
		const card = await screen.findByRole("dialog", { name: "요약 원문이 바뀌었어요" });
		await waitFor(() => expect(card).toBeVisible());
		await expect(within(card).getByText("만들고").tagName).toBe("DEL");
		await expect(card).not.toHaveTextContent("이전 원문");
		// 판은 위아래 12px만 비우고, 좌우 여백은 세 구역이 저마다 둔다.
		const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(card);
		await expect([paddingTop, paddingRight, paddingBottom, paddingLeft]).toEqual(["12px", "0px", "12px", "0px"]);
		await settled(card);
		const box = card.getBoundingClientRect();
		// 원문 값은 판의 좌우 12px 안쪽에 선 우물(다른 바탕 · 테두리)에 담겨 머리 · 바닥과 갈린다.
		const well = card.querySelector('[data-slot="field-source-diff"]') as HTMLElement;
		const inset = well.getBoundingClientRect();
		await expect([Math.round(inset.left - box.left), Math.round(box.right - inset.right)]).toEqual([12, 12]);
		await expect(getComputedStyle(well).backgroundColor).not.toBe(getComputedStyle(card).backgroundColor);
		await expect(well).toContainElement(card.querySelector('[data-slot="source-diff"]'));
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

/** 원문 값이 글이 아닐 때(태그 칸): 카드가 `detail`로 펼친 모습을 보인다. */
export const RichValue: Story = {
	name: "칩 값 · 펼친 모습",
	args: {
		name: "태그",
		detail: (
			<SourceTags
				items={[
					{ key: "security", label: "보안" },
					{ key: "api", label: "API" },
					{ key: "settings", label: "설정" },
					{ key: "new", label: "처음 쓰는 사람" },
				]}
			/>
		),
	},
	render: (args) => (
		<Field label="태그" source={<FieldSource {...args} />}>
			<Input defaultValue="security, api" />
		</Field>
	),
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "태그 미확인" });
		// 단추는 20px(2xs)로 보이고, 누르는 곳(`::after`)은 위아래로 24px까지 닿는다.
		await expect(trigger.getBoundingClientRect().height).toBe(20);
		await expect(Number.parseFloat(getComputedStyle(trigger, "::after").height)).toBeGreaterThanOrEqual(24);
		await userEvent.click(trigger);
		const card = await screen.findByRole("dialog", { name: "태그" });
		await expect(card).toHaveTextContent("처음 쓰는 사람");
		// 칩은 우물과 다른 바탕이라 우물 안에서도 하나씩 보인다.
		const well = card.querySelector('[data-slot="field-source-diff"]') as HTMLElement;
		const chip = well.querySelector('[data-slot="source-chip"]') as HTMLElement;
		await expect(getComputedStyle(chip).backgroundColor).not.toBe(getComputedStyle(well).backgroundColor);
	},
};

/** 태그 칸의 원문이 바뀜: 위 줄에 지운 태그, 아래 줄에 더한 태그. */
export const OutdatedTags: Story = {
	name: "바뀜 · 태그 비교",
	args: {
		state: "outdated",
		name: "태그",
		diff: (
			<SourceDiffTags
				before={[
					{ key: "security", label: "보안" },
					{ key: "old", label: "관리자" },
				]}
				after={[
					{ key: "security", label: "보안" },
					{ key: "new", label: "처음 쓰는 사람" },
				]}
			/>
		),
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "태그 바뀜" }));
		const card = await screen.findByRole("dialog", { name: "태그 원문이 바뀌었어요" });
		await expect(card).toHaveTextContent("관리자");
		await expect(card).toHaveTextContent("처음 쓰는 사람");
	},
};

/** 판 · 머리 · 바닥에는 선이 없고, 원문 값을 담은 우물에만 옅은 테두리가 선다. */
export const CardWithoutLines: Story = {
	name: "우물에만 테두리",
	args: { defaultOpen: true },
	play: async () => {
		const card = await screen.findByRole("dialog", { name: "요약" });
		await waitFor(() => expect(card).toBeVisible());
		await expect(card).toHaveAttribute("data-monti-surface", "popover");
		const borders = [card, ...card.children].map((node) => getComputedStyle(node).borderTopWidth);
		await expect(borders).toEqual(["0px", "0px", "1px", "0px"]);
		await settled(card);
		// 닫기 단추는 판의 12px 위 여백에 서고, `×` 그림의 오른쪽 끝이 `확인`과 같은 16px 줄에 맞는다.
		const close = screen.getByRole("button", { name: "닫기" });
		const glyph = (close.querySelector("svg") as SVGElement).getBoundingClientRect();
		const confirm = screen.getByRole("button", { name: "확인" }).getBoundingClientRect();
		const box = card.getBoundingClientRect();
		await expect(Math.round(close.getBoundingClientRect().top - box.top)).toBe(12);
		await expect([Math.round(box.right - glyph.right), Math.round(box.right - confirm.right)]).toEqual([16, 16]);
	},
};

export const LongSource: Story = {
	name: "긴 원문 · 칸에 써도 카드 유지",
	args: {
		children:
			"관리자 화면에서 API 키를 만들고, 그 키를 서버의 환경 변수에 넣은 뒤 다시 시작하면 Monti가 모델을 부를 수 있다. 키는 만든 직후 한 번만 보이므로 바로 안전한 곳에 적어 둔다.",
	},
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "요약 미확인" }));
		const card = await screen.findByRole("dialog", { name: "요약" });
		await waitFor(() => expect(card).toBeVisible());
		// 같은 Field의 입력칸을 눌러 타이핑해도 원문 카드는 닫히지 않는다.
		const input = canvas.getByRole("textbox", { name: "요약" });
		await userEvent.click(input);
		await userEvent.type(input, "!");
		await expect(card).toBeVisible();
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await expect(args.onConfirm).toHaveBeenCalledOnce();
	},
};

/** 몸이 넘치면 제 안에서 스크롤하고, 스크롤 막대는 글을 덮지 않고 우물의 테두리에서 5px 떨어져 선다. */
export const OverflowScrollbar: Story = {
	name: "넘치는 원문 · 스크롤 막대는 우물 끝에",
	args: {
		defaultOpen: true,
		children: Array.from(
			{ length: 20 },
			() =>
				"관리자 화면에서 API 키를 만들고, 그 키를 서버의 환경 변수에 넣은 뒤 다시 시작하면 Monti가 모델을 부를 수 있다.",
		).join(" "),
	},
	play: async () => {
		const card = await screen.findByRole("dialog", { name: "요약" });
		const viewport = card.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
		await waitFor(() => expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight));
		const thumb = () => card.querySelector('[data-slot="scroll-area-thumb"]')?.getBoundingClientRect();
		await settled(card);
		await waitFor(() => expect(thumb()?.width).toBe(4));
		const box = viewport.getBoundingClientRect();
		await expect(Math.round(box.right - (thumb()?.right ?? 0))).toBe(5);
		const text = card.querySelector('[data-slot="scroll-area-content"]')?.firstElementChild
			?.firstElementChild as HTMLElement;
		await expect(Math.round(box.right - text.getBoundingClientRect().right)).toBe(12);
	},
};

/** 확인하면 단추가 사라져도 초점은 BODY로 빠지지 않고 다음 칸의 원문 단추로 간다. */
export const ConfirmMovesFocus: Story = {
	name: "확인 뒤 다음 원문 단추로",
	render: function Render(args) {
		return (
			<form className="flex flex-col gap-4">
				<ConfirmableField name="요약" onConfirm={args.onConfirm} />
				<ConfirmableField name="설명" onConfirm={args.onConfirm} />
			</form>
		);
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "요약 미확인" }));
		await screen.findByRole("dialog", { name: "요약" });
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await waitFor(() => expect(canvas.getByRole("button", { name: "설명 미확인" })).toHaveFocus());
	},
};

/** 확인한 기록이 저장된 뒤에 단추가 사라지는 칸. `delay`(ms)를 주면 저장처럼 늦게 사라진다. */
function ConfirmableField({ name, onConfirm, delay }: { name: string; onConfirm: () => void; delay?: number }) {
	const [seen, setSeen] = useState(false);
	return (
		<Field
			label={name}
			source={
				seen ? null : (
					<FieldSource
						state="unseen"
						name={name}
						cardSide="bottom"
						onConfirm={() => {
							if (delay === undefined) setSeen(true);
							else setTimeout(() => setSeen(true), delay);
							onConfirm();
						}}
					>
						원문
					</FieldSource>
				)
			}
		>
			<Input defaultValue="Text" />
		</Field>
	);
}

/** 원문 단추가 하나뿐인 칸: 확인하면 초점이 같은 칸의 입력칸으로 간다. */
export const ConfirmFocusesControl: Story = {
	name: "확인 뒤 같은 칸 입력칸으로",
	render: function Render(args) {
		return <ConfirmableField name="요약" onConfirm={args.onConfirm} />;
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "요약 미확인" }));
		await screen.findByRole("dialog", { name: "요약" });
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "요약" })).toHaveFocus());
	},
};

/** 파일을 여럿 두는 칸: 확인하면 파일 줄의 `빼기`가 아니라 이름 줄 끝의 `추가`로 간다. */
export const ConfirmFocusesTrail: Story = {
	name: "확인 뒤 이름 줄 끝 단추로",
	render: (args) => (
		<Field
			label="사진"
			trail={
				<Button variant="quiet" size="2xs">
					추가
				</Button>
			}
			source={
				<FieldSource state="unseen" name="사진" cardSide="bottom" onConfirm={args.onConfirm}>
					원문
				</FieldSource>
			}
		>
			<FileRow name="cover.png" onRemove={fn()} removeLabel="cover.png 빼기" />
		</Field>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "사진 미확인" }));
		await screen.findByRole("dialog", { name: "사진" });
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await waitFor(() => expect(canvas.getByRole("button", { name: "추가" })).toHaveFocus());
	},
};

/** 저장이 끝난 뒤 단추가 늦게 사라져도 초점은 BODY로 빠지지 않고 다음 원문 단추, 마지막이면 같은 칸 입력칸에 남는다. */
export const ConfirmAsyncKeepsFocus: Story = {
	name: "늦게 사라져도 확인 뒤 초점 유지",
	render: function Render(args) {
		return (
			<form className="flex flex-col gap-4">
				<ConfirmableField name="요약" delay={60} onConfirm={args.onConfirm} />
				<ConfirmableField name="설명" delay={60} onConfirm={args.onConfirm} />
			</form>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const settle = () => new Promise((resolve) => setTimeout(resolve, 300));
		await userEvent.click(canvas.getByRole("button", { name: "요약 미확인" }));
		await screen.findByRole("dialog", { name: "요약" });
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await waitFor(() => expect(canvas.queryByRole("button", { name: "요약 미확인" })).toBeNull());
		await settle();
		const next = canvas.getByRole("button", { name: "설명 미확인" });
		await expect([document.activeElement === document.body, document.activeElement === next]).toEqual([false, true]);

		await userEvent.click(next);
		await screen.findByRole("dialog", { name: "설명" });
		await userEvent.click(screen.getByRole("button", { name: "확인" }));
		await waitFor(() => expect(canvas.queryByRole("button", { name: "설명 미확인" })).toBeNull());
		await settle();
		const input = canvas.getByRole("textbox", { name: "설명" });
		await expect([document.activeElement === document.body, document.activeElement === input]).toEqual([false, true]);
	},
};

/** 바로 가기처럼 카드를 바깥이 열고 칸에 초점을 주는 칸들. `다음`을 누를 때마다 다음 칸의 카드를 열고 그 입력칸에 초점을 준다. */
function JumpingFields({ names }: { names: string[] }) {
	const [current, setCurrent] = useState<number | null>(null);
	const jump = () => {
		const next = current === null ? 0 : (current + 1) % names.length;
		setCurrent(next);
		requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-jump="${names[next]}"] input`)?.focus());
	};
	return (
		<div className="flex flex-col gap-4">
			<Button variant="secondary" size="sm" onClick={jump}>
				다음
			</Button>
			{names.map((name, index) => (
				<div key={name} data-jump={name}>
					<Field
						label={name}
						source={
							<FieldSource
								state="outdated"
								name={name}
								cardSide="bottom"
								open={current === index}
								onOpenChange={(open) => setCurrent(open ? index : null)}
								initialFocus={false}
								onConfirm={() => {}}
							>
								원문
							</FieldSource>
						}
					>
						<Input defaultValue="Text" />
					</Field>
				</div>
			))}
		</div>
	);
}

/** 앞 칸의 카드가 닫히는 사이 바로 가기가 다음 칸으로 초점을 옮기면, 닫히는 카드가 초점을 앞 칸으로 되가져가지 않는다. */
export const JumpKeepsNextFocus: Story = {
	name: "잇단 바로 가기에 초점 유지",
	render: () => <JumpingFields names={["요약", "설명"]} />,
	play: async ({ canvas, userEvent }) => {
		const settle = () => new Promise((resolve) => setTimeout(resolve, 300));
		const next = canvas.getByRole("button", { name: "다음" });
		await userEvent.click(next);
		await screen.findByRole("dialog", { name: "요약 원문이 바뀌었어요" });
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "요약" })).toHaveFocus());
		await settle();

		await userEvent.click(next);
		await screen.findByRole("dialog", { name: "설명 원문이 바뀌었어요" });
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "요약 원문이 바뀌었어요" })).toBeNull());
		await settle();
		await expect(canvas.getByRole("textbox", { name: "설명" })).toHaveFocus();
	},
};

/** 제안(고리 · `거절 | 수락`)과 원문 단추가 한 이름 줄에 겹치지 않고 함께 선다. 300px 글 설정 폭. */
export const WithProposal: Story = {
	name: "AI 제안과 함께 (300px)",
	args: { state: "outdated", diff: DIFF },
	render: (args) => (
		<div className="w-75">
			<Field
				label="요약"
				error="80자 안으로 써 주세요"
				proposal={{ onAccept: fn(), onReject: fn() }}
				source={<FieldSource {...args} />}
			>
				<Textarea defaultValue="How to add an API key." />
			</Field>
		</div>
	),
	play: async ({ canvas }) => {
		const trigger = canvas.getByRole("button", { name: "요약 바뀜" }).getBoundingClientRect();
		const reject = canvas.getByRole("button", { name: "요약 거절" }).getBoundingClientRect();
		await expect(trigger.right).toBeLessThan(reject.left);
		await expect(Math.abs(trigger.top + trigger.height / 2 - (reject.top + reject.height / 2))).toBeLessThanOrEqual(1);
	},
};

/** 이름이 아주 길면 이름만 말줄임되고, 고리 · 원문 단추 · `거절 | 수락` · 글자 수는 한 줄에 그대로 선다. */
export const LongLabel: Story = {
	name: "긴 이름 · 제안 · 글자 수 (300px)",
	args: { state: "outdated", name: "검색 결과에 보이는 아주 긴 요약 설명 칸", diff: DIFF },
	render: (args) => (
		<div className="w-75">
			<Field
				label="검색 결과에 보이는 아주 긴 요약 설명 칸"
				trail="31 / 80"
				proposal={{ onAccept: fn(), onReject: fn() }}
				source={<FieldSource {...args} />}
			>
				<Textarea defaultValue="How to add an API key." />
			</Field>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const label = canvasElement.querySelector('[data-slot="field-label"] span') as HTMLElement;
		await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
		const trigger = canvas.getByRole("button", { name: /바뀜$/ }).getBoundingClientRect();
		const accept = canvas.getByRole("button", { name: /수락$/ }).getBoundingClientRect();
		await expect(trigger.right).toBeLessThan(accept.left);
		await expect(Math.abs(trigger.top + trigger.height / 2 - (accept.top + accept.height / 2))).toBeLessThanOrEqual(1);
		const row = (canvasElement.querySelector('[data-slot="field-label"]') as HTMLElement).parentElement as HTMLElement;
		await expect(row.getBoundingClientRect().height).toBe(16);
	},
};

/** 스위치 한 줄: [이름] [고리] [바뀜] … [거절 | 수락] [스위치]. 단추는 이름(라벨) 밖에 선다. */
export const InSwitchRow: Story = {
	name: "스위치 줄 · AI 제안과 함께 (300px)",
	args: { state: "outdated", name: "상단 고정", children: "켬", diff: DIFF },
	render: (args) => (
		<div className="w-75">
			<Switch
				layout="row"
				label="상단 고정"
				defaultChecked
				proposal={{ onAccept: fn(), onReject: fn() }}
				source={<FieldSource {...args} />}
			/>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const control = canvas.getByRole("switch", { name: "상단 고정" });
		const trigger = canvas.getByRole("button", { name: "상단 고정 바뀜" });
		await expect(trigger.closest("label")).toBeNull();
		const accept = canvas.getByRole("button", { name: "상단 고정 수락" }).getBoundingClientRect();
		await expect(trigger.getBoundingClientRect().right).toBeLessThan(
			canvas.getByRole("button", { name: "상단 고정 거절" }).getBoundingClientRect().left,
		);
		await expect(accept.right).toBeLessThan(control.getBoundingClientRect().left);
		// 단추를 눌러도 스위치는 그대로다.
		await userEvent.click(trigger);
		await expect(control).toBeChecked();
		await screen.findByRole("dialog", { name: "상단 고정 원문이 바뀌었어요" });
	},
};

export const Disabled: Story = {
	name: "확인 꺼짐",
	args: { disabled: true },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "요약 미확인" }));
		await screen.findByRole("dialog", { name: "요약" });
		await expect(screen.getByRole("button", { name: "확인" })).toBeDisabled();
	},
};
