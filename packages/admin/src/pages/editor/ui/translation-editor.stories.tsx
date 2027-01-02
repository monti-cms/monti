import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { seoPlugin, summaryCheckPlugin } from "../../../fixtures/plugins.tsx";
import { cancelResize, sliderValue } from "../../../fixtures/pointer-gesture.ts";
import { openStatusPopup } from "../../../fixtures/status-bar.ts";
import { COVER_ID, DRAFT_ID, makeBaseSchema } from "./story-fixtures.ts";
import { EditorHarness, findBody, line, press, pressSave, putCaret } from "./story-harness.tsx";
import {
	addPost,
	answerDialog,
	askInLocaleMenu,
	chooseLocale,
	chooseMissingLocale,
	loadedTitle,
	openCard,
	openLocaleMenu,
	POST_ID,
	pressInBlock,
	pressInCard,
	SPLIT_KEY,
	seenOf,
	sourceBlock,
	sourcePane,
	sourceProseFor,
	titleBox,
	translationScene,
} from "./translation-story-scene.tsx";

// 다국어 글의 언어 관리와 원문 확인(docs/acceptance/admin/pages/editor/translation.md 핵심 요구사항).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Translation",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const quote = (id: string, ...children: Block[]): Block => ({ id, type: "quote", children });
const FRAME = { name: /^언어: / };
/** 닫힌 원문 칸을 여는 상단바 단추(`원문 · 한국어`). */
const OPEN_SOURCE = { name: /^원문 · / };
const inStatusBar = (element: HTMLElement | null) => element?.closest('[data-slot="status-bar"]') != null;
const inTopbar = (element: HTMLElement | null) => element?.closest('[data-slot="editor-topbar"]') != null;

/** 원문 상태 단추와 같은 이름 줄에 선 칸 이름. 단추가 칸 아래가 아니라 이름 바로 옆에 있는지 본다. */
const labelBeside = (trigger: HTMLElement) =>
	trigger.closest('[data-slot="field-source-slot"]')?.parentElement?.querySelector('[data-slot="field-label"]')
		?.textContent;

/** 상세 패널 푸터 공개 분할 단추의 메뉴에서 차례로 고른다(`언어 추가` → `日本語`처럼). */
async function chooseInPublishMenu(...names: string[]) {
	await userEvent.click(await screen.findByRole("button", { name: "공개 및 항목 작업" }));
	for (const name of names) await userEvent.click(await screen.findByRole("menuitem", { name }));
}

/** 칸 옆에 열린 원문 카드. */
const fieldSourceCard = () =>
	waitFor(() => {
		const el = document.querySelector<HTMLElement>('[data-slot="field-source-card"]');
		if (!el) throw new Error("필드 원문 카드가 없다");
		return el;
	});
const KO = {
	slug: "hello-ko",
	fields: { title: "안녕", summary: "짧은 요약" },
	blocks: [line("ko-1", "원문 첫 문단")],
};
const EN = { slug: "hello-en", fields: { title: "Hello" }, blocks: [line("en-1", "First paragraph")] };

const source = translationScene(
	{ site: ["ko", "en", "ja"], seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }) },
	{ site: ["ko", "en", "ja"], id: "new" },
	{ site: ["ko"], id: DRAFT_ID },
);

export const SourceEntryHasOnlyLocaleMenu: Story = {
	name: "ADM-TRN-1 다국어 원문 글에서는 언어 메뉴만 보이고 단일 언어 사이트와 새 글에서는 번역 머리 줄이 보이지 않는다",
	render: source.render,
	play: async ({ canvas }) => {
		await loadedTitle("안녕");
		const translating = () => [
			canvas.queryByRole("button", OPEN_SOURCE),
			canvas.queryByRole("button", { name: /^확인할 일/ }),
			canvas.queryByRole("complementary", { name: "원문" }),
		];
		const menuButton = canvas.queryByRole("button", FRAME);
		// ADM-TRN-1.1
		expect([menuButton?.textContent, inStatusBar(menuButton), ...translating()]).toEqual([
			"한국어",
			true,
			null,
			null,
			null,
		]);

		const menu = within(await openLocaleMenu());
		const rows = menu.getAllByRole("menuitemradio").map((row) => row.textContent);
		const items = menu.getAllByRole("menuitem").map((item) => item.textContent);
		// ADM-TRN-1.2
		expect([rows, items]).toEqual([["초안한국어원문", "초안English"], ["언어 추가"]]);

		source.show(1);
		await loadedTitle("");
		// ADM-TRN-1.3
		expect([canvas.queryByRole("button", FRAME), ...translating()]).toEqual([null, null, null, null]);

		source.show(2);
		await loadedTitle("초안 글");
		// ADM-TRN-1.4
		expect([canvas.queryByRole("button", FRAME), ...translating()]).toEqual([null, null, null, null]);
	},
};

const splitKo = { ...KO, blocks: [line("ko-1", "바뀐 원문 문단"), quote("ko-q", line("ko-q-1", "인용 안 원문"))] };
const split = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: splitKo,
			en: EN,
			seen: seenOf(splitKo, { "ko-1": { link: "en-1", was: line("ko-1", "원문 문단") } }, { unseen: ["summary"] }),
		}),
});

export const SourceAndTranslationSideBySide: Story = {
	name: "ADM-TRN-2 번역 언어 글을 열면 원문 칸과 편집 화면이 나란히 열리고 여닫아도 작성 내용과 되돌리기 이력이 유지된다",
	render: split.render,
	play: async ({ canvas, canvasElement }) => {
		await loadedTitle("Hello");
		await sourceBlock("바뀐 원문 문단");
		// ADM-TRN-2.1
		expect(split.calls("entries.get")).toEqual(
			expect.arrayContaining([
				{ id: POST_ID, locale: "en", draft: true },
				{ id: POST_ID, locale: "ko", draft: true },
			]),
		);
		// ADM-TRN-2.2
		expect([split.calls("translationStatus.get")[0], split.calls("translationStatus.list")[0]]).toEqual([
			{ id: POST_ID, locale: "en" },
			{ id: POST_ID },
		]);

		const pane = await sourcePane();
		const blocks = within(pane).getAllByRole("group");
		const issues = await canvas.findByRole("button", { name: /^확인할 일/ });
		// ADM-TRN-2.3
		expect({
			contents: blocks.map((block) => sourceProseFor(pane, block)?.textContent),
			issues: [inStatusBar(issues), issues.querySelector('[data-slot="status-bar-button-badge"]')?.textContent],
		}).toEqual({ contents: ["안녕", "바뀐 원문 문단", "인용 안 원문"], issues: [true, "3"] });

		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard(" typed");
		const openWhileShown = canvas.queryByRole("button", OPEN_SOURCE);
		await closeSourcePane();
		const open = canvas.getByRole("button", OPEN_SOURCE);
		const openPlace = [inTopbar(open), open === document.activeElement];
		await userEvent.click(open);
		await sourceBlock("바뀐 원문 문단");
		// ADM-TRN-2.4
		expect([
			openWhileShown,
			openPlace,
			canvas.getByRole("button", { name: "원문 닫기" }) === document.activeElement,
			(await findBody(canvasElement)) === body,
			body.textContent,
			canvas.getByRole("button", { name: "되돌리기" }).matches(":disabled"),
		]).toEqual([null, [true, true], true, true, "First paragraph typed", false]);

		const divider = () => canvas.findByRole("separator", { name: "원문 칸 너비 조절" });
		const widthOf = (element: HTMLElement) => Number(element.getAttribute("aria-valuenow"));
		const before = widthOf(await divider());
		(await divider()).focus();
		await userEvent.keyboard("{ArrowRight}");
		const after = await waitFor(async () => {
			const now = widthOf(await divider());
			if (now === before) throw new Error("원문 칸의 너비가 아직 그대로다");
			return now;
		});
		const stored = Math.round(Number(localStorage.getItem(SPLIT_KEY)) * 100);
		split.show(0);
		await sourceBlock("바뀐 원문 문단");
		// ADM-TRN-2.5
		expect([after > before, stored, widthOf(await divider())]).toEqual([true, after, after]);
	},
};

const untranslated = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO }),
});

export const StartTranslation: Story = {
	name: "ADM-TRN-3 번역이 없는 언어로 글을 열면 원문 칸과 번역 시작 안내가 보이고 버튼을 눌러 빈 번역 초안을 시작한다",
	render: untranslated.render,
	play: async ({ canvas, canvasElement }) => {
		const start = await canvas.findByRole("button", { name: "번역 시작하기" });
		const pane = await sourcePane();
		// ADM-TRN-3.1
		expect({
			added: untranslated.calls("entries.addLocale"),
			source: [pane.textContent?.includes("안녕"), pane.textContent?.includes("원문 첫 문단")],
			writes: [canvas.queryByRole("button", { name: "저장" }), canvas.queryByRole("button", { name: "발행하기" })],
		}).toEqual({ added: [], source: [true, true], writes: [null, null] });

		await userEvent.click(start);
		const title = await titleBox();
		const body = await findBody(canvasElement);
		// ADM-TRN-3.2
		expect([untranslated.calls("entries.addLocale"), title.value, body.textContent?.trim()]).toEqual([
			[{ id: POST_ID, locale: "en" }],
			"",
			"",
		]);

		await press("글 설정");
		const slug = await canvas.findByRole<HTMLInputElement>("textbox", { name: "주소" });
		// ADM-TRN-3.3
		expect(slug.value).toBe("hello-ko");
	},
};

const switching = translationScene({
	site: ["ko", "en", "ja"],
	locale: "ko",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
});

export const SwitchAndAddLocale: Story = {
	name: "ADM-TRN-4 언어 메뉴에서 다른 언어로 전환하고 글에 없는 언어를 바로 추가한다",
	render: switching.render,
	play: async () => {
		await loadedTitle("안녕");
		await chooseLocale(/English/);
		await loadedTitle("Hello");
		// ADM-TRN-4.1
		expect(switching.opened()).toEqual([{ id: POST_ID, locale: "en" }]);

		switching.show(0);
		await loadedTitle("안녕");
		await chooseMissingLocale("日本語");
		await loadedTitle("");
		// ADM-TRN-4.2
		expect([switching.calls("entries.addLocale"), switching.opened()]).toEqual([
			[{ id: POST_ID, locale: "ja" }],
			[{ id: POST_ID, locale: "ja" }],
		]);
	},
};

const promoting = translationScene({ locale: "en", seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }) });

export const MakeSourceLocale: Story = {
	name: "ADM-TRN-5 확인 창을 거쳐 현재 언어를 원문 언어로 바꾼다",
	render: promoting.render,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.type(await loadedTitle("Hello"), " edited");
		await canvas.findByText("저장 안 됨");
		const dialog = await askInLocaleMenu("원문 언어로 바꾸기");
		// ADM-TRN-5.1
		expect([
			dialog.textContent?.includes("모든 언어의 원문 확인 기록이 초기화돼요."),
			promoting.calls("entries.setSourceLocale"),
		]).toEqual([true, []]);

		await answerDialog("원문 언어로 바꾸기");
		await waitFor(() => {
			if (canvas.queryByRole("complementary", { name: "원문" })) throw new Error("원문 칸이 아직 열려 있다");
		});
		await openLocaleMenu();
		const english = await screen.findByRole("menuitemradio", { name: /English/ });
		// ADM-TRN-5.2
		expect([promoting.calls("entries.setSourceLocale"), english.textContent]).toEqual([
			[{ id: POST_ID, locale: "en" }],
			"초안English원문",
		]);
		await userEvent.keyboard("{Escape}");

		await pressSave(canvasElement);
		await canvas.findByText("저장됨");
		// ADM-TRN-5.3
		expect([(await titleBox()).value, promoting.calls("entries.update")]).toEqual([
			"Hello edited",
			[expect.objectContaining({ id: POST_ID, locale: "en", fields: { title: "Hello edited" } })],
		]);
	},
};

const AUTOSAVE_MS = 2000;
const removing = translationScene({
	locale: "en",
	autosaveDelayMs: AUTOSAVE_MS,
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN, enState: "changed" }),
});

export const RemoveLocale: Story = {
	name: "ADM-TRN-6 확인 창을 거쳐 현재 번역 언어를 삭제하고 원문 언어로 돌아간다",
	render: removing.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		await putCaret((await findBody(canvasElement)).querySelector("p"));
		await userEvent.keyboard(" typed");
		const dialog = await askInLocaleMenu("이 언어 지우기");
		// ADM-TRN-6.1
		expect([
			dialog.textContent?.includes("이 언어의 발행본도 함께 삭제되고"),
			removing.calls("entries.removeLocale"),
		]).toEqual([true, []]);

		await answerDialog("지우기");
		await loadedTitle("안녕");
		// ADM-TRN-6.2
		expect([removing.calls("entries.removeLocale"), removing.opened(), screen.queryByRole("alertdialog")]).toEqual([
			[{ id: POST_ID, locale: "en" }],
			[{ id: POST_ID, locale: "ko", replace: true }],
			null,
		]);

		await new Promise((resolve) => setTimeout(resolve, AUTOSAVE_MS));
		// ADM-TRN-6.3
		expect(removing.calls("entries.update")).toEqual([]);
	},
};

const quotedEn = { ...EN, blocks: [quote("en-q", line("en-q-1", "Quoted intro")), line("en-2", "Other")] };
const linking = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: quotedEn, seen: seenOf(KO) }),
});

export const LinkAndUnlink: Story = {
	name: "ADM-TRN-7 원문 블록에서 클릭 연결 모드로 번역 본문 블록을 연결하거나 연결을 끊는다",
	render: linking.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		await pressInBlock("원문 첫 문단", "연결");
		await screen.findByText("연결할 번역 블록을 클릭하세요");
		const quotedParagraph = (await findBody(canvasElement)).querySelector("blockquote p") as HTMLElement;
		await userEvent.click(quotedParagraph);
		const updates = () => linking.calls("translationStatus.update");
		// ADM-TRN-7.1
		await waitFor(() =>
			expect([updates(), screen.queryByText("연결할 번역 블록을 클릭하세요")]).toEqual([
				[{ id: POST_ID, locale: "en", blocks: { "ko-1": { link: "en-q-1" } } }],
				null,
			]),
		);
		await putCaret(quotedParagraph);
		const block = async () => {
			const { dataset, ariaLabel } = await sourceBlock("원문 첫 문단");
			return [ariaLabel, dataset.active];
		};
		// ADM-TRN-7.2
		await waitFor(async () => expect(await block()).toEqual(["확인함", "true"]));

		await pressInBlock("원문 첫 문단", "연결 끊기");
		// ADM-TRN-7.3
		await waitFor(async () =>
			expect([updates().at(-1), await block()]).toEqual([
				{ id: POST_ID, locale: "en", blocks: { "ko-1": null } },
				["미확인", undefined],
			]),
		);
	},
};

const codeKo = { ...KO, blocks: [line("ko-code", "npm install", "codeBlock")] };
const excluding = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: codeKo, en: EN, seen: seenOf(codeKo) }),
});

export const ExcludeAndInclude: Story = {
	name: "ADM-TRN-8 원문 블록을 번역 안 함으로 제외하거나 제외를 해제한다",
	render: excluding.render,
	play: async () => {
		const updates = () => excluding.calls("translationStatus.update");
		await pressInBlock("npm install", "번역 안 함");
		// ADM-TRN-8.1
		await waitFor(async () =>
			expect([updates(), (await sourceBlock("npm install")).ariaLabel]).toEqual([
				[{ id: POST_ID, locale: "en", blocks: { "ko-code": { exclude: true } } }],
				"번역 안 함",
			]),
		);

		await pressInBlock("npm install", "제외 해제");
		// ADM-TRN-8.2
		await waitFor(async () =>
			expect([updates().at(-1), (await sourceBlock("npm install")).ariaLabel]).toEqual([
				{ id: POST_ID, locale: "en", blocks: { "ko-code": null } },
				"미확인",
			]),
		);
	},
};

const changedKo = { ...KO, blocks: [line("ko-1", "키를 바로 끄고 새로 만든다"), line("ko-2", "제외한 새 글")] };
const changed = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: changedKo,
			en: EN,
			seen: seenOf(changedKo, {
				"ko-1": { link: "en-1", was: line("ko-1", "키를 지우고 새로 만든다") },
				"ko-2": { exclude: true, was: line("ko-2", "제외한 옛 글") },
			}),
		}),
});

export const ConfirmChangedSource: Story = {
	name: "ADM-TRN-9 원문이 바뀐 블록은 비교 카드에서 기존 연결이나 제외를 유지한 채 확인한다",
	render: changed.render,
	play: async () => {
		const updates = () => changed.calls("translationStatus.update");
		await pressInBlock("키를 바로", "바뀜");
		const card = await openCard();
		const diff = ["removed", "added"].map(
			(change) => card.querySelector(`[data-slot="source-diff-${change}"]`)?.textContent,
		);
		await userEvent.click(within(card).getByRole("button", { name: "확인" }));
		// ADM-TRN-9.1
		await waitFor(async () =>
			expect([diff, updates(), (await sourceBlock("키를 바로")).ariaLabel]).toEqual([
				["지우고", "바로 끄고"],
				[{ id: POST_ID, locale: "en", blocks: { "ko-1": { link: "en-1" } } }],
				"확인함",
			]),
		);

		await pressInCard("제외한 새 글", "확인");
		// ADM-TRN-9.2
		await waitFor(async () =>
			expect([updates().at(-1), (await sourceBlock("제외한 새 글")).ariaLabel]).toEqual([
				{ id: POST_ID, locale: "en", blocks: { "ko-2": { exclude: true } } },
				"번역 안 함",
			]),
		);
	},
};

const pairKo = { ...KO, blocks: [line("ko-1", "첫째 원문")] };
const pairEn = {
	...EN,
	blocks: [line("en-1", "First"), line("en-orphan-keep", "Orphan keep"), line("en-orphan-del", "Orphan delete")],
};
const deletionHandling = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: pairKo,
			en: pairEn,
			seen: seenOf(pairKo, {
				"ko-1": { link: "en-1" },
				"ko-gone-keep": { link: "en-orphan-keep", was: line("ko-gone-keep", "삭제된 이전 원문 하나") },
				"ko-gone-del": { link: "en-orphan-del", was: line("ko-gone-del", "삭제된 이전 원문 둘") },
			}),
		}),
});

/** 본문 맨 앞에서 `count`개의 문단을 지운다. */
async function deleteParagraphs(body: HTMLElement, count: number) {
	for (let left = count; left > 0; left--) {
		const first = body.querySelector("p");
		await putCaret(first, "start");
		window.getSelection()?.extend(body.querySelectorAll("p")[1] as HTMLElement, 0);
		document.dispatchEvent(new Event("selectionchange"));
		await userEvent.keyboard("{Delete}");
	}
}

export const HandleDeletedBlocks: Story = {
	name: "ADM-TRN-10 연결한 번역이 지워지면 원문이 미확인으로 돌아오고, 원문이 지워진 번역 블록은 팝오버에서 유지하거나 삭제한다",
	render: deletionHandling.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		await sourceBlock("첫째 원문");
		const body = await findBody(canvasElement);
		await deleteParagraphs(body, 1);
		const reads = () => deletionHandling.calls("translationStatus.get").length;
		const before = reads();
		await pressSave(canvasElement);
		// ADM-TRN-10.1
		await waitFor(async () =>
			expect([reads() > before, (await sourceBlock("첫째 원문")).ariaLabel]).toEqual([true, "미확인"]),
		);

		const updates = () => deletionHandling.calls("translationStatus.update");
		const removedButtons = await screen.findAllByRole("button", { name: "원문 삭제" });
		await userEvent.click(removedButtons[0] as HTMLElement);
		const keepPreview = await screen.findByText("삭제된 이전 원문 하나");
		await userEvent.click(await screen.findByRole("button", { name: "번역 유지" }));
		// ADM-TRN-10.2
		await waitFor(() =>
			expect([keepPreview.textContent, updates().at(-1), body.textContent?.includes("Orphan keep")]).toEqual([
				"삭제된 이전 원문 하나",
				{ id: POST_ID, locale: "en", blocks: { "ko-gone-keep": null } },
				true,
			]),
		);

		const savesBefore = deletionHandling.calls("entries.update").length;
		const remainingButton = await screen.findByRole("button", { name: "원문 삭제" });
		await userEvent.click(remainingButton);
		await screen.findByText("삭제된 이전 원문 둘");
		await userEvent.click(await screen.findByRole("button", { name: "번역 삭제" }));
		const clearedAfter = async () => {
			await waitFor(() => {
				if (updates().length < 2) throw new Error("원문 삭제 기록을 아직 지우지 않았다");
			});
			const cleared = deletionHandling.log().findLast((call) => call.op === "translationStatus.update");
			return cleared?.after.filter((op) => op === "entries.update").length ?? 0;
		};
		const savedFirst = (await clearedAfter()) > savesBefore;
		// ADM-TRN-10.3
		expect([updates().at(-1), body.textContent?.includes("Orphan delete"), savedFirst]).toEqual([
			{ id: POST_ID, locale: "en", blocks: { "ko-gone-del": null } },
			false,
			true,
		]);
	},
};

const fields = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: KO,
			en: EN,
			seen: seenOf(KO, {}, { unseen: ["title"], fieldsWas: { summary: "아주 긴 요약" } }),
		}),
});

export const ConfirmFields: Story = {
	name: "ADM-TRN-11 원문 제목과 글 설정 필드의 미확인·바뀜 항목을 확인한다",
	render: fields.render,
	play: async ({ canvas }) => {
		const updates = () => fields.calls("translationStatus.update");
		await pressInBlock("안녕", "확인");
		// ADM-TRN-11.1
		await waitFor(async () =>
			expect([updates(), (await sourceBlock("안녕")).ariaLabel]).toEqual([
				[{ id: POST_ID, locale: "en", fields: { title: true } }],
				"확인함",
			]),
		);

		await press("글 설정");
		const changed = await canvas.findByRole("button", { name: "요약 바뀜" });
		const besideLabel = labelBeside(changed);
		await userEvent.click(changed);
		const diff = await fieldSourceCard();
		const compared = ["removed", "added"].map(
			(change) => diff.querySelector(`[data-slot="source-diff-${change}"]`)?.textContent,
		);
		await userEvent.click(within(diff).getByRole("button", { name: "확인" }));
		// ADM-TRN-11.2
		await waitFor(() =>
			expect([besideLabel, compared, updates().at(-1), canvas.queryByRole("button", { name: "요약 바뀜" })]).toEqual([
				"요약",
				["아주 긴", "짧은"],
				{ id: POST_ID, locale: "en", fields: { summary: true } },
				null,
			]),
		);
	},
};

const longKo = {
	...KO,
	blocks: [
		line("ko-1", "바뀐 원문"),
		...Array.from({ length: 30 }, (_, index) => line(`ko-seen-${index}`, `확인한 문단 ${index}`)),
		line("ko-last", "마지막 원문"),
	],
};
const jumping = translationScene({
	locale: "en",
	seed: (fixtures) => {
		const seenBlocks = longKo.blocks.slice(1, -1).map(({ id }) => [id, { exclude: true }] as const);
		addPost(fixtures, {
			ko: longKo,
			en: EN,
			seen: seenOf(
				longKo,
				{ ...Object.fromEntries(seenBlocks), "ko-1": { link: "en-1", was: line("ko-1", "옛 원문") } },
				{ fieldsWas: { summary: "옛 요약" } },
			),
		});
	},
});

/** 원문 칸을 닫는다. */
async function closeSourcePane() {
	await userEvent.click(await screen.findByRole("button", { name: "원문 닫기" }));
	await waitFor(() => {
		if (screen.queryByRole("complementary", { name: "원문" })) throw new Error("원문 칸이 아직 열려 있다");
	});
}

export const JumpFromIssues: Story = {
	name: "ADM-TRN-12 확인할 일 팝업에서 원문 블록 항목을 고르면 팝업을 유지한 채 원문 칸의 해당 블록을 연다",
	render: jumping.render,
	play: async ({ canvas }) => {
		await loadedTitle("Hello");
		await closeSourcePane();
		const popup = await openStatusPopup("확인할 일");
		await userEvent.click(within(popup).getByRole("button", { name: /^본문.*원문 바뀜/ }));
		const card = await openCard();
		// ADM-TRN-12.1
		expect(screen.queryByRole("region", { name: "확인할 일" })).toBe(popup);
		// ADM-TRN-12.2
		expect(canvas.queryByRole("complementary", { name: "원문" })).not.toBeNull();
		// ADM-TRN-12.3
		expect([(await sourceBlock("바뀐 원문")).ariaLabel, card.textContent?.includes("옛")]).toEqual(["원문 바뀜", true]);
	},
};

export const JumpToSettingsFromIssues: Story = {
	name: "ADM-TRN-33 확인할 일 팝업에서 글 설정 원문 항목을 고르면 닫혀 있던 글 설정 패널과 비교 카드를 연다",
	render: jumping.render,
	play: async ({ canvas }) => {
		await loadedTitle("Hello");
		const closed = canvas.queryByRole("region", { name: "글 설정" });
		const popup = await openStatusPopup("확인할 일");
		await userEvent.click(within(popup).getByRole("button", { name: /^요약/ }));
		const panel = await canvas.findByRole("region", { name: "글 설정" });
		// ADM-TRN-33.1
		expect([closed, panel.isConnected]).toEqual([null, true]);
		// ADM-TRN-33.2
		expect((await fieldSourceCard()).textContent?.includes("옛")).toBe(true);
	},
};

const withSeo = translationScene({ plugins: [seoPlugin], seed: (fixtures) => addPost(fixtures, { ko: KO }) });

export const PluginSeesDraft: Story = {
	name: "ADM-TRN-34 편집 화면에서 연 플러그인 팝업은 수정 중인 초안 값을 실시간으로 받는다",
	render: withSeo.render,
	play: async () => {
		const title = await loadedTitle("안녕");
		const popup = await openStatusPopup("SEO");
		await userEvent.clear(title);
		await userEvent.type(title, "새 제목");
		// ADM-TRN-34.1
		await waitFor(() => expect(within(popup).getByText("제목: 새 제목")).toBeVisible());
	},
};

const withDiagnostic = translationScene({
	plugins: [summaryCheckPlugin],
	seed: (fixtures) => addPost(fixtures, { ko: KO }),
});

export const DiagnosticFocusesField: Story = {
	name: "ADM-TRN-35 플러그인이 내보낸 글쓰기 진단은 확인할 일 팝업에 합류하고 누르면 대상 필드로 초점을 옮긴다",
	render: withDiagnostic.render,
	play: async ({ canvas }) => {
		await loadedTitle("안녕");
		const closed = canvas.queryByRole("region", { name: "글 설정" });
		const popup = await openStatusPopup("확인할 일");
		await userEvent.click(within(popup).getByRole("button", { name: /요약이 비어 있어요/ }));
		const panel = await canvas.findByRole("region", { name: "글 설정" });
		// ADM-TRN-35.1
		expect([closed, panel.isConnected]).toEqual([null, true]);
		// ADM-TRN-35.2
		await waitFor(() => expect(document.activeElement).toBe(within(panel).getByRole("textbox", { name: "요약" })));
	},
};

/** `ko` 원문과 `en` 번역이 있는 본문 없는 항목. */
const designTag = (fixtures: Parameters<typeof addPost>[0]) =>
	addPost(fixtures, {
		collection: "tags",
		ko: { slug: "design", fields: { name: "디자인" } },
		en: { slug: "design", fields: { name: "Design" } },
	});

const side = translationScene({
	side: true,
	site: ["ko", "en", "ja"],
	locale: "en",
	seed: designTag,
});

const sideTwo = translationScene({
	side: true,
	locale: "en",
	seed: designTag,
});

export const SidePanelTranslation: Story = {
	name: "ADM-TRN-13 본문이 없는 컬렉션의 상세 패널은 별도 언어 선택기와 상단 요약 없이 필드 옆 배지로 원문을 확인한다",
	render: sideTwo.render,
	play: async ({ canvas }) => {
		const unseen = await canvas.findByRole("button", { name: "이름 미확인" });
		// ADM-TRN-13.1
		expect(canvas.queryByRole("button", FRAME)).toBeNull();
		// ADM-TRN-13.2
		expect(canvas.queryByRole("button", { name: /으로 이동|^확인할 일/ })).toBeNull();

		await userEvent.click(unseen);
		await userEvent.click(within(await fieldSourceCard()).getByRole("button", { name: "확인" }));
		// ADM-TRN-13.3
		await waitFor(() =>
			expect(sideTwo.calls("translationStatus.update")).toEqual([
				{ id: POST_ID, locale: "en", fields: { name: true } },
			]),
		);
	},
};

export const SidePanelAddLocale: Story = {
	name: "ADM-TRN-36 본문이 없는 컬렉션의 상세 패널은 푸터 공개 메뉴에서 없는 언어를 추가한다",
	render: side.render,
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "이름" });
		await chooseInPublishMenu("언어 추가", "日本語");
		// ADM-TRN-36.1
		await waitFor(() => expect(side.calls("entries.addLocale")).toEqual([{ id: POST_ID, locale: "ja" }]));
		// ADM-TRN-36.2
		await waitFor(() => expect(side.opened()).toEqual([{ id: POST_ID, locale: "ja" }]));
	},
};

export const SidePanelSetSource: Story = {
	name: "ADM-TRN-37 본문이 없는 컬렉션의 상세 패널은 푸터 공개 메뉴에서 확인 창을 거쳐 원문 언어를 바꾼다",
	render: sideTwo.render,
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "이름" });
		await chooseInPublishMenu("원문 언어로 바꾸기");
		await answerDialog("원문 언어로 바꾸기");
		// ADM-TRN-37.1
		await waitFor(() => expect(sideTwo.calls("entries.setSourceLocale")).toEqual([{ id: POST_ID, locale: "en" }]));
	},
};

export const SidePanelRemoveLocale: Story = {
	name: "ADM-TRN-38 본문이 없는 컬렉션의 상세 패널은 푸터 공개 메뉴에서 확인 창을 거쳐 현재 번역 언어를 지운다",
	render: sideTwo.render,
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "이름" });
		await chooseInPublishMenu("이 언어 지우기");
		await answerDialog("지우기");
		// ADM-TRN-38.1
		await waitFor(() => expect(sideTwo.calls("entries.removeLocale")).toEqual([{ id: POST_ID, locale: "en" }]));
		// ADM-TRN-38.2
		await waitFor(() => expect(sideTwo.opened()).toEqual([{ id: POST_ID, locale: "ko", replace: true }]));
	},
};

export const SidePanelAddLocaleGuard: Story = {
	name: "ADM-TRN-39 본문이 없는 컬렉션의 상세 패널에서 저장하지 않은 채 언어를 추가하려 하면 이탈 확인을 거친다",
	render: side.render,
	play: async ({ canvas }) => {
		const name = await canvas.findByRole<HTMLInputElement>("textbox", { name: "이름" });
		await userEvent.type(name, " edited");
		await chooseInPublishMenu("언어 추가", "日本語");
		await answerDialog("취소");
		// ADM-TRN-39.1
		expect(side.calls("entries.addLocale")).toEqual([]);
		// ADM-TRN-39.2
		expect(name.value).toBe("Design edited");
	},
};

const sideStart = translationScene({
	side: true,
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { collection: "tags", ko: { slug: "design", fields: { name: "디자인" } } }),
});

/** 상세 패널의 머리 줄. */
const sidePanelHeader = async () => {
	const heading = await screen.findByRole("heading", { name: "디자인" });
	return within(heading.closest('[data-slot="floating-panel-header"]') as HTMLElement);
};

export const SidePanelUntranslated: Story = {
	name: "ADM-TRN-14 본문이 없는 컬렉션의 미번역 항목을 상세 패널로 열면 비활성 입력 폼에 원문 주소와 원문 플레이스홀더를 보여 준다",
	render: sideStart.render,
	play: async ({ canvas }) => {
		const start = await canvas.findByRole("button", { name: "번역 시작하기" });
		const footer = within(start.closest('[data-slot="floating-panel-footer"]') as HTMLElement);
		// ADM-TRN-14.1
		expect(sideStart.calls("entries.addLocale")).toEqual([]);
		// ADM-TRN-14.2
		expect(canvas.getByRole("heading", { name: "디자인" })).toBeVisible();
		// ADM-TRN-14.3
		expect((await sidePanelHeader()).getByText("미번역")).toBeVisible();
		const slug = canvas.getByRole<HTMLInputElement>("textbox", { name: "주소" });
		// ADM-TRN-14.4
		expect([slug.disabled, slug.value]).toEqual([true, "design"]);
		const name = canvas.getByRole<HTMLInputElement>("textbox", { name: "이름" });
		// ADM-TRN-14.5
		expect([name.disabled, name.value, name.placeholder]).toEqual([true, "", "디자인"]);
		// ADM-TRN-14.6
		expect(footer.getByText("원문 · 한국어")).toBeVisible();
		// ADM-TRN-14.7
		expect(footer.getByRole("button", { name: "번역 시작하기" })).toBeVisible();
	},
};

export const SidePanelStart: Story = {
	name: "ADM-TRN-41 본문이 없는 컬렉션의 미번역 상세 패널에서 번역을 시작하면 빈 텍스트 칸과 헤더에 원문 플레이스홀더를 유지한다",
	render: sideStart.render,
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "번역 시작하기" }));
		// ADM-TRN-41.1
		await waitFor(() => expect(sideStart.calls("entries.addLocale")).toEqual([{ id: POST_ID, locale: "en" }]));
		const name = () => canvas.getByRole<HTMLInputElement>("textbox", { name: "이름" });
		// ADM-TRN-41.2
		await waitFor(() => expect([name().disabled, name().value]).toEqual([false, ""]));
		// ADM-TRN-41.3
		await waitFor(() => expect(name().placeholder).toBe("디자인"));
		// ADM-TRN-41.4
		expect(canvas.getByRole("heading", { name: "디자인" })).toBeVisible();
	},
};

const emptyTitle = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: { ...EN, fields: { title: "" } } }),
});

export const EmptyTitleShowsSourceTitle: Story = {
	name: "ADM-TRN-42 번역 글의 제목이 비어 있으면 본문 제목 입력칸에 원문 제목을 플레이스홀더로 보여 준다",
	render: emptyTitle.render,
	play: async () => {
		const title = await loadedTitle("");
		// ADM-TRN-42.1
		expect(title.value).toBe("");
		// ADM-TRN-42.2
		await waitFor(() => expect(title.placeholder).toBe("안녕"));
	},
};

const branchFields = { url: { type: "text" as const, label: "주소 링크" } };
const conditional = translationScene({
	locale: "en",
	seed: (fixtures) => {
		fixtures.schema = {
			...makeBaseSchema({
				from: {
					type: "conditional",
					label: "출처",
					options: { web: { fields: branchFields }, book: { fields: branchFields } },
				},
			}),
			locales: ["ko", "en"],
		};
		addPost(fixtures, {
			ko: { ...KO, fields: { ...KO.fields, from: { option: "web", fields: { url: "https://example.dev" } } } },
			en: { ...EN, fields: { ...EN.fields, from: { option: "web", fields: {} } } },
		});
	},
});

export const ConditionalSourcePlaceholder: Story = {
	name: "회귀: 조건부 필드의 빈 하위 칸은 원문과 같은 선택지일 때만 원문 값을 자리 표시로 보인다",
	render: conditional.render,
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const url = () => canvas.findByRole<HTMLInputElement>("textbox", { name: "주소 링크" });
		await waitFor(async () => expect((await url()).placeholder).toBe("https://example.dev"));
		await userEvent.click(canvas.getByRole("combobox", { name: "출처" }));
		await userEvent.click(await screen.findByRole("option", { name: "book" }));
		await waitFor(async () => expect((await url()).placeholder).toBe(""));
	},
};

const overwriteKo = { ...KO, blocks: [line("ko-1", "새 원문")] };
const overwritten = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: overwriteKo,
			en: { ...EN, blocks: [line("en-1", "Old")] },
			seen: seenOf(overwriteKo, { "ko-1": { link: "en-1", was: line("ko-1", "옛 원문") } }),
		}),
});

export const UndoOverwrite: Story = {
	name: "ADM-TRN-44 원문으로 덮어쓴 직후 되돌리기를 실행하면 번역 본문과 확인 상태를 미확인으로 되돌린다",
	render: overwritten.render,
	play: async ({ canvas, canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		const paragraph = () => body.querySelector('[data-block-id="en-1"]')?.textContent;
		await pressInCard("새 원문", "원문으로 덮어쓰기");
		await waitFor(async () => {
			const seen = [paragraph(), (await sourceBlock("새 원문")).ariaLabel];
			if (seen.join() !== "새 원문,확인함") throw new Error(`아직 덮어쓰지 않았다: ${seen}`);
		});
		const before = overwritten.log().length;

		await userEvent.click(canvas.getByRole("button", { name: "되돌리기" }));
		// ADM-TRN-44.1
		await waitFor(() => expect(paragraph()).toBe("Old"));
		// ADM-TRN-44.2
		await waitFor(() =>
			expect(
				overwritten
					.log()
					.slice(before)
					.filter(({ op }) => op === "entries.update" || op === "translationStatus.update")
					.map(({ op, input }) => (op === "entries.update" ? op : input)),
			).toEqual(["entries.update", { id: POST_ID, locale: "en", blocks: { "ko-1": null } }]),
		);
		// ADM-TRN-44.3
		await waitFor(async () => expect((await sourceBlock("새 원문")).ariaLabel).toBe("미확인"));
	},
};

const table = (id: string, ...rows: string[][]): Block => ({
	id,
	type: "table",
	attrs: { rows: rows.map((cells) => cells.map((cell) => [{ type: "text", text: cell }])) },
});
const tableKo = { ...KO, blocks: [table("ko-t", ["가", "나"], ["다", "라"])] };
const tables = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: tableKo,
			en: { ...EN, blocks: [table("en-t", ["A", "B"], ["C", "D"])] },
			seen: seenOf(tableKo, { "ko-t": { link: "en-t" } }),
		}),
});

export const ActiveTableCell: Story = {
	name: "ADM-TRN-45 연결된 번역 표의 특정 셀에 커서를 두면 원문 표 전체가 아니라 대응하는 셀만 강조한다",
	render: tables.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		const pane = await sourcePane();
		const activeCells = () =>
			Array.from(pane.querySelectorAll("[data-source-active-cell]"), (cell) => cell.textContent?.trim());
		await putCaret(within(body).getByText("C"));
		// ADM-TRN-45.1
		await waitFor(() => expect(activeCells()).toContain("다"));
		// ADM-TRN-45.2
		expect(activeCells()).toEqual(["다"]);
		// ADM-TRN-45.1
		expect(pane.querySelector("[data-source-active]")).toBeNull();
	},
};

const LONG_TOKEN = "WithoutAnySpacesSoItCannotBeBrokenAtAWordBoundary".repeat(3);
const groupedKo = {
	...KO,
	blocks: [
		line("ko-long", LONG_TOKEN),
		quote("ko-q", line("ko-q-1", `인용 https://example.dev/${LONG_TOKEN}`)),
		{ id: "ko-img", type: "image", attrs: { mediaId: COVER_ID } },
	],
};
const grouped = translationScene({
	locale: "en",
	plugins: [summaryCheckPlugin],
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: groupedKo,
			en: { ...EN, blocks: [line("en-1", "First paragraph"), line("en-gone", "Orphan")] },
			seen: seenOf(groupedKo, {
				"ko-long": { link: "en-1", was: line("ko-long", "옛 원문") },
				"ko-gone": { link: "en-gone", was: line("ko-gone", `삭제된 원문 ${LONG_TOKEN}`) },
			}),
		}),
});

/** `확인할 일` 목록의 한 줄: 이름 · 설명 · 갈래 이름의 요소. */
const issueParts = (row: Element) => ({
	label: row.querySelector('[data-slot="popup-list-item-main"]')?.firstElementChild,
	detail: row.querySelector('[data-slot="popup-list-item-detail"]'),
	tag: row.querySelector<HTMLElement>('[data-slot="popup-list-item-tag"]'),
});

export const IssueRowsKeepStatusColumn: Story = {
	name: "회귀: 확인할 일의 긴 본문 글은 오른쪽 상태 칸을 침범하지 않고, 상태마다 선으로 나뉘며, 글 없는 이미지는 이름만 한 줄로 선다",
	render: grouped.render,
	play: async () => {
		await loadedTitle("Hello");
		const popup = await openStatusPopup("확인할 일");
		const list = within(popup).getByRole("list", { name: "확인할 일" });
		await within(list).findByRole("button", { name: /^본문 · 이미지/ });
		const rows = [...list.querySelectorAll('[data-slot="popup-list-item"], [data-slot="popup-list-separator"]')];
		const read = rows.map((row) => {
			if (row.matches('[data-slot="popup-list-separator"]')) return "선";
			const { label, detail, tag } = issueParts(row);
			return [label?.textContent, detail?.textContent, tag?.textContent];
		});
		expect(read).toEqual([
			["본문", LONG_TOKEN, "원문 바뀜"],
			"선",
			["본문", `삭제된 원문 ${LONG_TOKEN}`, "원문 삭제"],
			"선",
			["본문 · 인용", `인용 https://example.dev/${LONG_TOKEN}`, "미확인"],
			["본문 · 이미지", undefined, "미확인"],
			"선",
			["요약이 비어 있어요", undefined, undefined],
		]);

		const pairs = rows.map(issueParts).flatMap(({ detail, tag }) => (detail && tag ? [{ detail, tag }] : []));
		expect(pairs.every(({ detail }) => detail.scrollWidth > detail.clientWidth)).toBe(true);
		for (const { detail, tag } of pairs) {
			expect(detail.getBoundingClientRect().right).toBeLessThan(tag.getBoundingClientRect().left);
		}

		const toneOf = (name: string) => getComputedStyle(within(list).getAllByText(name)[0] as HTMLElement).color;
		const danger = getComputedStyle(await screen.findByRole("button", { name: "원문 삭제" })).color;
		expect(toneOf("원문 삭제")).toBe(danger);
		expect(new Set(["원문 바뀜", "원문 삭제", "미확인"].map(toneOf)).size).toBe(3);
	},
};

export const CancelSourceWidth: Story = {
	name: "ADM-TRN-46 원문 칸 너비 조절을 취소하면 이전 너비와 설정을 보존한다",
	render: split.render,
	play: async ({ canvas }) => {
		await loadedTitle("Hello");
		await sourceBlock("바뀐 원문 문단");
		const grip = await canvas.findByRole("separator", { name: "원문 칸 너비 조절" });
		const before = sliderValue(grip);
		const stored = localStorage.getItem(SPLIT_KEY);
		const widths: [number, boolean][] = [];
		const settings: (string | null)[] = [];
		for (const method of ["escape", "capture"] as const) {
			const ended = await cancelResize(grip, 40, method);
			widths.push([sliderValue(grip), ended]);
			settings.push(localStorage.getItem(SPLIT_KEY));
		}
		const ended = await cancelResize(grip, 40, closeSourcePane);
		await userEvent.click(canvas.getByRole("button", OPEN_SOURCE));
		const reopened = await canvas.findByRole("separator", { name: "원문 칸 너비 조절" });
		widths.push([sliderValue(reopened), ended]);
		settings.push(localStorage.getItem(SPLIT_KEY));
		// ADM-TRN-46.1
		expect(widths).toEqual([
			[before, true],
			[before, true],
			[before, true],
		]);
		// ADM-TRN-46.2
		expect(settings).toEqual([stored, stored, stored]);
	},
};
