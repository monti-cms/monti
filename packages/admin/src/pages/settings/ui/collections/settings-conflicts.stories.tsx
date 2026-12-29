import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, waitFor } from "storybook/test";
import type { Schema } from "../../../../data/types.ts";
import { configQueries, schemaQueries } from "../../../../entities/schema/api/queries.ts";
import { bumpSessionEpoch, sessionQueries, signOut } from "../../../../entities/session/api/queries.ts";
import { HERO, KIND, postsOf, TAGS, TITLE } from "../../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	branchNames,
	type Canvas,
	chooseMenu,
	fill,
	findDialog,
	findPanel,
	findRow,
	headerActions,
	openField,
	openTab,
	press,
	rowLabels,
	saveAll,
	until,
} from "../../../../fixtures/story-actions.ts";
import { createPendingGate } from "../../../../fixtures/story-helpers.ts";
import { AdminClientError } from "../../../../shared/api/client.ts";
import { collectionsAt, collectionsUpdate, rig } from "./collections-story-rig.tsx";

// 설정 > 컬렉션: 다른 수정이 먼저 저장된 충돌, 진행 중인 저장, 바뀐 세션.

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Conflicts",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;
type Collections = Schema["collections"];

const CONFLICT = "그사이 다른 곳에서 먼저 저장했어요.";
const SAVED = "설정을 저장했어요";

const IMAGE = { fields: { file: { type: "media", label: "파일" } } } as const;
const VIDEO = { fields: { url: { type: "text", label: "주소" } } } as const;
const EMBED = { fields: { code: { type: "text", label: "코드" } } } as const;
const heroOf = (options: Extract<Collections[string]["fields"][string], { type: "conditional" }>["options"]) =>
	postsOf({ hero: { type: "conditional", label: "머리", options } });

const heroStory = collectionsAt(
	{ collection: "posts", view: "fields" },
	{ collections: { posts: heroOf({ image: IMAGE, video: VIDEO }) } },
);
const LATEST = { posts: heroOf({ image: IMAGE, embed: EMBED }) };

/** 창으로 돌아왔을 때처럼, 저장하기 전에 서버의 최신 스키마가 화면에 먼저 들어온다. */
const refreshSchema = () => rig().queryClient.refetchQueries({ queryKey: schemaQueries.all });

/** `hero` 이름과 분기를 고치는 사이 서버에서 `video`가 `embed`로 바뀌어, 저장이 충돌한 상태까지 간다. */
async function conflictOnHero(canvas: Canvas) {
	const panel = await openField(canvas, "머리");
	await fill(panel, "이름", "히어로");
	rig().editServer(() => LATEST);
	await press(panel, "분기 추가");
	await fill(panel, "분기 이름", "quote");
	await press(panel, "분기 추가");
	await saveAll(canvas);
	await canvas.findByText(CONFLICT);
	return panel;
}

export const AdmSet68: Story = {
	name: "ADM-SET-68 필드 수정 뒤 상단 저장에서 충돌이 나면 자동 재시도 없이 최신 스키마를 불러오고 초안과 충돌 안내를 유지한다",
	render: heroStory,
	play: async ({ canvas }) => {
		const panel = await conflictOnHero(canvas);
		// ADM-SET-68.2
		await waitFor(() => expect(branchNames(canvas)).toEqual(["image일 때", "embed일 때", "quote일 때"]));
		const { queryClient, client, start, updates } = rig();
		// ADM-SET-68.3
		expect(queryClient.getQueryData(schemaQueries.get(client).queryKey)?.collections).toEqual(LATEST);
		// ADM-SET-68.1
		expect(updates.map(({ expected }) => expected)).toEqual([{ collections: start.collections }]);
		// ADM-SET-68.2
		expect([
			canvas.getByText(CONFLICT).checkVisibility(),
			panel.getByRole<HTMLInputElement>("textbox", { name: "이름" }).value,
			panel.queryAllByRole("button", { name: "quote 빼기" }).length,
		]).toEqual([true, "히어로", 1]);
	},
};

export const AdmSet82: Story = {
	name: "ADM-SET-82 충돌 뒤 사용자가 상단 저장을 다시 누르면 다른 관리자의 변경을 보존한 채 내 변경분만 저장한다",
	render: heroStory,
	play: async ({ canvas }) => {
		await conflictOnHero(canvas);
		await saveAll(canvas);
		const posts = postsOf({
			hero: { type: "conditional", label: "히어로", options: { image: IMAGE, embed: EMBED, quote: { fields: {} } } },
		});
		// ADM-SET-82.1
		await waitFor(() => expect(rig().updates.slice(1)).toStrictEqual([collectionsUpdate(() => ({ posts }), LATEST)]));
		// ADM-SET-82.2
		expect(await canvas.findByText(SAVED)).toBeVisible();
	},
};

export const AdmSet69: Story = {
	name: "ADM-SET-69 충돌 뒤 편집하던 필드의 고정 구조가 바뀌었으면 다시 저장할 수 없다",
	render: collectionsAt({ collection: "posts", view: "fields" }, { collections: { posts: postsOf({ kind: KIND }) } }),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "갈래");
		await fill(panel, "이름", "구분");
		rig().editServer(() => ({ posts: postsOf({ kind: { ...KIND, many: true } }) }));
		await saveAll(canvas);
		await canvas.findByText(CONFLICT);
		await saveAll(canvas);
		// ADM-SET-69.2
		expect(await panel.findByText("그사이 구조가 바뀌어 저장할 수 없어요")).toBeVisible();
		// ADM-SET-69.1
		expect(rig().updates.length).toBe(1);
	},
};

export const AdmSet83: Story = {
	name: "ADM-SET-83 분기 삭제 충돌 사이 그 분기에 하위 필드가 추가되었으면 바로 저장하지 않고 바뀐 삭제 범위로 다시 확인한다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: heroOf({ empty: { fields: {} }, image: IMAGE }) } },
	),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "머리");
		await press(panel, "empty 빼기");
		await saveAll(canvas);
		await findDialog();
		const note = { type: "text", label: "메모" } as const;
		rig().editServer(() => ({ posts: heroOf({ empty: { fields: { note } }, image: IMAGE }) }));
		await answerDialog("저장");
		await canvas.findByText(CONFLICT);
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		await saveAll(canvas);
		const dialog = await findDialog();
		// ADM-SET-83.2
		await waitFor(() => expect(dialog.getByText(/하위 필드 1개와 저장된 값이 모두 지워지고/)).toBeVisible());
		// ADM-SET-83.1
		expect(rig().updates.length).toBe(1);
	},
};

/** 레일에 선 컬렉션들의 이름. */
const railNames = (canvas: Canvas) =>
	[...canvas.getByRole("navigation", { name: "컬렉션" }).querySelectorAll('[data-slot="rail-item-label"]')]
		.map((item) => item.textContent)
		.filter((name) => name !== "새 컬렉션");

export const AdmSet70: Story = {
	name: "ADM-SET-70 컬렉션 삭제 저장 중 다른 관리자가 참조를 추가해 충돌하면 해당 컬렉션 삭제만 해제해 최신 참조 링크를 표시한다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: postsOf({ title: TITLE }), tags: TAGS } }),
	play: async ({ canvas }) => {
		await fill(canvas, "이름", "아티클");
		await press(canvas, "태그 1");
		await press(canvas, "삭제");
		await saveAll(canvas);
		await findDialog();
		const topic = { type: "relation", label: "주제", to: "tags" } as const;
		rig().editServer((map) => ({ ...map, posts: postsOf({ title: TITLE, topic }) }));
		await refreshSchema();
		await answerDialog("저장");
		// ADM-SET-70.2
		expect(await canvas.findByText(CONFLICT)).toBeVisible();
		const link = await canvas.findByRole("link", { name: "아티클 › 주제" });
		// ADM-SET-70.2
		expect([link.checkVisibility(), canvas.queryByRole("button", { name: "삭제" }), railNames(canvas)]).toEqual([
			true,
			null,
			["아티클", "태그"],
		]);
		const label = "아티클";
		const first = collectionsUpdate(({ posts }) => ({ posts: { ...posts, label } as Collections[string] }));
		// ADM-SET-70.1
		expect(rig().updates).toStrictEqual([first]);

		const latest = structuredClone(rig().saved().collections);
		await saveAll(canvas);
		await canvas.findByText(SAVED);
		const posts = { ...postsOf({ title: TITLE, topic }), label };
		// ADM-SET-70.3
		expect(rig().updates).toStrictEqual([first, collectionsUpdate((map) => ({ ...map, posts }), latest)]);
	},
};

export const RegressionRefreshKeepsDraftBase: Story = {
	name: "회귀: 고치는 중에 최신 스키마를 다시 받아도 저장 기준은 고치기 시작한 때로 남아 다른 수정을 덮지 않는다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ title: TITLE, kind: KIND }) } },
	),
	play: async ({ canvas }) => {
		await fill(await openField(canvas, "제목"), "이름", "내 제목");
		const theirs = { ...TITLE, label: "동료 제목" };
		rig().editServer(() => ({ posts: postsOf({ title: theirs, kind: KIND }) }));
		await refreshSchema();
		await chooseMenu(canvas, "갈래", "위로");
		await saveAll(canvas);
		await expect(await canvas.findByText(CONFLICT)).toBeVisible();
		const { updates, saved, start } = rig();
		expect([updates.length, updates[0]?.expected, saved().collections.posts?.fields.title]).toEqual([
			1,
			{ collections: start.collections },
			theirs,
		]);
	},
};

const titleAndKind = collectionsAt(
	{ collection: "posts", view: "fields" },
	{ collections: { posts: postsOf({ title: TITLE, kind: KIND }) } },
);

/** `갈래`를 맨 위로 옮긴다. */
async function moveKindUp(canvas: Canvas) {
	await chooseMenu(canvas, "갈래", "위로");
	await until(() => rowLabels(canvas)[0]?.startsWith("갈래, ") === true, "옮긴 순서가 목록에 보인다");
}

/** 저장마다 보낸 `posts`의 필드 순서와, 마지막으로 서버에 남은 순서. */
const fieldOrders = () =>
	[...rig().updates, rig().saved()].map(({ collections }) => Object.keys(collections?.posts?.fields ?? {}));

/** 저장마다 기준으로 보낸 `posts`의 필드 순서. */
const expectedOrders = () =>
	rig().updates.map(({ expected }) => Object.keys(expected?.collections?.posts?.fields ?? {}));

export const RegressionMoveThenSaveDraft: Story = {
	name: "회귀: 필드를 고치는 중에 옮긴 다른 필드의 순서는 고친 이름과 함께 한 번에 저장된다",
	render: titleAndKind,
	play: async ({ canvas }) => {
		await fill(await openField(canvas, "제목"), "이름", "내 제목");
		await moveKindUp(canvas);
		await saveAll(canvas);
		await waitFor(() => expect(rig().saved().collections.posts?.fields.title?.label).toBe("내 제목"));
		expect(fieldOrders()).toEqual([
			["kind", "title"],
			["kind", "title"],
		]);
		expect(expectedOrders()).toEqual([["title", "kind"]]);
	},
};

export const RegressionMoveThenCreateField: Story = {
	name: "회귀: 새 필드를 적는 중에 옮긴 필드의 순서는 새 필드를 추가해 저장한 뒤에도 유지된다",
	render: titleAndKind,
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		const panel = await findPanel(canvas, "새 필드");
		await fill(panel, "키", "summary");
		await moveKindUp(canvas);
		await press(panel, "필드 추가");
		await saveAll(canvas);
		await waitFor(() => expect(rig().saved().collections.posts?.fields).toHaveProperty("summary"));
		const added = ["kind", "title", "summary"];
		expect(fieldOrders()).toEqual([added, added]);
	},
};

export const RegressionMoveThenServerEdit: Story = {
	name: "회귀: 필드를 옮기고 고친 사이 다른 사람이 값을 바꾸면 저장이 충돌하고 다시 저장해도 그 값과 옮긴 순서가 함께 남는다",
	render: titleAndKind,
	play: async ({ canvas }) => {
		await fill(await openField(canvas, "제목"), "이름", "내 제목");
		await moveKindUp(canvas);
		const theirs = { ...KIND, label: "동료 갈래" };
		rig().editServer(() => ({ posts: postsOf({ title: TITLE, kind: theirs }) }));
		await saveAll(canvas);
		await expect(await canvas.findByText(CONFLICT)).toBeVisible();
		expect(rig().saved().collections.posts?.fields).toEqual({ title: TITLE, kind: theirs });
		await saveAll(canvas);
		await waitFor(() =>
			expect(rig().saved().collections.posts?.fields).toEqual({ kind: theirs, title: { ...TITLE, label: "내 제목" } }),
		);
		expect(fieldOrders().at(-1)).toEqual(["kind", "title"]);
	},
};

/** 다른 곳에서 필드 순서만 바꾼 스키마가 화면에 들어온다. */
async function reorderElsewhere(fields: Collections[string]["fields"]) {
	rig().editServer(() => ({ posts: postsOf(fields) }));
	await refreshSchema();
}

export const RegressionReorderThenSaveInfo: Story = {
	name: "회귀: 컬렉션 기본 보기를 고치는 중에 다른 곳에서 필드 순서를 바꿨으면 저장이 충돌하고 다시 저장해도 그 순서가 유지된다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: postsOf({ title: TITLE, kind: KIND }) } }),
	play: async ({ canvas }) => {
		await fill(canvas, "이름", "새 글");
		await reorderElsewhere({ kind: KIND, title: TITLE });
		await press(canvas, "저장");
		await expect(await canvas.findByText(CONFLICT)).toBeVisible();
		expect(rig().saved().collections.posts?.label).toBe("글");
		await press(canvas, "저장");
		await waitFor(() => expect(rig().saved().collections.posts?.label).toBe("새 글"));
		expect(expectedOrders()).toEqual([
			["title", "kind"],
			["kind", "title"],
		]);
		expect(fieldOrders().slice(1)).toEqual(Array(2).fill(["kind", "title"]));
	},
};

export const RegressionReorderThenRemove: Story = {
	name: "회귀: 저장 확인 창이 열린 동안 다른 곳에서 필드 순서를 바꿨으면 삭제가 충돌하고 다시 저장해도 그 순서가 유지된다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ title: TITLE, kind: KIND, hero: HERO }) } },
	),
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "머리", "삭제");
		await saveAll(canvas);
		await findDialog();
		await reorderElsewhere({ kind: KIND, title: TITLE, hero: HERO });
		await answerDialog("저장");
		await expect(await canvas.findByText(CONFLICT)).toBeVisible();
		expect(rig().saved().collections.posts?.fields).toHaveProperty("hero");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		// 이미 답한 삭제라 범위가 그대로면 다시 묻지 않는다.
		await saveAll(canvas);
		await waitFor(() => expect(rig().saved().collections.posts?.fields).not.toHaveProperty("hero"));
		expect(fieldOrders().slice(1)).toEqual(Array(2).fill(["kind", "title"]));
	},
};

let gate = createPendingGate();

/** 저장이 `gate`에서 멈추는 화면. `reject`면 풀린 뒤 권한 오류로 거절한다. */
const heldSave = (reject: boolean) =>
	collectionsAt({ collection: "posts", view: "fields" }, () => {
		gate = createPendingGate();
		return {
			collections: { posts: postsOf({ title: TITLE, kind: KIND }) },
			beforeUpdate: async () => {
				await gate.wait();
				if (reject) throw new AdminClientError("FORBIDDEN", "권한이 없다");
			},
		};
	});

export const AdmSet71: Story = {
	name: "ADM-SET-71 컬렉션 쓰기가 진행 중일 때 중복 저장과 되돌리기를 막고 서버 거절 시 초안을 유지하며 오류를 안내한다",
	render: heldSave(true),
	play: async ({ canvas }) => {
		const input = await fill(await openField(canvas, "제목"), "이름", "새 제목");
		const save = headerActions(canvas).getByRole("button", { name: "저장" });
		const revert = headerActions(canvas).getByRole("button", { name: "되돌리기" });
		save.click();
		save.click();
		// ADM-SET-71.2
		await waitFor(() => expect([save.matches(":disabled"), revert.matches(":disabled")]).toEqual([true, true]));
		gate.release();
		// ADM-SET-71.3
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		// ADM-SET-71.3
		expect(input).toHaveValue("새 제목");
		// ADM-SET-71.1
		expect(gate.getCalls()).toBe(1);
	},
};

export const AdmSet86: Story = {
	name: "ADM-SET-86 통합 저장 응답이 늦게 도착하기 전에 세션이 바뀌면 후속 쓰기와 캐시 갱신과 완료 토스트를 모두 건너뛴다",
	render: heldSave(false),
	play: async ({ canvas }) => {
		await openTab(canvas, "사이트");
		await fill(canvas, "사이트 이름", "Monti 저널");
		await openTab(canvas, "컬렉션");
		await fill(await openField(canvas, "제목"), "이름", "새 제목");
		await saveAll(canvas);
		await until(() => gate.getCalls() === 1, "저장 요청");

		const { client, queryClient, saved, start, getCount, renames } = rig();
		await signOut(client, queryClient);
		await client.session.create({ email: client.getSnapshot().admin.email, password: "다시" });
		bumpSessionEpoch(queryClient);
		await queryClient.fetchQuery({ ...sessionQueries.current(client), staleTime: 0 });
		await findRow(canvas, "제목");
		const readsBefore = getCount();

		gate.release();
		await until(() => saved().collections.posts?.fields.title?.label === "새 제목", "서버의 저장");
		await new Promise((resolve) => setTimeout(resolve, 200));
		const schema = queryClient.getQueryState(schemaQueries.get(client).queryKey);
		const config = queryClient.getQueryState(configQueries.get(client).queryKey);
		// ADM-SET-86.1
		expect([schema?.data, config?.data?.name, renames]).toEqual([start, "Monti 블로그", []]);
		// ADM-SET-86.2
		expect([schema?.isInvalidated, config?.isInvalidated]).toEqual([false, false]);
		const panel = await findPanel(canvas, "제목");
		const field = panel.getByRole<HTMLInputElement>("textbox", { name: "이름" }).value;
		await openTab(canvas, "사이트");
		// ADM-SET-86.2
		expect([field, (await canvas.findByRole<HTMLInputElement>("textbox", { name: "사이트 이름" })).value]).toEqual([
			"제목",
			"Monti 블로그",
		]);
		// ADM-SET-86.3
		expect(getCount()).toBe(readsBefore);
		// ADM-SET-86.4
		expect(canvas.queryByText(SAVED)).toBeNull();
	},
};
