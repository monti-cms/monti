import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import { useState } from "react";
import { expect, screen, waitFor } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button } from "./button.tsx";
import { Menu, MenuItem, MenuSeparator, Submenu } from "./dropdown-menu.tsx";

const meta = {
	title: "Components/Overlays/DropdownMenu",
	component: Menu,
	args: {
		trigger: <Button>정렬</Button>,
		children: (
			<>
				<MenuItem trail={<Icon icon={Check} size="sm" />}>가나다순</MenuItem>
				<MenuItem>가나다 역순</MenuItem>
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
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "가나다 역순" })).toBeVisible());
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
	render: () => <Replacing />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "보기" }));
		const item = await screen.findByRole("menuitem", { name: "이력" });
		await waitFor(() => expect(item).toBeVisible());
		await userEvent.click(item);
		await expect(canvas.queryByRole("button", { name: "돌아가기" })).toBeNull();
		await waitFor(() => expect(canvas.getByRole("button", { name: "돌아가기" })).toBeVisible());
		await expect(screen.queryByRole("menu")).toBeNull();
	},
};
