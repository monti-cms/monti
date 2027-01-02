import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import { defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { HERO, postsOf, TAGS, TITLE } from "../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	type Canvas,
	chooseMenu,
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
	rowLabels,
	saveAll,
	until,
} from "../../../fixtures/story-actions.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { ko } from "../../../shared/i18n/ko.ts";
import koSource from "../../../shared/i18n/ko.ts?raw";
import { collectionsAt, rig, settingsAt } from "./collections/collections-story-rig.tsx";

// 저장하기 전에 통합 초안을 살펴보는 것: 탭의 변경 점, 머리의 `변경 N건`, 저장 확인 창 (`ADM-SET-131..134`).

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Review",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const SITE = { initialTab: { kind: "builtin", tab: "site" } } as const;
const SAVED = "설정을 저장했어요";

const search = defineAdminPlugin({
	name: "search",
	settingsTabs: [{ id: "index", label: "검색", Component: () => <p className="m-0">색인 설정</p> }],
});

async function goTo(canvas: Canvas, name: string) {
	await openTab(canvas, name);
	await until(() => canvas.getByRole("tab", { name }).ariaSelected === "true", `${name} 탭`);
}
const activeTab = (canvas: Canvas) => canvas.getByRole("tab", { selected: true });

/** 변경 점이 보이고 그 뜻을 설명으로 지닌 탭들. 이름이 점 때문에 달라지면 찾지 못한다. */
const dottedTabs = (canvas: Canvas) =>
	["사이트", "언어", "컬렉션", "관리자", "검색"].filter((name) => {
		const tab = canvas.getByRole("tab", { name });
		const label = document.getElementById(tab.getAttribute("aria-describedby") ?? "")?.textContent;
		const isShown = tab.querySelector('[data-slot="tab-dot"]')?.checkVisibility() === true;
		if (isShown !== (label === "저장 전 변경 있음")) throw new Error(`${name} 탭의 점과 설명이 어긋났다`);
		return isShown;
	});

const findCount = (canvas: Canvas, count: number) =>
	headerActions(canvas).findByRole("button", { name: `변경 ${count}건` });

/** 머리의 `변경 N건`을 눌러 펼친 목록. */
async function openChanges(canvas: Canvas, count: number) {
	await userEvent.click(await findCount(canvas, count));
	return within(await screen.findByRole("list", { name: "저장 전 변경 있음" }));
}
const isChangesClosed = () => screen.queryByRole("list", { name: "저장 전 변경 있음" }) === null;

/** 펼친 목록의 줄들을 `[이름, 갈래]`로 읽는다. */
const changesIn = (list: Canvas): [string, string][] =>
	list
		.getAllByRole("button")
		.map((row: HTMLElement) => [
			row.querySelector('[data-slot="popup-list-item-main"]')?.textContent?.trim().replace(/\s+/g, " ") ?? "",
			row.querySelector('[data-slot="popup-list-item-tag"]')?.textContent?.trim() ?? "",
		]);
const choose = async (list: Canvas, name: RegExp) => userEvent.click(list.getByRole("button", { name }));

export const AdmSet131: Story = {
	name: "ADM-SET-131 미저장 변경이 있는 비활성 설정 탭에는 변경 점이 표시되고 되돌리기나 저장으로 초안을 비우면 사라진다",
	render: settingsAt({ ...SITE, plugins: [search] }, { collections: { posts: postsOf({ title: TITLE }) } }),
	play: async ({ canvas }) => {
		await fill(canvas, "사이트 이름", "Monti 저널");
		const seen = [dottedTabs(canvas)];
		await goTo(canvas, "언어");
		await pickLanguage(canvas, "일본", "일본어 ja");
		seen.push(dottedTabs(canvas));
		for (const name of ["컬렉션", "관리자", "검색", "사이트"]) {
			await goTo(canvas, name);
			seen.push(dottedTabs(canvas));
		}
		const both = ["사이트", "언어"];
		// ADM-SET-131.1
		expect(seen).toEqual([[], ["사이트"], both, both, both, ["언어"]]);

		await revertAll(canvas);
		await waitFor(() => {
			// ADM-SET-131.2
			expect(dottedTabs(canvas)).toEqual([]);
		});

		await fill(canvas, "사이트 이름", "Monti 저널");
		await goTo(canvas, "언어");
		const before = dottedTabs(canvas);
		await saveAll(canvas);
		await canvas.findByText(SAVED);
		// ADM-SET-131.2
		expect([before, dottedTabs(canvas)]).toEqual([["사이트"], []]);
	},
};

let finishUpdate: () => void = () => undefined;

export const AdmSet132: Story = {
	name: "ADM-SET-132 헤더의 변경 N건 팝오버가 탭별 미저장 변경을 요약하고 항목을 클릭하면 해당 위치로 바로 이동하며 저장 중에는 비활성화되고 부분 실패 시 남은 건수만 유지한다",
	render: settingsAt(SITE, () => ({
		collections: { posts: postsOf({ title: TITLE }) },
		beforeUpdate: () =>
			new Promise<void>((resolve) => {
				finishUpdate = resolve;
			}),
		beforeRename: () => {
			throw new AdminClientError("INTERNAL_ERROR", "저장하지 못했다");
		},
	})),
	play: async ({ canvas }) => {
		await fill(canvas, "사이트 이름", "Monti 저널");
		await goTo(canvas, "언어");
		await pickLanguage(canvas, "일본", "일본어 ja");
		await goTo(canvas, "컬렉션");
		await userEvent.click(await canvas.findByRole("radio", { name: "필드" }));
		await fill(await openField(canvas, "제목"), "이름", "글 제목");
		await goTo(canvas, "사이트");

		const list = await openChanges(canvas, 3);
		// ADM-SET-132.1
		expect(changesIn(list)).toEqual([
			[ko.settings.site.name, ko.settings.changes.kinds.siteName],
			["일본어 ja", ko.settings.changes.kinds.localeAdded],
			["글 글 제목", ko.settings.changes.kinds.fieldEdited],
		]);

		await choose(list, /글 제목/);
		const panel = await findPanel(canvas, "글 제목");
		await until(isChangesClosed, "변경 목록 닫힘");
		// ADM-SET-132.2
		expect([
			activeTab(canvas).textContent?.startsWith("컬렉션"),
			canvas.getByRole("heading", { name: "글 posts" }).checkVisibility(),
			(panel.getByRole("textbox", { name: "이름" }) as HTMLInputElement).value,
			canvas.getByRole("region", { name: "글 제목" }).contains(document.activeElement),
		]).toEqual([true, true, "글 제목", true]);

		await openChanges(canvas, 3);
		await userEvent.keyboard("{Escape}");
		await until(isChangesClosed, "변경 목록 닫힘");
		const count = await findCount(canvas, 3);
		await waitFor(() => {
			// ADM-SET-132.3
			expect(count).toHaveFocus();
		});
		await choose(await openChanges(canvas, 3), /^사이트 이름/);
		await waitFor(() => {
			// ADM-SET-132.3
			expect([activeTab(canvas).textContent, isChangesClosed()]).toEqual(["사이트", true]);
		});

		await saveAll(canvas);
		await waitFor(() => {
			// ADM-SET-132.4
			expect(headerActions(canvas).getByRole("button", { name: "변경 3건" })).toBeDisabled();
		});
		finishUpdate();
		const left = await openChanges(canvas, 1);
		// ADM-SET-132.4
		expect(changesIn(left)).toEqual([[ko.settings.site.name, ko.settings.changes.kinds.siteName]]);
	},
};

export const AdmSet133: Story = {
	name: "ADM-SET-133 초안에서 삭제된 컬렉션·필드 항목이나 미제출 생성 폼이 열려 있는 상태에서도 변경 N건 팝오버 이동이 안전하게 동작한다",
	render: collectionsAt(
		{ collection: "tags" },
		{ collections: { posts: postsOf({ title: TITLE, hero: HERO }), tags: TAGS } },
	),
	play: async ({ canvas }) => {
		await press(canvas, "삭제");
		await canvas.findByRole("heading", { name: "글 posts" });
		await userEvent.click(await canvas.findByRole("radio", { name: "필드" }));
		await chooseMenu(await openField(canvas, "제목"), "제목", "삭제");
		await press(canvas, "필드 추가");
		await fill(await findPanel(canvas, "새 필드"), "이름", "임시");
		const noDialog = () => until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");

		await choose(await openChanges(canvas, 2), /제목/);
		await answerDialog("취소");
		await noDialog();
		const creating = await findPanel(canvas, "새 필드");
		// ADM-SET-133.1
		expect((creating.getByRole("textbox", { name: "이름" }) as HTMLInputElement).value).toBe("임시");

		await choose(await openChanges(canvas, 2), /제목/);
		await answerDialog("나가기");
		await noDialog();
		const postsFields = () => [
			canvas.queryByRole("region", { name: "새 필드" }),
			canvas.getByRole("heading", { name: "글 posts" }).checkVisibility(),
			rowLabels(canvas),
			canvas.queryByRole("alert"),
		];
		await waitFor(() => {
			// ADM-SET-133.2
			expect(postsFields()).toEqual([null, true, ["머리, 조건부"], null]);
		});

		await choose(await openChanges(canvas, 2), /^태그/);
		await until(isChangesClosed, "변경 목록 닫힘");
		await waitFor(() => {
			// ADM-SET-133.3
			expect([
				canvas.getByRole("heading", { name: "글 posts" }).checkVisibility(),
				activeTab(canvas).textContent,
				screen.queryByRole("alertdialog"),
				canvas.queryByRole("alert"),
			]).toEqual([true, "컬렉션", null, null]);
		});
	},
};

export const AdmSet134: Story = {
	name: "ADM-SET-134 저장 확인 대화창이 영향 항목을 이름·작업 태그·결과 설명으로 구조화해 보여 주고 한국어 화면 전반에 프랑스 꺾쇠 기호를 쓰지 않는다",
	render: collectionsAt({ collection: "posts", view: "fields" }, { collections: { posts: postsOf({ hero: HERO }) } }),
	play: async ({ canvas }) => {
		await press(await openField(canvas, "머리"), "영상 빼기");
		await goTo(canvas, "언어");
		await chooseMenu(canvas, "영어", "영어 삭제");
		await saveAll(canvas);
		const dialog = await findDialog();
		const list = dialog.getByRole("list");
		const rows = within(list).getAllByRole("listitem");
		const { impacts } = ko.settings.confirm;
		// ADM-SET-134.1
		expect([
			list.dataset.slot,
			rows.map((row: HTMLElement) => [
				impactOf(row),
				row.dataset.tone,
				row.querySelector('[data-slot="impact-item-note"]')?.textContent,
			]),
		]).toEqual([
			"impact-list",
			[
				[["영어 en", impacts.locale.action], "danger", impacts.locale.note(0)],
				[["글 머리 영상", impacts.branch.action], "danger", impacts.branch.note(1)],
			],
		]);
		// ADM-SET-134.2
		expect([screen.getByRole("alertdialog").textContent, koSource].map((text) => /[«»]/.test(text ?? "«"))).toEqual([
			false,
			false,
		]);
	},
};

export const GroupedChangesPopover: Story = {
	name: "회귀: 변경 N건 팝오버는 일반 변경을 위에, 삭제를 구분선 아래에 모아 보여 준다",
	render: settingsAt(SITE, {
		collections: { posts: postsOf({ title: TITLE, summary: { type: "text", label: "요약" } }) },
	}),
	play: async ({ canvas }) => {
		await fill(canvas, "사이트 이름", "Monti 저널");
		await goTo(canvas, "언어");
		await chooseMenu(canvas, "영어", "영어 삭제");
		await goTo(canvas, "컬렉션");
		await userEvent.click(await canvas.findByRole("radio", { name: "필드" }));
		await fill(await openField(canvas, "제목"), "이름", "글 제목");
		await chooseMenu(await openField(canvas, "요약"), "요약", "삭제");
		const list = await openChanges(canvas, 4);
		const { kinds } = ko.settings.changes;
		expect(changesIn(list)).toEqual([
			[ko.settings.site.name, kinds.siteName],
			["글 글 제목", kinds.fieldEdited],
			["영어 en", kinds.localeRemoved],
			["글 요약", kinds.fieldRemoved],
		]);
		expect(list.getAllByRole("separator")).toHaveLength(1);
	},
};

const HERO_WITH_CAPTION = {
	...HERO,
	options: { ...HERO.options, 영상: { fields: { ...HERO.options.영상.fields, caption: { type: "text" as const } } } },
};

export const AdmSet136: Story = {
	name: "ADM-SET-136 변경 목록과 저장 확인 창은 같은 삭제 대상의 이름을 현재 초안 기준으로 보여 준다",
	render: collectionsAt(
		{ collection: "posts" },
		{ collections: { posts: postsOf({ title: TITLE, hero: HERO_WITH_CAPTION }) } },
	),
	play: async ({ canvas }) => {
		await fill(canvas, "이름", "아티클");
		await userEvent.click(await canvas.findByRole("radio", { name: "필드" }));
		await fill(await openField(canvas, "머리"), "이름", "대표");
		await press(await findPanel(canvas, "대표"), "영상 빼기");
		await chooseMenu(await openField(canvas, "제목"), "제목", "삭제");
		const list = await openChanges(canvas, 4);
		// ADM-SET-136.1
		expect(changesIn(list)).toEqual([
			["아티클", "수정"],
			["아티클 대표", "수정"],
			["아티클 제목", "삭제"],
			["아티클 대표 영상", "분기 삭제"],
		]);
		await userEvent.keyboard("{Escape}");
		await until(isChangesClosed, "변경 목록 닫힘");
		await saveAll(canvas);
		const { impacts } = ko.settings.confirm;
		const dialog = await findDialog();
		// ADM-SET-136.2
		expect(
			dialog
				.getAllByRole("listitem")
				.map((row: HTMLElement) => [
					impactOf(row),
					row.dataset.tone,
					row.querySelector('[data-slot="impact-item-note"]')?.textContent,
				]),
		).toEqual([
			[["아티클 제목", impacts.field.action], "danger", impacts.field.note(0)],
			[["아티클 대표 영상", impacts.branch.action], "danger", impacts.branch.note(2)],
		]);
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		const canceled = [...rig().updates];
		await saveAll(canvas);
		await answerDialog("저장");
		await canvas.findByText(SAVED);
		// ADM-SET-136.3
		expect([canceled, rig().updates]).toEqual([
			[],
			[
				{
					collections: {
						posts: {
							...postsOf({ hero: { ...HERO, label: "대표", options: { 그림: HERO.options.그림 } } }),
							label: "아티클",
						},
					},
					expected: { collections: rig().start.collections },
				},
			],
		]);
	},
};
