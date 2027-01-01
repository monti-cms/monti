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
		const empty = await openPreview(canvas);
		// ADM-SET-122.4
		expect(await empty.findByText("필드가 없어요")).toBeVisible();
		// ADM-SET-122.3
		expect(
			calls.filter((call) => ["entries.list", "entries.create", "media.list", "schema.update"].includes(call)),
		).toEqual([]);
	},
};

export const AdmSet125: Story = {
	name: "ADM-SET-125 운영 서버의 좁은 화면에서도 폼 미리보기를 열 수 있고 열린 동안 본문이 비활성화되며 닫으면 미리보기 버튼으로 초점이 돌아온다",
	...windowOf(900, 800),
	render: fieldsAt(false),
	play: async ({ canvas }) => {
		const button = await previewButton(canvas);
		const main = canvas.getByRole("main");
		const preview = await openPreview(canvas);
		// ADM-SET-125.1
		await waitFor(() =>
			expect([preview.getByRole("textbox", { name: "제목" }).checkVisibility(), main.inert]).toEqual([true, true]),
		);
		await press(preview, "닫기");
		// ADM-SET-125.2
		await waitFor(() =>
			expect([queryPreview(canvas), main.inert, document.activeElement]).toEqual([null, false, button]),
		);
	},
};

export const AdmSet127: Story = {
	name: "ADM-SET-127 미제출 새 필드 입력이 남아 있을 때 미리보기를 눌러 이탈 확인을 취소하면 입력이 유지된다",
	...windowOf(1440, 900),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		await fill(await findPanel(canvas, "새 필드"), "이름", "부제");
		await press(canvas, "미리보기");
		await answerDialog("취소");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		const creating = await findPanel(canvas, "새 필드");
		// ADM-SET-127.1
		expect(creating.getByRole("textbox", { name: "이름" })).toHaveValue("부제");
		// ADM-SET-127.1
		expect(queryPreview(canvas)).toBeNull();
	},
};

export const AdmSet129: Story = {
	name: "ADM-SET-129 넓은 화면에서 미리보기 패널이 열려 있을 때 왼쪽 목록의 필드를 클릭하면 해당 필드의 편집 패널로 바로 전환된다",
	...windowOf(1440, 900),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		await openPreview(canvas);
		const button = await previewButton(canvas);
		await until(() => button.getAttribute("aria-pressed") === "true", "눌린 미리보기 버튼");
		const editing = await openField(canvas, "제목");
		// ADM-SET-129.1
		expect([queryPreview(canvas), button.getAttribute("aria-pressed")]).toEqual([null, "false"]);
		// ADM-SET-129.2
		expect(editing.getByRole("textbox", { name: "이름" })).toHaveValue("제목");
	},
};

export const PreviewButtonComesLast: Story = {
	name: "회귀: 미리보기를 눌러 줄이 왼쪽으로 밀려도 누른 자리에 기본 단추가 오지 않는다",
	// 패널이 서면 줄이 조금만 밀리는 너비라, 미리보기가 앞에 서 있으면 그 자리에 `기본`이 온다.
	...windowOf(1200, 720),
	render: fieldsAt(),
	play: async ({ canvas }) => {
		const button = await previewButton(canvas);
		const pressed = button.getBoundingClientRect();
		await openPreview(canvas);
		await waitFor(() => expect(button.getBoundingClientRect().left).toBeLessThan(pressed.left));
		const info = canvas.getByRole("radio", { name: "기본" }).getBoundingClientRect();
		expect(info.right).toBeLessThanOrEqual(pressed.left);
	},
};

export const FieldsTabDoesNotShift: Story = {
	name: "회귀: 기본 보기에서 필드 단추를 눌러도 자리가 움직이지 않아 연속 클릭으로 미리보기가 열리지 않는다",
	...windowOf(1440, 900),
	render: collectionsAt({ collection: "posts" }, { dev: true, collections: { posts: postsOf(FIELDS) } }),
	play: async ({ canvas }) => {
		const fieldsTab = await canvas.findByRole("radio", { name: "필드" });
		const before = fieldsTab.getBoundingClientRect();
		await userEvent.dblClick(fieldsTab);
		await until(() => fieldsTab.getAttribute("aria-checked") === "true", "필드 보기 전환");
		expect([fieldsTab.getBoundingClientRect().left, queryPreview(canvas)]).toEqual([before.left, null]);
	},
};
