import type { MarkRenderProps, RenderComponents } from "@monti-cms/render";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import { z } from "zod";
import type { Block } from "../../../data/types.ts";
import type { AtomicBodyEdit, BodyMode } from "../../../shared/lib/editor-body.ts";
import type {
	EditorMarkActionContext,
	EditorMarkCardProps,
	EditorMarkConfigs,
	EditorMarkDraftViewProps,
	EditorMarkReadViewProps,
} from "../../../shared/lib/editor-marks.ts";
import type { SiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { codeProbe, selectIn } from "./code-story.tsx";
import {
	EditorHarness,
	editorOf,
	findBody,
	focusReturns,
	line,
	press,
	pressEscape,
	selectTextInEditor,
	text,
} from "./story-harness.tsx";
import { addPost, pressInBlock, seenOf, sourcePane, translationScene } from "./translation-story-scene.tsx";

// 본문 전체를 다루는 손잡이(`EditorBodySession`)와 맞춤 마크의 동작 · 카드 · 보기(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/BodySession",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const SECRET = "마크 구성의 비밀 스택";
const RAW = "// note\nconst a = 1;";
const ref = (id: string) => ({ type: "refMark", id });
const code = (id: string, value: string): Block => ({ ...line(id, value, "codeBlock"), attrs: { language: "ts" } });

/** 코드 블록 둘(하나는 상자 안)과 글, 굵게가 섞인 `refMark`가 있는 본문. */
const blocksOf = (side: string): Block[] => [
	code(`${side}-raw`, RAW),
	{ id: `${side}-box`, type: "box", children: [code(`${side}-inner`, "let b;")] },
	line(`${side}-1`, "가리킬 글자와 다음 글자"),
	{
		id: `${side}-2`,
		type: "paragraph",
		content: [text("이미 ", [ref("one")]), text("이은", [ref("one"), { type: "bold" }]), text(" 글")],
	},
];
const KO = { slug: "ref-ko", fields: { title: "원문" }, blocks: blocksOf("ko") };
const EN = { slug: "ref-en", fields: { title: "Refs" }, blocks: blocksOf("en") };

/** 사이트의 코드가 마지막으로 받은 것들. */
const got: {
	action?: EditorMarkActionContext;
	actions: number;
	card?: EditorMarkCardProps;
	draft?: EditorMarkDraftViewProps;
	reads: EditorMarkReadViewProps[];
	cancels: number;
} = { actions: 0, reads: [], cancels: 0 };

const TARGET: Omit<Extract<BodyMode, { kind: "pick-target" }>, "range"> = {
	kind: "pick-target",
	token: "spot",
	label: "가리킬 곳을 고르세요",
	onCancel: () => {
		got.cancels += 1;
	},
};
const refMark: EditorMarkConfigs[string] = {
	label: "가리키기",
	onAction: (context) => {
		got.action = context;
		got.actions += 1;
		context.body.startMode({ ...TARGET, range: context.range });
	},
	Card: (props: EditorMarkCardProps) => {
		got.card = props;
		return (
			<button type="button" onClick={props.remove}>
				전용 카드
			</button>
		);
	},
	DraftView: (props: EditorMarkDraftViewProps) => {
		got.draft = props;
		return <span data-draft-view="">{props.children}</span>;
	},
	ReadView: (props: EditorMarkReadViewProps) => {
		got.reads.push(props);
		return <span data-read-view={props.scope}>{props.children}</span>;
	},
};
const FILLERS = Array.from({ length: 30 }, (_, at) => ({ type: `filler${at}` }));
const REF = { type: "refMark", attrs: z.object({ id: z.string().min(1), nested: z.object({}).optional() }) };
const components = {
	box: ({ children }: { children?: React.ReactNode }) => <div data-box="">{children}</div>,
	refMark: ({ children }: MarkRenderProps) => <cite data-site-mark="">{children}</cite>,
} as RenderComponents;
const probe = codeProbe();
const site: SiteBlocks = {
	blocks: [{ type: "box", holds: "blocks", children: ["codeBlock"] }],
	marks: [REF],
	components,
	editorMarks: { refMark },
	codeEditor: probe.codeEditor,
};
const siteWith = (config: EditorMarkConfigs[string]): SiteBlocks => ({ ...site, editorMarks: { refMark: config } });
const thrower = () => {
	throw new Error(SECRET);
};
let crashedCard: EditorMarkCardProps | null = null;
const crashAfterCapture = (props: EditorMarkCardProps) => {
	crashedCard = props;
	throw new Error(SECRET);
};
const later = () => Promise.resolve(null);
const failing = (
	view: () => never | Promise<null>,
	card: NonNullable<EditorMarkConfigs[string]>["Card"] = view,
): SiteBlocks => siteWith({ onAction: view, Card: card, DraftView: view, ReadView: view });

const seed: Parameters<typeof translationScene>[0]["seed"] = (fixtures) =>
	addPost(fixtures, {
		ko: KO,
		en: EN,
		enState: "changed",
		seen: seenOf(KO, { "ko-raw": { link: "en-raw" }, "ko-inner": { link: "en-inner" } }),
	});
const scene = translationScene(
	...[
		site,
		{ ...site, marks: [...FILLERS, REF] },
		siteWith({ ...refMark, available: () => false }),
		failing(thrower, crashAfterCapture),
		failing(later),
	].map((siteBlocks) => ({ locale: "en", seed, siteBlocks })),
);

const isPublishedView = async () => {
	await press("발행 및 글 작업");
	await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
};
const bar = () => document.querySelector<HTMLElement>('[data-slot="mode-bar"]');
const barShown = (label: string) =>
	waitFor(() => {
		if (!bar()?.textContent?.includes(label)) throw new Error(`막대에 '${label}'이 없다`);
	});
const pressInBar = (name: RegExp) => userEvent.click(within(bar() as HTMLElement).getByRole("button", { name }));
const barGone = () =>
	waitFor(() => {
		if (bar()) throw new Error(`막대가 아직 떠 있다: ${bar()?.textContent}`);
	});
const toolbar = () => screen.queryByRole("toolbar", { name: "서식" });
const shownText = (body: HTMLElement) => editorOf(body).state.doc.toJSON();
/** 마우스를 뗀 뒤나 글쇠를 누른 뒤의 일이 다 끝나기를 기다린다. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
/** 본문 블록 `id`의 첫 글자들을 마우스로 끌어 고른다. */
async function drag(body: HTMLElement, id: string, to: number, { from = 0 } = {}) {
	const element = body.querySelector(`[data-block-id="${id}"]`);
	if (!element) throw new Error(`블록 ${id}가 없다`);
	await fireEvent.mouseDown(element, { button: 0 });
	selectIn(body, id, from, to);
	await fireEvent.mouseUp(element, { button: 0 });
	await settle();
}
/** `selector`로 그려진 글자. 굵게가 섞이면 마크의 요소가 여럿으로 나뉜다. */
const drawnText = (root: HTMLElement, selector: string) =>
	[...root.querySelectorAll(selector)].map((each) => each.textContent).join("");
const enter = (target: HTMLElement, init: KeyboardEventInit = {}) =>
	target.dispatchEvent(
		new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true, ...init }),
	);
/** 다시 그려진 뒤의 손잡이. */
const sessionOf = async () => (await probe.find("en-raw")).body;

/** 다른 구성으로 다시 연 번역 본문. */
async function reopen(at: number): Promise<HTMLElement> {
	const before = document.querySelector('.ProseMirror[contenteditable="true"]');
	delete probe.views["en-raw"];
	scene.show(at);
	await waitFor(() => {
		if (before?.isConnected) throw new Error("앞 화면이 아직 남아 있다");
	});
	return screen.findByRole("textbox", { name: "본문" });
}

export const BodySession: Story = {
	name: "ADM-CBL-29 EditorMarkConfig의 available·onAction·Card·DraftView·ReadView와 EditorBodySession의 원자적 applyEdit·bodyMode·revealBlock이 1회 되돌리기와 오류·입력 격리를 보장한다",
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: scene.render,
	play: async ({ canvasElement }) => {
		const body = await findBody(canvasElement);
		await probe.find("ko-raw");
		const first = shownText(body);

		// 고른 글자로 `onAction`을 부르고, 기다리는 동안에는 막대만 남는다.
		const act = async (name = "가리키기") => {
			selectTextInEditor(canvasElement, "가리킬");
			await press(name);
			await barShown(TARGET.label);
		};
		await act();
		const range = got.action?.range ?? { from: 0, to: 0 };
		// ADM-CBL-29.1
		expect([editorOf(body).state.doc.textBetween(range.from, range.to), got.action?.attrs, toolbar()]).toEqual([
			"가리킬",
			null,
			null,
		]);
		pressEscape();
		await barGone();
		await focusReturns(body);
		await act();
		await pressInBar(/^취소/);
		await barGone();
		await focusReturns(body);
		await act();
		await pressInBlock("가리킬 글자", "연결");
		await barShown("연결할 번역 블록을 클릭하세요");
		// ADM-CBL-29.1
		expect([got.cancels, (await sessionOf()).mode, shownText(body)]).toEqual([3, null, first]);
		(await sessionOf()).startMode({ ...TARGET, range });
		// ADM-CBL-29.1
		await barShown("연결할 번역 블록을 클릭하세요");
		await pressInBar(/^취소/);
		await act();
		editorOf(body).commands.insertContentAt(range.to, "!");
		await barGone();
		// ADM-CBL-29.1
		expect([got.cancels, (await sessionOf()).marksOf("refMark").length, body.textContent?.includes("가리킬!")]).toEqual(
			[4, 1, true],
		);
		editorOf(body).commands.undo();

		// 글자를 고르는 모드: 코드 안 · 걸친 선택 · 조합 중 Enter는 기다리고, 마우스를 떼거나 단추로 확정한다.
		const picked: { from: number; to: number }[] = [];
		const pickProse = async () => {
			(await sessionOf()).startMode({
				kind: "pick-prose",
				label: "글자를 고르세요",
				actionLabel: "연결",
				onPick: (at) => picked.push(at),
			});
			await barShown("글자를 고르세요");
		};
		await pickProse();
		await drag(body, "en-raw", 5);
		await drag(body, "en-1", 0);
		const { doc } = editorOf(body).state;
		editorOf(body).chain().focus().setTextSelection({ from: 3, to: doc.content.size }).run();
		enter(body);
		selectIn(body, "en-1", 0, 3);
		await barShown("연결");
		enter(body, { isComposing: true });
		await settle();
		// ADM-CBL-29.2
		expect([picked, bar() !== null, shownText(body)]).toEqual([[], true, first]);
		await pressInBar(/^연결/);
		await barGone();
		await pickProse();
		await drag(body, "en-1", 4);
		await barGone();
		await pickProse();
		selectIn(body, "en-1", 0, 3);
		enter(body);
		await barGone();
		const texts = picked.map(({ from, to }) => doc.textBetween(from, to));
		// ADM-CBL-29.2
		expect([texts, shownText(body)]).toEqual([["가리킬", "가리킬 ", "가리킬"], first]);

		// 앞의 코드 블록 길이가 바뀌어도 뒤의 블록과 마크까지 한 번에 적히고, 앞서 친 글자와 따로 되돌아온다.
		selectIn(body, "en-1", 13);
		editorOf(body).commands.insertContent("!");
		const typed = shownText(body);
		const edit: AtomicBodyEdit = {
			codeBlocks: [
				{ id: "en-raw", attrs: { lines: [] }, content: [text("const a = 1;")] },
				{ id: "en-inner", attrs: { title: "안쪽" } },
			],
			mark: { type: "refMark", ...range, attrs: { id: "two" } },
		};
		const session = await sessionOf();
		// ADM-CBL-29.2
		expect(session.applyEdit(edit)).toBe(true);
		const written = (await sessionOf()).doc.blocks;
		// ADM-CBL-29.2
		expect([written[0], written[1]?.children?.[0]?.attrs, written[2]?.content?.[0]]).toEqual([
			{ ...code("en-raw", "const a = 1;"), attrs: { language: "ts", lines: [] } },
			{ language: "ts", title: "안쪽" },
			text("가리킬", [ref("two")]),
		]);
		// ADM-CBL-29.2
		expect(session.marksOf("refMark").map(({ from, to, attrs }) => [to - from, attrs])).toEqual([
			[3, { id: "two" }],
			[5, { id: "one" }],
		]);
		editorOf(body).commands.undo();
		// ADM-CBL-29.2
		expect(shownText(body)).toEqual(typed);

		// 저장할 수 없는 것이 하나라도 있으면 아무것도 바꾸지 않는다.
		const mark = { type: "refMark", ...range, attrs: { id: "two" } };
		const whole = editorOf(body).state.doc.content.size;
		const proto = JSON.parse('{ "__proto__": { "x": 1 }, "id": "a" }');
		const sparse: unknown[] = [edit.codeBlocks?.[1]];
		sparse.length = 2;
		const refused: unknown[] = [
			null,
			{},
			{ codeBlocks: "x" },
			{ codeBlocks: sparse },
			{ codeBlocks: [{ id: "없는 블록", attrs: {} }], mark },
			{ codeBlocks: [{ id: "en-1", attrs: {} }], mark },
			{ codeBlocks: [edit.codeBlocks?.[1], edit.codeBlocks?.[1]] },
			{ codeBlocks: [{ id: "en-raw", attrs: proto }] },
			{ codeBlocks: [{ id: "en-raw", attrs: { lines: () => {} } }] },
			{ codeBlocks: [{ id: "en-raw", attrs: {}, content: [{ type: "image" }] }] },
			{ mark: { ...mark, from: 0.5 } },
			{ mark: { ...mark, to: whole + 1 } },
			{ mark: { ...mark, to: mark.from } },
			{ mark: { ...mark, from: 1 } },
			{ mark: { ...mark, type: "unknown" } },
			{ mark: { ...mark, attrs: { id: "" } } },
			{ mark: { ...mark, attrs: proto } },
		];
		// ADM-CBL-29.3
		expect(refused.map((each) => session.applyEdit(each as AtomicBodyEdit))).toEqual(refused.map(() => false));
		const [koBody] = [(await probe.find("ko-raw")).body];
		// ADM-CBL-29.3
		expect([koBody.applyEdit({ codeBlocks: [{ id: "ko-raw", attrs: {} }] }), shownText(body)]).toEqual([false, typed]);

		// 이 본문의 블록에서만 펼치라는 알림이 바깥으로 퍼진다.
		const heard: unknown[] = [];
		const listen = (event: Event) =>
			heard.push([(event.target as Element).closest("[data-block-id]")?.getAttribute("data-block-id"), event]);
		canvasElement.addEventListener("monti:reveal", listen);
		const reveals = [session.revealBlock("en-inner", { start: 1 }), session.revealBlock("ko-inner")];
		canvasElement.removeEventListener("monti:reveal", listen);
		const events = heard.map((each) => each as [string, CustomEvent]).map(([id, { detail }]) => [id, detail]);
		// ADM-CBL-29.2
		expect([reveals, events]).toEqual([[true, false], [["en-inner", { start: 1 }]]]);

		// 커서 카드와 초안 보기는 사이트의 것이고, 닫힌 카드의 쓰기는 버린다.
		selectIn(body, "en-2", 2);
		await screen.findByRole("button", { name: "전용 카드" });
		const card = got.card as EditorMarkCardProps;
		const links = { "ko-raw": "en-raw", "ko-inner": "en-inner" };
		// ADM-CBL-29.2
		expect([
			card.attrs,
			card.range.to - card.range.from,
			got.draft?.blockLinks,
			got.draft?.doc === card.body.doc,
			drawnText(body, "[data-draft-view]"),
		]).toEqual([{ id: "one" }, 5, links, true, "이미 이은"]);
		selectIn(body, "en-1", 0);
		await waitFor(() => {
			if (screen.queryByRole("button", { name: "전용 카드" })) throw new Error("카드가 아직 떠 있다");
		});
		card.remove();
		card.body.startMode({ ...TARGET, range });
		// ADM-CBL-29.3
		expect([card.body.applyEdit(edit), bar(), shownText(body)]).toEqual([false, null, typed]);

		// 원문 칸과 발행본은 저마다의 이름과 이어진 블록을 받는다. 발행본으로 바꾸면 기다리던 것도 끝난다.
		await act();
		const { cancels } = got;
		got.reads.length = 0;
		await isPublishedView();
		await barGone();
		const pane = await sourcePane();
		const published = await waitFor(() => {
			const found = document.querySelector<HTMLElement>('[data-slot="source-split-target"] [data-read-view]');
			if (!found) throw new Error("발행본의 보기가 아직 없다");
			return found;
		});
		const scopeOf = (element: Element | null | undefined) =>
			element?.closest("[data-code-scope]")?.getAttribute("data-code-scope");
		const paneView = pane.querySelector<HTMLElement>("[data-read-view]");
		// ADM-CBL-29.1
		expect(got.cancels).toBe(cancels + 1);
		// ADM-CBL-29.2
		expect([
			published.dataset.readView === scopeOf(published),
			paneView?.dataset.readView === scopeOf(paneView),
			scopeOf(published) !== scopeOf(paneView),
			got.reads.at(-1)?.blockLinks,
		]).toEqual([true, true, true, links]);
		// ADM-CBL-29.3
		expect(session.applyEdit(edit)).toBe(false);

		// 막대에 다 서지 못해 `더 보기`에 든 마크도 같은 일을 한다.
		const wide = await reopen(1);
		const { actions } = got;
		selectTextInEditor(canvasElement, "가리킬");
		await press("더 보기");
		await userEvent.click(await screen.findByRole("button", { name: "가리키기" }));
		await barShown(TARGET.label);
		const again = got.action?.range ?? { from: 0, to: 0 };
		// ADM-CBL-29.1
		expect([got.actions, editorOf(wide).state.doc.textBetween(again.from, again.to)]).toEqual([actions + 1, "가리킬"]);

		await reopen(2);
		selectTextInEditor(canvasElement, "가리킬");
		await screen.findByRole("button", { name: "굵게" });
		// ADM-CBL-29.1
		expect(screen.queryByRole("button", { name: "가리키기" })).toBeNull();

		// 오류를 던지거나 Promise를 돌려주는 구성은 기본 카드 · 글자 · 블로그의 컴포넌트로 물러선다.
		const rejections: unknown[] = [];
		const onRejection = (event: PromiseRejectionEvent) => rejections.push(event.reason);
		window.addEventListener("unhandledrejection", onRejection);
		for (const at of [3, 4]) {
			const failed = await reopen(at);
			selectTextInEditor(canvasElement, "가리킬");
			await press("refMark");
			selectIn(failed, "en-2", 2);
			await screen.findByRole("button", { name: "제거" });
			// ADM-CBL-29.3
			expect([
				drawnText(failed, '[data-monti-mark="refMark"]'),
				drawnText(failed, "[data-site-mark]"),
				drawnText(await sourcePane(), "[data-site-mark]"),
			]).toEqual(["이미 이은", "", "이미 이은"]);
			if (at === 3) {
				const stale = crashedCard;
				// ADM-CBL-29.3
				expect(stale?.body.applyEdit({ codeBlocks: [{ id: "en-raw", attrs: { title: "hijack.ts" } }] })).toBe(false);
			}
		}
		window.removeEventListener("unhandledrejection", onRejection);
		// ADM-CBL-29.3
		expect(rejections).toEqual([]);
	},
};
