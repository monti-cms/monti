import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	BookOpen,
	Camera,
	EighthNotes,
	FileText,
	Film,
	Heart,
	Image,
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
			{ value: "eighth-notes", label: "음악", icon: EighthNotes },
			{ value: "rocket", label: "로켓", icon: Rocket },
			{ value: "heart", label: "하트", icon: Heart },
			{ value: "star", label: "별", icon: Star },
			{ value: "file-text", label: "문서", icon: FileText },
			{ value: "poster", label: "포스터", icon: Image },
		],
	},
];
const ITEMS = GROUPS.flatMap((group) => group.items);
/** 격자를 넘쳐 스크롤해야 하는 묶음들. */
const MANY: readonly IconPickerGroup[] = Array.from({ length: 6 }, (_, index) => ({
	label: `묶음 ${index + 1}`,
	items: ITEMS.map(({ value, label, icon }) => ({
		value: `${value}-${index + 1}`,
		label: `${label} ${index + 1}`,
		icon,
	})),
}));

/** 고른 값과 검색어를 들고 있는 칸. 이야기의 args는 처음 값만 준다. */
function StatefulIconPicker({ value: initial, groups: all, onValueChange, ...props }: IconPickerProps) {
	const [value, setValue] = useState(initial);
	const [query, setQuery] = useState("");
	const groups = all.map((group) => ({ ...group, items: group.items.filter(({ label }) => label.includes(query)) }));
	return (
		<IconPicker
			{...props}
			value={value}
			query={query}
			onQueryChange={setQuery}
			groups={groups.filter((group) => group.items.length > 0)}
			onValueChange={(next) => {
				setValue(all.flatMap((group) => group.items).find((item) => item.value === next));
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

const gridIn = (dialog: HTMLElement) => dialog.querySelector('[data-slot="icon-picker-grid"]') as HTMLElement;
const openTips = () => [...document.querySelectorAll('[data-slot="tooltip-content"]')].map((tip) => tip.textContent);

export const ScrollHidesTooltip: Story = {
	name: "회귀: 격자를 스크롤하면 떠 있던 말풍선이 닫히고, 화살표로 옮겨 간 아이콘의 말풍선은 남는다",
	args: { groups: MANY },
	play: async ({ canvas, userEvent }) => {
		const { dialog, popup } = await openPicker({ canvas, userEvent });
		const grid = gridIn(dialog);
		await userEvent.hover(popup.getByRole("button", { name: "신문 1" }));
		await waitFor(() => expect(openTips()).toEqual(["신문 1"]));
		grid.scrollTop = 20;
		await waitFor(() => expect(openTips()).toEqual([]));

		grid.scrollTop = 0;
		await userEvent.click(popup.getByRole("searchbox"));
		await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
		await waitFor(() => expect(grid.scrollTop).toBeGreaterThan(0));
		const focused = document.activeElement?.getAttribute("aria-label");
		await waitFor(() => expect(openTips()).toEqual([focused]));
		grid.scrollTop = grid.scrollHeight;
		await waitFor(() => expect(openTips()).toEqual([]));

		// 격자가 길어져도 `기본값` 줄은 34px 높이를 그대로 유지한다.
		await expect(Math.round(popup.getByRole("button", { name: "기본값" }).getBoundingClientRect().height)).toBe(34);

		// 아이콘을 가리킨 채 검색으로 숨겼다가 검색어를 지워도 옛 말풍선이 되살아나지 않는다.
		grid.scrollTop = 0;
		const search = popup.getByRole("searchbox");
		await userEvent.hover(popup.getByRole("button", { name: "신문 1" }));
		await waitFor(() => expect(openTips()).toEqual(["신문 1"]));
		await userEvent.click(search);
		await userEvent.keyboard("zzz");
		await waitFor(() => expect(openTips()).toEqual([]));
		await userEvent.click(popup.getByRole("button", { name: "지우기" }));
		await waitFor(() => expect(popup.getByRole("button", { name: "신문 1" })).toBeVisible());
		await expect(openTips()).toEqual([]);
	},
};

export const StableWhileFiltering: Story = {
	name: "회귀: 결과가 줄어도 판의 높이와 검색칸의 자리가 그대로이고 격자만 스크롤한다",
	args: { groups: MANY },
	globals: { viewport: { value: "sized" } },
	parameters: {
		viewport: { options: { sized: { name: "1152×720", styles: { width: "1152px", height: "720px" } } } },
	},
	// 아래 자리가 판 전체보다 좁고 줄어든 판보다는 넓은 곳이라, 높이가 줄면 판이 위에서 아래로 넘어간다.
	decorators: [(Story) => <div className="pt-90">{Story()}</div>],
	play: async ({ canvas, userEvent }) => {
		const { dialog, popup } = await openPicker({ canvas, userEvent });
		const search = popup.getByRole("searchbox");
		await waitFor(() => expect(dialog.getAnimations()).toEqual([]));
		const placeOf = () => [search.getBoundingClientRect().top, dialog.getBoundingClientRect().height];
		const before = placeOf();
		const grid = gridIn(dialog);
		await expect(dialog.scrollHeight).toBe(dialog.clientHeight);
		await expect(grid.scrollHeight).toBeGreaterThan(grid.clientHeight);
		for (const query of ["신문", " 3", "zzz"]) {
			await userEvent.keyboard(query);
			await new Promise((resolve) => setTimeout(resolve, 100));
			await expect(placeOf()).toEqual(before);
		}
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
