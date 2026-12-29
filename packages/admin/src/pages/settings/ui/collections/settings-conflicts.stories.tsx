import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor } from "storybook/test";
import type { Schema } from "../../../../data/types.ts";
import { schemaQueries } from "../../../../entities/schema/api/queries.ts";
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
	openField,
	press,
	queryRow,
	rowLabels,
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
	await press(panel, "저장");
	await panel.findByText(CONFLICT);
	return panel;
}

export const AdmSet68: Story = {
	name: "ADM-SET-68 필드 수정 중 충돌이 나면 자동 재시도 없이 최신 스키마를 불러오고 초안과 충돌 안내를 유지한다",
	render: heroStory,
	play: async ({ canvas }) => {
		const panel = await conflictOnHero(canvas);
		// ADM-SET-68.3
		await waitFor(() => expect(branchNames(canvas)).toEqual(["image일 때", "embed일 때"]));
		const { queryClient, client, start, updates } = rig();
		// ADM-SET-68.3
		expect(queryClient.getQueryData(schemaQueries.get(client).queryKey)?.collections).toEqual(LATEST);
		// ADM-SET-68.1
		expect(updates.map(({ expected }) => expected)).toEqual([{ collections: start.collections }]);
		// ADM-SET-68.2
		expect([
			panel.getByText(CONFLICT).checkVisibility(),
			panel.getByRole<HTMLInputElement>("textbox", { name: "이름" }).value,
			panel.queryAllByRole("button", { name: "quote 빼기" }).length,
		]).toEqual([true, "히어로", 1]);
	},
};

export const AdmSet82: Story = {
	name: "ADM-SET-82 충돌 뒤 사용자가 다시 저장하면 다른 관리자의 변경을 보존한 채 내 변경분만 저장한다",
	render: heroStory,
	play: async ({ canvas }) => {
		const panel = await conflictOnHero(canvas);
		await press(panel, "저장");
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
		await press(panel, "저장");
		await panel.findByText(CONFLICT);
		await press(panel, "저장");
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
		await press(panel, "저장");
		await findDialog();
		const note = { type: "text", label: "메모" } as const;
		rig().editServer(() => ({ posts: heroOf({ empty: { fields: { note } }, image: IMAGE }) }));
		await answerDialog("삭제");
		await panel.findByText(CONFLICT);
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		await press(panel, "저장");
		const dialog = await findDialog();
		// ADM-SET-83.2
		await waitFor(() => expect(dialog.getByText(/하위 필드 1개와 저장된 값이 모두 지워지고/)).toBeVisible());
		// ADM-SET-83.1
		expect(rig().updates.length).toBe(1);
	},
};

export const AdmSet70: Story = {
	name: "ADM-SET-70 컬렉션 삭제 중 다른 관리자가 참조를 추가해 충돌하면 삭제를 중단하고 최신 참조 링크를 표시한다",
	render: collectionsAt({ collection: "tags" }, { collections: { posts: postsOf({ title: TITLE }), tags: TAGS } }),
	play: async ({ canvas }) => {
		await press(canvas, "삭제");
		await findDialog();
		const topic = { type: "relation", label: "주제", to: "tags" } as const;
		rig().editServer((map) => ({ ...map, posts: postsOf({ title: TITLE, topic }) }));
		await refreshSchema();
		await answerDialog("삭제");
		// ADM-SET-70.2
		expect(await canvas.findByText(CONFLICT)).toBeVisible();
		// ADM-SET-70.3
		expect([
			(await canvas.findByRole("link", { name: "글 › 주제" })).checkVisibility(),
			canvas.queryByRole("button", { name: "삭제" }),
		]).toEqual([true, null]);
		// ADM-SET-70.1
		expect(rig().updates).toStrictEqual([collectionsUpdate(({ tags: _tags, ...rest }) => rest)]);
	},
};

export const RegressionMoveKeepsDraftBase: Story = {
	name: "회귀: 필드를 고치는 중에 다른 필드를 옮겨 저장해도 초안의 저장 기준은 고치기 시작한 때로 남아 다른 수정을 덮지 않는다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ title: TITLE, kind: KIND }) } },
	),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "제목");
		await fill(panel, "이름", "내 제목");
		const theirs = { ...TITLE, label: "동료 제목" };
		rig().editServer(() => ({ posts: postsOf({ title: theirs, kind: KIND }) }));
		await refreshSchema();
		await chooseMenu(canvas, "갈래", "위로");
		await canvas.findByText(SAVED);
		await press(panel, "저장");
		await expect(await panel.findByText(CONFLICT)).toBeVisible();
		const { updates, saved, start } = rig();
		expect([updates.length, updates[1]?.expected, saved().collections.posts?.fields.title]).toEqual([
			2,
			{ collections: start.collections },
			theirs,
		]);
	},
};

const titleAndKind = collectionsAt(
	{ collection: "posts", view: "fields" },
	{ collections: { posts: postsOf({ title: TITLE, kind: KIND }) } },
);

/** `갈래`를 맨 위로 옮기고, 화면이 저장된 순서를 받을 때까지 기다린다. */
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
	name: "회귀: 필드를 고치는 중에 옮겨 저장한 다른 필드의 순서는 초안을 저장한 뒤에도 유지된다",
	render: titleAndKind,
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "제목");
		await fill(panel, "이름", "내 제목");
		await moveKindUp(canvas);
		await press(panel, "저장");
		await waitFor(() => expect(rig().saved().collections.posts?.fields.title?.label).toBe("내 제목"));
		const moved = ["kind", "title"];
		expect(fieldOrders()).toEqual([moved, moved, moved]);
		// 내가 옮긴 것은 다른 사람의 수정이 아니므로 한 번에 저장된다.
		expect(expectedOrders()).toEqual([["title", "kind"], moved]);
	},
};

export const RegressionMoveThenCreateField: Story = {
	name: "회귀: 새 필드를 적는 중에 옮겨 저장한 필드의 순서는 새 필드를 추가한 뒤에도 유지된다",
	render: titleAndKind,
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		const panel = await findPanel(canvas, "새 필드");
		await fill(panel, "키", "summary");
		await moveKindUp(canvas);
		await press(panel, "필드 추가");
		await waitFor(() => expect(rig().saved().collections.posts?.fields).toHaveProperty("summary"));
		const added = ["kind", "title", "summary"];
		expect(fieldOrders()).toEqual([["kind", "title"], added, added]);
	},
};

export const RegressionMoveThenServerEdit: Story = {
	name: "회귀: 옮겨 저장한 뒤 다른 사람이 값을 바꾸면 순서가 달라졌어도 초안 저장은 충돌하고 그 값이 남는다",
	render: titleAndKind,
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "제목");
		await fill(panel, "이름", "내 제목");
		await moveKindUp(canvas);
		const theirs = { ...KIND, label: "동료 갈래" };
		rig().editServer(() => ({ posts: postsOf({ kind: theirs, title: TITLE }) }));
		await press(panel, "저장");
		await expect(await panel.findByText(CONFLICT)).toBeVisible();
		expect(rig().saved().collections.posts?.fields).toEqual({ kind: theirs, title: TITLE });
		await press(panel, "저장");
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
	name: "회귀: 삭제 확인 창이 열린 동안 다른 곳에서 필드 순서를 바꿨으면 삭제가 충돌하고 다시 지워도 그 순서가 유지된다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ title: TITLE, kind: KIND, hero: HERO }) } },
	),
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "머리", "삭제");
		await findDialog();
		await reorderElsewhere({ kind: KIND, title: TITLE, hero: HERO });
		await answerDialog("삭제");
		await expect(await canvas.findByText(CONFLICT)).toBeVisible();
		expect(rig().saved().collections.posts?.fields).toHaveProperty("hero");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		await chooseMenu(canvas, "머리", "삭제");
		await answerDialog("삭제");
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
		const panel = await openField(canvas, "제목");
		const input = await fill(panel, "이름", "새 제목");
		const save = panel.getByRole("button", { name: "저장" });
		save.click();
		save.click();
		const revert = panel.getByRole("button", { name: "되돌리기" });
		// ADM-SET-71.2
		await waitFor(() => expect([save.matches(":disabled"), revert.matches(":disabled")]).toEqual([true, true]));
		gate.release();
		// ADM-SET-71.3
		expect(await panel.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		// ADM-SET-71.3
		expect(input).toHaveValue("새 제목");
		// ADM-SET-71.1
		expect(gate.getCalls()).toBe(1);
	},
};

export const AdmSet86: Story = {
	name: "ADM-SET-86 컬렉션 저장 응답이 늦게 도착하기 전에 세션이 바뀌면 캐시 갱신과 완료 토스트를 건너뛴다",
	render: heldSave(false),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "제목");
		await fill(panel, "이름", "새 제목");
		await press(panel, "저장");
		await until(() => gate.getCalls() === 1, "저장 요청");

		const { client, queryClient, saved, start, getCount } = rig();
		await signOut(client, queryClient);
		await client.session.create({ email: client.getSnapshot().admin.email, password: "다시" });
		bumpSessionEpoch(queryClient);
		await queryClient.fetchQuery({ ...sessionQueries.current(client), staleTime: 0 });
		const readsBefore = getCount();

		gate.release();
		await until(() => saved().collections.posts?.fields.title?.label === "새 제목", "서버의 저장");
		await new Promise((resolve) => setTimeout(resolve, 200));
		const state = queryClient.getQueryState(schemaQueries.get(client).queryKey);
		// ADM-SET-86.1
		expect([state?.data, queryRow(canvas, "제목") !== null]).toEqual([start, true]);
		// ADM-SET-86.2
		expect(state?.isInvalidated).toBe(false);
		// ADM-SET-86.3
		expect(getCount()).toBe(readsBefore);
		// ADM-SET-86.4
		expect(canvas.queryByText(SAVED)).toBeNull();
	},
};

export const RegressionLeaveWhileMoving: Story = {
	name: "회귀: 다른 필드를 옮기는 저장이 끝나지 않았어도 고치던 초안을 떠나려 하면 묻고, 초안 자신을 저장하는 중에만 묻지 않는다",
	render: heldSave(false),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "제목");
		const input = await fill(panel, "이름", "수정 중");
		await chooseMenu(canvas, "갈래", "위로");
		await until(() => gate.getCalls() === 1, "옮기기 요청");
		await userEvent.click(await findRow(canvas, "갈래"));
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		expect([input.isConnected, (input as HTMLInputElement).value]).toEqual([true, "수정 중"]);

		gate.release();
		await canvas.findByText(SAVED);
		gate = createPendingGate();
		await press(panel, "저장");
		await until(() => gate.getCalls() === 1, "초안 저장 요청");
		await openField(canvas, "갈래");
		expect(screen.queryByRole("alertdialog")).toBeNull();
		gate.release();
		await waitFor(() => expect(rig().saved().collections.posts?.fields.title?.label).toBe("수정 중"));
	},
};
