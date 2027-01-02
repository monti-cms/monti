import { Button, FloatingCard } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, waitFor, within } from "storybook/test";
import { defineAdminPlugin } from "../entities/plugin/plugin.ts";
import { collectByScrolling, scrollerOf, scrollToEnd } from "../fixtures/batches.ts";
import { deployPlugin } from "../fixtures/plugins.tsx";
import { fixturesOf } from "../fixtures/scenarios.ts";
import { AdminAt, resetStorySearch } from "./admin-story-host.tsx";

const meta = {
	title: "Tests/App/MontiAdmin",
	component: AdminAt,
	parameters: { layout: "fullscreen" },
	beforeEach: resetStorySearch,
} satisfies Meta<typeof AdminAt>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 1024px보다 좁아 오른쪽 패널이 목록을 덮는 창. */
const NARROW_WINDOW = {
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
} satisfies Partial<Story>;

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
		expect(within(menu).getAllByRole("menuitemradio").length).toBeGreaterThanOrEqual(100);
		expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight);
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

		// 맨 위 폴더는 아무리 많아도 표와 시트에 모두 보인다.
		const rootFolders = fixturesOf("extreme").folders.filter(({ scope, parent_id }) => scope === "posts" && !parent_id);
		expect(await collectByScrolling(canvasElement, 'tbody a[href*="?folder="]')).toHaveLength(rootFolders.length);
		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		await waitFor(() => {
			if (!canvasElement.querySelector('[data-slot="folder-tile"]')) throw new Error("시트가 아직 서지 않았다");
		});
		expect(await collectByScrolling(canvasElement, '[data-slot="folder-tile"] a')).toHaveLength(rootFolders.length);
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
		// 극단 데이터에서도 발행 버튼은 화면 안에 선다.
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

export const RegressionBackAfterFolderCorrection: Story = {
	name: "회귀: 없는 폴더로 들어가 바로잡힌 목록에서 뒤로 가면 앞 화면으로 돌아간다",
	args: { hash: "#/media" },
	play: async ({ canvas }) => {
		const listHash = "#/c/posts?folder=missing-folder";
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
		window.location.hash = listHash;
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^글/ })).toBeVisible(), { timeout: 5000 });
		await waitFor(() => expect(window.location.hash).not.toBe(listHash));
		window.history.back();
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible(), { timeout: 5000 });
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
	name: "회귀: 폴더와 검색어, 정렬이 걸린 글 목록에서 사이드바로 다른 컬렉션에 가면 맨 위 폴더를 빈 검색창과 기본 정렬로 연다",
	args: {
		hash: "#/c/posts?folder=00000002-0000-4000-8000-000000000007&q=post&sort=title&order=asc",
		scenario: "extreme",
		// 없는 폴더를 화면이 바로잡기 전에, 사이드바가 연 주소를 먼저 본다.
		delay: 200,
	},
	play: async ({ canvas, canvasElement, args, userEvent }) => {
		const search = () => canvas.getByPlaceholderText<HTMLInputElement>("검색");
		// 폴더와 검색어가 함께 걸렸을 때만 나오는 안내다.
		await canvas.findByText(/전체에서 검색/, undefined, { timeout: 5000 });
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
		expect([search().value, canvas.getByRole("columnheader", { name: /생성일/ }).ariaSort]).toEqual(["", "descending"]);
	},
};

export const RegressionEditorBackRestoresList: Story = {
	name: "회귀: 거르고 정렬해 이어 불러온 목록에서 글을 열었다가 돌아오면 주소 조건, 불러온 글, 스크롤 자리가 그대로다",
	args: { hash: "#/c/posts?q=post", scenario: "extreme" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		// 화면 밖의 줄은 그려지지 않으므로, 불러온 글의 수는 표 몸의 높이(40px 줄)로 세고 줄은 놓인 자리로 찾는다.
		const body = () => canvasElement.querySelector("tbody") as HTMLElement;
		const loaded = () => Math.round(body().offsetHeight / 40);
		const linkAt = (index: number) =>
			[...body().querySelectorAll<HTMLElement>('a[href^="#/c/posts/"]')].find((link) => {
				const top =
					(link.closest("tr") as HTMLElement).getBoundingClientRect().top - body().getBoundingClientRect().top;
				return Math.round(top / 40) === index;
			});
		await waitFor(() => expect(loaded()).toBe(50), { timeout: 5000 });
		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await userEvent.click(await screen.findByRole("checkbox", { name: "발행됨" }));
		await userEvent.keyboard("{Escape}");
		await userEvent.click(canvas.getByRole("button", { name: "제목" }));
		await waitFor(() => {
			if (!/status=.*sort=title/.test(window.location.hash)) throw new Error("조건이 아직 주소에 없다");
			if (canvasElement.querySelector("tbody")?.ariaBusy) throw new Error("아직 바꾸는 중이다");
		});
		await scrollToEnd();
		await waitFor(() => expect(loaded()).toBe(100), { timeout: 5000 });

		// 둘째 묶음의 줄이 보이되, 끝까지 640px 넘게 남아 셋째 묶음을 부르지 않는 자리.
		scrollerOf(body()).scrollTop = 55 * 40;
		const opened = await waitFor(() => {
			const link = linkAt(60);
			if (!link) throw new Error("아직 그려지지 않았다");
			return link;
		});
		const title = opened.textContent as string;
		const place = () => {
			const row = linkAt(60);
			return [window.location.hash, loaded(), row?.textContent, Math.round(row?.getBoundingClientRect().top ?? 0)];
		};
		const before = place();
		await userEvent.click(opened);
		await waitFor(() => expect(canvas.getByRole<HTMLTextAreaElement>("textbox", { name: "제목" }).value).toBe(title), {
			timeout: 5000,
		});
		await userEvent.click(canvas.getByRole("button", { name: "글 목록" }));
		await waitFor(() => expect(place()).toEqual(before), { timeout: 5000 });
		expect(canvas.getByRole("button", { name: "상태 필터 지우기" })).toBeInTheDocument();
	},
};

export const RegressionSidePanelKeepsListSearch: Story = {
	name: "회귀: 정렬한 태그 목록에서 태그를 옆 패널로 열고 닫아도 주소의 정렬이 남는다",
	args: { hash: "#/c/tags?sort=name&order=asc" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await waitFor(() => expect(canvasElement.querySelector('tbody a[href^="#/c/tags/"]')).toBeVisible(), {
			timeout: 5000,
		});
		await userEvent.click(canvasElement.querySelector('tbody a[href^="#/c/tags/"]') as HTMLElement);
		await canvas.findByRole("textbox", { name: "이름" }, { timeout: 5000 });
		expect(window.location.hash).toContain("sort=name&order=asc");
		await userEvent.click(canvas.getByRole("button", { name: "상세 닫기" }));
		await waitFor(() => expect(window.location.hash).toBe("#/c/tags?sort=name&order=asc&locale=ko"));
	},
};

export const RegressionSidePanelEscapeReturnsToRow: Story = {
	name: "회귀: 태그를 키보드로 열든 행의 이름 아닌 칸이나 메뉴로 열든, 옆 패널을 Escape로 닫거나 저장하지 않고 나가면 그 태그로 초점이 돌아온다",
	args: { hash: "#/c/tags" },
	play: async ({ canvas, userEvent }) => {
		const row = await canvas.findByRole("link", { name: "소식" }, { timeout: 5000 });
		const byKeyboard = async () => {
			row.focus();
			await userEvent.keyboard("{Enter}");
		};
		const bySlugCell = async () => {
			row.blur();
			await userEvent.click(canvas.getByText("tag-2"));
		};
		const byMenu = async () => {
			await userEvent.click(canvas.getByRole("button", { name: "소식 더보기" }));
			await userEvent.click(await screen.findByRole("menuitem", { name: "열기" }));
			// 소프트웨어로 그리는 시험용 브라우저에서는 메뉴가 늦게 닫혀, 이어지는 Escape나 다음 누름이 닫히는 메뉴에 닿는다.
			await waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull(), { timeout: 5000 });
		};
		const gone = () => waitFor(() => expect(canvas.queryByRole("textbox", { name: "이름" })).toBeNull());
		for (const press of [byKeyboard, bySlugCell, byMenu]) {
			const open = async () => {
				await press();
				const name = await canvas.findByRole("textbox", { name: "이름" }, { timeout: 5000 });
				// 좁은 창에서는 패널이 목록을 덮어 목록이 꺼진다.
				expect(row.closest("main")?.inert).toBe(window.innerWidth < 1024);
				name.focus();
				return name;
			};
			await open();
			await userEvent.keyboard("{Escape}");
			await gone();
			expect(document.activeElement).toBe(row);

			await userEvent.type(await open(), "!");
			await userEvent.keyboard("{Escape}");
			await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "나가기" }));
			await gone();
			await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
			// 확인 창이 제 초점까지 돌려줄 만큼 기다린다.
			await new Promise((resolve) => setTimeout(resolve, 200));
			expect(document.activeElement).toBe(row);
		}
	},
};

export const RegressionCoveringPanelEscapeReturnsToRow: Story = {
	...NARROW_WINDOW,
	name: "회귀: 900×800에서 목록을 덮은 태그 패널도 어떻게 열었든 Escape로 닫거나 저장하지 않고 나가면 그 태그로 초점이 돌아온다",
	args: { hash: "#/c/tags" },
	play: async (context) => {
		expect(window.innerWidth).toBe(900);
		await RegressionSidePanelEscapeReturnsToRow.play?.(context);
	},
};

export const RegressionCoveringPanelLeavesMovedFocus: Story = {
	...NARROW_WINDOW,
	name: "회귀: 900×800에서 목록을 덮은 태그 패널을 사이드바 단추를 눌러 닫으면 초점이 누른 단추에 남는다",
	args: { hash: "#/c/tags" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		await canvas.findByRole("link", { name: "소식" }, { timeout: 5000 });
		await userEvent.click(canvas.getByText("tag-2"));
		await canvas.findByRole("textbox", { name: "이름" }, { timeout: 5000 });
		const sidebar = canvasElement.querySelector('[data-slot="sidebar"]') as HTMLElement;
		const tags = within(sidebar).getByRole("button", { name: /^태그/ });
		await userEvent.click(tags);
		await waitFor(() => expect(canvas.queryByRole("textbox", { name: "이름" })).toBeNull());
		expect(canvas.getByRole("link", { name: "소식" })).toBeVisible();
		expect(document.activeElement).toBe(tags);
	},
};

export const RegressionSidePanelCancelSwitchKeepsFocus: Story = {
	name: "회귀: 고친 태그를 두고 다른 태그의 행을 눌렀다가 취소하면 초점이 열려 있던 옆 패널에 남는다",
	args: { hash: "#/c/tags" },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("link", { name: "소식" }, { timeout: 5000 }));
		await userEvent.type(await canvas.findByRole("textbox", { name: "이름" }, { timeout: 5000 }), "!");
		await userEvent.click(canvas.getByText("tag-1"));
		await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "취소" }));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(document.activeElement?.getAttribute("data-slot")).toBe("floating-panel");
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

		// 자동 저장(3500ms)이 돌 만큼 기다린 뒤 그 글을 다시 열어, 나가기로 버린 수정이 저장되지 않았는지 본다.
		await new Promise((resolve) => setTimeout(resolve, 4000));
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
		// 함께 도는 스토리가 긴 목록을 칠하는 동안에는 창이 닫히는 움직임이 1초를 넘긴다.
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 5000 });
		expect([window.location.hash, title.isConnected, title.value]).toEqual([entryHash, true, "초안과 발행본 더"]);
		await canvas.findByText("저장됨", undefined, { timeout: 8000 });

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
		const row = () => canvas.getByRole("link", { name: "Drafts and published versions" }).closest("tr") as HTMLElement;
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

export const RegressionEscapeClosesOneLayer: Story = {
	name: "회귀: 글을 고른 채 배포 팝업을 열고 Escape를 누르면 팝업만 닫히고, 한 번 더 눌러야 고른 것이 풀린다",
	args: { hash: "#/c/posts", plugins: [deployPlugin] },
	play: async ({ canvas, userEvent }) => {
		const row = (await canvas.findByRole("link", { name: "초안과 발행본" }, { timeout: 5000 })).closest(
			"tr",
		) as HTMLElement;
		await userEvent.click(within(row).getByRole("checkbox"));
		await userEvent.click(canvas.getByRole("button", { name: /^배포/ }));
		await screen.findByRole("region", { name: "배포" });

		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("region", { name: "배포" })).toBeNull());
		expect(within(row).getByRole("checkbox")).toBeChecked();

		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(within(row).getByRole("checkbox")).not.toBeChecked());
	},
};

export const RegressionPopupClearsBars: Story = {
	name: "회귀: 900×800에서 글을 고른 채 배포 팝업을 열어도 사이드바와 일괄 작업 막대를 가리지 않는다",
	args: { hash: "#/c/posts", plugins: [deployPlugin] },
	...NARROW_WINDOW,
	play: async ({ canvas, canvasElement, userEvent }) => {
		await userEvent.click(await canvas.findByRole("button", { name: /^배포/ }, { timeout: 5000 }));
		await screen.findByRole("region", { name: "배포" });
		const box = (slot: string) => {
			const element = canvasElement.querySelector(`[data-slot="${slot}"]`) as HTMLElement;
			return element.getBoundingClientRect();
		};
		const statusBarTop = box("status-bar").top;
		await waitFor(() => expect(statusBarTop - box("workspace-floating").bottom).toBe(4));

		const row = canvas.getByRole("link", { name: "초안과 발행본" }).closest("tr") as HTMLElement;
		await userEvent.click(within(row).getByRole("checkbox"));
		await waitFor(() => expect(box("bulk-action-bar").top - box("workspace-floating").bottom).toBe(8));
		expect(box("workspace-floating").left).toBeGreaterThanOrEqual(box("sidebar").right);

		await userEvent.click(within(row).getByRole("checkbox"));
		await waitFor(() => expect(statusBarTop - box("workspace-floating").bottom).toBe(4));
	},
};

const pickerPlugin = defineAdminPlugin({
	name: "picker",
	editorSlash: [
		{
			id: "main",
			label: "골라 넣기",
			Picker: ({ insert, onClose }) => (
				<FloatingCard>
					<Button
						onClick={() => {
							insert([{ id: "picked", type: "paragraph", content: [{ type: "text", text: "골라 넣은 문장" }] }]);
							onClose();
						}}
					>
						이 문장 넣기
					</Button>
				</FloatingCard>
			),
		},
	],
});

export const RegressionSlashOverPopup: Story = {
	name: "회귀: 900×800에서 배포 팝업과 겹친 자리에 슬래시 메뉴와 플러그인 선택 창을 열어도 팝업에 가리지 않는다",
	args: { hash: "#/c/posts", plugins: [deployPlugin, pickerPlugin] },
	...NARROW_WINDOW,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("link", { name: "초안과 발행본" }, { timeout: 5000 }));
		const body = await canvas.findByRole("textbox", { name: "본문" }, { timeout: 5000 });
		await userEvent.click(canvas.getByRole("button", { name: /^배포/ }));
		const popup = await screen.findByRole("region", { name: "배포" });
		await userEvent.click(body);
		await userEvent.keyboard(`${"{Enter}".repeat(8)}${"팝업 아래까지 이어지는 긴 문장 ".repeat(4)}/`);
		/** `element` 가운데가 팝업과 겹친 자리인지, 그 자리에서 눌리는 것이 `element`인지. */
		const place = (element: HTMLElement) => {
			const { left, top, width, height } = element.getBoundingClientRect();
			const [x, y] = [left + width / 2, top + height / 2];
			const under = popup.getBoundingClientRect();
			return {
				overlaps: x > under.left && x < under.right && y > under.top && y < under.bottom,
				pressed: element.contains(document.elementFromPoint(x, y)),
			};
		};
		const option = await screen.findByRole("option", { name: "골라 넣기" });
		option.scrollIntoView({ block: "nearest" });
		await waitFor(() => expect(place(option)).toEqual({ overlaps: true, pressed: true }));
		await userEvent.click(option);
		const pick = await screen.findByRole("button", { name: "이 문장 넣기" });
		await waitFor(() => expect(place(pick)).toEqual({ overlaps: true, pressed: true }));
		await userEvent.click(pick);
		await waitFor(() => expect(within(body).getByText("골라 넣은 문장")).toBeVisible());
		expect(popup).toBeVisible();
	},
};

export const RegressionTrashSidebarSync: Story = {
	name: "회귀: 목록에서 글을 휴지통으로 보내면 사이드바 개수가 늘고, 휴지통에서 복원하면 다시 줄어든다",
	args: { hash: "#/c/posts" },
	play: async ({ canvas, canvasElement, userEvent }) => {
		const sidebar = canvasElement.querySelector<HTMLElement>('[data-slot="sidebar"]');
		if (!sidebar) throw new Error("사이드바가 없다");
		const trashNav = () => within(sidebar).getByRole("button", { name: /^휴지통/ });
		await waitFor(() => expect(trashNav()).toHaveTextContent("휴지통3"), { timeout: 5000 });
		const row = (await canvas.findByRole("link", { name: "초안과 발행본" })).closest("tr") as HTMLElement;
		await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "휴지통으로" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => expect(trashNav()).toHaveTextContent("휴지통4"));

		await userEvent.click(trashNav());
		await waitFor(() => expect(canvas.getByRole("heading", { name: /^휴지통.*4개/ })).toBeVisible(), { timeout: 5000 });
		await userEvent.click(canvas.getByRole("button", { name: "초안과 발행본 더보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "복원" }));
		await waitFor(() => expect(trashNav()).toHaveTextContent("휴지통3"));
	},
};

export const FileDropOutsideUploadKeepsEditor: Story = {
	name: "ADM-APP-73 업로드 영역 밖에 파일을 놓아도 작성 중인 글을 유지한다",
	args: { hash: "#/c/posts/00000001-0000-4000-8000-000000000001" },
	play: async ({ canvas, userEvent }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, " 작성 중");
		const editedTitle = (title as HTMLInputElement).value;
		await userEvent.click(canvas.getByRole("button", { name: /^글 설정$/ }));
		const settings = await canvas.findByRole("region", { name: "글 설정" });
		const targets = [
			title,
			canvas.getByRole("button", { name: /^설정$/ }),
			within(settings).getByRole("textbox", { name: "주소" }),
		];
		const address = window.location.href;
		for (const target of targets) {
			const dataTransfer = new DataTransfer();
			dataTransfer.items.add(new File(["test"], "첨부.txt", { type: "text/plain" }));
			const dragover = new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer });
			const drop = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer });
			target.dispatchEvent(dragover);
			target.dispatchEvent(drop);
			// ADM-APP-73.1
			expect(dragover.defaultPrevented).toBe(true);
			// ADM-APP-73.1
			expect(drop.defaultPrevented).toBe(true);
			// ADM-APP-73.2
			expect(window.location.href).toBe(address);
			// ADM-APP-73.3
			expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue(editedTitle);
		}
	},
};
