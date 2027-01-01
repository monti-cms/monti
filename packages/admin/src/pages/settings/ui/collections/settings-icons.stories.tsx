import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, waitFor, within } from "storybook/test";
import { postsOf, TITLE } from "../../../../fixtures/schema-rig.ts";
import {
	type Canvas,
	fill,
	findIconButton,
	headerActions,
	pickIcon,
	press,
	revertAll,
	saveAll,
	until,
} from "../../../../fixtures/story-actions.ts";
import { collectionsAt, detailsIn, rig } from "./collections-story-rig.tsx";

// 설정 > 컬렉션: 컬렉션의 아이콘.

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Icons",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const POSTS = postsOf({ title: TITLE });
const WITH_BOOK = { ...POSTS, icon: "book-open" as const };

/** 왼쪽 컬렉션 레일의 `name` 항목. */
const railItem = (canvas: Canvas, name: string) =>
	within(canvas.getByRole("navigation", { name: "컬렉션" })).getByRole("button", { name: new RegExp(`^${name}`) });

/** 그 안에 그린 아이콘의 이름(`book-open`). */
const iconIn = (element: Element) =>
	element
		.querySelector("svg.lucide")
		?.getAttribute("class")
		?.match(/lucide-([a-z0-9-]+)/)?.[1];

export const AdmSet117: Story = {
	name: "ADM-SET-117 개발 서버에서 컬렉션 아이콘을 검색 팝오버로 골라 저장하면 레일에 즉시 반영되고 서버 스키마에 저장된다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: POSTS } }),
	play: async ({ canvas }) => {
		const button = await findIconButton(canvas);
		await pickIcon(canvas, "펼친 책", "책");
		// ADM-SET-117.1
		await waitFor(() => expect([screen.queryByRole("dialog"), document.activeElement]).toEqual([null, button]));
		// ADM-SET-117.2
		expect([iconIn(railItem(canvas, "글")), iconIn(button), rig().updates]).toEqual(["book-open", "book-open", []]);
		await saveAll(canvas);
		// ADM-SET-117.3
		await waitFor(() => expect(rig().updates[0]?.collections?.posts?.icon).toBe("book-open"));
		// ADM-SET-117.4
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
		// ADM-SET-117.4
		await waitFor(() => expect(headerActions(canvas).getByRole("button", { name: "저장" })).toBeDisabled());
	},
};

export const AdmSet118: Story = {
	name: "ADM-SET-118 개발 서버에서 컬렉션 아이콘을 기본값으로 되돌려 저장하면 스키마에서 아이콘 속성이 제거된다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: WITH_BOOK } }),
	play: async ({ canvas }) => {
		await pickIcon(canvas, "기본값");
		await saveAll(canvas);
		// ADM-SET-118.1
		await waitFor(() => expect(rig().updates.map(({ collections }) => collections?.posts)).toEqual([POSTS]));
		await canvas.findByText("설정을 저장했어요");
		// ADM-SET-118.2
		expect([await findIconButton(canvas), railItem(canvas, "글")].map(iconIn)).toEqual(["file-text", "file-text"]);
	},
};

export const AdmSet119: Story = {
	name: "ADM-SET-119 운영 서버에서는 설정된 컬렉션 아이콘이 읽기 전용으로 표시되고 아이콘 선택 팝오버가 열리지 않는다",
	render: collectionsAt({ collection: "posts" }, { dev: false, collections: { posts: WITH_BOOK } }),
	play: async ({ canvas, canvasElement }) => {
		const label = await canvas.findByText("펼친 책");
		// ADM-SET-119.1
		expect([detailsIn(canvasElement).아이콘, iconIn(label), iconIn(railItem(canvas, "글"))]).toEqual([
			"펼친 책",
			"book-open",
			"book-open",
		]);
		// ADM-SET-119.2
		expect(canvas.queryByRole("button", { name: /^아이콘/ })).toBeNull();
	},
};

export const AdmSet126: Story = {
	name: "ADM-SET-126 개발 서버에서 새 컬렉션을 만들 때 고른 아이콘이 초안과 저장 요청에 함께 반영된다",
	render: collectionsAt({ new: "collection" }, { collections: { posts: POSTS } }),
	play: async ({ canvas }) => {
		await fill(canvas, "이름", "공지");
		await fill(canvas, "키", "notices");
		await pickIcon(canvas, "확성기");
		await press(canvas, "만들기");
		// ADM-SET-126.1
		await waitFor(() => expect(iconIn(railItem(canvas, "공지"))).toBe("megaphone"));
		await saveAll(canvas);
		// ADM-SET-126.2
		await waitFor(() => expect(rig().updates[0]?.collections?.notices?.icon).toBe("megaphone"));
	},
};

export const AdmSet128: Story = {
	name: "ADM-SET-128 컬렉션 아이콘만 바꾼 뒤 상단 되돌리기를 누르면 서버 호출 없이 원래 아이콘으로 복원된다",
	render: collectionsAt({ collection: "posts" }, { collections: { posts: WITH_BOOK } }),
	play: async ({ canvas }) => {
		await pickIcon(canvas, "로켓");
		await until(() => iconIn(railItem(canvas, "글")) === "rocket", "로켓 아이콘");
		await revertAll(canvas);
		// ADM-SET-128.2
		await waitFor(async () =>
			expect([await findIconButton(canvas), railItem(canvas, "글")].map(iconIn)).toEqual(["book-open", "book-open"]),
		);
		// ADM-SET-128.1
		expect(rig().updates).toEqual([]);
	},
};
