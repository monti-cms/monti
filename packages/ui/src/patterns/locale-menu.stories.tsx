import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { LocaleMenu, type LocaleMenuItem } from "./locale-menu.tsx";

const TWO: LocaleMenuItem[] = [
	{ code: "ko", name: "한국어", status: "published" },
	{ code: "en", name: "English", status: "changed", outdated: 3 },
];

const SEVEN: LocaleMenuItem[] = [
	{ code: "ko", name: "한국어", status: "published" },
	{ code: "en", name: "English", status: "published", outdated: 1 },
	{ code: "ja", name: "日本語", status: "changed", outdated: 140 },
	{ code: "pt-BR", name: "Português (Brasil)", status: "draft" },
	{ code: "de", name: "Deutsch", status: "published" },
	{ code: "fr", name: "Français", status: "draft", outdated: 0 },
	{ code: "ar", name: "العربية", status: "published" },
	{ code: "es", name: "Español" },
	{ code: "zh-Hans", name: "简体中文" },
];

const onValue = fn();

function Demo({
	locales,
	initial,
	manage = true,
	variant,
}: {
	locales: readonly LocaleMenuItem[];
	initial: string;
	manage?: boolean;
	variant?: "quiet" | "secondary";
}) {
	const [value, setValue] = useState(initial);
	return (
		<LocaleMenu
			locales={locales}
			value={value}
			sourceLocale="ko"
			variant={variant}
			onValueChange={(code) => {
				onValue(code);
				setValue(code);
			}}
			onAdd={manage ? fn() : undefined}
			onSetSource={manage ? fn() : undefined}
			onRemove={manage ? fn() : undefined}
		/>
	);
}

const meta = {
	title: "Translation/LocaleMenu",
	tags: ["autodocs"],
	component: LocaleMenu,
	args: { locales: TWO, value: "en", sourceLocale: "ko", onValueChange: fn() },
	decorators: [
		(Story) => (
			<div className="flex h-96 w-120 items-start bg-block p-3">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof LocaleMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Quiet: Story = {
	name: "원문 칸 머리 · quiet",
	render: () => <Demo locales={TWO} initial="en" />,
	play: async ({ canvas, userEvent }) => {
		// quiet 단추는 언어 이름만 서고 `∨`가 없다.
		await expect(canvas.getByRole("button", { name: "언어: English" }).querySelector("svg")).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "언어: English" }));
		const english = await screen.findByRole("menuitemradio", { name: /English/ });
		await expect(english).toHaveAttribute("aria-checked", "true");
		await waitFor(() => expect(screen.getByText("원문")).toBeVisible());
		await userEvent.click(screen.getByRole("menuitemradio", { name: /한국어/ }));
		await expect(onValue).toHaveBeenLastCalledWith("ko");
		await expect(canvas.getByRole("button", { name: "언어: 한국어" })).toBeVisible();
	},
};

export const Secondary: Story = {
	name: "목록 머리 · secondary",
	render: () => <Demo locales={TWO} initial="ko" variant="secondary" />,
	play: async ({ canvas }) => {
		// secondary 단추는 이름 뒤에 흐린 `∨`가 선다.
		await expect(canvas.getByRole("button", { name: "언어: 한국어" }).querySelector("svg")).not.toBeNull();
	},
};

export const SiteLocales: Story = {
	name: "목록 상태 줄 · 사이트 언어(site)",
	render: () => (
		<LocaleMenu
			scope="site"
			locales={[
				{ code: "ko", name: "한국어" },
				{ code: "en", name: "English" },
				{ code: "ja", name: "日本語" },
			]}
			value="ko"
			onValueChange={onValue}
		/>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "언어: 한국어" }));
		const rows = await screen.findAllByRole("menuitemradio");
		// 사이트의 모든 언어가 상태 점 없이 서고 관리 항목은 없다.
		await expect(rows.map((row) => row.textContent)).toEqual(["한국어", "English", "日本語"]);
		await expect(screen.queryByRole("menuitem", { name: /언어 추가/ })).toBeNull();
		await expect(rows[0]?.querySelector('[data-slot="locale-menu-status"]')).toBeNull();
		await userEvent.click(rows[1] as HTMLElement);
		await expect(onValue).toHaveBeenLastCalledWith("en");
	},
};

export const ManyLocales: Story = {
	name: "언어 7개 · 긴 이름 · 개수 0 · 1 · 99+",
	render: () => <Demo locales={SEVEN} initial="pt-BR" />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "언어: Português (Brasil)" }));
		const jaRow = await screen.findByRole("menuitemradio", { name: /日本語/ });
		await expect(jaRow).toHaveTextContent("99+");
		await expect(screen.getByRole("menuitemradio", { name: /English/ })).toHaveTextContent("1");
		// 발행 상태 점은 이름 앞에, 바뀜 개수는 이름 바로 뒤에 선다.
		const jaDot = jaRow.querySelector('[data-slot="locale-menu-status"]');
		const jaName = jaRow.querySelector('[data-slot="locale-menu-name"]');
		const jaOutdated = jaRow.querySelector('[data-slot="locale-menu-outdated"]');
		await expect(jaDot?.getBoundingClientRect().right ?? Number.POSITIVE_INFINITY).toBeLessThan(
			jaName?.getBoundingClientRect().left ?? 0,
		);
		await expect(jaName?.getBoundingClientRect().right ?? Number.POSITIVE_INFINITY).toBeLessThan(
			jaOutdated?.getBoundingClientRect().left ?? 0,
		);
		// 점만 서도 발행 상태의 색(발행됨 초록 · 바뀜 주황 · 초안 글자 색)은 그대로다.
		const colorOf = (status: string) => {
			const glyph = document.querySelector(`[data-slot="locale-menu-status"] [data-status="${status}"]`);
			return glyph ? getComputedStyle(glyph).color : "";
		};
		await expect(new Set([colorOf("published"), colorOf("changed"), colorOf("draft")]).size).toBe(3);
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "이 언어 지우기" })).toBeVisible());
	},
};

export const AddLocale: Story = {
	name: "없는 언어 더하기",
	args: { onAdd: fn() },
	render: (args) => <LocaleMenu {...args} locales={SEVEN} value="en" />,
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "언어: English" }));
		// 하위 메뉴는 글쇠로 연다(→로 열면 첫 항목에 초점이 간다).
		const add = await screen.findByRole("menuitem", { name: "언어 추가" });
		await waitFor(() => expect(add).toBeVisible());
		add.focus();
		await userEvent.keyboard("{ArrowRight}");
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "Español" })).toHaveFocus());
		await userEvent.keyboard("{Enter}");
		await expect(args.onAdd).toHaveBeenCalledWith("es");
	},
};

export const SourceCurrent: Story = {
	name: "원문 언어로 볼 때 · 관리 항목 없음",
	render: () => <Demo locales={SEVEN} initial="ko" />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "언어: 한국어" }));
		await screen.findByRole("menuitemradio", { name: /한국어/ });
		await expect(screen.queryByRole("menuitem", { name: "원문 언어로 바꾸기" })).toBeNull();
	},
};

export const ReadOnly: Story = {
	name: "휴지통 글 · 바꾸기만",
	render: () => <Demo locales={SEVEN} initial="en" manage={false} />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "언어: English" }));
		await screen.findByRole("menuitemradio", { name: /English/ });
		await expect(screen.queryByRole("menuitem", { name: "언어 추가" })).toBeNull();
		await expect(screen.queryByRole("menuitem", { name: "이 언어 지우기" })).toBeNull();
	},
};

export const Untranslated: Story = {
	name: "미번역으로 열었을 때",
	render: () => <Demo locales={SEVEN} initial="es" />,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "언어: Español" }));
		await screen.findByRole("menuitemradio", { name: /English/ });
		await expect(screen.queryByRole("menuitemradio", { checked: true })).toBeNull();
		await expect(screen.queryByRole("menuitem", { name: "이 언어 지우기" })).toBeNull();
	},
};

export const Disabled: Story = {
	name: "꺼짐",
	args: { disabled: true },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("button", { name: "언어: English" })).toBeDisabled();
	},
};
