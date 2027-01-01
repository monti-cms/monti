import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Collection } from "../../../../data/types.ts";
import { HERO, KIND, postsOf, recordCalls, TITLE } from "../../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	type Canvas,
	chooseOption,
	fill,
	findPanel,
	findRow,
	openField,
	press,
	saveAll,
	until,
} from "../../../../fixtures/story-actions.ts";
import { collectionsAt, fieldsUpdate, rig } from "./collections-story-rig.tsx";

// 설정 > 컬렉션: 필드들을 글 편집 화면처럼 채워 보는 폼 미리보기.

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Preview",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** 그 크기의 창에서 여는 스토리. */
const windowOf = (width: number, height: number) => ({
	globals: { viewport: { value: "sized" } },
	parameters: {
		viewport: {
			options: { sized: { name: `${width}×${height}`, styles: { width: `${width}px`, height: `${height}px` } } },
		},
	},
});

const FIELDS: Collection["fields"] = {
	title: TITLE,
	views: { type: "number", label: "조회수" },
	pinned: { type: "boolean", label: "상단 고정" },
	publishedOn: { type: "date", label: "발행일" },
	kind: KIND,
	hero: HERO,
};
const fieldsAt = (dev = true) =>
	collectionsAt({ collection: "posts", view: "fields" }, { dev, collections: { posts: postsOf(FIELDS) } });

const previewButton = (canvas: Canvas) => canvas.findByRole("button", { name: "미리보기" });
const queryPreview = (canvas: Canvas) => canvas.queryByRole("region", { name: "폼 미리보기" });
async function openPreview(canvas: Canvas) {
	await press(canvas, "미리보기");
	return findPanel(canvas, "폼 미리보기");
}

/** 미리보기가 필드 목록 아래가 아니라 오른쪽 옆에 보이는지. */
const isBesideList = (canvas: Canvas) => {
	const preview = queryPreview(canvas)?.getBoundingClientRect();
	const list = document.querySelector('[data-slot="field-list"]')?.getBoundingClientRect();
	return Boolean(preview && list && preview.left >= list.right && preview.top < list.bottom);
};

/** 미리보기에 선 칸들의 이름을 위에서부터 읽는다. */
const labelsIn = (canvas: Canvas) =>
	[...(queryPreview(canvas)?.querySelectorAll("[data-field-key]") ?? [])].map(
		(field) => field.querySelector("[data-slot=field-label], [data-slot=choice-label]")?.textContent,
	);

export const AdmSet120: Story = {
	name: "ADM-SET-120 컬렉션 필드 보기에서 미리보기를 열면 저장 전 초안의 필드와 제약 표시를 실제 입력으로 체험할 수 있고 초안과 서버에는 영향을 주지 않는다",
	render: fieldsAt(),
	play: async ({ canvas }) => {
		const editing = await openField(canvas, "제목");
		await fill(editing, "이름", "글 제목");
		await fill(await findPanel(canvas, "글 제목"), "설명", "목록에 보여요");

		const preview = await openPreview(canvas);
		await userEvent.type(preview.getByRole("textbox", { name: "글 제목" }), "안녕");
		const title = within(queryPreview(canvas)?.querySelector('[data-field-key="title"]') as HTMLElement);
		// ADM-SET-120.1
		expect(labelsIn(canvas)).toEqual(["글 제목", "조회수", "상단 고정", "발행일", "갈래", "머리"]);
		// ADM-SET-120.1
		for (const shown of ["목록에 보여요", "필수", "2 / 80"]) expect(title.getByText(shown)).toBeVisible();

		await userEvent.click(preview.getByRole("switch", { name: "상단 고정" }));
		await chooseOption(preview, "머리", "영상");
		const url = await fill(preview, "주소", "https://monti.dev");
		// ADM-SET-120.2
		expect([url, preview.getByRole("switch", { name: "상단 고정" })].map((input) => input.checkVisibility())).toEqual([
			true,
			true,
		]);
		// ADM-SET-120.2
		expect(url).toHaveValue("https://monti.dev");

		// ADM-SET-120.3
		expect(rig().updates).toEqual([]);
		await saveAll(canvas);
		// ADM-SET-120.3
		await waitFor(() =>
			expect(rig().updates).toEqual([
				fieldsUpdate((fields) => ({
					...fields,
					title: { ...TITLE, label: "글 제목", description: "목록에 보여요" },
				})),
			]),
		);
	},
};

export const AdmSet121: Story = {
	name: "ADM-SET-121 미리보기 패널을 Escape로 닫으면 초점이 미리보기 버튼으로 돌아오고 다시 열면 임시 입력값이 초기화된다",
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await fill(await openPreview(canvas), "제목", "임시 값");
		await userEvent.keyboard("{Escape}");
		const button = await previewButton(canvas);
		// ADM-SET-121.1
		await waitFor(() =>
			expect([button.getAttribute("aria-pressed"), document.activeElement, queryPreview(canvas)]).toEqual([
				"false",
				button,
				null,
			]),
		);
		const reopened = await openPreview(canvas);
		// ADM-SET-121.2
		expect(reopened.getByRole("textbox", { name: "제목" })).toHaveValue("");
	},
};

export const AdmSet122: Story = {
	name: "ADM-SET-122 미완성 초안·미저장 다중 관계·미디어 필드가 있는 미리보기에서 컨트롤을 조작해도 피커·생성·서버 조회가 일어나지 않는다",
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{
			collections: {
				posts: postsOf({
					kind: { ...KIND, options: [] },
					hero: { ...HERO, options: {} },
					cover: { type: "media", label: "표지" },
				}),
			},
		},
	),
	play: async ({ canvas }) => {
		await press(canvas, "새 컬렉션");
		await fill(canvas, "이름", "메모");
		await fill(canvas, "키", "notes");
		await press(canvas, "만들기");
		const rail = within(await canvas.findByRole("navigation", { name: "컬렉션" }));
		await userEvent.click(rail.getByRole("button", { name: /^글/ }));
		await userEvent.click(canvas.getByRole("radio", { name: "필드" }));
		await press(canvas, "필드 추가");
		const creating = await findPanel(canvas, "새 필드");
		await chooseOption(creating, "종류", "관계");
		await fill(creating, "이름", "관련 메모");
		await fill(creating, "키", "related");
		await chooseOption(creating, "대상", "메모");
		await userEvent.click(creating.getByRole("switch", { name: "여러 개" }));
		await press(creating, "필드 추가");
		await findPanel(canvas, "관련 메모");

		const calls: string[] = [];
		recordCalls(rig().client, calls);
		const preview = await openPreview(canvas);
		// ADM-SET-122.1
		expect(labelsIn(canvas)).toEqual(["갈래", "머리", "표지", "관련 메모"]);
		await userEvent.type(preview.getByRole("combobox", { name: "관련 메모" }), "새 항목");
		await screen.findByText("맞는 항목이 없어요");
		const slot = queryPreview(canvas)?.querySelector('[data-slot="file-slot"]');
		// ADM-SET-122.2
		expect([screen.queryAllByRole("option"), slot?.getAttribute("aria-disabled"), slot?.closest("button")]).toEqual([
			[],
			"true",
			null,
		]);
		// ADM-SET-122.2
		expect(preview.queryByRole("button", { name: /미디어 선택/ })).toBeNull();
		await userEvent.keyboard("{Escape}");

		await userEvent.click(rail.getByRole("button", { name: /^메모/ }));
		const empty = await findPanel(canvas, "폼 미리보기");
		// ADM-SET-122.4
		expect(await empty.findByText("필드가 없어요")).toBeVisible();
		// ADM-SET-122.3
		expect(
			calls.filter((call) => ["entries.list", "entries.create", "media.list", "schema.update"].includes(call)),
		).toEqual([]);
	},
};

export const AdmSet125: Story = {
	name: "ADM-SET-125 운영 서버의 좁은 화면에서도 폼 미리보기가 목록 옆에 나란히 열리고 닫으면 미리보기 버튼으로 초점이 돌아온다",
	...windowOf(900, 800),
	render: fieldsAt(false),
	play: async ({ canvas }) => {
		const button = await previewButton(canvas);
		const preview = await openPreview(canvas);
		// ADM-SET-125.1
		expect([button.checkVisibility(), isBesideList(canvas)]).toEqual([true, true]);
		await press(preview, "닫기");
		// ADM-SET-125.2
		await waitFor(() =>
			expect([queryPreview(canvas), button.getAttribute("aria-pressed"), document.activeElement]).toEqual([
				null,
				"false",
				button,
			]),
		);
	},
};

export const AdmSet127: Story = {
	name: "ADM-SET-127 미제출 새 필드 입력이 남아 있을 때 미리보기를 켜고 꺼도 새 필드 패널과 입력값이 그대로 유지된다",
	...windowOf(1440, 900),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		const name = await fill(await findPanel(canvas, "새 필드"), "이름", "부제");
		const kept = () => [name.isConnected, (name as HTMLInputElement).value, screen.queryByRole("alertdialog")];
		await openPreview(canvas);
		// ADM-SET-127.1
		expect([isBesideList(canvas), ...kept()]).toEqual([true, true, "부제", null]);
		await press(canvas, "미리보기");
		await until(() => queryPreview(canvas) === null, "미리보기 닫힘");
		// ADM-SET-127.2
		expect(kept()).toEqual([true, "부제", null]);
	},
};

export const AdmSet129: Story = {
	name: "ADM-SET-129 넓은 화면에서 미리보기를 켠 채 필드를 선택해 수정하면 오른쪽 편집 패널과 미리보기가 나란히 열려 변경이 실시간 반영된다",
	...windowOf(1440, 900),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		const preview = await openPreview(canvas);
		const button = await previewButton(canvas);
		const editing = await openField(canvas, "제목");
		const panel = canvas.getByRole("region", { name: "제목" }).getBoundingClientRect();
		// ADM-SET-129.1
		expect([isBesideList(canvas), button.getAttribute("aria-pressed")]).toEqual([true, "true"]);
		// ADM-SET-129.1
		expect(panel.left).toBeGreaterThanOrEqual(queryPreview(canvas)?.getBoundingClientRect().right ?? Infinity);
		await fill(editing, "이름", "새 제목");
		// ADM-SET-129.2
		expect(preview.getByRole("textbox", { name: "새 제목" })).toBeVisible();
	},
};

export const EscapeClosesPreviewOnly: Story = {
	name: "회귀: 편집 패널과 함께 연 미리보기 안의 Escape는 미리보기만 닫고, 편집 패널을 닫으면 그 필드의 줄로 초점이 간다",
	...windowOf(1440, 900),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await openField(canvas, "제목");
		const preview = await openPreview(canvas);
		preview.getByRole("spinbutton", { name: "조회수" }).focus();
		await userEvent.keyboard("{Escape}");
		const button = await previewButton(canvas);
		await waitFor(() => expect([queryPreview(canvas), document.activeElement]).toEqual([null, button]));
		const editing = await findPanel(canvas, "제목");
		await openPreview(canvas);
		await press(editing, "닫기");
		await waitFor(async () => expect(document.activeElement).toBe(await findRow(canvas, "제목")));
		expect(queryPreview(canvas)).toBeVisible();
	},
};

export const TightYieldsToEditing: Story = {
	name: "회귀: 좁아서 함께 설 자리가 없으면 편집하는 동안 미리보기를 숨겼다가 편집 패널을 닫으면 적던 값 그대로 다시 보인다",
	...windowOf(1152, 720),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await fill(await openPreview(canvas), "제목", "임시 값");
		const editing = await openField(canvas, "갈래");
		await waitFor(() => expect(queryPreview(canvas)).toBeNull());
		await press(editing, "닫기");
		const shown = await findPanel(canvas, "폼 미리보기");
		expect(shown.getByRole("textbox", { name: "제목" })).toHaveValue("임시 값");
		expect(isBesideList(canvas)).toBe(true);
	},
};

export const TightToggleShowsPreview: Story = {
	name: "회귀: 좁은 화면에서 새 필드를 적다가 미리보기를 켜면 먼저 묻고, 나가면 패널 대신 미리보기가 보인다",
	...windowOf(1152, 720),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		const name = await fill(await findPanel(canvas, "새 필드"), "이름", "부제");
		await press(canvas, "미리보기");
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		expect([name.isConnected, (name as HTMLInputElement).value]).toEqual([true, "부제"]);
		await press(canvas, "미리보기");
		await answerDialog("나가기");
		await findPanel(canvas, "폼 미리보기");
		expect([isBesideList(canvas), canvas.queryByRole("region", { name: "새 필드" })]).toEqual([true, null]);
	},
};

export const ViewSwitchDoesNotShift: Story = {
	name: "회귀: 미리보기 버튼은 필드 보기에만 있고, 긴 컬렉션 이름에서도 보기를 바꿔도 기본·필드 단추의 자리가 움직이지 않는다",
	...windowOf(1152, 720),
	render: collectionsAt(
		{ collection: "posts" },
		{
			dev: true,
			collections: {
				posts: { ...postsOf(FIELDS), label: "자주 묻는 질문과 운영 안내를 모아 둔 아주 긴 컬렉션 이름" },
			},
		},
	),
	play: async ({ canvas }) => {
		const fieldsTab = await canvas.findByRole("radio", { name: "필드" });
		const before = fieldsTab.getBoundingClientRect();
		expect(canvas.queryByRole("button", { name: "미리보기" })).toBeNull();
		await userEvent.dblClick(fieldsTab);
		await previewButton(canvas);
		const after = fieldsTab.getBoundingClientRect();
		expect([after.left, after.top, queryPreview(canvas)]).toEqual([before.left, before.top, null]);
	},
};

export const LongTitleDoubleClickStable: Story = {
	name: "회귀: 좁은 화면에서 컬렉션 이름이 길어도 필드를 더블클릭할 때 머리 줄이 접히지 않아 클릭한 필드가 그대로 열린다",
	...windowOf(1152, 720),
	render: collectionsAt(
		{ collection: "posts", view: "fields" },
		{
			dev: true,
			collections: {
				posts: { ...postsOf(FIELDS), label: "자주 묻는 질문과 운영 안내를 모아 둔 아주 긴 컬렉션 이름" },
			},
		},
	),
	play: async ({ canvas, canvasElement }) => {
		const summary = await findRow(canvas, "조회수");
		const topBefore = summary.getBoundingClientRect().top;
		await userEvent.dblClick(summary);
		await findPanel(canvas, "조회수");
		expect(summary.getBoundingClientRect().top).toBe(topBefore);
		expect(canvasElement.querySelector('[data-slot="page-section-actions"]')?.getBoundingClientRect().height).toBe(32);
	},
};
