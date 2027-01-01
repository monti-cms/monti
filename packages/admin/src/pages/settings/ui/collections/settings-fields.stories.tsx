import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import { AUTHORS, HERO, KIND, postsOf, TITLE } from "../../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	branchNames,
	type Canvas,
	cancelSaveAndRevert,
	chooseMenu,
	chooseOption,
	fill,
	findDialog,
	findPanel,
	findRow,
	headerActions,
	impactOf,
	openField,
	openTab,
	press,
	queryRow,
	revertAll,
	rowLabels,
	saveAll,
	until,
} from "../../../../fixtures/story-actions.ts";
import { AdminClientError } from "../../../../shared/api/client.ts";
import { ko } from "../../../../shared/i18n/ko.ts";
import { collectionsAt, detailsIn, fieldsUpdate, rig } from "./collections-story-rig.tsx";

// 설정 > 컬렉션: 필드 더하기 · 고치기 · 옮기기 · 지우기, 저장하지 않은 초안 지키기.

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Fields",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const AUTHOR = { type: "relation", label: "작성자", to: "authors", many: false } as const;
const SOURCE = { type: "text", label: "출처" } as const;

const posts = collectionsAt(
	{ collection: "posts", view: "fields" },
	{ collections: { posts: postsOf({ title: TITLE, kind: KIND, hero: HERO }), authors: AUTHORS } },
);
const newField = collectionsAt({ collection: "posts", new: "field" }, { collections: { posts: postsOf({}) } });

/** 저장한 뒤 스키마를 다시 읽어 올 때까지 기다린다. */
const waitForReload = () =>
	until(() => rig().getCount() > 1 && rig().queryClient.isFetching() === 0, "schema.get 재조회");

export const AdmSet52: Story = {
	name: "ADM-SET-52 개발 서버에서 새 필드를 초안에 추가하고 상단 저장으로 저장하면 종류별 옵션과 설명이 반영되고 목록과 상세 패널에 나타난다",
	render: posts,
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		const panel = await findPanel(canvas, "새 필드");
		await chooseOption(panel, "종류", "선택");
		await fill(panel, "이름", "카테고리");
		await fill(panel, "키", "category");
		await fill(panel, "설명", "글 분류");
		await userEvent.click(panel.getByRole("switch", { name: "필수" }));
		await press(panel, "선택지 추가");
		await userEvent.type(panel.getByRole("textbox", { name: "선택지 이름" }), "공지{Enter}소식{Enter}");
		await userEvent.click(panel.getByRole("switch", { name: "여러 개" }));
		await press(panel, "필드 추가");
		await saveAll(canvas);
		const category = {
			type: "select" as const,
			label: "카테고리",
			description: "글 분류",
			required: true,
			many: true,
			options: ["공지", "소식"],
		};
		// ADM-SET-52.1
		await waitFor(() => expect(rig().updates).toStrictEqual([fieldsUpdate((fields) => ({ ...fields, category }))]));
		await findPanel(canvas, "카테고리");
		// ADM-SET-52.2
		expect([rowLabels(canvas).at(-1), detailsIn(canvas.getByRole("region", { name: "카테고리" })).키]).toEqual([
			"카테고리, 선택, 필수",
			"category",
		]);
	},
};

export const AdmSet53: Story = {
	name: "ADM-SET-53 개발 서버에서 기존 선택 필드를 수정해 상단 저장으로 저장하면 반영되고 고정 속성은 패널 상단에 읽기 전용으로 유지된다",
	render: posts,
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "갈래");
		// ADM-SET-53.1
		expect([
			detailsIn(canvas.getByRole("region", { name: "갈래" })),
			panel.queryByRole("textbox", { name: "키" }),
			panel.queryByRole("combobox", { name: "종류" }),
			panel.queryByRole("switch", { name: "여러 개" }),
			panel.queryByRole("button", { name: /저장|되돌리기/ }),
		]).toEqual([{ 키: "kind", 종류: "선택", "여러 개": "아니요" }, null, null, null, null]);
		await fill(panel, "이름", "구분");
		await fill(panel, "설명", "말머리");
		await userEvent.click(panel.getByRole("switch", { name: "필수" }));
		await press(panel, "후기 빼기");
		await press(panel, "선택지 추가");
		await fill(panel, "선택지 이름", "안내");
		await saveAll(canvas);
		const options = ["공지", "소식", "안내"];
		const kind = { ...KIND, label: "구분", description: "말머리", required: true, options };
		await waitFor(() =>
			// ADM-SET-53.2
			expect([rig().updates, screen.queryByRole("alertdialog")]).toEqual([
				[fieldsUpdate((fields) => ({ ...fields, kind }))],
				null,
			]),
		);
		// ADM-SET-53.3
		await waitFor(() => expect(rowLabels(canvas)[1]).toBe("구분, 선택, 필수"));
	},
};

export const AdmSet54: Story = {
	name: "ADM-SET-54 개발 서버에서 텍스트 필드의 최대 글자를 줄여 상단 저장으로 저장하면 확인 대화창 없이 바로 저장된다",
	render: posts,
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "제목");
		const max = await fill(panel, "최대 글자", "40");
		await saveAll(canvas);
		await waitFor(() =>
			// ADM-SET-54.1
			expect([rig().updates, screen.queryByRole("alertdialog")]).toEqual([
				[fieldsUpdate((fields) => ({ ...fields, title: { ...TITLE, max: 40 } }))],
				null,
			]),
		);
		await canvas.findByText("설정을 저장했어요");
		// ADM-SET-54.2
		expect(max).toHaveValue("40");
	},
};

export const AdmSet78: Story = {
	name: "ADM-SET-78 개발 서버에서 기존 관계 필드를 열면 대상 컬렉션과 여러 개 속성이 패널 상단에 읽기 전용으로 고정된다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ author: AUTHOR }), authors: AUTHORS } },
	),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "작성자");
		// ADM-SET-78.1
		expect(detailsIn(canvas.getByRole("region", { name: "작성자" }))).toMatchObject({
			대상: "작성자들",
			"여러 개": "아니요",
		});
		// ADM-SET-78.2
		expect([panel.queryByRole("combobox"), panel.queryByRole("switch", { name: "여러 개" })]).toEqual([null, null]);
	},
};

export const AdmSet55: Story = {
	name: "ADM-SET-55 개발 서버에서 조건부 필드를 행 앞 화살표로 펼쳐 분기 아래 하위 필드를 추가해 저장하면 조건부 종류는 선택할 수 없고 새 하위 필드가 저장된다",
	render: posts,
	play: async ({ canvas }) => {
		const toggle = await canvas.findByRole("button", { name: "머리 분기 2개 펼치기" });
		const folded = [queryRow(canvas, "주소"), queryRow(canvas, "파일")];
		await userEvent.click(toggle);
		// ADM-SET-55.1
		expect([folded, rowLabels(canvas).slice(-2)]).toEqual([
			[null, null],
			["주소, 텍스트", "파일, 미디어"],
		]);
		await press(canvas, "영상일 때 하위 필드 추가");
		const panel = await findPanel(canvas, "영상일 때 필드");
		const types = await chooseOption(panel, "종류", "텍스트");
		// ADM-SET-55.2
		expect(types).toEqual(["텍스트", "숫자", "토글", "날짜", "선택", "미디어", "관계"]);
		await fill(panel, "이름", "자막");
		await fill(panel, "키", "caption");
		await press(panel, "하위 필드 추가");
		await saveAll(canvas);
		const fields = { ...HERO.options.영상.fields, caption: { type: "text" as const, label: "자막" } };
		const hero = { ...HERO, options: { ...HERO.options, 영상: { fields } } };
		// ADM-SET-55.3
		await waitFor(() => expect(rig().updates).toStrictEqual([fieldsUpdate((all) => ({ ...all, hero }))]));
		await waitFor(() =>
			// ADM-SET-55.4
			expect(rowLabels(canvas).slice(-3)).toEqual(["주소, 텍스트", "자막, 텍스트", "파일, 미디어"]),
		);
	},
};

export const AdmSet56: Story = {
	name: "ADM-SET-56 개발 서버에서 조건부 필드 패널에서 분기 순서를 바꾸고 새 분기를 추가해 상단 저장으로 저장하면 재조회 뒤에도 순서와 하위 필드가 유지된다",
	render: posts,
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "머리");
		panel.getByRole("button", { name: "그림 순서 바꾸기" }).focus();
		await userEvent.keyboard("{ArrowUp}");
		await press(panel, "분기 추가");
		await fill(panel, "분기 이름", "인용");
		await saveAll(canvas);
		const { 영상, 그림 } = HERO.options;
		const hero = { ...HERO, options: { 그림, 영상, 인용: { fields: {} } } };
		await waitFor(() => {
			const sent = rig().updates[0]?.collections?.posts?.fields.hero;
			// ADM-SET-56.1
			expect([rig().updates, sent?.type === "conditional" && Object.keys(sent.options)]).toEqual([
				[fieldsUpdate((fields) => ({ ...fields, hero }))],
				["그림", "영상", "인용"],
			]);
		});
		await waitForReload();
		// ADM-SET-56.2
		expect(branchNames(canvas)).toEqual(["그림일 때", "영상일 때", "인용일 때"]);
	},
};

/** `머리`를 펼쳐 둔 채 패널에서 `영상` 분기를 빼고 저장을 누른다. */
async function removeVideoBranch(canvas: Canvas) {
	await press(canvas, "머리 분기 2개 펼치기");
	const panel = await openField(canvas, "머리");
	await press(panel, "영상 빼기");
	await saveAll(canvas);
	return findDialog();
}

export const AdmSet57: Story = {
	name: "ADM-SET-57 조건부 필드 패널에서 분기를 빼고 상단 저장할 때 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 분기가 유지된다",
	render: posts,
	play: async ({ canvas }) => {
		const dialog = await removeVideoBranch(canvas);
		await waitFor(() => {
			const row = dialog.getByRole("listitem");
			const { branch } = ko.settings.confirm.impacts;
			// ADM-SET-57.1
			expect([
				impactOf(row),
				row.checkVisibility(),
				row.querySelector('[data-slot="impact-item-note"]')?.textContent,
			]).toEqual([["글 머리 영상", branch.action], true, branch.note(1)]);
		});
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		await revertAll(canvas);
		// ADM-SET-57.2
		expect(rig().updates).toEqual([]);
		// ADM-SET-57.3
		await waitFor(() => expect([branchNames(canvas)[0], rowLabels(canvas)[3]]).toEqual(["영상일 때", "주소, 텍스트"]));
	},
};

export const AdmSet58: Story = {
	name: "ADM-SET-58 조건부 필드 패널에서 분기를 빼고 상단 저장 확인 대화창에서 승인하면 해당 분기와 하위 필드가 삭제된다",
	render: posts,
	play: async ({ canvas }) => {
		await removeVideoBranch(canvas);
		await answerDialog("저장");
		const hero = { ...HERO, options: { 그림: HERO.options.그림 } };
		// ADM-SET-58.1
		await waitFor(() => expect(rig().updates).toStrictEqual([fieldsUpdate((fields) => ({ ...fields, hero }))]));
		// ADM-SET-58.2
		await waitFor(() => expect([branchNames(canvas), queryRow(canvas, "주소")]).toEqual([["그림일 때"], null]));
	},
};

export const AdmSet59: Story = {
	name: "ADM-SET-59 개발 서버에서 최상위 필드 순서를 옮겨 상단 저장으로 저장하면 스키마 재조회 뒤에도 새 순서가 유지된다",
	render: posts,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "갈래", "위로");
		await saveAll(canvas);
		await waitFor(() =>
			// ADM-SET-59.1
			expect([
				rig().updates,
				rig().updates.map(({ collections }) => Object.keys(collections?.posts?.fields ?? {})),
			]).toEqual([[fieldsUpdate((fields) => fields)], [["kind", "title", "hero"]]]),
		);
		await waitForReload();
		// ADM-SET-59.2
		expect(rowLabels(canvas)).toEqual(["갈래, 선택", "제목, 텍스트, 필수", "머리, 조건부"]);
	},
};

const HERO_WITH_SOURCE = {
	...HERO,
	options: { ...HERO.options, 영상: { fields: { ...HERO.options.영상.fields, source: SOURCE } } },
};

export const AdmSet79: Story = {
	name: "ADM-SET-79 개발 서버에서 조건부 하위 필드 순서를 옮겨 상단 저장으로 저장하면 스키마 재조회 뒤에도 새 순서가 유지된다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ hero: HERO_WITH_SOURCE }) } },
	),
	play: async ({ canvas }) => {
		await press(canvas, "머리 분기 2개 펼치기");
		await chooseMenu(canvas, "출처", "위로");
		await saveAll(canvas);
		await waitFor(() => {
			const sent = rig().updates[0]?.collections?.posts?.fields.hero;
			// ADM-SET-79.1
			expect([rig().updates, sent?.type === "conditional" && Object.keys(sent.options.영상?.fields ?? {})]).toEqual([
				[fieldsUpdate((fields) => fields)],
				["source", "url"],
			]);
		});
		await waitForReload();
		// ADM-SET-79.2
		expect(rowLabels(canvas)).toEqual(["머리, 조건부", "출처, 텍스트", "주소, 텍스트", "파일, 미디어"]);
	},
};

export const AdmSet60: Story = {
	name: "ADM-SET-60 개발 서버에서 필드를 삭제한 뒤 상단 저장 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 필드가 유지된다",
	render: posts,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "갈래", "삭제");
		await cancelSaveAndRevert(canvas);
		// ADM-SET-60.1
		expect(rig().updates).toEqual([]);
		// ADM-SET-60.2
		await waitFor(() => expect(rowLabels(canvas)[1]).toBe("갈래, 선택"));
	},
};

export const AdmSet61: Story = {
	name: "ADM-SET-61 개발 서버에서 필드를 삭제해 상단 저장 확인 대화창에서 승인하면 해당 필드가 제거되고 패널이 닫힌 채 필드 보기를 유지한다",
	render: posts,
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "갈래");
		await chooseMenu(panel, "갈래", "삭제");
		await saveAll(canvas);
		await answerDialog("저장");
		// ADM-SET-61.1
		await waitFor(() => expect(rig().updates).toStrictEqual([fieldsUpdate(({ kind: _kind, ...rest }) => rest)]));
		await waitFor(() =>
			// ADM-SET-61.2
			expect([
				rowLabels(canvas),
				canvas.queryByRole("region"),
				canvas.getByRole("radio", { name: "필드" }).getAttribute("aria-checked"),
			]).toEqual([["제목, 텍스트, 필수", "머리, 조건부"], null, "true"]),
		);
	},
};

export const AdmSet64: Story = {
	name: "ADM-SET-64 새 필드 키에 예약어를 입력하면 저장을 거절하고 키 오류를 안내한다",
	render: newField,
	play: async ({ canvas }) => {
		const panel = await findPanel(canvas, "새 필드");
		const key = await fill(panel, "키", "body");
		await press(panel, "필드 추가");
		// ADM-SET-64.2
		await waitFor(() => expect(key).toHaveAccessibleDescription("쓸 수 없는 키예요"));
		// ADM-SET-64.1
		expect(rig().updates).toEqual([]);
	},
};

export const AdmSet81: Story = {
	name: "ADM-SET-81 선택지 없이 새 선택 필드를 추가하려 하면 저장을 거절하고 선택지 오류를 안내한다",
	render: newField,
	play: async ({ canvas }) => {
		const panel = await findPanel(canvas, "새 필드");
		await chooseOption(panel, "종류", "선택");
		await fill(panel, "키", "category");
		await press(panel, "필드 추가");
		// ADM-SET-81.2
		expect(
			await within(panel.getByRole("region", { name: "선택지" })).findByText("선택지를 하나 이상 추가해 주세요"),
		).toBeVisible();
		// ADM-SET-81.1
		expect(rig().updates).toEqual([]);
	},
};

export const AdmSet89: Story = {
	name: "ADM-SET-89 선택지가 하나뿐인 기존 선택 필드에서는 마지막 선택지를 뺄 수 없다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{ collections: { posts: postsOf({ kind: { ...KIND, options: ["공지"] } }) } },
	),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "갈래");
		// ADM-SET-89.1
		expect(panel.getByRole("button", { name: "공지 빼기" })).toBeDisabled();
	},
};

/** `새 필드`에 이름만 적은 채 `갈래`를 눌러 이탈 확인 창을 띄운다. */
async function leaveNewField(canvas: Canvas) {
	await userEvent.click(queryRow(canvas, "갈래") as HTMLElement);
	return findDialog();
}

export const AdmSet65: Story = {
	name: "ADM-SET-65 초안에 아직 넣지 않은 새 컬렉션이나 새 필드 입력이 있을 때 상단 저장을 누르면 두 쓰기를 모두 막고 안내하며 다른 필드로 옮기려 할 때 취소하면 입력이 유지된다",
	render: posts,
	play: async ({ canvas }) => {
		await openTab(canvas, "사이트");
		await fill(canvas, "사이트 이름", "Monti 저널");
		await openTab(canvas, "컬렉션");
		await fill(await openField(canvas, "제목"), "이름", "글 제목");

		await press(canvas, "새 컬렉션");
		await fill(canvas, "이름", "임시 컬렉션");
		await saveAll(canvas);
		// ADM-SET-65.1
		expect(await canvas.findByText("새 컬렉션을 먼저 만들거나 취소해 주세요.")).toBeVisible();
		await press(canvas, "취소");
		await answerDialog("나가기");

		await userEvent.click(await canvas.findByRole("radio", { name: "필드" }));
		await press(canvas, "필드 추가");
		await fill(await findPanel(canvas, "새 필드"), "이름", "임시 필드");
		await saveAll(canvas);
		// ADM-SET-65.1
		expect(await canvas.findByText("새 필드를 먼저 추가하거나 취소해 주세요.")).toBeVisible();
		const dialog = await leaveNewField(canvas);
		// ADM-SET-65.1
		await waitFor(() => expect(dialog.getByRole("button", { name: "나가기" })).toBeVisible());
		// ADM-SET-65.1
		expect([rig().updates, rig().renames]).toEqual([[], []]);
		await answerDialog("취소");
		const panel = await findPanel(canvas, "새 필드");
		// ADM-SET-65.2
		expect(panel.getByRole("textbox", { name: "이름" })).toHaveValue("임시 필드");
	},
};

export const AdmSet66: Story = {
	name: "ADM-SET-66 초안에 아직 넣지 않은 새 필드 입력이 있을 때 이탈 확인 창에서 나가기를 누르면 생성 입력만 버려지고 선택한 필드가 열린다",
	render: posts,
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		await fill(await findPanel(canvas, "새 필드"), "이름", "임시 필드");
		await leaveNewField(canvas);
		await answerDialog("나가기");
		const panel = await findPanel(canvas, "갈래");
		// ADM-SET-66.1
		expect(panel.getByRole("textbox", { name: "이름" })).toHaveValue("갈래");
		// ADM-SET-66.2
		expect(rig().updates).toEqual([]);
		// ADM-SET-66.3
		expect(rowLabels(canvas)).toEqual(["제목, 텍스트, 필수", "갈래, 선택", "머리, 조건부"]);
	},
};

export const AdmSet116: Story = {
	name: "ADM-SET-116 저장된 필드를 초안에서 삭제한 뒤 삭제를 저장하기 전에 같은 키로 새 필드를 다시 만들려 하면 거절한다",
	render: collectionsAt({ collection: "posts", view: "fields" }, { collections: { posts: postsOf({ title: TITLE }) } }),
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "제목", "삭제");
		await press(canvas, "필드 추가");
		const panel = await findPanel(canvas, "새 필드");
		await chooseOption(panel, "종류", "숫자");
		const key = await fill(panel, "키", "title");
		await press(panel, "필드 추가");
		// ADM-SET-116.2
		await waitFor(() => expect(key).toHaveAccessibleDescription("삭제를 먼저 저장해야 다시 쓸 수 있어요"));
		// ADM-SET-116.1
		expect([rig().updates, rowLabels(canvas), panel.getByRole("button", { name: "필드 추가" }).isConnected]).toEqual([
			[],
			[],
			true,
		]);
	},
};

export const AdmSet85: Story = {
	name: "ADM-SET-85 필드를 고치는 중 백그라운드 스키마 재조회가 실패해도 입력 중인 초안이 유지된다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{
			collections: { posts: postsOf({ title: TITLE }) },
			beforeGet: (count) => {
				if (count > 1) throw new AdminClientError("INTERNAL_ERROR", "스키마를 읽지 못했다");
			},
		},
	),
	play: async ({ canvas }) => {
		const input = await fill(await openField(canvas, "제목"), "이름", "작성 중인 제목");
		await rig().queryClient.refetchQueries({ queryKey: ["schema"] });
		await waitForReload();
		// ADM-SET-85.1
		expect([
			canvas.queryByText("설정을 불러오지 못했어요"),
			canvas.getAllByRole("region", { name: "작성 중인 제목" }).length,
		]).toEqual([null, 1]);
		// ADM-SET-85.2
		expect(input).toHaveValue("작성 중인 제목");
	},
};

export const RegressionRemoveParentOfNew: Story = {
	name: "회귀: 새 하위 필드를 적는 중에 그 조건부 필드를 지우려 하면 먼저 묻고, 취소하면 필드와 적던 것이 모두 남는다",
	render: posts,
	play: async ({ canvas }) => {
		await press(canvas, "머리 분기 2개 펼치기");
		await press(canvas, "영상일 때 하위 필드 추가");
		await fill(await findPanel(canvas, "영상일 때 필드"), "이름", "자막");
		await chooseMenu(canvas, "머리", "삭제");
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		const name = (await findPanel(canvas, "영상일 때 필드")).getByRole("textbox", { name: "이름" });
		expect(name).toHaveValue("자막");
		expect(rowLabels(canvas)).toContain("머리, 조건부");

		await chooseMenu(canvas, "머리", "삭제");
		await answerDialog("나가기");
		await waitFor(() =>
			expect([rowLabels(canvas), canvas.queryByRole("region")]).toEqual([["제목, 텍스트, 필수", "갈래, 선택"], null]),
		);
	},
};

export const RegressionAddingCloses: Story = {
	name: "회귀: 새 분기 이름 칸은 이어서 더하거나 저장이 막힌 동안 열려 있고, 되돌리거나 저장하면 닫힌다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{
			collections: { posts: postsOf({ hero: HERO }) },
			beforeUpdate: () => {
				if (rig().updates.length === 1) throw new AdminClientError("INTERNAL_ERROR", "저장하지 못했다");
			},
		},
	),
	play: async ({ canvas }) => {
		const panel = await openField(canvas, "머리");
		const input = () => panel.queryByRole("textbox", { name: "분기 이름" });
		const branches = () => panel.getAllByRole("button", { name: /빼기$/ }).map((button) => button.ariaLabel);

		await press(panel, "분기 추가");
		expect(input()).toHaveFocus();
		await userEvent.keyboard("인용{Enter}");
		expect([input(), input()?.matches(":focus")]).toEqual([expect.objectContaining({ value: "" }), true]);
		await userEvent.keyboard("소리");
		await press(panel, "분기 추가");
		expect(input()).toHaveValue("");
		expect(branches()).toEqual(["영상 빼기", "그림 빼기", "인용 빼기", "소리 빼기"]);

		await revertAll(canvas);
		expect([input(), branches()]).toEqual([null, ["영상 빼기", "그림 빼기"]]);

		// 이름이 겹쳐 막힌 저장과 서버가 거절한 저장은 칸을 닫지 않는다.
		await press(panel, "분기 추가");
		await fill(panel, "분기 이름", "영상");
		await saveAll(canvas);
		expect(input()).toBeInvalid();
		await fill(panel, "분기 이름", "인용{Enter}");
		await saveAll(canvas);
		await canvas.findByText("서버에 닿지 못했어요. 다시 시도해 주세요.");
		expect(input()).toHaveValue("");

		await saveAll(canvas);
		await waitFor(() => expect(input()).toBeNull());
		expect(branches()).toEqual(["영상 빼기", "그림 빼기", "인용 빼기"]);
		expect(panel.getByRole("button", { name: "분기 추가" })).toBeEnabled();
	},
};

/** 손잡이를 눌러 `to` 줄의 아래쪽 절반까지 끌고 놓는다. */
async function dragBelow(grip: HTMLElement, to: HTMLElement) {
	const start = grip.getBoundingClientRect();
	const end = to.getBoundingClientRect();
	const x = start.x + start.width / 2;
	const y = end.bottom - 4;
	// 누르고 있는 상태가 두 번의 호출 사이에 이어져야 한다.
	const user = userEvent.setup();
	await user.pointer([
		{ target: grip, keys: "[MouseLeft>]", coords: { x, y: start.y + start.height / 2 } },
		{ target: grip, coords: { x, y: start.bottom + 10 } },
		{ target: grip, coords: { x, y } },
	]);
	await until(() => document.querySelector('[data-slot="drop-mark"]') !== null, "놓일 자리 표시");
	await user.pointer({ target: grip, keys: "[/MouseLeft]", coords: { x, y } });
}

export const RegressionDragRow: Story = {
	name: "회귀: 필드의 손잡이를 끌어 다른 필드 아래에 놓으면 저장하지 않은 채 그 자리로 옮기고 패널은 열리지 않는다",
	render: posts,
	play: async ({ canvas }) => {
		const title = await findRow(canvas, "제목");
		await userEvent.hover(title);
		await dragBelow(await canvas.findByRole("button", { name: "제목 순서 바꾸기" }), await findRow(canvas, "갈래"));
		await waitFor(() => expect(rowLabels(canvas)).toEqual(["갈래, 선택", "제목, 텍스트, 필수", "머리, 조건부"]));
		expect([rig().updates.length, canvas.queryByRole("region")]).toEqual([0, null]);
	},
};

export const RegressionMoveAtEdge: Story = {
	name: "회귀: 첫 필드에서 위로, 마지막 필드에서 아래로 화살표를 눌러 순서가 그대로면 저장할 것이 없다",
	render: posts,
	play: async ({ canvas }) => {
		(await canvas.findByRole("button", { name: "제목 순서 바꾸기" })).focus();
		await userEvent.keyboard("{ArrowUp}");
		canvas.getByRole("button", { name: "머리 순서 바꾸기" }).focus();
		await userEvent.keyboard("{ArrowDown}");
		const save = headerActions(canvas).getByRole("button", { name: "저장" });
		expect(save).toBeDisabled();
		canvas.getByRole("button", { name: "갈래 순서 바꾸기" }).focus();
		await userEvent.keyboard("{ArrowUp}");
		await waitFor(() => expect(save).toBeEnabled());
	},
};
