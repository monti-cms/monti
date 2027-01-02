import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { emulateReducedMotion, prefersReducedMotion, withMotion } from "../../stories/reduced-motion.ts";
import { Button } from "./button.tsx";
import { Menu, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator, Submenu } from "./dropdown-menu.tsx";

const meta = {
	title: "Components/Overlays/DropdownMenu",
	component: Menu,
	args: {
		trigger: <Button>정렬</Button>,
		children: (
			<>
				<MenuRadioGroup defaultValue="asc">
					<MenuRadioItem value="asc">가나다순</MenuRadioItem>
					<MenuRadioItem value="desc">가나다 역순</MenuRadioItem>
				</MenuRadioGroup>
				<MenuItem disabled>태그 찾기</MenuItem>
				<MenuSeparator />
				<MenuItem danger>휴지통으로</MenuItem>
			</>
		),
	},
} satisfies Meta<typeof Menu>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "정렬" }));
		await waitFor(() =>
			expect(screen.getByRole("menuitemradio", { name: "가나다 역순", checked: false })).toBeVisible(),
		);
	},
};

function SortChoices() {
	const [value, setValue] = useState("asc");
	return (
		<Menu trigger={<Button>정렬 선택</Button>}>
			<MenuRadioGroup value={value} onValueChange={setValue}>
				<MenuRadioItem value="asc">가나다순</MenuRadioItem>
				<MenuRadioItem value="desc">가나다 역순</MenuRadioItem>
			</MenuRadioGroup>
		</Menu>
	);
}

export const RadioSelection: Story = {
	name: "단일 선택: 키보드와 선택 상태",
	render: () => <SortChoices />,
	play: async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole("button", { name: "정렬 선택" });
		trigger.focus();
		await userEvent.keyboard("{Enter}");
		const first = await screen.findByRole("menuitemradio", { name: "가나다순", checked: true });
		await waitFor(() => expect(first).toHaveFocus());
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		await waitFor(() => expect(trigger).toHaveFocus());
		await userEvent.keyboard("{Enter}");
		await expect(await screen.findByRole("menuitemradio", { name: "가나다 역순", checked: true })).toBeVisible();
		await expect(screen.getByRole("menuitemradio", { name: "가나다순", checked: false })).toBeVisible();
	},
};

export const WithSubmenu: Story = {
	name: "하위 메뉴",
	args: {
		trigger: <Button>모델</Button>,
		children: (
			<>
				<MenuItem trail={<Icon icon={Check} size="sm" />}>기본값</MenuItem>
				<MenuSeparator />
				<Submenu label="Anthropic">
					<MenuItem>Sonnet 5.5</MenuItem>
					<MenuItem>Opus 5.5</MenuItem>
				</Submenu>
				<Submenu label="OpenAI">
					<MenuItem>GPT-6</MenuItem>
				</Submenu>
			</>
		),
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "모델" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "Anthropic" }));
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "Opus 5.5" })).toBeVisible());
	},
};

const FOLDERS = Array.from({ length: 100 }, (_, index) => `폴더 ${index + 1}`);

export const ManyItems: Story = {
	name: "항목 100개",
	args: {
		trigger: <Button>폴더</Button>,
		children: FOLDERS.map((name) => <MenuItem key={name}>{name}</MenuItem>),
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "폴더" }));
		const menu = await screen.findByRole("menu");
		await waitFor(() => expect(menu.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight));
		await expect(menu.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
		await expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight);
	},
};

const LONG_NAME = "아주 긴 템플릿 이름 ".repeat(20).trim();

export const LongItem: Story = {
	name: "긴 항목: 판은 320px을 넘지 않고, 끝 문구와 하위 메뉴 화살표는 남긴 채 글자를 말줄임한다",
	args: {
		trigger: <Button>템플릿</Button>,
		children: (
			<>
				<MenuItem trail="⌘K">{LONG_NAME}</MenuItem>
				<Submenu label={`${LONG_NAME} 더`}>
					<MenuItem>새 글</MenuItem>
				</Submenu>
			</>
		),
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "템플릿" }));
		const menu = await screen.findByRole("menu");
		await waitFor(() => expect(menu).toBeVisible());
		await expect(menu.offsetWidth).toBeLessThanOrEqual(320);
		await expect(menu.scrollWidth).toBe(menu.clientWidth);
		await expect(screen.getByText("⌘K")).toBeVisible();
	},
};

/** 항목을 고르면 여는 버튼이 다른 버튼으로 바뀌는 메뉴. */
function Replacing() {
	const [isOpen, setIsOpen] = useState(false);
	if (isOpen) return <Button onClick={() => setIsOpen(false)}>돌아가기</Button>;
	return (
		<Menu trigger={<Button>보기</Button>}>
			<MenuItem onAfterClose={() => setIsOpen(true)}>이력</MenuItem>
		</Menu>
	);
}

export const AfterClose: Story = {
	name: "고른 뒤: 여는 버튼을 숨기는 일은 메뉴가 다 닫힌 다음에 한다",
	beforeEach: withMotion,
	render: () => <Replacing />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "보기" }));
		const item = await screen.findByRole("menuitem", { name: "이력" });
		await waitFor(() => expect(item).toBeVisible());
		await userEvent.click(item);
		// 움직임 줄이기에서는 닫히는 도중이 없어 곧바로 바뀐다.
		if (!prefersReducedMotion()) await expect(canvas.queryByRole("button", { name: "돌아가기" })).toBeNull();
		await waitFor(() => expect(canvas.getByRole("button", { name: "돌아가기" })).toBeVisible());
		await expect(screen.queryByRole("menu")).toBeNull();
	},
};

const keepOpen = fn();
const closing = fn();

export const AfterCloseOfClosingItem: Story = {
	name: "고른 뒤: 메뉴를 닫은 항목이 맡긴 일만 한다",
	args: {
		trigger: <Button>보기</Button>,
		children: (
			<>
				<MenuItem closeOnClick={false} onAfterClose={keepOpen}>
					열어 두기
				</MenuItem>
				<MenuItem>그냥 닫기</MenuItem>
				<MenuItem onAfterClose={closing}>이력</MenuItem>
			</>
		),
	},
	beforeEach: () => {
		keepOpen.mockClear();
		closing.mockClear();
	},
	play: async ({ canvas, userEvent }) => {
		/** `열어 두기`를 누른 다음 `close`로 닫고, 닫힌 뒤의 일이 실행될 틈을 준다. */
		const closeWith = async (close: () => Promise<void>) => {
			await userEvent.click(canvas.getByRole("button", { name: "보기" }));
			const item = await screen.findByRole("menuitem", { name: "열어 두기" });
			await waitFor(() => expect(item).toBeVisible());
			await userEvent.click(item);
			await close();
			await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
			await new Promise((resolve) => setTimeout(resolve, 50));
			return [keepOpen.mock.calls.length, closing.mock.calls.length];
		};
		const press = (name: string) => async () => userEvent.click(screen.getByRole("menuitem", { name }));
		await expect(await closeWith(() => userEvent.keyboard("{Escape}"))).toEqual([0, 0]);
		await expect(await closeWith(press("그냥 닫기"))).toEqual([0, 0]);
		await expect(await closeWith(press("이력"))).toEqual([0, 1]);
		await expect(await closeWith(() => userEvent.keyboard("{End}{Enter}"))).toEqual([0, 2]);
	},
};

export const ReducedMotion: Story = {
	name: "움직임 줄이기: 열고 닫는 움직임이 없다",
	play: async ({ canvas, userEvent }) => {
		const animationOf = (menu: HTMLElement) => getComputedStyle(menu).animationName;
		await userEvent.click(canvas.getByRole("button", { name: "정렬" }));
		const menu = await screen.findByRole("menu");
		const restoreMotion = emulateReducedMotion(false);
		const moving = animationOf(menu);
		restoreMotion();
		const restore = emulateReducedMotion(true);
		try {
			const opened = animationOf(menu);
			await userEvent.keyboard("{Escape}");
			const closed = new Set<string>();
			while (menu.isConnected) {
				closed.add(animationOf(menu));
				await new Promise(requestAnimationFrame);
			}
			await expect([moving, opened]).toEqual(["enter", "none"]);
			await expect([...closed].filter((name) => name !== "none")).toEqual([]);
		} finally {
			restore();
		}
	},
};
