import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor } from "storybook/test";
import { defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { HERO, KIND, postsOf, TAGS, TITLE } from "../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	type Canvas,
	chooseMenu,
	chooseOption,
	fill,
	findDialog,
	findPanel,
	headerActions,
	impactOf,
	openField,
	openTab,
	pickLanguage,
	press,
	revertAll,
	saveAll,
	until,
} from "../../../fixtures/story-actions.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { ko } from "../../../shared/i18n/ko.ts";
import { collectionsAt, rig, settingsAt } from "./collections/collections-story-rig.tsx";

// 설정 화면의 통합 초안: 여러 탭에서 고친 것을 한 번에 저장하고 되돌린다 (`ADM-SET-111..114`).

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Draft",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const SAVED = "설정을 저장했어요";
const SITE = { initialTab: { kind: "builtin", tab: "site" } } as const;

const search = defineAdminPlugin({
	name: "search",
	settingsTabs: [{ id: "index", label: "검색", Component: () => <p className="m-0">색인 설정</p> }],
});

const siteName = async (canvas: Canvas) =>
	((await canvas.findByRole("textbox", { name: "사이트 이름" })) as HTMLInputElement).value;
const localeCodes = () =>
	[...document.querySelectorAll('[data-slot="settings-locale-row"]')].map((row) => row.getAttribute("data-locale"));
/** 화면 머리에 선 버튼들의 이름. */
const headerButtons = (canvas: Canvas) =>
	[...canvas.getByRole("banner").querySelectorAll("button")].map((button) => button.textContent);
const isDirty = (canvas: Canvas) => headerActions(canvas).queryByRole("button", { name: /^변경 \d+건$/ }) !== null;
const noDialog = () => until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");

async function renameSite(canvas: Canvas, name: string) {
	await openTab(canvas, "사이트");
	await fill(canvas, "사이트 이름", name);
}

/** 세 탭을 차례로 돌며 지금 보이는 값을 읽는다. 끝나면 `컬렉션` 탭에 선다. */
async function readTabs(canvas: Canvas) {
	await openTab(canvas, "사이트");
	const site = await siteName(canvas);
	await openTab(canvas, "언어");
	await until(() => localeCodes().length > 0, "언어 목록");
	const locales = localeCodes();
	await openTab(canvas, "컬렉션");
	const label = (await canvas.findByRole("textbox", { name: "이름" })) as HTMLInputElement;
	return [site, locales, label.value];
}

/** 언어에 `ja`를 더하고 `posts`의 이름을 고친다. */
async function editSchemaTabs(canvas: Canvas) {
	await openTab(canvas, "언어");
	await pickLanguage(canvas, "일본", "일본어 ja");
	await openTab(canvas, "컬렉션");
	await fill(canvas, "이름", "아티클");
}

export const AdmSet111: Story = {
	name: "ADM-SET-111 사이트와 언어와 컬렉션을 한 세션에서 함께 수정하면 내장 탭과 플러그인 탭을 오가도 초안이 유지되고 한 번의 저장과 되돌리기로 동작한다",
	render: settingsAt({ ...SITE, plugins: [search] }, { collections: { posts: postsOf({ title: TITLE }) } }),
	play: async ({ canvas }) => {
		await fill(canvas, "사이트 이름", "Monti 저널");
		const seen = [];
		for (const name of ["언어", "컬렉션", "관리자", "검색", "사이트"]) {
			await openTab(canvas, name);
			await until(() => canvas.getByRole("tab", { name }).ariaSelected === "true", `${name} 탭`);
			seen.push(headerButtons(canvas));
		}
		const both = ["변경 1건", "되돌리기", "저장"];
		// ADM-SET-111.1
		expect([seen, screen.queryByRole("alertdialog"), await siteName(canvas)]).toEqual([
			[both, both, both, [], both],
			null,
			"Monti 저널",
		]);

		await editSchemaTabs(canvas);
		await revertAll(canvas);
		// ADM-SET-111.2
		expect(await readTabs(canvas)).toEqual(["Monti 블로그", ["ko", "en"], "글"]);
		// ADM-SET-111.2
		expect([rig().updates, rig().renames]).toEqual([[], []]);

		await renameSite(canvas, "Monti 저널");
		await editSchemaTabs(canvas);
		await saveAll(canvas);
		await canvas.findByText(SAVED);
		const { locales, collections } = rig().start;
		const posts = { ...postsOf({ title: TITLE }), label: "아티클" };
		// ADM-SET-111.3
		expect([rig().updates, rig().renames]).toStrictEqual([
			[{ locales: ["ko", "en", "ja"], collections: { posts }, expected: { locales, collections } }],
			[{ name: "Monti 저널" }],
		]);
	},
};

export const AdmSet112: Story = {
	name: "ADM-SET-112 미저장 새 초안 항목의 삭제는 확인 창 없이 저장되고 저장된 항목 여러 개를 지우면 상단 저장 시 단일 통합 확인 대화창이 열린다",
	render: collectionsAt({ collection: "posts", view: "fields" }, { collections: { posts: postsOf({ hero: HERO }) } }),
	play: async ({ canvas }) => {
		await openTab(canvas, "언어");
		await pickLanguage(canvas, "일본", "일본어 ja");
		await chooseMenu(canvas, "일본어", "일본어 삭제");
		await openTab(canvas, "컬렉션");
		await press(canvas, "필드 추가");
		const creating = await findPanel(canvas, "새 필드");
		await fill(creating, "이름", "임시");
		await fill(creating, "키", "temp");
		await press(creating, "필드 추가");
		const temp = await findPanel(canvas, "임시");
		const dirty = isDirty(canvas);
		await chooseMenu(temp, "임시", "삭제");
		await until(() => !isDirty(canvas), "깨끗한 초안");
		// ADM-SET-112.1
		expect([dirty, screen.queryByRole("alertdialog"), rig().updates]).toEqual([true, null, []]);

		await press(await openField(canvas, "머리"), "영상 빼기");
		await openTab(canvas, "언어");
		await chooseMenu(canvas, "영어", "영어 삭제");
		await saveAll(canvas);
		const dialog = await findDialog();
		const impacts = dialog.getAllByRole("listitem").map(impactOf);
		await answerDialog("저장");
		await canvas.findByText(SAVED);
		const { locales, collections } = rig().start;
		const hero = { ...HERO, options: { 그림: HERO.options.그림 } };
		await noDialog();
		const { impacts: confirmImpacts } = ko.settings.confirm;
		// ADM-SET-112.2
		expect(impacts).toEqual([
			["영어 en", confirmImpacts.locale.action],
			["글 머리 영상", confirmImpacts.branch.action],
		]);
		// ADM-SET-112.2
		expect(rig().updates).toStrictEqual([
			{ locales: ["ko"], collections: { posts: postsOf({ hero }) }, expected: { locales, collections } },
		]);
	},
};

export const AdmSet113: Story = {
	name: "ADM-SET-113 스키마와 사이트 이름을 함께 저장할 때 스키마만 성공하고 사이트 이름 저장이 실패하면 재시도 시 사이트 이름만 다시 저장한다",
	render: settingsAt(SITE, {
		collections: { posts: postsOf({ title: TITLE }) },
		beforeRename: (count) => {
			if (count === 1) throw new AdminClientError("INTERNAL_ERROR", "저장하지 못했다");
		},
	}),
	play: async ({ canvas }) => {
		await fill(canvas, "사이트 이름", "Monti 저널");
		await openTab(canvas, "언어");
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		const alert = await canvas.findByText("서버에 닿지 못했어요. 다시 시도해 주세요.");
		// ADM-SET-113.1
		expect([alert.checkVisibility(), localeCodes(), rig().updates.length, rig().renames.length]).toEqual([
			true,
			["ko", "en", "ja"],
			1,
			1,
		]);
		await openTab(canvas, "사이트");
		// ADM-SET-113.1
		expect([await siteName(canvas), isDirty(canvas)]).toEqual(["Monti 저널", true]);
		await saveAll(canvas);
		await canvas.findByText(SAVED);
		const name = "Monti 저널";
		// ADM-SET-113.2
		expect([rig().updates.length, rig().renames]).toEqual([1, [{ name }, { name }]]);
	},
};

export const AdmSet114: Story = {
	name: "ADM-SET-114 닫힌 편집 패널이나 다른 탭에 남아 있는 미확정 선택지 입력은 유효하면 함께 저장되고 잘못된 최대 글자나 잘못된 미확정 입력은 두 쓰기를 모두 막고 해당 필드로 돌아가 오류를 안내한다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ title: TITLE, kind: { ...KIND, options: ["공지", "소식"] } }) } },
	),
	play: async ({ canvas }) => {
		const calls = () => [rig().updates.length, rig().renames.length];
		const closeAndGoToSite = async (panel: Canvas) => {
			await press(panel, "닫기");
			await openTab(canvas, "사이트");
		};
		/** `kind`의 `선택지 추가` 칸에 적고 추가하지는 않는다. */
		const typeOption = async (option: string) => {
			const panel = await openField(canvas, "갈래");
			await press(panel, "선택지 추가");
			await fill(panel, "선택지 이름", option);
			await closeAndGoToSite(panel);
		};

		await typeOption("안내");
		await saveAll(canvas);
		await canvas.findByText(SAVED);
		const kind = { ...KIND, options: ["공지", "소식", "안내"] };
		// ADM-SET-114.1
		expect(rig().updates.map(({ collections }) => collections?.posts?.fields.kind)).toEqual([kind]);

		await openTab(canvas, "컬렉션");
		const title = await openField(canvas, "제목");
		await fill(title, "최대 글자", "0");
		await closeAndGoToSite(title);
		await fill(canvas, "사이트 이름", "Monti 저널");
		await saveAll(canvas);
		const max = (await findPanel(canvas, "제목")).getByRole("textbox", { name: "최대 글자" });
		// ADM-SET-114.2
		await waitFor(() => expect(max).toHaveAccessibleDescription(/1 이상/));
		// ADM-SET-114.2
		expect([(max as HTMLInputElement).value, calls()]).toEqual(["0", [1, 0]]);

		await userEvent.clear(max);
		await typeOption("공지");
		await saveAll(canvas);
		const option = (await findPanel(canvas, "갈래")).getByRole("textbox", { name: "선택지 이름" });
		// ADM-SET-114.3
		await waitFor(() => expect(option).toHaveAccessibleDescription(/이미 있/));
		// ADM-SET-114.3
		expect([(option as HTMLInputElement).value, calls()]).toEqual(["공지", [1, 0]]);
	},
};

export const RegressionRevertClosesNew: Story = {
	name: "회귀: 저장하지 않은 새 컬렉션과 그 안의 새 필드를 열어 둔 채 되돌리면 남은 첫 컬렉션이 열린다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: postsOf({ title: TITLE }) } }),
	play: async ({ canvas }) => {
		await press(canvas, "새 컬렉션");
		await fill(canvas, "이름", "공지");
		await fill(canvas, "키", "notices");
		await press(canvas, "만들기");
		await userEvent.click(await canvas.findByRole("radio", { name: "필드" }));
		await press(canvas, "필드 추가");
		const panel = await findPanel(canvas, "새 필드");
		await chooseOption(panel, "종류", "숫자");
		await fill(panel, "키", "rank");
		await press(panel, "필드 추가");
		await until(() => canvas.queryByRole("region", { name: "새 필드" }) === null, "추가한 필드의 패널");
		await revertAll(canvas);
		await noDialog();
		await canvas.findByRole("heading", { name: "글 posts" });
		await waitFor(() => expect([canvas.queryByRole("region"), isDirty(canvas)]).toEqual([null, false]));
		expect(rig().updates).toEqual([]);
	},
};

export const RegressionRevertDropsNewBranch: Story = {
	name: "회귀: 저장하지 않은 새 분기에 하위 필드를 적다가 되돌리면 그 패널이 닫히고 필드 목록이 남는다",
	render: collectionsAt({ collection: "posts", view: "fields" }, { collections: { posts: postsOf({ hero: HERO }) } }),
	play: async ({ canvas }) => {
		await press(canvas, "머리 분기 2개 펼치기");
		const panel = await openField(canvas, "머리");
		await press(panel, "분기 추가");
		await fill(panel, "분기 이름", "인용{Enter}");
		await press(canvas, "인용일 때 하위 필드 추가");
		await fill(await findPanel(canvas, "인용일 때 필드"), "이름", "출처");
		await revertAll(canvas);
		await waitFor(() => expect([canvas.queryByRole("region"), isDirty(canvas)]).toEqual([null, false]));
		expect([screen.queryByRole("alertdialog"), canvas.getByRole("radio", { name: "필드" }).ariaChecked]).toEqual([
			null,
			"true",
		]);
	},
};

export const RegressionInheritedName: Story = {
	name: "회귀: constructor 컬렉션을 열어 둔 채 저장해도 다른 컬렉션에서 잘못 적은 필드로 옮겨 가 문제를 보여 준다",
	render: collectionsAt(
		{ collection: "posts", field: "title" },
		{ collections: { posts: postsOf({ title: TITLE }), constructor: { ...TAGS, label: "생성자" } } },
	),
	play: async ({ canvas }) => {
		await fill(await findPanel(canvas, "제목"), "최대 글자", "0");
		await press(canvas, "생성자 1");
		await userEvent.click(await canvas.findByRole("radio", { name: "기본" }));
		await canvas.findByRole("heading", { name: "생성자 constructor" });
		await saveAll(canvas);
		const max = (await findPanel(canvas, "제목")).getByRole("textbox", { name: "최대 글자" });
		await waitFor(() => expect(max).toHaveAccessibleDescription(/1 이상/));
		expect(rig().updates).toEqual([]);
	},
};
