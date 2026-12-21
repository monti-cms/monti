import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, waitFor, within } from "storybook/test";
import { deployPlugin } from "../fixtures/plugins.tsx";
import { AdminAt, resetStorySearch } from "./admin-story-host.tsx";

const meta = {
	title: "Tests/App/MontiAdmin",
	component: AdminAt,
	parameters: { layout: "fullscreen" },
	beforeEach: resetStorySearch,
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

		// 폴더가 많으면 시트에서는 앞의 7개만 보이고, 모두 보기로 펼친다.
		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		await waitFor(() => expect(canvasElement.querySelectorAll('[data-slot="folder-tile"]').length).toBe(7));
		await userEvent.click(canvas.getByRole("button", { name: /^폴더 \d+개 모두 보기$/ }));
		await waitFor(() => expect(canvasElement.querySelectorAll('[data-slot="folder-tile"]').length).toBeGreaterThan(70));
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
		// 긴 제목은 상단바를 밀어내지 않는다.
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

export const ExtremeTranslation: Story = {
	name: "극단 데이터 · 다국어 번역(모든 블록 · 5종 상태 · 18개 언어 · 글 설정 원문)",
	args: { hash: "#/c/posts/00000001-0000-4000-8000-000000000001?locale=en", scenario: "extreme" },
	// 제목 단계 전체 · 각주 위첨자 · 원문 칸 컴팩트 본문을 한 화면에 모두 띄운다.
	parameters: { layoutLint: { maxFontSizes: 8 } },
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 });
		const source = await canvas.findByRole("complementary", { name: "원문" });
		await waitFor(() => expect(within(source).getAllByRole("button", { name: "바뀜" }).length).toBeGreaterThan(0));
		expect(canvas.getByRole("button", { name: "원문 삭제" })).toBeVisible();
		expect(canvas.getByRole("button", { name: /^확인할 일/ })).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "글 설정" }));
		const panel = await canvas.findByRole("region", { name: "글 설정" });
		await waitFor(() =>
			expect(within(panel).getAllByRole("button", { name: / (미확인|바뀜)$/ }).length).toBeGreaterThan(0),
		);
		for (const name of ["주소", "요약"]) {
			within(panel).getByRole("textbox", { name }).setAttribute("data-layout-lint-ignore", "");
		}
	},
};

/** 미디어에서 바로잡힐 목록 주소로 간 뒤 뒤로 가면 미디어로 돌아온다(보정은 기록을 덮는다). */
async function backReturnsToMedia(canvas: { getByRole: typeof screen.getByRole }, listHash: string) {
	await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
	window.location.hash = listHash;
	await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible(), { timeout: 5000 });
	await waitFor(() => expect(window.location.hash).not.toBe(listHash));
	window.history.back();
	await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
}

export const RegressionBackAfterPageCorrection: Story = {
	name: "회귀: 없는 쪽 번호로 들어가 바로잡힌 목록에서 뒤로 가면 앞 화면으로 돌아간다",
	args: { hash: "#/media" },
	play: async ({ canvas }) => {
		await backReturnsToMedia(canvas, "#/c/posts?page=99");
	},
};

export const RegressionBackAfterFolderCorrection: Story = {
	name: "회귀: 없는 폴더로 들어가 바로잡힌 목록에서 뒤로 가면 앞 화면으로 돌아간다",
	args: { hash: "#/media" },
	play: async ({ canvas }) => {
		await backReturnsToMedia(canvas, "#/c/posts?folder=missing-folder");
	},
};

export const RegressionBackToCollectionKeepsFolder: Story = {
	name: "회귀: 다른 컬렉션에 갔다가 뒤로 가면 보던 폴더로 돌아온다",
	args: { hash: "#/c/posts?folder=00000002-0000-4000-8000-000000000001" },
	play: async ({ canvas }) => {
		const folderCrumb = () =>
			within(canvas.getByRole("heading", { name: /^글/ })).getByRole("button", { name: "안내" });
		await waitFor(() => expect(folderCrumb()).toBeVisible(), { timeout: 5000 });
		window.location.hash = "#/c/tags";
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^태그/ })).toBeVisible(), { timeout: 5000 });
		window.history.back();
		await waitFor(() => expect(folderCrumb()).toBeVisible(), { timeout: 5000 });
		expect(window.location.hash).toContain("folder=");
	},
};

export const RegressionSwitchCollectionStartsFresh: Story = {
	name: "회귀: 폴더와 검색어, 2쪽이 걸린 글 목록에서 사이드바로 다른 컬렉션에 가면 맨 위 폴더의 1쪽을 빈 검색창으로 연다",
	args: {
		hash: "#/c/posts?folder=00000002-0000-4000-8000-000000000007&q=post&page=2",
		scenario: "extreme",
		// 없는 폴더를 화면이 바로잡기 전에, 사이드바가 연 주소를 먼저 본다.
		delay: 200,
	},
	play: async ({ canvas, canvasElement, args, userEvent }) => {
		const search = () => canvas.getByPlaceholderText<HTMLInputElement>("검색");
		await canvas.findByText(/^2 \/ \d+$/, undefined, { timeout: 5000 });
		// 폴더와 검색어가 함께 걸렸을 때만 나오는 안내다.
		await canvas.findByText(/전체에서 검색/);
		await waitFor(() => {
			if (search().value !== "post" || window.location.hash !== args.hash) throw new Error("조건이 다 걸리지 않았다");
		});

		const sidebar = canvasElement.querySelector<HTMLElement>('[data-slot="sidebar-content"]');
		if (!sidebar) throw new Error("사이드바가 없다");
		await userEvent.click(within(sidebar).getByRole("button", { name: /^태그/ }));
		await waitFor(() => {
			if (!window.location.hash.startsWith("#/c/tags")) throw new Error("아직 옮기지 않았다");
		});
		expect(window.location.hash).toBe("#/c/tags");
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^태그.*250/ })).toBeVisible(), { timeout: 5000 });
		expect([search().value, canvas.getByText(/^\d+ \/ \d+$/).textContent]).toEqual(["", "1 / 10"]);
	},
};

export const RegressionNewEntryLeaveAsksOnce: Story = {
	name: "회귀: 새 글의 첫 저장은 주소를 막지 않고, 고친 채 사이드바로 나가면 편집기 창 하나로 한 번만 묻는다",
	args: { hash: "#/c/posts/new" },
	play: async ({ canvas, userEvent }) => {
		const title = () => canvas.findByRole<HTMLTextAreaElement>("textbox", { name: "제목" }, { timeout: 5000 });
		await userEvent.type(await title(), "회귀 새 글");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await waitFor(() => expect(window.location.hash).toMatch(/^#\/c\/posts\/[0-9a-f-]{36}/), { timeout: 5000 });
		const entryHash = window.location.hash;
		expect(screen.queryByRole("alertdialog")).toBeNull();

		await userEvent.type(await title(), " 더");
		await userEvent.click(canvas.getByRole("button", { name: /^미디어/ }));
		await screen.findByRole("alertdialog");
		expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
		await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "나가기" }));
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });

		// 자동 저장(1200ms)이 돌 만큼 기다린 뒤 그 글을 다시 열어, 나가기로 버린 수정이 저장되지 않았는지 본다.
		await new Promise((resolve) => setTimeout(resolve, 1500));
		window.location.hash = entryHash;
		await waitFor(async () => expect((await title()).value).toBe("회귀 새 글"), { timeout: 5000 });
	},
};

export const RegressionTypingDuringDuplicateAsks: Story = {
	name: "회귀: 글을 복제하는 동안 친 글이 있으면 복제본으로 가기 전에 묻고, 취소하면 원래 글에 남아 자동 저장된다",
	args: { hash: "#/c/posts", delay: 400 },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("link", { name: "초안과 발행본" }, { timeout: 5000 }));
		const title = await canvas.findByRole<HTMLTextAreaElement>("textbox", { name: "제목" }, { timeout: 5000 });
		const entryHash = window.location.hash;
		const duplicate = async () => {
			await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
			await userEvent.click(await screen.findByRole("menuitem", { name: "글 복제" }));
		};
		await duplicate();
		await userEvent.type(title, " 더");
		await canvas.findByText("글을 복제했어요", undefined, { timeout: 3000 });
		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeNull());
		await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "취소" }));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect([window.location.hash, title.isConnected, title.value]).toEqual([entryHash, true, "초안과 발행본 더"]);
		await canvas.findByText("저장됨", undefined, { timeout: 5000 });

		// 고친 것이 없으면 묻지 않고 복제본으로 간다.
		await duplicate();
		await waitFor(() => expect(window.location.hash).not.toBe(entryHash), { timeout: 3000 });
		expect(screen.queryByRole("alertdialog")).toBeNull();
	},
};

export const RegressionUnpublishUsesLocaleAtOpen: Story = {
	name: "회귀: 발행 취소 확인창을 연 채 뒤로 가서 언어가 바뀌어도, 창을 연 순간의 언어로 발행을 취소한다",
	args: { hash: "#/c/posts" },
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("link", { name: "초안과 발행본" }, { timeout: 5000 });
		window.location.hash = "#/c/posts?locale=en";
		await waitFor(() => expect(canvas.getByRole("button", { name: /^언어: / })).toHaveTextContent("English"));
		const row = () => canvas.getByRole("link", { name: "초안과 발행본" }).closest("tr") as HTMLElement;
		await waitFor(() => expect(within(row()).getByText("발행됨")).toBeVisible());
		await userEvent.click(within(row()).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행 취소" }));
		await screen.findByText("발행을 취소할까요?");

		window.history.back();
		await waitFor(() => expect(window.location.hash).toBe("#/c/posts"));
		// 창이 떠 있으면 뒤쪽 화면은 보조 기술에서 가려지므로 숨은 것까지 찾는다.
		await waitFor(() =>
			expect(canvas.getByRole("button", { name: /^언어: /, hidden: true })).toHaveTextContent("한국어"),
		);
		await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "발행 취소" }));
		await waitFor(() => expect(screen.queryByText("발행을 취소할까요?")).toBeNull());

		window.history.forward();
		await waitFor(() => expect(canvas.getByRole("button", { name: /^언어: / })).toHaveTextContent("English"));
		await waitFor(() => expect(within(row()).queryByText("발행됨")).toBeNull());
	},
};

export const RegressionNewFolderUsesFolderAtOpen: Story = {
	name: "회귀: 새 폴더 창을 연 채 뒤로 가서 폴더가 바뀌어도, 창을 연 폴더 안에 폴더를 만든다",
	args: { hash: "#/c/posts" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await canvas.findByRole("link", { name: "안내" }, { timeout: 5000 });
		window.location.hash = "#/c/posts?folder=00000002-0000-4000-8000-000000000001";
		await canvas.findByRole("link", { name: "국내" }, { timeout: 5000 });
		const area = canvasElement.querySelector<HTMLElement>('[data-slot="list-table-canvas"]');
		if (!area) throw new Error("list canvas missing");
		fireEvent.contextMenu(area);
		await userEvent.click(await screen.findByRole("menuitem", { name: "새 폴더" }));
		const input = await screen.findByLabelText("폴더 이름");

		window.history.back();
		await waitFor(() => expect(window.location.hash).toBe("#/c/posts"));
		await userEvent.type(input, "창을 연 폴더");
		await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "만들기" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

		window.history.forward();
		await waitFor(() => expect(window.location.hash).toContain("folder="));
		await waitFor(() => expect(canvas.queryByRole("link", { name: "창을 연 폴더" })).not.toBeNull());
	},
};

export const PluginPopupAcrossScreens: Story = {
	name: "회귀: 목록에서 연 플러그인 팝업은 글을 열어 화면이 바뀌어도 닫히지 않고 입력한 메모를 지닌다",
	args: { hash: "#/c/posts", plugins: [deployPlugin] },
	play: async ({ canvas, userEvent }) => {
		const bar = () => canvas.getByRole("button", { name: /^배포/ }).closest('[data-slot="status-bar"]') as HTMLElement;
		await waitFor(() => expect(canvas.getByRole("link", { name: "초안과 발행본" })).toBeVisible());
		await userEvent.click(within(bar()).getByRole("button", { name: /^배포/ }));
		const popup = await screen.findByRole("region", { name: "배포" });
		await userEvent.type(within(popup).getByRole("textbox", { name: "메모" }), "오늘 배포");
		await userEvent.click(canvas.getByRole("link", { name: "초안과 발행본" }));
		await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 });
		await waitFor(() => expect(within(popup).getByText("화면: editor")).toBeVisible());
		expect([
			screen.getByRole("region", { name: "배포" }),
			within(popup).getByRole<HTMLInputElement>("textbox", { name: "메모" }).value,
		]).toEqual([popup, "오늘 배포"]);
	},
};
