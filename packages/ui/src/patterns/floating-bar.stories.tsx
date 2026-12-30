import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	Asterisk,
	Bold,
	Code,
	Highlighter,
	Italic,
	Link,
	type LucideIcon,
	RemoveFormatting,
	Strikethrough,
	Subscript,
	Superscript,
	TextSelect,
	Underline,
} from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import { Button, Icon, Input, Popover } from "../foundation.ts";
import { EDITABLE, Paper, PROSE } from "../stories/editor-demo.tsx";
import { Anchored } from "./anchored.tsx";
import { LinkCard, MarkCard } from "./editor-blocks.tsx";
import { FloatingBar, FloatingBarButton, FloatingBarSeparator } from "./floating-bar.tsx";

const meta = {
	title: "Editor/FormattingBar",
	parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const FORMATS: { key: string; label: string; icon: LucideIcon; look: string }[] = [
	{ key: "bold", label: "굵게", icon: Bold, look: "font-bold" },
	{ key: "italic", label: "기울임", icon: Italic, look: "italic" },
	{ key: "underline", label: "밑줄", icon: Underline, look: "underline" },
	{ key: "strike", label: "취소선", icon: Strikethrough, look: "line-through" },
	{ key: "code", label: "코드", icon: Code, look: "font-mono" },
];

function FormatBar({ on, onChange }: { on: string[]; onChange: (next: string[]) => void }) {
	const toggle = (key: string) => onChange(on.includes(key) ? on.filter((k) => k !== key) : [...on, key]);
	const button = (key: string, label: string, icon: LucideIcon) => (
		<FloatingBarButton key={key} label={label} pressed={on.includes(key)} onClick={() => toggle(key)}>
			<Icon icon={icon} />
		</FloatingBarButton>
	);
	return (
		<FloatingBar label="글자 서식">
			{FORMATS.map(({ key, label, icon }) => button(key, label, icon))}
			<FloatingBarButton label="서식 지우기" disabled={on.length === 0} onClick={() => onChange([])}>
				<Icon icon={RemoveFormatting} />
			</FloatingBarButton>
			<FloatingBarSeparator />
			<FloatingBarButton
				label="링크"
				trigger={(trigger) => (
					<Popover trigger={trigger} title="링크">
						<Input aria-label="링크 주소" placeholder="https://" />
						<div className="flex justify-end">
							<Button variant="primary">넣기</Button>
						</div>
					</Popover>
				)}
			>
				<Icon icon={Link} />
			</FloatingBarButton>
			<FloatingBarButton label="각주">
				<Icon icon={Asterisk} />
			</FloatingBarButton>
			<FloatingBarSeparator />
			{button("sup", "위첨자", Superscript)}
			{button("sub", "아래첨자", Subscript)}
		</FloatingBar>
	);
}

function FormatDemo() {
	const [on, setOn] = useState(["bold"]);
	const [word, setWord] = useState<HTMLElement | null>(null);
	const [column, setColumn] = useState<HTMLElement | null>(null);
	const look = FORMATS.filter(({ key }) => on.includes(key)).map((format) => format.look);
	return (
		<Paper ref={setColumn} label="고른 글자 위의 서식 막대">
			<div {...EDITABLE} className="pt-10 outline-none">
				<p className={PROSE}>
					아침 일곱 시, 역 앞 빵집에 불이 켜진다. 걷기로 한 길은 강을 따라 난 오래된{" "}
					<span ref={setWord} className={`bg-selected ${look.join(" ")}`}>
						둑길
					</span>
					이고, 해가 들기 전까지는 아무도 없다.
				</p>
			</div>
			<Anchored anchor={word} place="selection-above" within={column}>
				<FormatBar on={on} onChange={setOn} />
			</Anchored>
		</Paper>
	);
}

const LONG_LINK = "https://example.dev/walks/2026/spring/riverside-embankment?from=station&to=bus-stop";

function LinkDemo({ readOnly, href, onUnlink }: { readOnly?: boolean; href: string; onUnlink?: () => void }) {
	const [link, setLink] = useState<HTMLElement | null>(null);
	return (
		<Paper label={readOnly ? "링크 카드 · 읽기 전용" : "링크 카드 · 편집"}>
			<p className={`${PROSE} pb-12`}>
				걷는 길은{" "}
				<a ref={setLink} href={href} className="underline underline-offset-2">
					둑길 안내
				</a>
				에 적어 두었다.
			</p>
			<Anchored anchor={link} place="below-start">
				<LinkCard href={href} readOnly={readOnly} onEdit={() => {}} onUnlink={onUnlink} />
			</Anchored>
		</Paper>
	);
}

const unlink = fn();

export const FormattingAndLinkBar: Story = {
	name: "서식 막대 · 링크 카드",
	render: () => (
		<div className="flex flex-col gap-4">
			<FormatDemo />
			<LinkDemo href={LONG_LINK} onUnlink={unlink} />
			<LinkDemo readOnly href="/docs/start" />
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const bar = await screen.findByRole("toolbar", { name: "글자 서식" });
		const body = canvas.getByRole("textbox", { name: "본문" });
		const bold = screen.getByRole("button", { name: "굵게" });

		// 고른 글자가 오른쪽 끝에 있어도 막대는 글 칸을 벗어나지 않는다.
		const column = body.getBoundingClientRect();
		await waitFor(() => expect(bar.getBoundingClientRect().right).toBeLessThanOrEqual(column.right + 1));
		await expect(bar.getBoundingClientRect().left).toBeGreaterThanOrEqual(column.left - 1);

		await userEvent.click(body);
		await userEvent.click(bold);
		await expect(bold).toHaveAttribute("aria-pressed", "false");
		await expect(body).toHaveFocus();
		await userEvent.click(bold);
		await expect(bold).toHaveAttribute("aria-pressed", "true");

		// 막대에 들어갔다가 본문으로 돌아와도 막대의 단추는 Tab 순서에 남는다.
		bold.focus();
		body.focus();
		await expect(bold.tabIndex).toBe(0);

		const link = screen.getByRole("button", { name: "링크" });
		await userEvent.hover(link);
		await waitFor(() => expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveTextContent("링크"));
		await userEvent.click(link);
		await waitFor(() => expect(screen.getByRole("textbox", { name: "링크 주소" })).toBeVisible());
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("textbox", { name: "링크 주소" })).toBeNull());

		// 읽기 전용 카드에는 열기 · 복사만 남는다.
		await expect(screen.getAllByRole("link", { name: "열기" })).toHaveLength(2);
		await expect(screen.getAllByRole("button", { name: "복사" })).toHaveLength(2);
		await expect(screen.getAllByRole("button", { name: "수정" })).toHaveLength(1);
		unlink.mockClear();
		await userEvent.click(screen.getByRole("button", { name: "링크 빼기" }));
		await expect(unlink).toHaveBeenCalledOnce();
	},
};

const editMark = fn();
const removeMark = fn();

function MarkDemo({ name, value, onEdit }: { name: string; value?: string; onEdit?: () => void }) {
	const [mark, setMark] = useState<HTMLElement | null>(null);
	return (
		<Paper label={`마크 카드 · ${name}`}>
			<p className={`${PROSE} pb-12`}>
				걷는 길은{" "}
				<span ref={setMark} className="underline decoration-dotted underline-offset-2">
					둑길
				</span>
				이다.
			</p>
			<Anchored anchor={mark} place="below-start">
				<MarkCard
					icon={value ? TextSelect : Highlighter}
					name={name}
					value={value}
					onEdit={onEdit}
					onRemove={removeMark}
				/>
			</Anchored>
		</Paper>
	);
}

const LONG_VALUE = "해가 들기 전까지는 아무도 없는, 강을 따라 난 오래된 둑길로 역에서 걸어서 십 분이 걸린다";

export const MarkCards: Story = {
	name: "마크 카드",
	render: () => (
		<div className="flex flex-col gap-4">
			<MarkDemo name="툴팁" value={LONG_VALUE} onEdit={editMark} />
			<MarkDemo name="색" onEdit={editMark} />
			<MarkDemo name="언급" value="target: monti" />
		</div>
	),
	play: async ({ userEvent }) => {
		const card = await screen.findByRole("toolbar", { name: "툴팁" });
		const value = within(card).getByTitle(LONG_VALUE);
		await expect(value.scrollWidth).toBeGreaterThan(value.clientWidth);
		editMark.mockClear();
		removeMark.mockClear();
		await userEvent.click(within(card).getByRole("button", { name: "수정" }));
		await userEvent.click(within(card).getByRole("button", { name: "제거" }));
		await expect([editMark.mock.calls.length, removeMark.mock.calls.length]).toEqual([1, 1]);

		const plain = screen.getByRole("toolbar", { name: "색" });
		await expect(plain.querySelector('[data-slot="mark-card-value"]')).toBeNull();
		const buttonsOf = (name: string) =>
			within(screen.getByRole("toolbar", { name }))
				.getAllByRole("button")
				.map((each) => each.getAttribute("aria-label"));
		await expect([buttonsOf("색"), buttonsOf("언급")]).toEqual([["수정", "제거"], ["제거"]]);
	},
};
