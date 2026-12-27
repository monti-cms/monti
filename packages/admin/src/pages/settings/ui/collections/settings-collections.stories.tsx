import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Schema } from "../../../../data/types.ts";
import { AUTHORS, HERO, KIND, postsOf, TAGS, TITLE } from "../../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	branchNames,
	type Canvas,
	fill,
	findDialog,
	findPanel,
	findRow,
	openField,
	press,
	queryRow,
	rowLabels,
} from "../../../../fixtures/story-actions.ts";
import { AdminClientError } from "../../../../shared/api/client.ts";
import { collectionsAt, collectionsUpdate, detailsIn, rig } from "./collections-story-rig.tsx";

// 설정 > 컬렉션: 읽기 전용 화면, 컬렉션 만들기 · 고치기 · 지우기, 빈 화면과 불러오기 실패.

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Collections",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const POSTS = postsOf({ title: TITLE }, "블로그");
const POSTS_AND_TAGS = { posts: POSTS, tags: TAGS };
const LINKED = {
	posts: postsOf({ title: TITLE, author: { type: "relation", label: "작성자", to: "authors", many: false } }),
	authors: AUTHORS,
};

const EIGHT_KINDS: Schema["collections"] = {
	posts: postsOf(
		{
			title: TITLE,
			views: { type: "number", label: "조회수" },
			pinned: { type: "boolean", label: "상단 고정" },
			publishedOn: { type: "date", label: "발행일" },
			kind: { ...KIND, many: true },
			gallery: { type: "media", label: "갤러리", many: true },
			topics: { type: "relation", label: "주제", to: "tags", many: true },
			hero: { ...HERO, required: true, options: { ...HERO.options, 없음: { fields: {} } } },
		},
		"블로그에 발행하는 글",
	),
	tags: TAGS,
};

/** 고치는 데 쓰는 버튼들의 이름. 읽기 전용이면 하나도 없다. */
const editControls = (canvas: Canvas) =>
	canvas
		.queryAllByRole("button", { name: /새 컬렉션|필드 추가|순서 바꾸기|더 보기|삭제|저장|되돌리기/ })
		.map((button: HTMLElement) => button.getAttribute("aria-label") ?? button.textContent);

const barItems = (canvas: Canvas) =>
	within(canvas.getByRole("navigation", { name: "컬렉션" }))
		.getAllByRole("button")
		.filter((item) => item.getAttribute("aria-label") !== "새 컬렉션")
		.map((item) => `${item.textContent}${item.getAttribute("aria-current") === "true" ? " (지금)" : ""}`);

export const AdmSet11: Story = {
	name: "ADM-SET-11 운영 서버의 컬렉션 탭에서는 8종 필드와 조건부 하위 필드가 읽기 전용으로 표시되고 편집 컨트롤이 나타나지 않는다",
	render: collectionsAt({ collection: "posts" }, { dev: false, collections: EIGHT_KINDS }),
	play: async ({ canvas }) => {
		await findRow(canvas, "제목");
		const folded = [
			"제목, 텍스트, 필수",
			"조회수, 숫자",
			"상단 고정, 토글",
			"발행일, 날짜",
			"갈래, 선택",
			"갤러리, 미디어",
			"주제, 관계",
			"머리, 조건부, 필수",
		];
		// ADM-SET-11.1
		expect(rowLabels(canvas)).toEqual(folded);
		await press(canvas, "머리 분기 3개 펼치기");
		// ADM-SET-11.2
		expect([rowLabels(canvas), branchNames(canvas), canvas.getAllByText("비어 있음").length]).toEqual([
			[...folded, "주소, 텍스트", "파일, 미디어"],
			["영상일 때", "그림일 때", "없음일 때"],
			1,
		]);

		const read = [];
		for (const name of ["제목", "갈래", "주제", "머리"]) {
			const panel = await openField(canvas, name);
			const region = canvas.getByRole("region", { name });
			read.push(detailsIn(region));
			// ADM-SET-11.3
			expect([
				...panel.queryAllByRole("textbox"),
				...panel.queryAllByRole("switch"),
				...panel.queryAllByRole("combobox"),
				...panel.queryAllByRole("button", { name: "저장" }),
			]).toEqual([]);
		}
		// ADM-SET-11.3
		expect(read).toEqual([
			{ 필수: "예", "최대 글자": "80자", 키: "title", 종류: "텍스트" },
			{ 필수: "아니요", 선택지: "공지, 소식, 후기", 키: "kind", 종류: "선택", "여러 개": "예" },
			{ 필수: "아니요", 키: "topics", 종류: "관계", 대상: "태그", "여러 개": "예" },
			{ 필수: "예", 분기: "영상, 그림, 없음", 키: "hero", 종류: "조건부" },
		]);
		// ADM-SET-11.4
		expect(editControls(canvas)).toEqual([]);
	},
};

export const AdmSet77: Story = {
	name: "ADM-SET-77 운영 서버의 컬렉션 기본 보기는 읽기 전용으로 표시되고 수정·삭제 컨트롤이 나타나지 않는다",
	render: collectionsAt({ collection: "posts" }, { dev: false, collections: { posts: POSTS } }),
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(await canvas.findByRole("radio", { name: "기본" }));
		// ADM-SET-77.1
		expect(detailsIn(canvasElement)).toEqual({ 이름: "글", 키: "posts", 설명: "블로그", "본문 사용": "사용" });
		// ADM-SET-77.2
		expect([canvas.queryByRole("textbox"), editControls(canvas)]).toEqual([null, []]);
	},
};

export const AdmSet90: Story = {
	name: "ADM-SET-90 운영 서버의 컬렉션 탭에서 다른 컬렉션을 선택하면 해당 컬렉션의 필드가 읽기 전용으로 표시된다",
	render: collectionsAt({ collection: "posts" }, { dev: false, collections: POSTS_AND_TAGS }),
	play: async ({ canvas }) => {
		await press(canvas, "태그");
		await findRow(canvas, "이름표");
		// ADM-SET-90.1
		expect([barItems(canvas), rowLabels(canvas)]).toEqual([["글", "태그 (지금)"], ["이름표, 텍스트"]]);
		// ADM-SET-90.2
		expect(editControls(canvas)).toEqual([]);
	},
};

export const AdmSet24: Story = {
	name: "ADM-SET-24 운영 서버의 컬렉션 탭에 등록된 컬렉션이 없으면 빈 상태 안내를 표시하고 만들기 버튼은 보이지 않는다",
	render: collectionsAt({}, { dev: false, collections: {} }),
	play: async ({ canvas }) => {
		// ADM-SET-24.1
		expect(await canvas.findByText("등록된 컬렉션이 없어요")).toBeVisible();
		// ADM-SET-24.2
		expect(canvas.queryByRole("button", { name: "새 컬렉션" })).toBeNull();
	},
};

export const AdmSet80: Story = {
	name: "ADM-SET-80 개발 서버의 컬렉션 탭에 등록된 컬렉션이 없으면 빈 상태 안내와 새 컬렉션 만들기 버튼을 표시한다",
	render: collectionsAt({}, { collections: {} }),
	play: async ({ canvas }) => {
		// ADM-SET-80.1
		expect(await canvas.findByText("등록된 컬렉션이 없어요")).toBeVisible();
		// ADM-SET-80.2
		expect(await canvas.findByRole("button", { name: "새 컬렉션" })).toBeVisible();
	},
};

export const AdmSet45: Story = {
	name: "ADM-SET-45 개발 서버에서 새 컬렉션을 만들어 저장하면 컬렉션 목록에 추가되고 해당 컬렉션이 열린다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: POSTS } }),
	play: async ({ canvas }) => {
		await press(canvas, "새 컬렉션");
		await fill(canvas, "이름", "공지");
		await fill(canvas, "키", "notices");
		await fill(canvas, "설명", "안내 글");
		const body = canvas.getByRole("switch", { name: "본문 사용" });
		if (body.getAttribute("aria-checked") !== "true") await userEvent.click(body);
		await press(canvas, "만들기");
		const notices = { label: "공지", description: "안내 글", body: true, fields: {} };
		// ADM-SET-45.1
		await waitFor(() => expect(rig().updates).toStrictEqual([collectionsUpdate((map) => ({ ...map, notices }))]));
		// ADM-SET-45.2
		await waitFor(() => expect(barItems(canvas)).toEqual(["글", "공지 (지금)"]));
		// ADM-SET-45.3
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
		// ADM-SET-45.4
		expect(rig().saved().locales).toEqual(["ko", "en"]);
	},
};

const postsInfo = collectionsAt({ collection: "posts", view: "info" }, { collections: POSTS_AND_TAGS });

export const AdmSet46: Story = {
	name: "ADM-SET-46 개발 서버의 컬렉션 기본 보기에서 이름과 설명을 고쳐 저장하면 반영되고 키는 고정된다",
	render: postsInfo,
	play: async ({ canvas, canvasElement }) => {
		await fill(canvas, "이름", "아티클");
		await fill(canvas, "설명", "기술 글");
		// ADM-SET-46.1
		expect([detailsIn(canvasElement), canvas.queryByRole("textbox", { name: "키" })]).toEqual([{ 키: "posts" }, null]);
		await press(canvas, "저장");
		const posts = { ...POSTS, label: "아티클", description: "기술 글", body: true };
		// ADM-SET-46.2
		await waitFor(() => expect(rig().updates).toStrictEqual([collectionsUpdate((map) => ({ ...map, posts }))]));
		await waitFor(() =>
			// ADM-SET-46.3
			expect([barItems(canvas), canvas.getByRole("button", { name: "저장" }).matches(":disabled")]).toEqual([
				["아티클 (지금)", "태그"],
				true,
			]),
		);
	},
};

export const AdmSet47: Story = {
	name: "ADM-SET-47 개발 서버의 컬렉션 기본 보기에서 변경 내용을 되돌리면 저장된 값으로 돌아간다",
	render: postsInfo,
	play: async ({ canvas }) => {
		const input = await fill(canvas, "이름", "임시 이름");
		await press(canvas, "되돌리기");
		// ADM-SET-47.1
		expect(rig().updates).toEqual([]);
		// ADM-SET-47.2
		expect(input).toHaveValue("글");
	},
};

async function turnBodyOff(canvas: Canvas) {
	await userEvent.click(await canvas.findByRole("switch", { name: "본문 사용" }));
	await press(canvas, "저장");
	return findDialog();
}

export const AdmSet48: Story = {
	name: "ADM-SET-48 컬렉션의 본문 사용을 끌 때 확인 대화창에서 취소하면 본문 설정이 유지된다",
	render: postsInfo,
	play: async ({ canvas }) => {
		const dialog = await turnBodyOff(canvas);
		// ADM-SET-48.1
		await waitFor(() => expect(dialog.getByText("모든 글의 본문이 지워지고 되돌릴 수 없어요.")).toBeVisible());
		await answerDialog("취소");
		await waitFor(() => {
			// ADM-SET-48.2
			expect([rig().updates, screen.queryByRole("alertdialog")]).toEqual([[], null]);
		});
		// ADM-SET-48.3
		expect(rig().saved().collections.posts?.body).toBe(true);
	},
};

export const AdmSet49: Story = {
	name: "ADM-SET-49 컬렉션의 본문 사용을 끌 때 확인 대화창에서 승인하면 본문이 꺼진다",
	render: postsInfo,
	play: async ({ canvas }) => {
		await turnBodyOff(canvas);
		await answerDialog("끄기");
		await waitFor(() => {
			const [update] = rig().updates;
			// ADM-SET-49.1
			expect([
				rig().updates.length,
				Object.keys(update ?? {}).sort(),
				update?.collections?.posts?.body ?? false,
				update?.expected,
			]).toEqual([1, ["collections", "expected"], false, { collections: POSTS_AND_TAGS }]);
		});
		await canvas.findByText("설정을 저장했어요");
		// ADM-SET-49.2
		expect(canvas.getByRole("switch", { name: "본문 사용" })).not.toBeChecked();
	},
};

const tagsInfo = collectionsAt({ collection: "tags", view: "info" }, { collections: POSTS_AND_TAGS });

export const AdmSet50: Story = {
	name: "ADM-SET-50 다른 컬렉션에서 쓰지 않는 컬렉션은 삭제 확인 대화창에서 취소하면 그대로 남는다",
	render: tagsInfo,
	play: async ({ canvas }) => {
		await press(canvas, "삭제");
		await answerDialog("취소");
		// ADM-SET-50.1
		expect(rig().updates).toEqual([]);
		// ADM-SET-50.2
		await waitFor(() => expect(barItems(canvas)).toEqual(["글", "태그 (지금)"]));
	},
};

export const AdmSet51: Story = {
	name: "ADM-SET-51 다른 컬렉션에서 쓰지 않는 컬렉션은 삭제 확인 대화창에서 승인하면 스키마에서 제거된다",
	render: tagsInfo,
	play: async ({ canvas }) => {
		await press(canvas, "삭제");
		await answerDialog("삭제");
		// ADM-SET-51.1
		await waitFor(() => expect(rig().updates).toStrictEqual([collectionsUpdate(() => ({ posts: POSTS }))]));
		// ADM-SET-51.2
		await waitFor(() => expect(barItems(canvas)).toEqual(["글 (지금)"]));
	},
};

const authorsInfo = collectionsAt({ collection: "authors", view: "info" }, { collections: LINKED });

export const AdmSet62: Story = {
	name: "ADM-SET-62 컬렉션 기본 보기의 쓰는 곳 항목을 누르면 해당 컬렉션의 관계 필드로 이동한다",
	render: authorsInfo,
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("link", { name: "글 › 작성자" }));
		await findPanel(canvas, "작성자");
		// ADM-SET-62.1
		expect([barItems(canvas), detailsIn(canvas.getByRole("region", { name: "작성자" })).키]).toEqual([
			["글 (지금)", "작성자들"],
			"author",
		]);
	},
};

export const AdmSet63: Story = {
	name: "ADM-SET-63 다른 컬렉션에서 참조 중인 컬렉션은 기본 보기에서 삭제할 수 없고 사용 중인 컬렉션을 안내한다",
	render: authorsInfo,
	play: async ({ canvas }) => {
		// ADM-SET-63.2
		expect(await canvas.findByText("글에서 사용 중")).toBeVisible();
		// ADM-SET-63.1
		expect(canvas.queryByRole("button", { name: "삭제" })).toBeNull();
	},
};

export const AdmSet72: Story = {
	name: "ADM-SET-72 컬렉션 탭에서 설정 조회만 처음 실패하면 스키마를 읽기 전용으로 유지하고 다시 시도로 복구한다",
	render: collectionsAt({ collection: "posts" }, () => {
		let calls = 0;
		const failOnce = () => {
			calls += 1;
			return calls === 1 ? "INTERNAL_ERROR" : undefined;
		};
		return { collections: { posts: POSTS }, failOn: { "config.get": failOnce } };
	}),
	play: async ({ canvas }) => {
		const alert = await canvas.findByText("설정을 불러오지 못했어요");
		// ADM-SET-72.1
		expect([
			alert.checkVisibility(),
			rowLabels(canvas),
			editControls(canvas),
			canvas.queryAllByRole("button", { name: "다시 시도" }).length,
		]).toEqual([true, ["제목, 텍스트, 필수"], [], 1]);
		await press(canvas, "다시 시도");
		// ADM-SET-72.2
		expect(await canvas.findByRole("button", { name: "필드 추가" })).toBeVisible();
	},
};

export const AdmSet84: Story = {
	name: "ADM-SET-84 컬렉션 탭에서 최초 스키마 조회가 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다",
	render: collectionsAt(
		{ collection: "posts" },
		{
			collections: { posts: POSTS },
			beforeGet: (count) => {
				if (count === 1) throw new AdminClientError("INTERNAL_ERROR", "스키마를 읽지 못했다");
			},
		},
	),
	play: async ({ canvas }) => {
		const alert = await canvas.findByText("설정을 불러오지 못했어요");
		// ADM-SET-84.1
		expect([alert.checkVisibility(), queryRow(canvas, "제목")]).toEqual([true, null]);
		await press(canvas, "다시 시도");
		await findRow(canvas, "제목");
		// ADM-SET-84.2
		expect([barItems(canvas), rowLabels(canvas)]).toEqual([["글 (지금)"], ["제목, 텍스트, 필수"]]);
	},
};
