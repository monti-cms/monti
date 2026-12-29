import type { Meta, StoryObj } from "@storybook/react-vite";
import { configure, expect, screen, userEvent, waitFor } from "storybook/test";
import { HERO, KIND, postsOf, TITLE } from "../../../../fixtures/schema-rig.ts";
import {
	answerDialog,
	type Canvas,
	chooseMenu,
	fill,
	findDialog,
	findPanel,
	findRow,
	press,
	saveAll,
	until,
} from "../../../../fixtures/story-actions.ts";
import { collectionsAt, rig } from "./collections-story-rig.tsx";

// 설정 > 컬렉션: 필드 패널을 키보드로 드나드는 초점.

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings/Focus",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const SCHEMA = { collections: { posts: postsOf({ title: TITLE, kind: KIND, hero: HERO }) } };
const fields = collectionsAt({ collection: "posts", view: "fields" }, SCHEMA);

const openPanel = () => document.querySelector('[data-slot="floating-panel"]');
const waitForFocus = (target: Element | null) =>
	until(() => target !== null && document.activeElement === target, "초점");

/** `제목` 줄에서 Enter로 패널을 열고, 초점이 패널로 들어온 것을 확인한다. */
async function openTitleByKey(canvas: Canvas) {
	const row = await findRow(canvas, "제목");
	row.focus();
	await userEvent.keyboard("{Enter}");
	const panel = await findPanel(canvas, "제목");
	await waitForFocus(openPanel());
	return { row, panel };
}

/** 확인 창이 다 닫히고 제 초점까지 돌려줄 만큼 기다린다. */
async function dialogGone() {
	await until(() => openPanel() === null && screen.queryByRole("alertdialog") === null, "패널과 확인 창 닫힘");
	await new Promise((resolve) => setTimeout(resolve, 200));
}

async function closeByEscape() {
	await userEvent.keyboard("{Escape}");
	await until(() => openPanel() === null, "패널 닫힘");
}

export const RegressionOpenAndClose: Story = {
	name: "회귀: 필드 패널을 열면 초점이 패널로 들어가고 Escape나 닫기로 닫으면 패널을 연 줄이나 추가 버튼으로 돌아온다",
	render: fields,
	play: async ({ canvas }) => {
		const { row, panel } = await openTitleByKey(canvas);
		(await panel.findByRole("textbox", { name: "이름" })).focus();
		await closeByEscape();
		await waitFor(() => expect(document.activeElement).toBe(row));

		const add = await canvas.findByRole("button", { name: "필드 추가" });
		add.focus();
		await userEvent.keyboard("{Enter}");
		const creating = await findPanel(canvas, "새 필드");
		await waitForFocus(openPanel());
		await press(creating, "닫기");
		await waitFor(() => expect(document.activeElement).toBe(add));

		// 다른 필드로 바꿔 열었으면 마지막에 연 줄로 돌아온다.
		await openTitleByKey(canvas);
		const kind = await findRow(canvas, "갈래");
		await userEvent.click(kind);
		await findPanel(canvas, "갈래");
		await waitForFocus(openPanel());
		await closeByEscape();
		await waitFor(() => expect(document.activeElement).toBe(kind));
	},
};

export const RegressionDirectEntry: Story = {
	name: "회귀: 주소로 바로 연 필드 패널을 닫으면 그 필드의 줄로 초점이 간다",
	render: collectionsAt({ collection: "posts", field: "hero.영상.url" }, SCHEMA),
	play: async ({ canvas }) => {
		await findPanel(canvas, "주소");
		await waitForFocus(openPanel());
		await closeByEscape();
		const row = await findRow(canvas, "주소");
		await waitFor(() => expect(document.activeElement).toBe(row));
	},
};

export const RegressionEscapeLayers: Story = {
	name: "회귀: 패널에서 연 메뉴와 고르기와 확인 창의 Escape는 그것만 닫고, 적던 새 필드가 있을 때만 패널을 닫기 전에 묻는다",
	render: fields,
	play: async ({ canvas }) => {
		await press(canvas, "필드 추가");
		const creating = await findPanel(canvas, "새 필드");
		await userEvent.click(creating.getByRole("combobox", { name: "종류" }));
		await screen.findByRole("option", { name: "선택" });
		await userEvent.keyboard("{Escape}");
		await until(() => screen.queryByRole("option") === null, "고르기 닫힘");
		expect(openPanel()).not.toBeNull();
		await waitForFocus(creating.getByRole("combobox", { name: "종류" }));
		const name = await fill(creating, "이름", "작성 중");
		await userEvent.keyboard("{Escape}");
		await findDialog();
		await until(() => screen.getByRole("alertdialog").contains(document.activeElement), "확인 창의 초점");
		await userEvent.keyboard("{Escape}");
		await until(() => screen.queryByRole("alertdialog") === null, "확인 창 닫힘");
		expect([openPanel() !== null, (name as HTMLInputElement).value]).toEqual([true, "작성 중"]);
		name.focus();
		await userEvent.keyboard("{Escape}");
		await answerDialog("나가기");
		await dialogGone();

		const { row, panel } = await openTitleByKey(canvas);
		await press(panel, "제목 더 보기");
		await screen.findByRole("menuitem", { name: "삭제" });
		await userEvent.keyboard("{Escape}");
		await until(() => screen.queryByRole("menuitem") === null, "메뉴 닫힘");
		expect(openPanel()).not.toBeNull();
		await fill(panel, "이름", "수정 중");
		await closeByEscape();
		expect(screen.queryByRole("alertdialog")).toBeNull();
		await waitFor(() => expect(document.activeElement).toBe(row));
	},
};

export const RegressionRemoveOpenField: Story = {
	name: "회귀: 열어 둔 필드를 지워 돌아갈 줄이 없으면 초점이 필드 추가 버튼으로 간다",
	render: fields,
	play: async ({ canvas }) => {
		const { panel } = await openTitleByKey(canvas);
		await chooseMenu(panel, "제목", "삭제");
		await dialogGone();
		const add = await canvas.findByRole("button", { name: "필드 추가" });
		await waitFor(() => expect(document.activeElement).toBe(add));
	},
};

export const RegressionNarrow: Story = {
	name: "회귀: 좁은 창에서 필드 패널이 본문을 가리는 동안 Tab으로 가려진 목록에 들어가지 않고 닫으면 연 줄로 돌아와 적던 것을 이어서 저장한다",
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
	render: fields,
	play: async ({ canvas }) => {
		const { row } = await openTitleByKey(canvas);
		const main = canvas.getByRole("main", { hidden: true });
		for (let step = 0; step < 20; step += 1) {
			await userEvent.tab();
			expect(main.contains(document.activeElement)).toBe(false);
		}
		await fill(canvas, "이름", "글 제목");
		await closeByEscape();
		await waitFor(() => expect(document.activeElement).toBe(row));
		// 저장 버튼까지 가리던 패널을 닫아도 적은 것이 남아 이어서 저장한다.
		await saveAll(canvas);
		await waitFor(() => expect(rig().saved().collections.posts?.fields.title?.label).toBe("글 제목"));
	},
};
