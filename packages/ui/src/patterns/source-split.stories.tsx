import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { ScrollArea, Textarea } from "../foundation.ts";
import { FreshSource, MixedSource } from "../stories/translation-demo.tsx";
import { LocaleMenu, type LocaleMenuItem } from "./locale-menu.tsx";
import { ModeBar } from "./mode-bar.tsx";
import { SourceSplit } from "./source-split.tsx";
import { TranslationSummary } from "./translation-summary.tsx";

const LOCALES: LocaleMenuItem[] = [
	{ code: "ko", name: "한국어", status: "published" },
	{ code: "en", name: "English", status: "draft", outdated: 2 },
	{ code: "ja", name: "日本語" },
];

/** 번역한 본문. 두 번째 문단에 커서가 있어, 원문 칸에서 이어진 블록에 옅은 면이 선다. */
const TRANSLATED = [
	"Monti needs an API key to call a model. Create the key in Settings › Connections.",
	"The key is shown only once. Put it in the server's environment variables right away and restart.",
	"If a key leaks, turn it off right away and create a new one.",
	"On a server many people share, name each key so you can tell who uses it.",
];
const ACTIVE = 1;

/** 번역 칸: 제목 칸과 본문. 제목 칸은 값을 스스로 들고 있어, 새로 만들어지면 친 글이 사라진다. */
function TargetPane({ scroll = true }: { scroll?: boolean }) {
	return (
		<ScrollArea scroll={scroll}>
			<div className="flex flex-col gap-4 px-8 py-6 text-ink text-type-body">
				<div className="px-2.5">
					<Textarea variant="title" rows={1} defaultValue="Adding an API key" aria-label="제목" />
				</div>
				{TRANSLATED.map((text, index) => (
					<p key={text} className={index === ACTIVE ? "rounded-control bg-fill px-2.5 py-1.5" : "px-2.5 py-1.5"}>
						{text}
					</p>
				))}
			</div>
		</ScrollArea>
	);
}

function Demo({
	initialOpen = true,
	initialAligned,
	source = <MixedSource />,
	locale = "en",
	outdated = 2,
	unseen = 1,
	floatingBar,
}: {
	initialOpen?: boolean;
	initialAligned?: boolean;
	source?: ReactNode | null;
	locale?: string;
	outdated?: number;
	unseen?: number;
	floatingBar?: ReactNode;
}) {
	const [open, setOpen] = useState(initialOpen);
	const [aligned, setAligned] = useState(initialAligned ?? false);
	const shared = open && source != null && aligned;
	return (
		<SourceSplit
			open={open}
			onOpenChange={setOpen}
			aligned={initialAligned === undefined ? undefined : aligned}
			onAlignedChange={initialAligned === undefined ? undefined : setAligned}
			sourceLabel="원문 · 한국어"
			source={source}
			targetHeader={<LocaleMenu locales={LOCALES} value={locale} sourceLocale="ko" onValueChange={fn()} onAdd={fn()} />}
			toolbar={<TranslationSummary outdated={outdated} unseen={unseen} />}
			floatingBar={floatingBar}
		>
			<TargetPane scroll={!shared} />
		</SourceSplit>
	);
}

const meta = {
	title: "Translation/SourceSplit",
	tags: ["autodocs"],
	component: SourceSplit,
	parameters: { layout: "fullscreen" },
	args: { open: true, onOpenChange: fn(), sourceLabel: "원문 · 한국어", children: null },
	render: () => <Demo />,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="flex h-140 w-240 bg-block">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SourceSplit>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Mixed: Story = { name: "열림 · 번역하던 글" };

export const Fresh: Story = {
	name: "열림 · 방금 더한 언어",
	render: () => <Demo source={<FreshSource />} outdated={0} unseen={5} />,
};

export const Closed: Story = {
	name: "닫힘",
	render: () => <Demo initialOpen={false} />,
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "원문 보기" })).toBeVisible();
		await expect(canvas.queryByRole("separator")).toBeNull();
	},
};

export const SourceLocale: Story = {
	name: "원문 언어로 볼 때 · 언어 메뉴만",
	render: () => <Demo initialOpen={false} source={null} locale="ko" outdated={0} unseen={0} />,
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("button", { name: "원문 보기" })).toBeNull();
		await expect(canvas.getByRole("button", { name: "언어: 한국어" })).toBeVisible();
	},
};

/** 도구는 언어 메뉴 바로 뒤 왼쪽에 모인다(머리 줄 끝으로 밀리지 않는다). */
export const ToolbarStart: Story = {
	name: "도구는 언어 메뉴 뒤",
	render: () => <Demo initialOpen={false} />,
	play: async ({ canvas }) => {
		const open = canvas.getByRole("button", { name: "원문 보기" }).getBoundingClientRect();
		const summary = canvas.getByRole("button", { name: /다음 원문 바뀜으로 이동/ }).getBoundingClientRect();
		await expect(summary.left - open.right).toBeLessThanOrEqual(8);
	},
};

/** 원문 · 언어 메뉴 · 도구가 모두 없으면 머리 줄이 사라지고 번역 칸이 판 위까지 올라온다. */
export const NoHeader: Story = {
	name: "머리 줄 없음 · 원문 언어 하나",
	render: () => (
		<SourceSplit open={false} onOpenChange={fn()} sourceLabel="원문 · 한국어">
			<TargetPane />
		</SourceSplit>
	),
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('[data-slot="source-split-header"]')).toBeNull();
		const split = canvasElement.querySelector('[data-slot="source-split"]') as HTMLElement;
		const target = canvasElement.querySelector('[data-slot="source-split-target"]') as HTMLElement;
		await expect(target.getBoundingClientRect().top).toBe(split.getBoundingClientRect().top);
	},
};

/** 열림: 언어 메뉴와 남은 일 사이에 1px 세로 선이 선다. */
export const HeaderSeparator: Story = {
	name: "머리 줄 · 언어 메뉴 뒤 선",
	play: async ({ canvas, canvasElement }) => {
		const menu = canvas.getByRole("button", { name: "언어: English" }).getBoundingClientRect();
		const summary = canvas.getByRole("button", { name: /다음 원문 바뀜으로 이동/ }).getBoundingClientRect();
		const line = canvasElement.querySelector('[data-slot="source-split-separator"]') as HTMLElement;
		await expect(line.getBoundingClientRect().width).toBe(1);
		await expect(line.getBoundingClientRect().left).toBeGreaterThan(menu.right);
		await expect(line.getBoundingClientRect().right).toBeLessThan(summary.left);
	},
};

/** 남은 일이 없어 도구가 아무것도 그리지 않으면 언어 메뉴 뒤 선도 숨는다. */
export const HeaderNothingLeft: Story = {
	name: "머리 줄 · 남은 일 없음",
	render: () => <Demo outdated={0} unseen={0} />,
	play: async ({ canvasElement }) => {
		const line = canvasElement.querySelector('[data-slot="source-split-separator"]') as HTMLElement;
		await expect(getComputedStyle(line).display).toBe("none");
	},
};

/** 잇는 중 안내는 두 칸을 밀지 않고 판 아래 가운데에 뜬다. */
export const LinkingBar: Story = {
	name: "잇는 중 · 아래 가운데 막대",
	render: () => (
		<Demo
			floatingBar={
				<ModeBar icon={Link2} shortcut="Esc" onCancel={fn()}>
					연결할 번역 블록을 클릭하세요
				</ModeBar>
			}
		/>
	),
	play: async ({ canvas, canvasElement }) => {
		const status = canvas.getByRole("status");
		await expect(status).toHaveTextContent("연결할 번역 블록을 클릭하세요");
		const header = canvasElement.querySelector('[data-slot="source-split-header"]') as HTMLElement;
		const body = canvasElement.querySelector('[data-slot="source-split-body"]') as HTMLElement;
		const split = canvasElement.querySelector('[data-slot="source-split"]') as HTMLElement;
		const bar = canvasElement.querySelector('[data-slot="mode-bar"]') as HTMLElement;
		// 두 칸은 머리 줄 바로 밑에서 시작하고, 막대는 판 바닥에서 16px 위 가운데에 뜬다.
		await expect(body.getBoundingClientRect().top).toBe(header.getBoundingClientRect().bottom);
		// 막대는 8px 아래에서 떠오르며 나타난다(150ms).
		await waitFor(() => expect(split.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom).toBe(16));
		const center = (rect: DOMRect) => rect.left + rect.width / 2;
		await expect(
			Math.abs(center(bar.getBoundingClientRect()) - center(split.getBoundingClientRect())),
		).toBeLessThanOrEqual(1);
		await expect(canvas.getByRole("button", { name: "취소 Esc" })).toBeVisible();
	},
};

export const Narrow: Story = {
	name: "좁은 판 (644px)",
	decorators: [
		(Story) => (
			<div className="flex h-140 w-161">
				<Story />
			</div>
		),
	],
};

/** 원문 칸을 닫았다 열어도 번역 칸은 새로 만들어지지 않는다: 같은 입력칸에 친 글이 남는다. */
export const KeepsEditor: Story = {
	name: "여닫아도 번역 칸 유지",
	play: async ({ canvas, userEvent }) => {
		const title = canvas.getByRole("textbox", { name: "제목" });
		await userEvent.type(title, " today");
		await userEvent.click(canvas.getByRole("button", { name: "원문 닫기" }));
		await expect(canvas.queryByRole("complementary", { name: "원문" })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "원문 보기" }));
		await expect(canvas.getByRole("complementary", { name: "원문" })).toBeVisible();
		await expect(canvas.getByRole("textbox", { name: "제목" })).toBe(title);
		await expect(title).toHaveValue("Adding an API key today");
	},
};

/** 경계 손잡이: ←→로 16px씩 옮기고, 두 번 누르면 반으로 돌아온다. 800px 판에서는 두 칸 모두 240px을 지켜 30~70%다. */
export const Resize: Story = {
	name: "칸 경계 옮기기",
	decorators: [
		(Story) => (
			<div className="flex h-140 w-200">
				<Story />
			</div>
		),
	],
	play: async ({ canvas, userEvent }) => {
		const divider = canvas.getByRole("separator", { name: "원문 칸 너비 조절" });
		await expect(divider).toHaveAttribute("aria-valuenow", "50");
		// 판의 폭을 잰 뒤에야 240px 한계가 선다.
		await waitFor(() => expect(divider).toHaveAttribute("aria-valuemin", "30"));
		await expect(divider).toHaveAttribute("aria-valuemax", "70");
		divider.focus();
		await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
		await expect(divider).toHaveAttribute("aria-valuenow", "56");
		await userEvent.keyboard("{ArrowLeft}");
		await expect(divider).toHaveAttribute("aria-valuenow", "54");
		await userEvent.keyboard("{End}");
		await expect(divider).toHaveAttribute("aria-valuenow", "70");
		await userEvent.dblClick(divider);
		await expect(divider).toHaveAttribute("aria-valuenow", "50");
	},
};

/** 행 맞춤을 껐다 켜도 번역 칸은 새로 만들어지지 않는다: 같은 입력칸에 친 글이 남는다. */
export const AlignedToggle: Story = {
	name: "행 맞춤 토글 · 번역 칸 유지",
	render: () => <Demo initialAligned />,
	play: async ({ canvas, userEvent }) => {
		const title = canvas.getByRole("textbox", { name: "제목" });
		await userEvent.type(title, " synced");
		const toggle = canvas.getByRole("button", { name: "행 맞춤" });
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "false");
		await expect(canvas.getByRole("textbox", { name: "제목" })).toBe(title);
		await expect(title).toHaveValue("Adding an API key synced");
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
		await expect(canvas.getByRole("textbox", { name: "제목" })).toBe(title);
	},
};
