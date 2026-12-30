import type { BlockRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import { callout, siteBlocks } from "../../../fixtures/custom-blocks.ts";
import { site, siteComponents } from "../../../fixtures/custom-components.tsx";
import { ENTRY_ID, mediaFile } from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	EMPTY_PARAGRAPH,
	editorScene,
	findBody,
	focusReturns,
	isSaved,
	line,
	pasteHtml,
	press,
	pressEscape,
	putCaret,
	saveBody,
	slash,
	text,
} from "./story-harness.tsx";

// 사이트와 함께 쓰는 맞춤 블록(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/CustomBlocks",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 사이트의 컴포넌트가 그린 것. */
const drawn = (body: HTMLElement, name: string) => body.querySelector<HTMLElement>(`[data-site="${name}"]`);

async function findDrawn(body: HTMLElement, name: string): Promise<HTMLElement> {
	return waitFor(() => {
		const found = drawn(body, name);
		if (!found) throw new Error(`${name}이 본문에 그려지지 않았다`);
		return found;
	});
}

/** 본문의 맨 끝 빈 문단에 커서를 둔다. */
const atLastLine = (body: HTMLElement) => putCaret([...body.children].filter((child) => child.matches("p")).at(-1));

/** `block` 안 편집 칸의 글줄. 블록이 글을 담으면 편집 칸이 곧 글줄이다. */
function lineIn(block: Element | null | undefined) {
	const content = block?.querySelector("[data-node-view-content-react]");
	return content?.querySelector("p") ?? content;
}

/** 본문의 `element`를 눌러 그 블록을 고른다. */
async function pick(element: Element | null | undefined) {
	if (!element) throw new Error("본문에서 고를 블록을 찾지 못했다");
	await userEvent.click(element);
}

/** 고른 블록의 속성 창을 연다. */
async function openAttrs(type: string) {
	await press("속성 편집");
	return within(await screen.findByRole("dialog", { name: type }));
}

async function closeAttrs() {
	pressEscape();
	await waitFor(() => {
		if (screen.queryByRole("dialog")) throw new Error("속성 창이 아직 열려 있다");
	});
}

/** 입력칸의 글을 `value`로 바꾼다. */
async function retype(field: HTMLElement, value: string) {
	await userEvent.clear(field);
	if (value) await userEvent.type(field, value);
}

const optionNames = async (group: string) => {
	const menu = await screen.findByRole("listbox", { name: "블록 넣기" });
	return within(within(menu).getByRole("group", { name: group }))
		.getAllByRole("option")
		.map((option) => option.textContent);
};

/** `id`를 뺀 블록. 비어 있는 것은 없는 것으로 본다. */
function plain({ type, attrs, content, children }: Block): Omit<Block, "id"> {
	return {
		type,
		...(attrs ? { attrs } : {}),
		...(content?.length ? { content } : {}),
		...(children ? { children: children.map(plain) as Block[] } : {}),
	};
}

const byType = (blocks: readonly Block[], type: string) =>
	blocks.filter((block) => block.type === type).map((block) => plain(block));

const writing = bodyScene([EMPTY_PARAGRAPH], [], { site });

export const InsertAndEditContainers: Story = {
	name: "ADM-CBL-1 슬래시 메뉴에서 블록·텍스트 컨테이너 커스텀 블록을 넣으면 블로그 컴포넌트로 그려지고 안쪽 글과 열거형·문자열·불리언 속성을 편집해 저장한다",
	render: writing.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("/");
		const names = await optionNames("맞춤 블록");
		pressEscape();
		await userEvent.keyboard("{Backspace}");

		await slash("callout");
		await findDrawn(body, "callout");
		await userEvent.keyboard("안쪽 글");
		const calloutAttrs = await openAttrs("callout");
		await userEvent.click(calloutAttrs.getByRole("combobox", { name: "tone" }));
		await userEvent.click(await screen.findByRole("option", { name: "warning" }));
		await retype(calloutAttrs.getByRole("textbox", { name: "title" }), "주의");
		await closeAttrs();

		await atLastLine(body);
		await slash("banner");
		await findDrawn(body, "banner");
		await userEvent.keyboard("알리는 글");

		await atLastLine(body);
		await slash("collapsible");
		const collapsible = await findDrawn(body, "collapsible");
		// ADM-CBL-1.1
		expect([
			["callout", "collapsible", "banner"].filter((name) => names.includes(name)),
			["callout", "banner", "collapsible"].map((name) => drawn(body, name) !== null),
		]).toEqual([
			["callout", "collapsible", "banner"],
			[true, true, true],
		]);

		const collapsibleAttrs = await openAttrs("collapsible");
		await userEvent.click(collapsibleAttrs.getByRole("switch", { name: "defaultOpen" }));
		await closeAttrs();
		// ADM-CBL-1.2
		await waitFor(() =>
			expect([
				drawn(body, "callout")?.dataset.tone,
				drawn(body, "callout")?.textContent,
				drawn(body, "banner")?.textContent,
				collapsible.hasAttribute("open"),
			]).toEqual(["warning", "주의안쪽 글", "알리는 글", true]),
		);

		const blocks = await saveBody(canvasElement, writing);
		// ADM-CBL-1.3
		expect([byType(blocks, "callout"), byType(blocks, "banner"), byType(blocks, "collapsible")]).toEqual([
			[
				{
					type: "callout",
					attrs: { tone: "warning", title: "주의" },
					children: [{ type: "paragraph", content: [text("안쪽 글")] }],
				},
			],
			[{ type: "banner", content: [text("알리는 글")] }],
			[{ type: "collapsible", attrs: { defaultOpen: true }, children: [{ type: "paragraph" }] }],
		]);

		await press("되돌리기");
		// ADM-CBL-1.4
		await waitFor(() => expect(collapsible).not.toHaveAttribute("open"));
	},
};

const leaves = bodyScene([EMPTY_PARAGRAPH], [], { site });

export const LivePreviewLeaves: Story = {
	name: "ADM-CBL-2 자식이 없는 커스텀 블록을 넣으면 블로그 컴포넌트로 실시간 미리보기가 그려지고 속성 편집으로 즉시 갱신된다",
	render: leaves.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await slash("math");
		const math = await findDrawn(body, "math");
		const mathAttrs = await openAttrs("math");
		await retype(mathAttrs.getByRole("textbox", { name: "source" }), "a + b{Enter}= c");
		await closeAttrs();

		await atLastLine(body);
		await slash("metric");
		const metric = await findDrawn(body, "metric");
		// ADM-CBL-2.1
		expect([math.isConnected, metric.isConnected]).toEqual([true, true]);

		const metricAttrs = await openAttrs("metric");
		await retype(metricAttrs.getByRole("spinbutton", { name: "value" }), "42");
		await retype(metricAttrs.getByRole("textbox", { name: "label" }), "방문");
		// ADM-CBL-2.2
		await waitFor(() => expect([math.textContent, metric.textContent]).toEqual(["a + b\n= c", "방문: 42"]));
		await closeAttrs();

		const blocks = await saveBody(canvasElement, leaves);
		// ADM-CBL-2.3
		expect([byType(blocks, "math"), byType(blocks, "metric")]).toEqual([
			[{ type: "math", attrs: { source: "a + b\n= c" } }],
			[{ type: "metric", attrs: { value: 42, label: "방문" } }],
		]);
	},
};

const containers = bodyScene([EMPTY_PARAGRAPH], [], { site });

export const ManageRestrictedChildren: Story = {
	name: "ADM-CBL-3 허용 자식이 정해진 컨테이너 커스텀 블록은 자식 전용 블록을 루트 슬래시 메뉴에서 숨기고, 기본 자식과 함께 삽입되어 자식을 추가·편집·개별 삭제·전체 삭제한다",
	render: containers.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const tabsIn = () => [...body.querySelectorAll<HTMLElement>('[data-site="tab"]')];
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("/");
		const names = await optionNames("맞춤 블록");
		pressEscape();
		await userEvent.keyboard("{Backspace}");
		// ADM-CBL-3.1
		expect(["tabs", "codeExplorer", "tab"].map((name) => names.includes(name))).toEqual([true, true, false]);

		await slash("tabs");
		await findDrawn(body, "tabs");
		const atFirst = tabsIn().length;
		await userEvent.keyboard("첫 글");
		await retype((await openAttrs("tab")).getByRole("textbox", { name: "label" }), "첫째");
		await closeAttrs();
		await press("tab 추가");
		await waitFor(() => {
			if (tabsIn().length !== 2) throw new Error("자식이 아직 늘지 않았다");
		});
		await focusReturns(body);
		await userEvent.keyboard("둘째 글");
		await retype((await openAttrs("tab")).getByRole("textbox", { name: "label" }), "둘째");
		await closeAttrs();
		const grown = tabsIn().map((tab) => tab.textContent);
		await putCaret(lineIn(tabsIn()[0]));
		await press("지우기");
		await waitFor(() => {
			if (tabsIn().length === 2) throw new Error("자식이 아직 지워지지 않았다");
		});
		// ADM-CBL-3.2
		expect([atFirst, grown, tabsIn().map((tab) => tab.textContent)]).toEqual([
			1,
			["첫째첫 글", "둘째둘째 글"],
			["둘째둘째 글"],
		]);

		await atLastLine(body);
		await slash("codeExplorer");
		await findDrawn(body, "codeExplorer");
		await userEvent.keyboard("const a = 1;");
		const tabs = {
			type: "tabs",
			children: [
				{
					type: "tab",
					attrs: { label: "둘째" },
					children: [{ type: "paragraph", content: [text("둘째 글")] }],
				},
			],
		};
		const blocks = await saveBody(canvasElement, containers);
		// ADM-CBL-3.3
		expect([byType(blocks, "tabs"), byType(blocks, "codeExplorer")]).toEqual([
			[tabs],
			[{ type: "codeExplorer", children: [{ type: "codeBlock", content: [text("const a = 1;")] }] }],
		]);

		await putCaret(lineIn(tabsIn()[0]));
		await press("바깥 블록 고르기");
		await press("지우기");
		await waitFor(() => {
			if (drawn(body, "tabs")) throw new Error("tabs가 아직 지워지지 않았다");
		});
		await press("되돌리기");
		await findDrawn(body, "tabs");
		// 저장한 본문과 다시 같아지므로 저장할 것이 없다.
		await waitFor(() => {
			if (!isSaved(canvasElement)) throw new Error("저장한 본문으로 돌아오지 않았다");
		});
		// ADM-CBL-3.4
		expect(tabsIn().map((tab) => tab.textContent)).toEqual(["둘째둘째 글"]);
	},
};

const broken = (): never => {
	throw new Error("사이트 컴포넌트의 비밀 스택");
};

/** 받은 미디어의 주소를 그대로 보이는 카드. */
const MediaCard = ({ media, mediaList }: BlockRenderProps) => (
	<ul data-site="mediaCard">
		<li>{media?.url}</li>
		{mediaList?.map((item) => (
			<li key={item.id}>{item.url}</li>
		))}
	</ul>
);

const guarded = bodyScene(
	[
		{ id: "callout-1", type: "callout", attrs: { tone: "info" }, children: [line("c-1", "콜아웃 글")] },
		{ id: "box-1", type: "brokenBox", children: [line("b-1", "상자 글")] },
		line("line-1", "한 줄 글", "brokenLine"),
		{ id: "leaf-1", type: "brokenLeaf", attrs: { title: "잎" } },
		{ id: "async-1", type: "asyncBox", children: [line("a-1", "늦은 글")] },
		{ id: "media-1", type: "mediaCard", attrs: { mediaId: "safe", mediaIds: ["safe", "danger"] } },
		{ id: "legacy-1", type: "legacyBanner", attrs: { title: "옛 배너" } },
		line("p-1", "끝"),
	],
	[
		mediaFile("safe", "safe.png", "image/png"),
		{ ...mediaFile("danger", "danger.png", "image/png"), url: "javascript:alert(1)" },
	],
	{
		site: {
			blocks: [
				callout,
				{ type: "brokenBox", holds: "blocks" },
				{ type: "brokenLine", holds: "text" },
				{ ...(siteBlocks.find(({ type }) => type === "badge") ?? callout), type: "brokenLeaf" },
				{ type: "asyncBox", holds: "blocks" },
				{ type: "mediaCard", holds: "nothing" },
			],
			components: {
				brokenBox: broken,
				brokenLine: broken,
				brokenLeaf: broken,
				asyncBox: async ({ children }: BlockRenderProps) => <div>{children}</div>,
				mediaCard: MediaCard,
				legacyBanner: ({ attrs }: BlockRenderProps<{ title: string }>) => <p data-site="legacyBanner">{attrs.title}</p>,
			} as RenderComponents,
		},
	},
);

export const IsolatesBrokenComponents: Story = {
	name: "ADM-CBL-4 컴포넌트 미등록 블록, 렌더 예외·비동기 컴포넌트, 미등록 원형 블록과 미디어 참조 블록이 안전하게 격리·폴백되어 본문 편집을 유지한다",
	// React는 오류 경계가 받은 오류도 콘솔에 적으므로 의도한 오류 메시지만 허용한다.
	parameters: { layoutLint: { allowConsoleError: ["사이트 컴포넌트의 비밀 스택"] } },
	render: guarded.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const cardOf = (type: string) => {
			const card = body.querySelector<HTMLElement>(`[data-monti-custom="${type}"] [data-slot="block-fallback-card"]`);
			if (!card) throw new Error(`${type}의 대체 카드가 없다`);
			return card;
		};
		const legacy = await findDrawn(body, "legacyBanner");
		const card = await waitFor(() => {
			const found = drawn(body, "mediaCard");
			if (!found?.textContent) throw new Error("미디어를 아직 읽지 못했다");
			return found;
		});
		const notices = ["callout", "brokenBox", "brokenLine", "brokenLeaf", "asyncBox"].map((type) => {
			const shown = cardOf(type).textContent ?? "";
			return [shown.includes(type), shown.includes("이 블록을 그리지 못했어요")];
		});

		for (const type of ["callout", "brokenBox", "brokenLine", "asyncBox"]) {
			await putCaret(lineIn(cardOf(type)));
			await userEvent.keyboard("!");
		}
		await putCaret(lineIn(cardOf("callout")));
		await retype((await openAttrs("callout")).getByRole("textbox", { name: "title" }), "제목");
		await closeAttrs();
		await pick(within(cardOf("brokenLeaf")).getByText("brokenLeaf"));
		await retype((await openAttrs("brokenLeaf")).getByRole("textbox", { name: "title" }), "새 잎");
		await closeAttrs();
		const blocks = await saveBody(canvasElement, guarded);
		// ADM-CBL-4.1
		expect([notices[0], byType(blocks, "callout")]).toEqual([
			[true, false],
			[
				{
					type: "callout",
					attrs: { tone: "info", title: "제목" },
					children: [{ type: "paragraph", content: [text("콜아웃 글!")] }],
				},
			],
		]);

		await pick(within(cardOf("brokenLeaf")).getByText("brokenLeaf"));
		await press("지우기");
		const removed = await saveBody(canvasElement, guarded);
		// ADM-CBL-4.2
		expect([
			notices.slice(1),
			body.textContent?.includes("비밀 스택"),
			byType(blocks, "brokenBox")[0]?.children,
			byType(blocks, "brokenLine")[0]?.content,
			byType(blocks, "asyncBox")[0]?.children,
			byType(blocks, "brokenLeaf")[0]?.attrs,
			byType(removed, "brokenLeaf"),
		]).toEqual([
			[
				[true, true],
				[true, true],
				[true, true],
				[true, true],
			],
			false,
			[{ type: "paragraph", content: [text("상자 글!")] }],
			[text("한 줄 글!")],
			[{ type: "paragraph", content: [text("늦은 글!")] }],
			{ title: "새 잎" },
			[],
		]);

		const safe = "/fixture-media/picture-2.svg";
		// ADM-CBL-4.3
		expect([
			[...card.children].map((item) => item.textContent),
			body.innerHTML.includes("javascript:"),
			legacy.textContent,
			legacy.isContentEditable,
		]).toEqual([[safe, safe], false, "옛 배너", false]);
	},
};

const gated = bodyScene([EMPTY_PARAGRAPH], [], { site });

export const AsksBeforeInserting: Story = {
	name: "ADM-CBL-5 초기값이 유효하지 않은 필수 속성 블록은 슬래시 메뉴에서 선택할 때 유효한 값을 입력한 뒤에만 본문에 삽입된다",
	render: gated.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await slash("badge");
		const form = within(await screen.findByRole("form", { name: "badge" }));
		await userEvent.click(form.getByRole("button", { name: "넣기" }));
		const title = form.getByRole("textbox", { name: "title" });
		// ADM-CBL-5.1
		await waitFor(() =>
			expect([title.getAttribute("aria-invalid"), form.queryByText("값을 입력해 주세요") !== null]).toEqual([
				"true",
				true,
			]),
		);
		// ADM-CBL-5.1
		expect(drawn(body, "badge")).toBeNull();

		await userEvent.type(title, "새 소식");
		await userEvent.click(form.getByRole("button", { name: "넣기" }));
		// ADM-CBL-5.2
		expect((await findDrawn(body, "badge")).textContent).toBe("새 소식");
	},
};

const labelled = bodyScene([{ id: "badge-1", type: "badge", attrs: { title: "유효 제목" } }, EMPTY_PARAGRAPH], [], {
	site,
});

export const KeepsValidAttrs: Story = {
	name: "ADM-CBL-6 이미 삽입된 커스텀 블록의 필수 속성을 잘못된 값으로 바꾸면 인라인 검증 오류를 표시하고 기존 유효 값을 유지한다",
	render: labelled.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const badge = await findDrawn(body, "badge");
		await pick(badge);
		const attrs = await openAttrs("badge");
		await userEvent.clear(attrs.getByRole("textbox", { name: "title" }));
		// ADM-CBL-6.1
		await waitFor(() => expect(attrs.getByText("값을 입력해 주세요")).toBeVisible());
		await closeAttrs();
		await putCaret(body.querySelector(":scope > p"));
		await userEvent.keyboard("끝");
		const blocks = await saveBody(canvasElement, labelled);
		// ADM-CBL-6.2
		expect([badge.textContent, byType(blocks, "badge")]).toEqual([
			"유효 제목",
			[{ type: "badge", attrs: { title: "유효 제목" } }],
		]);
	},
};

const strict = bodyScene([EMPTY_PARAGRAPH], [], { site });

export const AsksBeforeAddingChild: Story = {
	name: "ADM-CBL-7 즉시 유효한 자식이 없는 제한 컨테이너는 빈 컨테이너로 삽입되고 추가 버튼에서 입력 팝오버를 거쳐 자식을 추가한다",
	render: strict.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await slash("strictGroup");
		const group = await findDrawn(body, "strictGroup");
		const empty = await saveBody(canvasElement, strict);
		// ADM-CBL-7.1
		expect([group.textContent, byType(empty, "strictGroup")]).toEqual(["", [{ type: "strictGroup", children: [] }]]);

		await press("strictItem 추가");
		const form = within(await screen.findByRole("form", { name: "strictItem" }));
		await userEvent.click(form.getByRole("button", { name: "넣기" }));
		await form.findByText("값을 입력해 주세요");
		if (drawn(body, "strictItem")) throw new Error("빈 값으로 자식이 들어갔다");
		await userEvent.type(form.getByRole("textbox", { name: "label" }), "첫 항목{Enter}");
		await findDrawn(group, "strictItem");
		const blocks = await saveBody(canvasElement, strict);
		// ADM-CBL-7.2
		expect(byType(blocks, "strictGroup")).toEqual([
			{
				type: "strictGroup",
				children: [{ type: "strictItem", attrs: { label: "첫 항목" }, children: [{ type: "paragraph" }] }],
			},
		]);
	},
};

const published = editorScene(
	(fixtures) => {
		const snapshot = fixtures.publishedSnapshots?.[ENTRY_ID];
		if (!snapshot) throw new Error("발행본이 없다");
		snapshot.body = {
			blocks: [
				{ id: "callout-1", type: "callout", attrs: { title: "발행한 제목" }, children: [line("c-1", "발행한 글")] },
				{
					id: "tabs-1",
					type: "tabs",
					children: [{ id: "tab-1", type: "tab", attrs: { label: "첫째" }, children: [line("t-1", "탭 글")] }],
				},
			],
		};
	},
	{ site: { blocks: site.blocks, components: siteComponents } },
);

export const PublishedIsReadOnly: Story = {
	name: "ADM-CBL-8 발행본 읽기 전용 보기에서는 발행본의 커스텀 블록이 사이트 공유 컴포넌트로 그려지고 쓰기 컨트롤이 모두 숨겨진다",
	render: published.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		const calloutView = await findDrawn(canvasElement, "callout");
		// ADM-CBL-8.1
		expect([
			calloutView.textContent,
			drawn(canvasElement, "tabs")?.textContent,
			drawn(canvasElement, "tab")?.textContent,
		]).toEqual(["발행한 제목발행한 글", "첫째탭 글", "첫째탭 글"]);
		await userEvent.click(calloutView);
		// ADM-CBL-8.2
		expect(["속성 편집", "tab 추가", "지우기"].map((name) => screen.queryByRole("button", { name }))).toEqual([
			null,
			null,
			null,
		]);
	},
};

/** `inner`를 콜아웃 `count`겹으로 감싼 블록. */
const nested = (count: number, inner: Block): Block =>
	Array.from({ length: count }).reduce<Block>(
		(block, _, index) => ({ id: `nest-${index}`, type: "callout", children: [block] }),
		inner,
	);

const deep = bodyScene([nested(15, line("deep", "깊은 글")), EMPTY_PARAGRAPH], [], { site });

export const RegressionPasteBounds: Story = {
	name: "회귀: 깊은 곳에 붙여넣으면 속성이 잘못됐거나 32단계를 넘는 맞춤 블록은 빠지고 올바른 것만 들어간다",
	render: deep.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const caret = [...body.querySelectorAll("p")].find((each) => each.textContent === "깊은 글");
		await putCaret(caret);
		const badge = (attrs: object) =>
			`<div data-monti-custom="customLeaf_badge" data-monti-attrs='${JSON.stringify(attrs)}'></div>`;
		const open = '<div data-monti-custom="customBlocks_callout">';
		pasteHtml(
			body,
			[
				badge({ title: "" }),
				badge({ title: "나쁜 미디어", mediaId: 3 }),
				`${open.repeat(20)}<p>너무 깊은 글</p>${"</div>".repeat(20)}`,
				badge({ title: "올바른 것" }),
			].join(""),
		);
		await findDrawn(body, "badge");
		const badges = [...body.querySelectorAll('[data-site="badge"]')].map((each) => each.textContent);
		expect([badges, body.textContent?.includes("너무 깊은 글")]).toEqual([["올바른 것"], false]);
	},
};

const LONG = "앞 문단은 오른쪽 끝까지 글이 가득 차 있어서 막대가 위에 서면 글을 가린다. ".repeat(4).trim();

/** 오른쪽 끝까지 찬 한 줄. */
const FULL = LONG.slice(0, 60);

/** 본문에서 막대와 겹치는 글을 품은 최상위 블록의 차례. */
function coveredBlocks(body: HTMLElement): number[] {
	const bar = document.querySelector('[data-slot="block-bar-place"]')?.getBoundingClientRect();
	if (!bar) throw new Error("막대가 없다");
	return [...body.children].flatMap((block, index) => {
		const range = document.createRange();
		const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			range.selectNodeContents(walker.currentNode);
			const hit = [...range.getClientRects()].some(
				(rect) =>
					rect.width > 0 &&
					rect.right > bar.left &&
					rect.left < bar.right &&
					rect.bottom > bar.top &&
					rect.top < bar.bottom,
			);
			if (hit) return [index];
		}
		return [];
	});
}

const crowded = bodyScene(
	[
		line("long-1", FULL),
		{ id: "callout-1", type: "callout", attrs: { title: "제목" }, children: [line("c-1", "짧은 글")] },
		line("long-2", FULL),
		{ id: "callout-2", type: "callout", children: [line("c-2", LONG), line("c-3", "끝")] },
		line("short-1", "짧은 앞 문단"),
		line("banner-1", FULL, "banner"),
		line("long-3", FULL),
		line("banner-2", FULL, "banner"),
		line("long-4", LONG),
	],
	[],
	{ site },
);

export const RegressionBarKeepsTextVisible: Story = {
	name: "회귀: 맞춤 블록의 막대는 앞뒤 문단을 가리지 않고, 제 글도 비킬 자리가 있으면 가리지 않는다",
	render: crowded.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const covered: number[][] = [];
		for (const index of [1, 3, 5, 7]) {
			await putCaret(lineIn(body.children[index]));
			await screen.findByRole("button", { name: "지우기" });
			covered.push(coveredBlocks(body));
		}
		const middleOf = (box: DOMRect | undefined) => box && Math.round(box.top + box.height / 2);
		const bar = document.querySelector('[data-slot="block-bar-place"]')?.getBoundingClientRect();
		// 막대보다 낮은 블록에서는 세로 가운데에 선다.
		expect(middleOf(bar)).toBe(middleOf(drawn(body.children[7] as HTMLElement, "banner")?.getBoundingClientRect()));
		// 마지막 배너는 앞 문단도 제 줄도 가득 차 비킬 곳이 없다. 그때만 제 글에 겹친다.
		expect(covered).toEqual([[], [], [], [7]]);
	},
};

const Lines = ({ children, attrs }: BlockRenderProps<{ source?: string }>) => (
	<div>
		<div data-site="lines" className="whitespace-pre-line">
			{attrs.source}
		</div>
		<div>{children}</div>
	</div>
);

const SOURCE = "첫 줄\n둘째  줄";
const spaced = bodyScene(
	[
		{ id: "math-1", type: "math", attrs: { source: SOURCE } },
		{ id: "note-1", type: "note", attrs: { source: SOURCE }, children: [line("n-1", "안의  글")] },
	],
	[],
	{
		site: {
			blocks: [...(site.blocks ?? []), { type: "note", holds: "blocks" }],
			components: { ...siteComponents, note: Lines } as RenderComponents,
		},
	},
);

export const RegressionKeepsSiteWhitespace: Story = {
	name: "회귀: 사이트 컴포넌트가 정한 줄바꿈과 공백이 편집기에서도 그대로 보인다",
	render: spaced.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		const shown = await Promise.all(["math", "lines"].map((name) => findDrawn(body, name)));
		const styles = [...shown, lineIn(body.children[1])].map((each) => each && getComputedStyle(each).whiteSpace);
		expect(styles).toEqual(["pre-wrap", "pre-line", "pre-wrap"]);
	},
};

const consent = bodyScene([EMPTY_PARAGRAPH], [], {
	site: {
		blocks: [
			{
				type: "consent",
				holds: "nothing",
				attrs: z.object({
					title: z.string().min(1),
					agreed: z.boolean().refine((value) => value, "동의가 필요해요"),
					scope: z.enum(["all", "some"]).refine((value) => value !== "all", "범위를 좁혀 주세요"),
				}),
			},
		],
	},
});

export const RegressionRefusedSubmit: Story = {
	name: "회귀: 거절된 입력은 첫 오류 칸으로 초점을 옮겨 알리고, 켜고 끄는 속성의 오류도 보이며, 한 줄 칸은 Enter로 넣는다",
	render: consent.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await slash("consent");
		const form = within(await screen.findByRole("form", { name: "consent" }));
		const title = form.getByRole("textbox", { name: "title" });
		const agreed = form.getByRole("switch", { name: "agreed" });
		await userEvent.click(form.getByRole("button", { name: "넣기" }));
		await waitFor(() => expect(title).toHaveFocus());
		expect(form.getByRole("alert").textContent).toBe(
			"title: 값을 입력해 주세요, agreed: 동의가 필요해요, scope: 범위를 좁혀 주세요",
		);

		await userEvent.keyboard("약관{Enter}");
		await waitFor(() => expect(agreed).toHaveFocus());
		expect([agreed.getAttribute("aria-invalid"), form.queryByText("동의가 필요해요") !== null]).toEqual(["true", true]);

		await userEvent.click(agreed);
		await userEvent.click(title);
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(form.getByRole("combobox", { name: "scope" })).toHaveFocus());

		await userEvent.click(form.getByRole("combobox", { name: "scope" }));
		await userEvent.click(await screen.findByRole("option", { name: "some" }));
		await userEvent.click(title);
		await userEvent.keyboard("{Enter}");
		await waitFor(() => {
			if (!body.querySelector('[data-monti-custom="consent"]')) throw new Error("블록이 들어가지 않았다");
		});
	},
};

const selected = bodyScene([{ id: "badge-1", type: "badge", attrs: { title: "배지" } }, EMPTY_PARAGRAPH], [], { site });

export const RegressionComposingEscape: Story = {
	name: "회귀: 한글을 조합하는 동안의 Escape는 고른 블록을 놓지 않는다",
	render: selected.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await pick(await findDrawn(body, "badge"));
		await screen.findByRole("button", { name: "지우기" });
		const isSelected = () => body.querySelector("[data-selected]") !== null;
		const pressed = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true };
		body.dispatchEvent(new KeyboardEvent("keydown", { ...pressed, isComposing: true }));
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(isSelected()).toBe(true);
		body.dispatchEvent(new KeyboardEvent("keydown", pressed));
		await waitFor(() => expect(isSelected()).toBe(false));
	},
};
