import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { keyboardFocus, OUTLINED } from "../../../fixtures/keyboard-focus.ts";
import { ENTRY_ID, mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	EMPTY_PARAGRAPH,
	editorScene,
	findBody,
	press,
	saveBody,
	slash,
} from "./story-harness.tsx";

// 체크리스트와 읽기 전용 확장 블록(docs/acceptance/admin/pages/editor/blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Blocks",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const text = (value: string) => ({ type: "text" as const, text: value });

const listing = bodyScene([EMPTY_PARAGRAPH]);

export const ToggleCheckItem: Story = {
	name: "ADM-BLK-9 슬래시 메뉴로 체크리스트를 넣고 항목의 완료 여부를 전환한다",
	render: listing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await userEvent.click(body);
		await slash("할 일 목록");
		await userEvent.keyboard("초안 검토");
		await userEvent.click(await within(body).findByRole("checkbox", { name: "초안 검토 완료" }));
		await waitFor(() => {
			// ADM-BLK-9.1
			expect(within(body).getByRole("checkbox", { name: "초안 검토 완료" }).ariaChecked).toBe("true");
		});
		const list = (await saveBody(canvasElement, listing)).find((block) => block.type === "checklist");
		// ADM-BLK-9.2
		expect(list?.children?.map(({ type, attrs, children }) => [type, attrs, children?.[0]?.content])).toEqual([
			["listItem", { checked: true }, [text("초안 검토")]],
		]);
	},
};

const PUBLISHED: Block[] = [
	{ id: "p-1", type: "paragraph", content: [text("본문"), { type: "footnoteRef", id: "fn-1" }] },
	{
		id: "l-1",
		type: "checklist",
		children: [
			{
				id: "l-2",
				type: "listItem",
				attrs: { checked: true },
				children: [{ id: "l-3", type: "paragraph", content: [text("초안 검토")] }],
			},
		],
	},
	{ id: "i-1", type: "image", attrs: { mediaId: "shot", alt: "강가" } },
	{ id: "f-1", type: "file", attrs: { mediaId: "guide" } },
	{ id: "t-1", type: "table", attrs: { rows: [[[text("칸")], [text("옆 칸")]]] } },
	{ id: "fn-1", type: "footnote", content: [text("출처")] },
];

const published = editorScene((fixtures) => {
	fixtures.media = [mediaFile("shot", "shot.png", "image/png"), mediaFile("guide", "guide.pdf", "application/pdf")];
	const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
	if (!snapshot) return;
	snapshot.body = { blocks: PUBLISHED };
	snapshot.fields = { ...snapshot.fields, cover: "shot" };
});

/** 읽기 전용에서 있으면 안 되는 버튼의 이름. */
const WRITES =
	/정렬$|바꾸기$|지우기$|빼기$|미디어 선택|파일 설정|크기 조절$|[행열] 메뉴$|표 메뉴|[행열] 추가$|열 너비$|^되돌리기$|다시 실행/;

const writesIn = (root: HTMLElement) =>
	(["button", "slider", "separator"] as const).flatMap((role) =>
		within(root)
			.queryAllByRole(role, { name: WRITES })
			.map((each) => each.ariaLabel ?? each.textContent),
	);

export const PublishedFileLink: Story = {
	name: "회귀: 발행본의 파일 카드는 본문 링크의 밑줄이 붙지 않고 키보드 초점 고리를 그린다",
	render: published.render,
	play: async ({ canvasElement }) => {
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const card = await within(canvasElement).findByRole("link", { name: /guide\.pdf/ });
		expect(getComputedStyle(card).textDecorationLine).toBe("none");
		expect(await keyboardFocus(card)).toEqual(OUTLINED);
	},
};

export const ReadPublished: Story = {
	name: "ADM-BLK-25 발행본 읽기 전용 보기에서는 쓰기 컨트롤을 숨기되 대체 텍스트 읽기와 각주 이동은 유지한다",
	render: published.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const picture = await canvas.findByAltText("강가");
		await press("글 설정");
		await canvas.findByRole("textbox", { name: "주소" });
		const box = canvas.getByRole("checkbox", { name: "초안 검토 완료" });
		await userEvent.hover(canvas.getByText("칸"));
		await userEvent.click(canvas.getByText("칸"));
		await userEvent.click(await canvas.findByText("guide.pdf"));
		const afterFile = writesIn(canvasElement);
		await userEvent.click(picture);
		await press("이미지 설정");
		const alt = await screen.findByRole<HTMLInputElement>("textbox", { name: "대체 텍스트" });
		// ADM-BLK-25.1
		expect([afterFile, writesIn(document.body), box.ariaDisabled]).toEqual([[], [], "true"]);
		const read = [alt.value, alt.readOnly];
		await userEvent.keyboard("{Escape}");
		await userEvent.click(canvas.getByRole("link", { name: "각주 1" }));
		await waitFor(() => {
			// ADM-BLK-25.2
			expect([read, document.activeElement?.closest("li")?.textContent?.includes("출처")]).toEqual([
				["강가", true],
				true,
			]);
		});
	},
};
