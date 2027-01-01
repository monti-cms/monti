import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	BookOpen,
	Camera,
	FileText,
	Film,
	Heart,
	Image,
	Music,
	Newspaper,
	NotebookPen,
	Rocket,
	Star,
} from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";
import { IconPicker, type IconPickerGroup, type IconPickerProps } from "./icon-picker.tsx";

const GROUPS: readonly IconPickerGroup[] = [
	{
		label: "글",
		items: [
			{ value: "book-open", label: "펼친 책", icon: BookOpen },
			{ value: "newspaper", label: "신문", icon: Newspaper },
			{ value: "notebook-pen", label: "공책", icon: NotebookPen },
		],
	},
	{
		label: "미디어",
		items: [
			{ value: "image", label: "그림", icon: Image },
			{ value: "camera", label: "카메라", icon: Camera },
			{ value: "film", label: "필름", icon: Film },
			{ value: "music", label: "음악", icon: Music },
			{ value: "rocket", label: "로켓", icon: Rocket },
			{ value: "heart", label: "하트", icon: Heart },
			{ value: "star", label: "별", icon: Star },
			{ value: "file-text", label: "문서", icon: FileText },
			{ value: "poster", label: "포스터", icon: Image },
		],
	},
];
const ITEMS = GROUPS.flatMap((group) => group.items);

/** 고른 값과 검색어를 들고 있는 칸. 이야기의 args는 처음 값만 준다. */
function StatefulIconPicker({ value: initial, onValueChange, ...props }: IconPickerProps) {
	const [value, setValue] = useState(initial);
	const [query, setQuery] = useState("");
	const groups = GROUPS.map((group) => ({ ...group, items: group.items.filter(({ label }) => label.includes(query)) }));
	return (
		<IconPicker
			{...props}
			value={value}
			query={query}
			onQueryChange={setQuery}
			groups={groups.filter((group) => group.items.length > 0)}
			onValueChange={(next) => {
				setValue(ITEMS.find((item) => item.value === next));
				onValueChange(next);
			}}
		/>
	);
}

const meta = {
	title: "Components/Forms/IconPicker",
	component: IconPicker,
	render: (args) => <StatefulIconPicker {...args} />,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="min-h-110 bg-block p-5">
				<Story />
			</div>
		),
	],
	args: {
		label: "아이콘",
		value: undefined,
		fallback: { label: "기본값", icon: FileText },
		groups: GROUPS,
		query: "",
		onQueryChange: () => {},
		onValueChange: fn(),
		searchPlaceholder: "아이콘 찾기",
		emptyLabel: "맞는 아이콘이 없어요",
	},
} satisfies Meta<typeof IconPicker>;
export default meta;

type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

async function openPicker({ canvas, userEvent }: Pick<Play, "canvas" | "userEvent">) {
	const trigger = canvas.getByRole("button", { name: /^아이콘 / });
	await userEvent.click(trigger);
	const dialog = await screen.findByRole("dialog", { name: "아이콘" });
	const popup = within(dialog);
	await waitFor(() => expect(popup.getByRole("searchbox", { name: "아이콘 찾기" })).toHaveFocus());
	return { trigger, dialog, popup };
}

export const Default: Story = {
	name: "기본 · 고르면 닫히고 초점이 버튼으로 돌아온다",
	play: async ({ args, canvas, userEvent }) => {
		const { trigger, popup } = await openPicker({ canvas, userEvent });
		await userEvent.click(popup.getByRole("button", { name: "펼친 책" }));
		await expect(args.onValueChange).toHaveBeenCalledWith("book-open");
		await waitFor(() => expect(trigger).toHaveFocus());
		await expect(trigger).toHaveAccessibleName("아이콘 펼친 책");
	},
};

export const Selected: Story = {
	name: "고른 아이콘 · 맨 위 기본값으로 되돌린다",
	args: { value: ITEMS[0] },
	play: async ({ args, canvas, userEvent }) => {
		const { trigger, dialog, popup } = await openPicker({ canvas, userEvent });
		const tile = popup.getByRole("button", { name: "펼친 책" });
		await expect(tile).toHaveAttribute("aria-pressed", "true");
		await expect([tile.offsetWidth, tile.offsetHeight]).toEqual([32, 32]);
		await expect(dialog.scrollWidth).toBe(dialog.clientWidth);
		await userEvent.click(popup.getByRole("button", { name: "기본값" }));
		await expect(args.onValueChange).toHaveBeenCalledWith(undefined);
		await waitFor(() => expect(trigger).toHaveAccessibleName("아이콘 기본값"));
	},
};

export const Keyboard: Story = {
	name: "키보드 · 화살표로 격자를 다니고 Escape로 닫는다",
	play: async ({ args, canvas, userEvent }) => {
		const { trigger, popup } = await openPicker({ canvas, userEvent });
		const tile = (name: string) => popup.getByRole("button", { name });
		await userEvent.keyboard("{ArrowDown}");
		await expect(tile("펼친 책")).toHaveFocus();
		await userEvent.keyboard("{ArrowRight}{ArrowDown}");
		await expect(tile("카메라")).toHaveFocus();
		await userEvent.keyboard("{ArrowDown}");
		await expect(tile("포스터")).toHaveFocus();
		await userEvent.keyboard("{ArrowUp}{ArrowUp}");
		await expect(tile("펼친 책")).toHaveFocus();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(trigger).toHaveFocus());
		await expect(args.onValueChange).not.toHaveBeenCalled();
	},
};

export const Search: Story = {
	name: "검색 · 맞는 묶음만 남는다",
	play: async ({ canvas, userEvent }) => {
		const { popup } = await openPicker({ canvas, userEvent });
		await userEvent.keyboard("책");
		const names = popup.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
		await expect(names).toEqual(["지우기", "펼친 책", "공책"]);
	},
};

export const Empty: Story = {
	name: "맞는 아이콘이 없음",
	play: async ({ canvas, userEvent }) => {
		const { popup } = await openPicker({ canvas, userEvent });
		await userEvent.keyboard("zzz");
		await waitFor(() => expect(popup.getByText("맞는 아이콘이 없어요")).toBeVisible());
	},
};

export const Dark: Story = {
	name: "어두운 화면",
	args: { value: ITEMS[0] },
	globals: { theme: "dark" },
	play: async ({ canvas, userEvent }) => {
		await openPicker({ canvas, userEvent });
	},
};

export const Disabled: Story = { name: "꺼짐", args: { value: ITEMS[0], disabled: true } };
