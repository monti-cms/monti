import type { Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryHistory, type RouterHistory } from "@tanstack/react-router";
import { useState } from "react";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { CoreTrashItem as TrashItem } from "../data/types.ts";
import { sessionQueries } from "../entities/session/api/queries.ts";
import {
	createSchemaRig,
	HERO,
	KIND,
	postsOf,
	recordCalls,
	type SchemaRig,
	type SchemaRigOptions,
	TAGS,
	TITLE,
} from "../fixtures/schema-rig.ts";
import {
	answerDialog,
	type Canvas,
	fill,
	findDialog,
	findPanel,
	findRow,
	hasReadOnlyLock,
	headerActions,
	isHeaderLocked,
	pickIcon,
	press,
	READ_ONLY,
	rowLabels,
	saveAll,
	until,
} from "../fixtures/story-actions.ts";
import { createAdminHashHistory } from "./admin-hash-history.ts";
import { MontiAdminApp } from "./monti-admin.tsx";
import { createAdminRouter } from "./routes.tsx";

// 설정 > 컬렉션의 주소, 기본 주소의 첫 컬렉션 이동, 사이드바와의 연결 (`ADM-APP-32..46`, `66..69`).

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/App/SettingsCollections",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

interface AppRig extends SchemaRig {
	history: RouterHistory;
	/** `session`을 뺀 모든 작업의 호출 이름. */
	protectedCalls: string[];
}

let app: AppRig;

function AppStory({ path, options, trash }: { path: string; options: SchemaRigOptions; trash?: TrashItem[] }) {
	const [own] = useState((): AppRig => {
		const rig = createSchemaRig(options);
		if (trash) rig.client.updateSnapshot((prev) => ({ ...prev, trash }));
		const protectedCalls: string[] = [];
		recordCalls(rig.client, protectedCalls);
		return { ...rig, protectedCalls, history: createMemoryHistory({ initialEntries: [path] }) };
	});
	app = own;
	return <MontiAdminApp client={own.client} queryClient={own.queryClient} history={own.history} />;
}

const POSTS = postsOf({ title: TITLE, kind: KIND, hero: HERO });
const POSTS_AND_TAGS = { posts: POSTS, tags: TAGS };
const POSTS_ROWS = ["제목, 텍스트, 필수", "갈래, 선택", "머리, 조건부"];

/** 앱을 `path`에서 여는 스토리의 `render`. */
const appAt =
	(path: string, options: Partial<SchemaRigOptions> = {}) =>
	() => <AppStory path={path} options={{ collections: POSTS_AND_TAGS, ...options }} />;

const href = () => app.history.location.href;
const waitForHref = (expected: string) => until(() => href() === expected, `주소 ${expected}`);
const sidebar = () => within(document.querySelector('[data-slot="sidebar"]') as HTMLElement);
/** 사이드바 항목의 이름. 옆에 붙는 글 수는 뺀다. */
const sidebarNames = () =>
	sidebar()
		.getAllByRole("button")
		.map((item: HTMLElement) => item.textContent?.replace(/\d+$/, ""));

/** 지금 켜진 보기(`기본` · `필드`). */
const viewOf = (canvas: Canvas) => canvas.getByRole("radio", { checked: true }).textContent;

/** 화면에 없어야 하는 것들 가운데 보이는 것. */
const visibleOf = (canvas: Canvas, ...targets: ["region" | "textbox" | "button" | "radio", RegExp][]) =>
	targets.flatMap(([role, name]) => canvas.queryAllByRole(role, { name }).map((item: HTMLElement) => item.outerHTML));

export const AdmApp32: Story = {
	name: "ADM-APP-32 설정 컬렉션 기본 주소로 들어가면 첫 컬렉션의 기본 보기가 열리고 설정 메뉴가 활성 상태가 된다",
	render: appAt("/settings/collections"),
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "이름" });
		// ADM-APP-32.1
		await waitFor(() => expect([href(), viewOf(canvas)]).toEqual(["/settings/collections/posts", "기본"]));
		// ADM-APP-32.2
		expect(canvas.getByRole("tab", { name: "컬렉션" })).toHaveAttribute("aria-selected", "true");
		// ADM-APP-32.2
		expect(sidebar().getByRole("button", { name: "설정" })).toHaveAttribute("aria-current", "page");
	},
};

export const AdmApp36: Story = {
	name: "ADM-APP-36 조건부 하위 필드 주소로 바로 들어가면 해당 조건부가 자동으로 펼쳐지고 오른쪽 패널이 열린다",
	render: appAt("/settings/collections/posts?field=hero.%EC%98%81%EC%83%81.url"),
	play: async ({ canvas }) => {
		// ADM-APP-36.1
		expect(await findRow(canvas, "주소")).toBeVisible();
		const panel = await findPanel(canvas, "주소");
		// ADM-APP-36.2
		expect(panel.getByText("url")).toBeVisible();
	},
};

export const AdmApp37: Story = {
	name: "ADM-APP-37 없는 컬렉션 주소로 들어가면 첫 번째 컬렉션의 기본 보기로 이동한다",
	render: appAt("/settings/collections/missing"),
	play: async ({ canvas }) => {
		// ADM-APP-37.1
		await waitFor(() => expect(app && href()).toBe("/settings/collections/posts"));
		// ADM-APP-37.2
		await waitFor(() =>
			expect([viewOf(canvas), canvas.getByRole<HTMLInputElement>("textbox", { name: "이름" }).value]).toEqual([
				"기본",
				"글",
			]),
		);
	},
};

export const AdmApp41: Story = {
	name: "ADM-APP-41 없는 필드 쿼리로 들어가면 패널 없이 컬렉션 필드 목록을 연다",
	render: appAt("/settings/collections/posts?field=missing"),
	play: async ({ canvas }) => {
		await canvas.findByRole("button", { name: "필드 추가" });
		// ADM-APP-41.1
		expect([rowLabels(canvas), visibleOf(canvas, ["button", /^닫기$/], ["textbox", /^이름$/])]).toEqual([
			POSTS_ROWS,
			[],
		]);
	},
};

export const AdmApp46: Story = {
	name: "ADM-APP-46 잘못된 컬렉션 검색값은 기본 보기로 열고 유효한 필드·생성 쿼리는 필드 보기를 우선하며 패널을 닫아도 필드 보기를 유지한다",
	render: appAt("/settings/collections/posts?view=invalid&new=unknown"),
	play: async ({ canvas }) => {
		const name = await canvas.findByRole<HTMLInputElement>("textbox", { name: "이름" });
		// ADM-APP-46.1
		expect([viewOf(canvas), name.value, visibleOf(canvas, ["button", /^닫기$/])]).toEqual(["기본", "글", []]);

		app.history.push("/settings/collections/posts?view=invalid&field=title");
		await findPanel(canvas, "제목");
		// ADM-APP-46.2
		expect([viewOf(canvas), rowLabels(canvas)]).toEqual(["필드", POSTS_ROWS]);

		app.history.push("/settings/collections/posts?view=invalid&new=field");
		const panel = await findPanel(canvas, "새 필드");
		const opened = viewOf(canvas);
		await press(panel, "닫기");
		await waitForHref("/settings/collections/posts?view=fields");
		// ADM-APP-46.3
		await waitFor(() =>
			expect([opened, viewOf(canvas), rowLabels(canvas), canvas.queryByRole("region")]).toEqual([
				"필드",
				"필드",
				POSTS_ROWS,
				null,
			]),
		);
	},
};

const ODD = postsOf({ true: { type: "relation", label: "짝", to: "tags" } });

export const RegressionLiteralFieldKey: Story = {
	name: "회귀: 이름이 true인 필드는 참조 링크의 주소로도 손으로 적은 주소로도 그 필드의 패널이 열린다",
	render: appAt("/settings/collections/tags", { collections: { posts: ODD, tags: TAGS } }),
	play: async ({ canvas }) => {
		const link = await canvas.findByRole<HTMLAnchorElement>("link", { name: "글 › 짝" });
		const fromLink = link.hash.slice(1);
		for (const path of [fromLink, "/settings/collections/posts?field=true"]) {
			app.history.push("/settings/collections/tags");
			await canvas.findByRole("link", { name: "글 › 짝" });
			app.history.push(path);
			const panel = await findPanel(canvas, "짝");
			expect(panel.getByText("true")).toBeVisible();
		}
	},
};

const NUMERIC = postsOf({ "1000": { type: "text", label: "천" }, "1e3": { type: "text", label: "지수" } });

export const RegressionNumericFieldKeys: Story = {
	name: "회귀: 1e3과 1000 필드가 함께 있어도 ?field=1e3은 1e3 필드의 패널을 연다",
	render: appAt("/settings/collections/posts?field=1e3", { collections: { posts: NUMERIC } }),
	play: async ({ canvas }) => {
		const panel = await findPanel(canvas, "지수");
		expect(panel.getByText("1e3")).toBeVisible();
		app.history.push("/settings/collections/posts?field=1000");
		const other = await findPanel(canvas, "천");
		expect(other.getByText("1000")).toBeVisible();
	},
};

const LISTED = postsOf({ "[1,2]": { type: "text", label: "묶음" }, title: TITLE });

export const RegressionRepeatedField: Story = {
	name: "회귀: 로그인 화면에서 필드를 겹쳐 적은 주소를 열고 로그인해도 [1,2] 필드의 패널이 열리지 않는다",
	render: appAt("/sign-in", { collections: { posts: LISTED }, signedIn: false }),
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByLabelText("이메일");
		app.history.push("/settings/collections/posts?field=1&field=2");
		await until(() => href().startsWith("/sign-in?next="), "로그인 화면의 복귀 주소");
		await userEvent.type(await canvas.findByLabelText("이메일"), app.client.getSnapshot().admin.email);
		await userEvent.type(canvas.getByLabelText("비밀번호"), "password");
		await press(canvas, "로그인");
		await canvas.findByRole("heading", { name: "글 posts" });
		expect([viewOf(canvas), canvasElement.querySelector('[data-slot="floating-panel"]')]).toEqual(["기본", null]);
	},
};

export const RegressionRepeatedBranch: Story = {
	name: "회귀: 분기를 겹쳐 적은 만들기 주소는 최상위 필드 만들기를 열지 않고 필드 목록만 보여 준다",
	render: appAt("/settings/collections/posts?new=field&in=a.x&in=b.y"),
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("heading", { name: "글 posts" });
		expect([viewOf(canvas), rowLabels(canvas), canvasElement.querySelector('[data-slot="floating-panel"]')]).toEqual([
			"필드",
			POSTS_ROWS,
			null,
		]);
	},
};

export const RegressionDraftToRepeatedBranch: Story = {
	name: "회귀: 새 필드를 적다가 분기를 겹쳐 적은 주소로 옮기며 나가기를 누르면 초안과 함께 패널이 닫힌다",
	render: appAt("/settings/collections/posts?new=field"),
	play: async ({ canvas, canvasElement }) => {
		await fill(await findPanel(canvas, "새 필드"), "이름", "작성 중");
		app.history.push("/settings/collections/posts?new=field&in=a.x&in=b.y");
		await answerDialog("나가기");
		await waitForHref("/settings/collections/posts?new=field&in=a.x&in=b.y");
		await waitFor(() => expect(canvasElement.querySelector('[data-slot="floating-panel"]')).toBeNull());
		expect([viewOf(canvas), rowLabels(canvas)]).toEqual(["필드", POSTS_ROWS]);
	},
};

export const AdmApp42: Story = {
	name: "ADM-APP-42 운영 서버에서 컬렉션 생성 주소로 직접 들어가도 생성 폼을 열지 않고 읽기 전용 기본 보기를 표시한다",
	render: appAt("/settings/collections?new=collection", { dev: false }),
	play: async ({ canvas }) => {
		await canvas.findByRole("img", READ_ONLY);
		// ADM-APP-42.1
		expect(visibleOf(canvas, ["button", /^만들기$/], ["textbox", /^(이름|키)$/])).toEqual([]);
		// ADM-APP-42.2
		expect([
			viewOf(canvas),
			hasReadOnlyLock(canvas, "글 posts"),
			isHeaderLocked(canvas),
			visibleOf(canvas, ["button", /삭제|새 컬렉션|더 보기/]),
			// 늘 서 있는 화면 머리의 `저장` 말고는 본문에도 패널에도 `저장`이 없다.
			canvas
				.getAllByRole("button", { name: /저장/ })
				.map((button) => button.closest("[data-slot^=page-header]") !== null),
		]).toEqual(["기본", true, true, [], [true]]);
	},
};

export const AdmApp45: Story = {
	name: "ADM-APP-45 운영 서버에서 새 필드 생성 주소로 직접 들어가도 생성 패널을 열지 않고 읽기 전용 목록을 표시한다",
	render: appAt("/settings/collections/posts?new=field", { dev: false }),
	play: async ({ canvas }) => {
		await canvas.findByRole("img", READ_ONLY);
		// ADM-APP-45.1
		expect(visibleOf(canvas, ["region", /새 필드/], ["textbox", /^(이름|키)$/])).toEqual([]);
		// ADM-APP-45.2
		expect([rowLabels(canvas), visibleOf(canvas, ["button", /필드 추가|새 컬렉션|더 보기/])]).toEqual([POSTS_ROWS, []]);
	},
};

export const AdmApp43: Story = {
	name: "ADM-APP-43 인코딩된 예약 컬렉션 주소로 들어가면 크래시 없이 페이지를 찾을 수 없어요 안내를 표시한다",
	render: appAt("/settings/%63ollections/posts"),
	play: async ({ canvas }) => {
		const notice = await canvas.findByText("페이지를 찾을 수 없어요");
		// ADM-APP-43.1
		expect([
			notice.checkVisibility(),
			canvas.getAllByRole("tab").map((tab: HTMLElement) => tab.textContent),
			rowLabels(canvas),
		]).toEqual([true, ["사이트", "언어", "컬렉션", "관리자"], []]);
	},
};

export const AdmApp33: Story = {
	name: "ADM-APP-33 설정 컬렉션에서 새 컬렉션을 만들어 저장하면 사이드바에 즉시 추가된다",
	render: appAt("/settings/collections/posts"),
	play: async ({ canvas }) => {
		await press(canvas, "새 컬렉션");
		await fill(canvas, "이름", "공지");
		await fill(canvas, "키", "notices");
		await press(canvas, "만들기");
		await saveAll(canvas);
		// ADM-APP-33.1
		await waitFor(() => expect(sidebarNames()).toContain("공지"));
		// ADM-APP-33.2
		await waitFor(() => expect(href()).toBe("/settings/collections/notices"));
	},
};

export const AdmApp38: Story = {
	name: "ADM-APP-38 설정 컬렉션에서 컬렉션을 삭제해 저장하면 사이드바에서 즉시 사라진다",
	render: appAt("/settings/collections/tags"),
	play: async ({ canvas }) => {
		await press(canvas, "삭제");
		await saveAll(canvas);
		await answerDialog("저장");
		// ADM-APP-38.1
		await waitFor(() =>
			expect([sidebarNames().includes("글"), sidebarNames().includes("태그")]).toEqual([true, false]),
		);
		// ADM-APP-38.2
		expect(href()).toBe("/settings/collections/posts");
	},
};

export const RegressionRevertLeavesNewCollection: Story = {
	name: "회귀: 저장하지 않은 새 컬렉션에 필드를 적다가 되돌리면 패널이 닫히고 주소가 남은 첫 컬렉션으로 옮겨진다",
	render: appAt("/settings/collections?new=collection"),
	play: async ({ canvas }) => {
		await fill(canvas, "이름", "공지");
		await fill(canvas, "키", "notices");
		await press(canvas, "만들기");
		await waitForHref("/settings/collections/notices");
		await userEvent.click(canvas.getByRole("radio", { name: "필드" }));
		await press(canvas, "필드 추가");
		await fill(await findPanel(canvas, "새 필드"), "이름", "작성 중");
		await press(headerActions(canvas), "되돌리기");
		await waitForHref("/settings/collections/posts");
		await canvas.findByRole("heading", { name: "글 posts" });
		expect([canvas.queryByRole("region"), screen.queryByRole("alertdialog")]).toEqual([null, null]);
	},
};

export const AdmApp34: Story = {
	name: "ADM-APP-34 기본 주소로 들어가면 인증 확인 뒤 스키마의 첫 번째 컬렉션으로 이동한다",
	render: appAt("/", {
		collections: { articles: { ...POSTS, label: "아티클" }, guides: { ...TAGS, label: "안내서" } },
	}),
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: /^아티클/ });
		// ADM-APP-34.1
		expect(app.history.location.pathname).toBe("/c/articles");
	},
};

export const AdmApp39: Story = {
	name: "ADM-APP-39 컬렉션이 비어 있는 인증 스키마에서 기본 주소로 들어가면 설정 컬렉션으로 이동한다",
	render: appAt("/", { collections: {} }),
	play: async ({ canvas }) => {
		await canvas.findByText("등록된 컬렉션이 없어요");
		// ADM-APP-39.1
		expect(href()).toBe("/settings/collections");
	},
};

export const AdmApp44: Story = {
	name: "ADM-APP-44 미인증 상태에서 기본 주소로 들어가면 스키마를 조회하지 않고 로그인 화면으로 이동한다",
	render: appAt("/", { signedIn: false }),
	play: async ({ canvas }) => {
		await canvas.findByRole("button", { name: "로그인" });
		// ADM-APP-44.2
		expect(app.history.location.pathname).toBe("/sign-in");
		// ADM-APP-44.1
		expect(app.getCount()).toBe(0);
	},
};

const editTitle = appAt("/settings/collections/posts?field=title");

export const AdmApp35: Story = {
	name: "ADM-APP-35 설정 컬렉션에서 저장하지 않은 변경이 있을 때 사이드바로 이탈하려 하면 확인 창이 뜨고 주소가 유지된다",
	render: editTitle,
	play: async ({ canvas }) => {
		await fill(await findPanel(canvas, "제목"), "이름", "수정 중");
		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		const dialog = await findDialog();
		// ADM-APP-35.1
		await waitFor(() => expect(dialog.getByRole("button", { name: "나가기" })).toBeVisible());
		// ADM-APP-35.2
		expect(href()).toBe("/settings/collections/posts?field=title");
	},
};

export const AdmApp40: Story = {
	name: "ADM-APP-40 설정 통합 초안 편집 중 세션이 만료되어 확인 창을 취소한 뒤 다른 화면으로 옮기면 로그인 화면으로 이동한다",
	render: editTitle,
	play: async ({ canvas }) => {
		await fill(await findPanel(canvas, "제목"), "이름", "수정 중");
		await app.client.session.delete();
		await app.queryClient.invalidateQueries({ queryKey: sessionQueries.all });
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");

		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		const before = app.protectedCalls.length;
		await answerDialog("나가기");
		await canvas.findByRole("button", { name: "로그인" });
		const { pathname, search } = app.history.location;
		// ADM-APP-40.1
		expect([pathname, new URLSearchParams(search).get("next")]).toEqual(["/sign-in", "/media"]);
		await new Promise((resolve) => setTimeout(resolve, 200));
		// ADM-APP-40.2
		expect(app.protectedCalls.slice(before)).toEqual([]);
	},
};

/** `posts`의 아이콘이 `book-open`이다. */
const WITH_ICON = { posts: { ...POSTS, icon: "book-open" as const }, tags: TAGS };
const findPreview = (canvas: Canvas) => findPanel(canvas, "폼 미리보기");
const queryPreview = (canvas: Canvas) => canvas.queryByRole("region", { name: "폼 미리보기" });

export const AdmApp66: Story = {
	name: "ADM-APP-66 설정에서 컬렉션 아이콘을 바꿔 저장하면 앱 사이드바의 해당 컬렉션 아이콘이 즉시 갱신된다",
	render: appAt("/settings/collections/posts"),
	play: async ({ canvas }) => {
		await pickIcon(canvas, "펼친 책");
		await saveAll(canvas);
		// ADM-APP-66.1
		await waitFor(() =>
			expect(sidebar().getByRole("button", { name: /^글/ }).querySelector(".lucide-book-open")).not.toBeNull(),
		);
	},
};

export const AdmApp67: Story = {
	name: "ADM-APP-67 휴지통 목록은 각 글이 속한 컬렉션에 설정된 아이콘을 표시한다",
	render: () => (
		<AppStory
			path="/trash"
			options={{ collections: WITH_ICON }}
			trash={[{ kind: "entry", id: "e-1", scope: "posts", name: "버린 글", trashed_at: new Date() }]}
		/>
	),
	play: async ({ canvas }) => {
		const row = (await canvas.findByText("버린 글")).closest("tr");
		// ADM-APP-67.1
		await waitFor(() => expect(row?.querySelector(".lucide-book-open")).toBeVisible());
	},
};

export const AdmApp68: Story = {
	name: "ADM-APP-68 앱 라우터에서 ?preview=form 주소로 폼 미리보기를 직접 열고 닫기와 다시 열기가 같은 주소로 왕복한다",
	render: appAt("/settings/collections/posts?preview=form"),
	play: async ({ canvas }) => {
		const panel = await findPreview(canvas);
		// ADM-APP-68.1
		expect(panel.getByRole("textbox", { name: "제목" })).toBeVisible();
		await press(panel, "닫기");
		// ADM-APP-68.2
		await waitFor(() =>
			expect([href(), queryPreview(canvas)]).toEqual(["/settings/collections/posts?view=fields", null]),
		);
		await press(canvas, "미리보기");
		await findPreview(canvas);
		// ADM-APP-68.3
		expect(href()).toBe("/settings/collections/posts?preview=form");
	},
};

export const AdmApp69: Story = {
	name: "ADM-APP-69 앱 라우터에서 미제출 새 필드 입력이 남아 있을 때 미리보기를 켜면 주소를 합쳐 입력을 보존하고 기본 보기로 옮길 때는 이탈 확인이 보호한다",
	globals: { viewport: { value: "wide" } },
	parameters: { viewport: { options: { wide: { name: "1440×900", styles: { width: "1440px", height: "900px" } } } } },
	render: appAt("/settings/collections/posts?new=field"),
	play: async ({ canvas }) => {
		const name = await fill(await findPanel(canvas, "새 필드"), "이름", "부제");
		const place = () => [href(), (name as HTMLInputElement).value, name.isConnected];
		const kept = ["/settings/collections/posts?new=field&preview=form", "부제", true];
		await press(canvas, "미리보기");
		await findPreview(canvas);
		// ADM-APP-69.1
		expect([...place(), screen.queryByRole("alertdialog")]).toEqual([...kept, null]);
		await userEvent.click(canvas.getByRole("radio", { name: "기본" }));
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		// ADM-APP-69.2
		expect(place()).toEqual(kept);
	},
};

/** 실제 주소창의 해시로 만든 라우터가 고른 라우트. 만들다 멈추면 던진 오류를 그대로 던진다. */
function routeAt(hash: string) {
	window.history.replaceState(window.history.state, "", hash);
	const history = createAdminHashHistory();
	const router = createAdminRouter(history);
	history.destroy();
	const match = router.matchRoutes(router.latestLocation).at(-1);
	return [router.latestLocation.pathname, match?.fullPath];
}

export const RegressionMalformedHash: Story = {
	name: "회귀: 잘못된 해시로 시작해도 라우터가 멈추지 않고 예약 주소는 대소문자와 관계없이 컬렉션 화면으로 열리지 않는다",
	beforeEach: () => {
		const { href } = window.location;
		return () => window.history.replaceState(null, "", href);
	},
	render: () => <></>,
	play: () => {
		expect(["#//", "#//media", "#/..//", "#\\", "#\\media", "#/\\media"].map(routeAt)).toEqual([
			["/", "/"],
			["/media", "/media"],
			["/", "/"],
			["/", "/"],
			["/media", "/media"],
			["/media", "/media"],
		]);
		const reserved = [
			"#/SETTINGS/%63ollections/posts",
			"#/settings/%43OLLECTIONS/posts",
			"#/%73ettings/%63ollections/posts",
		];
		expect(reserved.map((hash) => routeAt(hash)[1])).toEqual(Array(3).fill("/settings/$plugin/$tab"));
		expect(routeAt("#/SETTINGS/COLLECTIONS/posts")[1]).toBe("/settings/collections/$collection");
	},
};
