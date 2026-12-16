import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";
import type { Scenario } from "../fixtures/scenarios.ts";
import { MontiAdmin } from "./monti-admin.tsx";

function AdminAt({ hash, scenario }: { hash: string; scenario?: Scenario }) {
	localStorage.clear();
	if (scenario) {
		const search = new URLSearchParams(window.location.search);
		search.set("scenario", scenario);
		window.history.replaceState(null, "", `?${search}`);
	}
	window.location.hash = hash;
	return <MontiAdmin key={hash} />;
}

const meta = {
	title: "App/MontiAdmin",
	component: AdminAt,
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		const { search } = window.location;
		return () => window.history.replaceState(null, "", search || window.location.pathname);
	},
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

export const AppShell: Story = {
	name: "앱 껍데기 · 사이드바 토글",
	args: { hash: "#/c/posts" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "사이드바 접기 · ⌘B" }));
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="sidebar"][data-collapsed]')).not.toBeNull());
		await userEvent.click(canvas.getByRole("button", { name: "미디어" }));
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible());
		await userEvent.click(canvas.getByRole("button", { name: "사이드바 열기 · ⌘B" }));
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="sidebar"][data-collapsed]')).toBeNull());
	},
};

const inViewport = (element: Element) => {
	const rect = element.getBoundingClientRect();
	return rect.top >= 0 && rect.left >= 0 && rect.bottom <= window.innerHeight && rect.right <= window.innerWidth;
};

export const ExtremeList: Story = {
	name: "극단 데이터 · 폴더 100개와 컬렉션 16개가 있는 글 목록",
	args: { hash: "#/c/posts", scenario: "extreme" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible(), { timeout: 5000 });
		// 컬렉션이 많으면 가운데 목록만 스크롤하고 바닥의 설정은 화면 안에 남는다.
		const nav = canvasElement.querySelector('[data-slot="sidebar-content"]');
		expect(within(nav as HTMLElement).getAllByRole("button").length).toBeGreaterThanOrEqual(16);
		expect(inViewport(canvas.getByRole("button", { name: "설정" }))).toBe(true);

		// 폴더로 건너뛰는 메뉴는 화면 안에서 스크롤한다.
		const heading = canvas.getByRole("heading", { name: /^글/ });
		await userEvent.click(within(heading).getByRole("button", { name: "글" }));
		const menu = await screen.findByRole("menu");
		await waitFor(() => expect(inViewport(menu)).toBe(true));
		expect(within(menu).getAllByRole("menuitem").length).toBeGreaterThanOrEqual(100);
		expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight);
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		await waitFor(() =>
			expect(canvasElement.querySelectorAll('[data-slot="sheet-folder-tile"]').length).toBeGreaterThan(70),
		);
	},
};

export const ExtremeEditor: Story = {
	name: "극단 데이터 · 긴 제목 · 깊은 폴더 · 태그 14개 · 긴 본문을 가진 글",
	args: { hash: "#/c/posts/00000001-0000-4000-8000-000000000001", scenario: "extreme" },
	// 제목 단계를 다 쓴 본문이라 글자 크기가 하나 더 많다.
	parameters: { layoutLint: { maxFontSizes: 7 } },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 });
		// 모든 블록을 편집기가 다룬다(원형 보존 블록으로 떨어지지 않는다).
		expect(canvasElement.querySelector(".ProseMirror [data-monti-raw-block]")).toBeNull();
		// 폴더 이름이 잘려도 구분선은 보이고, 제목은 상단바를 밀어내지 않는다.
		const bar = canvasElement.querySelector<HTMLElement>('[data-slot="editor-topbar"]');
		expect(within(bar as HTMLElement).getByText("/")).toBeVisible();
		expect(inViewport(canvas.getByRole("button", { name: "발행하기" }))).toBe(true);

		await userEvent.click(canvas.getByRole("button", { name: "글 설정" }));
		const tags = await canvas.findByRole("combobox", { name: "태그" });
		await waitFor(() =>
			expect(
				tags.closest('[data-slot="combobox-chips"]')?.querySelectorAll('[data-slot="combobox-chip"]'),
			).toHaveLength(14),
		);
		const panel = canvas.getByRole("region", { name: "글 설정" });
		expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
		// 긴 값이 든 한 줄 칸은 칸 안에서 스크롤하는데 레이아웃 린트는 넘침으로 센다. 그 두 칸만 빼고 패널을 연 채로 검사한다.
		for (const name of ["주소", "요약"]) {
			within(panel).getByRole("textbox", { name }).setAttribute("data-layout-lint-ignore", "");
		}
	},
};
