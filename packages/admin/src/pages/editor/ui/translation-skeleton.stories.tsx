import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { site } from "../../../fixtures/custom-components.tsx";
import { EditorHarness, findBody, line, pressSave, putCaret } from "./story-harness.tsx";
import {
	addPost,
	answerDialog,
	chooseLocale,
	loadedTitle,
	openCard,
	POST_ID,
	pressInBlock,
	seenOf,
	sourceBlock,
	sourcePane,
	translationScene,
} from "./translation-story-scene.tsx";

// 번역 시작 골격과 원문 그대로 넣기(docs/acceptance/admin/pages/editor/translation.md 핵심 요구사항).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Translation skeleton",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const DIVIDER: Block = { id: "ko-hr", type: "divider" };
const startKo = {
	slug: "hello-ko",
	fields: { title: "안녕" },
	blocks: [line("ko-1", "원문 첫 문단"), DIVIDER, line("ko-code", "const x = 1;", "codeBlock")],
};
// 실제 HTTP처럼 새 언어의 빈 작업본 응답에는 body가 없다. 본문 컬렉션이면 그래도 원문 골격을 깐다.
const starting = translationScene({ locale: "en", seed: (fixtures) => addPost(fixtures, { ko: startKo }) });

const blockIdOf = (element: Element | null | undefined) =>
	element?.closest("[data-block-id]")?.getAttribute("data-block-id");

export const StartWithSkeleton: Story = {
	name: "ADM-TRN-30 새 번역을 시작하면 비텍스트 블록은 그대로 복제·연결되고 텍스트 블록은 원문 플레이스홀더로 깔려 입력 후 저장 시 자동 연결된다",
	render: starting.render,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "번역 시작하기" }));
		const body = await findBody(canvasElement);
		const code = await waitFor(() => {
			const found = body.querySelector("pre");
			if (!found) throw new Error("코드 블록이 아직 복제되지 않았다");
			return found;
		});
		const paragraph = body.querySelector("p") as HTMLElement;
		const pane = await sourcePane();
		const sourceDivider = pane.querySelector("hr");
		// ADM-TRN-30.1
		await waitFor(async () =>
			expect({
				copied: [body.querySelector("hr") !== null, code.textContent],
				code: (await sourceBlock("const x = 1;")).ariaLabel,
				divider: [sourceDivider !== null, sourceDivider?.closest('[data-slot="source-block"]') ?? null],
				paragraph: [paragraph.textContent, paragraph.dataset.sourcePlaceholder],
				source: (await sourceBlock("원문 첫 문단")).ariaLabel,
			}).toEqual({
				copied: [true, "const x = 1;"],
				code: "확인함",
				divider: [true, null],
				paragraph: ["", "원문 첫 문단"],
				source: "미확인",
			}),
		);

		await putCaret(paragraph, "start");
		await userEvent.keyboard("First paragraph");
		await within(body).findByText("First paragraph");
		await pressSave(canvasElement);
		const target = blockIdOf(within(body).getByText("First paragraph"));
		// ADM-TRN-30.2
		await waitFor(async () =>
			expect([
				starting.calls("translationStatus.update").at(-1),
				(await sourceBlock("원문 첫 문단")).ariaLabel,
			]).toEqual([{ id: POST_ID, locale: "en", blocks: { "ko-1": { link: target } } }, "확인함"]),
		);
	},
};

const copyKo = {
	slug: "hello-ko",
	fields: { title: "안녕" },
	blocks: [line("ko-new", "새 원문 문단"), line("ko-code", "const v = 2;", "codeBlock")],
};
const copyEn = { slug: "hello-en", fields: { title: "Hello" }, blocks: [line("en-code", "const v = 1;", "codeBlock")] };
const copying = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: copyKo,
			en: copyEn,
			seen: seenOf(copyKo, { "ko-code": { link: "en-code", was: line("ko-code", "const v = 1;", "codeBlock") } }),
		}),
});

/** 마지막 `translationStatus.update`를 부르기 전에 끝난 저장의 수. */
const savesBeforeLastLink = () =>
	copying
		.log()
		.findLast((call) => call.op === "translationStatus.update")
		?.after.filter((op) => op === "entries.update").length ?? 0;

export const CopySourceBlock: Story = {
	name: "ADM-TRN-31 모든 상태의 원문 블록에서 원문을 그대로 넣거나 연결된 번역 블록을 원문으로 덮어쓴다",
	render: copying.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		const updates = () => copying.calls("translationStatus.update");
		await pressInBlock("새 원문 문단", "원문 그대로 넣기");
		const inserted = await within(body).findByText("새 원문 문단");
		// ADM-TRN-31.1
		await waitFor(async () =>
			expect([updates(), savesBeforeLastLink(), (await sourceBlock("새 원문 문단")).ariaLabel]).toEqual([
				[{ id: POST_ID, locale: "en", blocks: { "ko-new": { link: blockIdOf(inserted) } } }],
				1,
				"확인함",
			]),
		);

		await pressInBlock("const v = 2;", "바뀜");
		await userEvent.click(within(await openCard()).getByRole("button", { name: "원문으로 덮어쓰기" }));
		// ADM-TRN-31.2
		await waitFor(async () =>
			expect([
				body.querySelector('[data-block-id="en-code"] pre')?.textContent,
				updates().at(-1),
				savesBeforeLastLink(),
				(await sourceBlock("const v = 2;")).ariaLabel,
			]).toEqual([
				"const v = 2;",
				{ id: POST_ID, locale: "en", blocks: { "ko-code": { link: "en-code" } } },
				2,
				"확인함",
			]),
		);
	},
};

const undoing = translationScene({
	locale: "en",
	delayMs: { "translationStatus.update": 400 },
	seed: (fixtures) => addPost(fixtures, { ko: { ...startKo, blocks: [line("ko-1", "원문 첫 문단")] } }),
});

export const UndoSlotCopy: Story = {
	name: "회귀: 빈 번역 자리에 원문을 그대로 넣고 확인을 적는 중에 되돌리면, 확인을 지우고 원문 플레이스홀더가 돌아온다",
	render: undoing.render,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "번역 시작하기" }));
		const body = await findBody(canvasElement);
		const slot = () => body.querySelector<HTMLElement>("p");
		await waitFor(() => expect(slot()?.dataset.sourcePlaceholder).toBe("원문 첫 문단"));
		await pressInBlock("원문 첫 문단", "원문 그대로 넣기");
		const updates = () => undoing.calls("translationStatus.update");
		await waitFor(() => expect(updates().length).toBe(1));
		const id = blockIdOf(slot());
		await userEvent.click(slot() as HTMLElement);
		await userEvent.keyboard(/Mac|iPhone|iPad/i.test(navigator.platform) ? "{Meta>}z{/Meta}" : "{Control>}z{/Control}");
		await waitFor(() =>
			expect(updates()).toEqual([
				{ id: POST_ID, locale: "en", blocks: { "ko-1": { link: id } } },
				{ id: POST_ID, locale: "en", blocks: { "ko-1": null } },
			]),
		);
		await waitFor(() => expect([slot()?.textContent, slot()?.dataset.sourcePlaceholder]).toEqual(["", "원문 첫 문단"]));
		expect((await sourceBlock("원문 첫 문단")).ariaLabel).toBe("미확인");
	},
};

const discarding = translationScene({
	locale: "en",
	delayMs: { "translationStatus.update": 3000 },
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: copyKo,
			en: copyEn,
			seen: seenOf(copyKo, { "ko-code": { link: "en-code", was: line("ko-code", "const v = 1;", "codeBlock") } }),
		}),
});

export const DiscardDropsQueuedConfirmation: Story = {
	name: "회귀: 덮어쓴 것을 되돌려 확인이 줄에 서 있어도, 고친 글을 버리고 나가면 버린 글도 그 확인도 서버로 보내지 않는다",
	render: discarding.render,
	play: async ({ canvasElement }) => {
		const title = await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		const confirms = () => discarding.log().filter(({ op }) => op === "translationStatus.update");
		await pressInBlock("const v = 2;", "바뀜");
		await userEvent.click(within(await openCard()).getByRole("button", { name: "원문으로 덮어쓰기" }));
		await waitFor(() => expect(confirms()).toHaveLength(1));
		await putCaret(body.querySelector("pre code"));
		await userEvent.keyboard(/Mac|iPhone|iPad/i.test(navigator.platform) ? "{Meta>}z{/Meta}" : "{Control>}z{/Control}");
		await waitFor(() => expect(body.querySelector("pre")).toHaveTextContent("const v = 1;"));
		await userEvent.type(title, " discarded");
		await chooseLocale(/한국어/);
		await answerDialog("나가기");
		await loadedTitle("안녕");
		// 앞 확인의 답이 나간 뒤에 와야, 줄에 선 확인이 버린 글을 저장하려 드는지 볼 수 있다.
		expect(confirms()[0]?.done).toBe(false);
		await waitFor(() => expect(confirms()[0]?.done).toBe(true), { timeout: 5000 });
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect([discarding.calls("entries.update").length, confirms().length]).toEqual([1, 1]);
	},
};

const nestedKo = {
	slug: "hello-ko",
	fields: { title: "안녕" },
	blocks: [
		{ id: "ko-callout", type: "callout", attrs: { tone: "info" }, children: [line("ko-inner", "콜아웃 안의 글")] },
	],
};
const nested = translationScene({
	locale: "en",
	siteBlocks: site,
	seed: (fixtures) => addPost(fixtures, { ko: nestedKo }),
});

export const StartWithCustomContainer: Story = {
	name: "ADM-CBL-20 컨테이너 커스텀 블록이 포함된 원문 글로 번역을 시작하면 컨테이너가 아니라 안쪽 리프 블록이 번역 단위로 연결된다",
	render: nested.render,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "번역 시작하기" }));
		const body = await findBody(canvasElement);
		const inner = () => body.querySelector<HTMLElement>('[data-site="callout"] p');
		// ADM-CBL-20.1
		await waitFor(() =>
			expect([
				body.querySelector<HTMLElement>('[data-site="callout"]')?.dataset.tone,
				inner()?.textContent,
				inner()?.dataset.sourcePlaceholder,
			]).toEqual(["info", "", "콜아웃 안의 글"]),
		);

		await putCaret(inner(), "start");
		await userEvent.keyboard("Inside");
		await within(body).findByText("Inside");
		await pressSave(canvasElement);
		const target = inner()?.dataset.blockId;
		// ADM-CBL-20.2
		await waitFor(async () =>
			expect([
				nested.calls("translationStatus.update"),
				(await sourceBlock("콜아웃 안의 글")).ariaLabel,
				document.querySelectorAll('[data-slot="source-block"]').length,
			]).toEqual([[{ id: POST_ID, locale: "en", blocks: { "ko-inner": { link: target } } }], "확인함", 2]),
		);
	},
};
