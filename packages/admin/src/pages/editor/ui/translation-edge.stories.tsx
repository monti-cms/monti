import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { openStatusPopup } from "../../../fixtures/status-bar.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { EditorPage } from "./editor-page.tsx";
import { COVER_ID, seedFixtures, TAG_ID } from "./story-fixtures.ts";
import {
	clip,
	EditorHarness,
	EditorProviders,
	findBody,
	line,
	press,
	putCaret,
	text,
	uploadFile,
} from "./story-harness.tsx";
import {
	addPost,
	answerDialog,
	askInLocaleMenu,
	chooseLocale,
	chooseMissingLocale,
	loadedTitle,
	OTHER_ID,
	openCard,
	openLocaleMenu,
	POST_ID,
	pressInBlock,
	pressTwice,
	seenOf,
	sourceBlock,
	sourcePane,
	sourceProse,
	sourceProseFor,
	titleBox,
	translationScene,
} from "./translation-story-scene.tsx";

// 다국어 글의 오류 · 겹침 · 이탈 · 보안(docs/acceptance/admin/pages/editor/translation.md 경계 · 방어 검증).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Translation Edge",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const SERVER_ERROR = "서버에 닿지 못했어요. 다시 시도해 주세요.";
const KO = {
	slug: "hello",
	fields: { title: "안녕", summary: "짧은 요약" },
	blocks: [line("ko-1", "첫째 원문"), line("ko-2", "둘째 원문")],
};
const EN = { slug: "hello-en", fields: { title: "Hello" }, blocks: [line("en-1", "First")] };
const startButton = () => screen.findByRole("button", { name: "번역 시작하기" });
const stateOf = async (content: string) => (await sourceBlock(content)).ariaLabel;
/** 본문 끝에 새 문단을 만들고 친다. */
async function typeParagraph(canvasElement: HTMLElement, value: string) {
	const body = await findBody(canvasElement);
	await putCaret(body.querySelector("p:last-of-type"));
	await userEvent.keyboard(`{Enter}${value}`);
	await within(body).findByText(value);
}

const unreadable = translationScene(
	{ locale: "en" },
	{
		locale: "en",
		seed: (fixtures) => addPost(fixtures, { ko: KO }),
		failOn: {
			"entries.get": (input) => ((input as { locale?: string }).locale === "en" ? "NOT_FOUND" : "INTERNAL_ERROR"),
		},
	},
	{ locale: "fr", seed: (fixtures) => addPost(fixtures, { ko: KO }) },
);

export const UntranslatedFailures: Story = {
	name: "ADM-TRN-15 미번역 조회 시 원문도 없거나 조회가 실패하거나 스키마 밖 언어면 알맞은 오류·안내를 보여 준다",
	render: unreadable.render,
	play: async ({ canvas }) => {
		// ADM-TRN-15.1
		expect(await canvas.findByText("글을 찾을 수 없어요")).toBeVisible();

		unreadable.show(1);
		// ADM-TRN-15.2
		expect(await canvas.findByRole("button", { name: "다시 시도" })).toBeVisible();

		unreadable.show(2);
		await sourcePane();
		// ADM-TRN-15.3
		expect(canvas.queryByRole("button", { name: "번역 시작하기" })).toBeNull();
	},
};

const colliding = translationScene(
	{
		locale: "en",
		seed: (fixtures) => {
			addPost(fixtures, { ko: KO });
			addPost(fixtures, { id: OTHER_ID, ko: { ...KO, slug: "other" }, en: { ...EN, slug: "hello" } });
		},
	},
	{ locale: "en", seed: (fixtures) => addPost(fixtures, { ko: KO }) },
);

export const StartAfterConflict: Story = {
	name: "ADM-TRN-16 새 번역 시작 시 주소가 다른 글과 겹치면 빈 주소로 시작하고 이미 번역이 생겼으면 그 번역을 연다",
	render: colliding.render,
	play: async () => {
		const sincePress = async () => {
			const start = await startButton();
			const before = colliding.log().length;
			await userEvent.click(start);
			await titleBox();
			const steps = colliding.log().slice(before);
			const last = steps.findLastIndex((call) => call.op === "entries.addLocale");
			return steps.slice(0, Math.max(last + 1, 2)).map(({ op, input }) => [op, input]);
		};
		const add = ["entries.addLocale", { id: POST_ID, locale: "en" }];
		const read = ["entries.get", { id: POST_ID, locale: "en", draft: true }];
		const collided = await sincePress();
		const notice = await screen.findByText("같은 주소를 쓰는 글이 있어 주소를 비워 두었어요");
		// ADM-TRN-16.1
		expect([collided, notice.isConnected]).toEqual([
			[add, read, ["entries.addLocale", { id: POST_ID, locale: "en", slug: null }]],
			true,
		]);

		colliding.show(1);
		await startButton();
		const { entries } = colliding.elsewhere();
		const made = await entries.addLocale({ id: POST_ID, locale: "en" });
		await entries.update({
			id: POST_ID,
			locale: "en",
			fields: { title: "Made elsewhere" },
			expected_updated_at: made.updated_at,
		});
		const opened = await sincePress();
		// ADM-TRN-16.2
		expect([opened, (await loadedTitle("Made elsewhere")).isConnected]).toEqual([[add, read], true]);
	},
};

const saving = translationScene(
	{
		locale: "en",
		seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
		delayMs: { "entries.update": 100 },
	},
	{
		locale: "en",
		seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
		failOn: { "entries.update": "INTERNAL_ERROR" },
	},
);

export const SaveBeforeLink: Story = {
	name: "ADM-TRN-17 아직 저장하지 않은 새 번역 블록과 연결하면 먼저 저장한 뒤 연결하고, 저장이 실패하면 연결하지 않는다",
	render: saving.render,
	play: async ({ canvasElement }) => {
		const linked = saving.calls;
		await loadedTitle("Hello");
		await typeParagraph(canvasElement, "Brand new");
		await pressInBlock("첫째 원문", "연결");
		await userEvent.click(await within(await findBody(canvasElement)).findByText("Brand new"));
		await waitFor(async () => {
			if ((await stateOf("첫째 원문")) !== "확인함") throw new Error("아직 연결되지 않았다");
		});
		const writes = saving.log().filter(({ op }) => /^(entries|translationStatus)\.update$/.test(op));
		const [saved] = linked("entries.update") as { body: { blocks: Block[] } }[];
		// ADM-TRN-17.1
		expect(
			writes.map(({ op, input, after }) => [
				op,
				(input as { blocks?: unknown }).blocks,
				after.includes("entries.update"),
			]),
		).toEqual([
			["entries.update", undefined, false],
			["translationStatus.update", { "ko-1": { link: saved?.body.blocks.at(-1)?.id } }, true],
		]);

		saving.show(1);
		await loadedTitle("Hello");
		await typeParagraph(canvasElement, "Never saved");
		await pressInBlock("첫째 원문", "연결");
		await userEvent.click(await within(await findBody(canvasElement)).findByText("Never saved"));
		await screen.findByText(SERVER_ERROR);
		// ADM-TRN-17.2
		expect([linked("entries.update").length, linked("translationStatus.update"), await stateOf("첫째 원문")]).toEqual([
			1,
			[],
			"미확인",
		]);
	},
};

const cancellingLink = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
});

export const CancelLinkingMode: Story = {
	name: "ADM-TRN-18 클릭 연결 모드에서 취소하거나 Esc 키를 누르면 연결 기록 없이 해제된다",
	render: cancellingLink.render,
	play: async () => {
		await loadedTitle("Hello");
		await pressInBlock("첫째 원문", "연결");
		await screen.findByText("연결할 번역 블록을 클릭하세요");
		const bar = document.querySelector<HTMLElement>('[data-slot="mode-bar"]') as HTMLElement;
		const floating = bar.closest('[data-slot="source-split-floating"]') !== null;
		await userEvent.click(within(bar).getByRole("button", { name: /^취소/ }));
		// 판 아래 가운데에 뜬 막대가 열리고, `취소`로 닫힌다.
		// ADM-TRN-18.1
		await waitFor(async () =>
			expect([
				floating,
				screen.queryByText("연결할 번역 블록을 클릭하세요"),
				cancellingLink.calls("translationStatus.update"),
				document.activeElement === within(await sourceBlock("첫째 원문")).getByRole("button", { name: "연결" }),
			]).toEqual([true, null, [], true]),
		);

		await pressInBlock("첫째 원문", "연결");
		await screen.findByText("연결할 번역 블록을 클릭하세요");
		(document.querySelector('[data-slot="mode-bar"] button') as HTMLElement).focus();
		await userEvent.keyboard("{Escape}");
		// ADM-TRN-18.2
		await waitFor(async () =>
			expect([
				screen.queryByText("연결할 번역 블록을 클릭하세요"),
				cancellingLink.calls("translationStatus.update"),
				document.activeElement === within(await sourceBlock("첫째 원문")).getByRole("button", { name: "연결" }),
			]).toEqual([null, [], true]),
		);
	},
};

const leaving = translationScene({
	site: ["ko", "en", "ja"],
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
	uploadTransport: () => new Promise(() => {}),
});

export const AskBeforeLeaving: Story = {
	name: "ADM-TRN-19 미저장 변경이나 파일 업로드 중에 언어를 바꾸거나 추가하려 하면 이탈 확인을 거친다",
	render: leaving.render,
	play: async ({ canvasElement }) => {
		const added = () => leaving.calls("entries.addLocale");
		await userEvent.type(await loadedTitle("Hello"), " edited");
		await chooseLocale(/한국어/);
		await answerDialog("취소");
		const kept = [(await titleBox()).value, leaving.opened().length];
		await chooseLocale(/한국어/);
		await answerDialog("나가기");
		await loadedTitle("안녕");
		// ADM-TRN-19.1
		expect([kept, leaving.opened()]).toEqual([["Hello edited", 0], [{ id: POST_ID, locale: "ko" }]]);

		leaving.show(0);
		await userEvent.type(await loadedTitle("Hello"), " edited");
		await chooseMissingLocale("日本語");
		await answerDialog("취소");
		const cancelled = [...added()];
		await chooseMissingLocale("日本語");
		await answerDialog("나가기");
		await loadedTitle("");
		// ADM-TRN-19.2
		expect([cancelled, added()]).toEqual([[], [{ id: POST_ID, locale: "ja" }]]);

		leaving.show(0);
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		const files = new DataTransfer();
		files.items.add(uploadFile("slow.png", "image/png"));
		clip(body, "paste", files);
		await within(body).findByRole("progressbar", { name: "올리는 중" });
		await chooseLocale(/한국어/);
		// ADM-TRN-19.3
		expect(await screen.findByRole("alertdialog")).toHaveTextContent("올리는 중인 파일이 글에 들어가지 않아요.");
	},
};

const published = translationScene({
	site: ["ko", "en", "ja"],
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN, enState: "changed" }),
});

export const PublishedViewReadsSource: Story = {
	name: "ADM-TRN-20 발행본 보기에서는 원문 칸을 읽기 전용으로 유지하고 번역 쓰기 도구는 숨긴다",
	render: published.render,
	play: async ({ canvas }) => {
		await press("글 설정");
		const tools = () => [
			canvas.queryAllByRole("button", { name: /^(연결|번역 안 함|확인)/ }).length > 0,
			canvas.queryByRole("button", { name: /^확인할 일/ }) !== null,
			canvas.queryByRole("button", { name: "요약 미확인" }) !== null,
		];
		await canvas.findByRole("button", { name: "요약 미확인" });
		const before = tools();
		await press("발행 및 글 작업");
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행본 보기" }));
		await waitFor(() => {
			if (canvas.queryByRole("button", { name: "요약 미확인" })) throw new Error("아직 작업본을 보고 있다");
		});
		const [writes, summary, fieldConfirm] = tools();
		const pane = await sourcePane();
		// ADM-TRN-20.1
		expect([before[0], writes, pane.textContent?.includes("첫째 원문")]).toEqual([true, false, true]);
		// ADM-TRN-20.2
		expect([before.slice(1), summary, fieldConfirm]).toEqual([[true, true], false, false]);

		const menu = await openLocaleMenu();
		// ADM-TRN-20.3
		expect([within(menu).getAllByRole("menuitemradio").length, within(menu).queryAllByRole("menuitem").length]).toEqual(
			[2, 0],
		);
	},
};

const AUTOSAVE_MS = 1500;
const failing = { seed: (fixtures: Parameters<typeof addPost>[0]) => addPost(fixtures, { ko: KO, en: EN }) };
const twice = translationScene(
	{
		locale: "en",
		seed: (fixtures) => addPost(fixtures, { ko: KO }),
		delayMs: { "entries.addLocale": 200 },
		failOn: { "entries.addLocale": "INTERNAL_ERROR" },
	},
	{
		...failing,
		locale: "en",
		delayMs: { "entries.setSourceLocale": 200 },
		failOn: { "entries.setSourceLocale": "INTERNAL_ERROR" },
	},
	{
		...failing,
		locale: "en",
		autosaveDelayMs: AUTOSAVE_MS,
		delayMs: { "entries.removeLocale": 200 },
		failOn: { "entries.removeLocale": "INTERNAL_ERROR" },
	},
);

export const OneRequestPerAction: Story = {
	name: "ADM-TRN-21 번역 추가·변경·삭제 요청 중 중복 클릭을 막고 실패 시 오류를 알리며 편집 내용을 유지한다",
	render: twice.render,
	play: async ({ canvas }) => {
		const failed = async (op: string) => {
			await screen.findByText(SERVER_ERROR);
			return twice.calls(op).length;
		};
		const confirmTwice = async (item: string, confirm: string) =>
			pressTwice(within(await askInLocaleMenu(item)).getByRole("button", { name: confirm }));

		pressTwice(await startButton());
		const counts = [await failed("entries.addLocale")];
		twice.show(1);
		await loadedTitle("Hello");
		await confirmTwice("원문 언어로 바꾸기", "원문 언어로 바꾸기");
		counts.push(await failed("entries.setSourceLocale"));
		twice.show(2);
		await userEvent.type(await loadedTitle("Hello"), " edited");
		await confirmTwice("이 언어 지우기", "지우기");
		counts.push(await failed("entries.removeLocale"));
		// ADM-TRN-21.1
		expect(counts).toEqual([1, 1, 1]);

		await answerDialog("취소");
		const kept = (await titleBox()).value;
		await canvas.findByText("저장됨", {}, { timeout: AUTOSAVE_MS * 3 });
		// ADM-TRN-21.2
		expect([kept, twice.calls("entries.update")]).toEqual([
			"Hello edited",
			[expect.objectContaining({ id: POST_ID, locale: "en", fields: { title: "Hello edited" } })],
		]);
	},
};

/** 첫째 원문 블록의 확인만 늦게 `NOT_FOUND`로 거절한다. */
const rejectFirstBlock = (client: AdminClient): AdminClient => ({
	...client,
	translationStatus: {
		...client.translationStatus,
		update: async (input) => {
			if (!input.blocks?.["ko-1"]) return client.translationStatus.update(input);
			await new Promise((resolve) => setTimeout(resolve, 600));
			throw new AdminClientError("NOT_FOUND", "블록이 없다");
		},
	},
});
const parallel = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
	override: rejectFirstBlock,
});

export const ConfirmBlocksInParallel: Story = {
	name: "ADM-TRN-22 같은 원문 블록 확인의 중복 클릭은 막되 다른 블록 확인은 허용하고, 실패 시 편집 내용을 유지한다",
	render: parallel.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		const excludeBtn = async (content: string) =>
			within(await sourceBlock(content)).findByRole("button", { name: "번역 안 함" });
		const [first, second] = [await excludeBtn("첫째 원문"), await excludeBtn("둘째 원문")];
		pressTwice(first);
		second.click();
		const sent = () => parallel.calls("translationStatus.update").map((input) => (input as { blocks: unknown }).blocks);
		await waitFor(async () => {
			if ((await stateOf("둘째 원문")) !== "번역 안 함") throw new Error("둘째 블록이 아직 제외되지 않았다");
		});
		const failedYet = screen.queryByText("찾을 수 없어요.") !== null;
		// ADM-TRN-22.1
		expect([sent(), failedYet]).toEqual([[{ "ko-1": { exclude: true } }, { "ko-2": { exclude: true } }], false]);

		await putCaret(body.querySelector("p"));
		await userEvent.keyboard(" typed");
		const notice = await screen.findByText("찾을 수 없어요.");
		// ADM-TRN-22.2
		expect([notice.isConnected, body.textContent, await stateOf("첫째 원문")]).toEqual([true, "First typed", "미확인"]);
	},
};

/** 조건에 맞는 첫 부름만 실패한다. */
function failOnce(matches: (input: unknown) => boolean) {
	let failed = false;
	return (input: unknown) => {
		if (failed || !matches(input)) return undefined;
		failed = true;
		return "INTERNAL_ERROR" as const;
	};
}
const isSource = (input: unknown) => (input as { locale?: string }).locale === "ko";
const recovering = translationScene(
	{ ...failing, locale: "en", failOn: () => ({ "entries.get": failOnce(isSource) }) },
	{ ...failing, locale: "en", failOn: () => ({ "translationStatus.get": failOnce(() => true) }) },
);

export const RetrySource: Story = {
	name: "ADM-TRN-23 원문이나 번역 상태 조회가 실패해도 번역 편집은 유지되고 원문 칸에서 다시 시도할 수 있다",
	render: recovering.render,
	play: async ({ canvasElement }) => {
		const recover = async () => {
			await loadedTitle("Hello");
			const alert = await within(await sourcePane()).findByRole("alert");
			const body = await findBody(canvasElement);
			await putCaret(body.querySelector("p"));
			await userEvent.keyboard(" typed");
			const edited = body.textContent;
			await userEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
			const state = await waitFor(async () => {
				const found = await stateOf("첫째 원문");
				if (found !== "미확인") throw new Error("확인 상태가 아직 없다");
				return found;
			});
			return { edited, notice: alert.textContent, loaded: [state, body.textContent] };
		};
		const source = await recover();
		recovering.show(1);
		const status = await recover();
		// ADM-TRN-23.1
		expect([source.edited, status.edited]).toEqual(["First typed", "First typed"]);
		const notice = "원문을 불러오지 못했어요다시 시도";
		const loaded = ["미확인", "First typed"];
		// ADM-TRN-23.2
		expect([source, status]).toEqual([
			expect.objectContaining({ notice, loaded }),
			expect.objectContaining({ notice, loaded }),
		]);
	},
};

const linkTo = (label: string, href: string) => text(label, [{ type: "link", href }]);
const linked = {
	...KO,
	blocks: [
		{
			...line("ko-1", "링크 "),
			content: [
				linkTo("안전한 곳", "https://example.dev"),
				text(" "),
				linkTo("스크립트", "javascript:alert(1)"),
				text(" "),
				linkTo("다른 서버", "//evil.test"),
			],
		},
	],
};
const unsafe = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: linked, en: EN }),
});

export const UnsafeLinksArePlainText: Story = {
	name: "ADM-TRN-24 원문 본문에 들어 있는 위험한 링크 주소는 클릭할 수 없는 일반 글자로 그린다",
	render: unsafe.render,
	play: async () => {
		const block = await sourceProse("안전한 곳");
		const anchors = [...block.querySelectorAll("a")];
		// ADM-TRN-24.1
		expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute("href")])).toEqual([
			["안전한 곳", "https://example.dev"],
		]);
		// ADM-TRN-24.2
		expect(
			["스크립트", "다른 서버"].map((label) => within(block).getByText(label, { exact: false }).closest("[href]")),
		).toEqual([null, null]);
	},
};

// 아래는 검토에서 찾은 결함의 회귀 스토리다.

const reopening = { goTo: (_: string) => {}, missed: 0 };
/** 없는 언어를 읽은 횟수를 센다. */
const countMissed = (client: AdminClient): AdminClient => ({
	...client,
	entries: {
		...client.entries,
		get: (input) =>
			client.entries.get(input).catch((error: unknown) => {
				reopening.missed += 1;
				throw error;
			}),
	},
});

/** 주소의 언어만 바뀌는 편집 화면. 조회 캐시는 그대로 이어진다. */
function Reopened() {
	const [client] = useState(() => countMissed(seedFixtures((fixtures) => addPost(fixtures, { ko: KO, en: EN }))));
	const [locale, setLocale] = useState("en");
	reopening.goTo = setLocale;
	return (
		<EditorProviders client={client}>
			<EditorPage
				collection="posts"
				id={POST_ID}
				locale={locale}
				autosaveDelayMs={600_000}
				onBack={fn()}
				onOpenEntry={(next) => setLocale(next.locale ?? "ko")}
			/>
		</EditorProviders>
	);
}

export const ReopenRemovedLocale: Story = {
	name: "회귀: 지운 언어를 다시 열면 지운 글이 되살아나지 않고 번역 시작 안내가 보인다",
	render: () => <Reopened />,
	play: async () => {
		await loadedTitle("Hello");
		await askInLocaleMenu("이 언어 지우기");
		await answerDialog("지우기");
		await loadedTitle("안녕");
		const before = reopening.missed;
		reopening.goTo("en");
		// 다시 읽은 답이 화면에 닿은 뒤를 본다. 그 전에는 지우고 나서 남은 오류 때문에 시작 안내가 잠깐 보일 수 있다.
		await waitFor(() => expect(reopening.missed).toBeGreaterThan(before));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect([
			screen.queryByRole("button", { name: "번역 시작하기" }) !== null,
			screen.queryByRole("textbox", { name: "제목" }),
			screen.queryByText("First"),
		]).toEqual([true, null, null]);
	},
};

const FOOTNOTES: Block[] = [
	{ ...line("ko-1", "본문"), content: [text("본문"), { type: "footnoteRef", id: "ko-fn" }] },
	line("ko-callout", "알림 글", "callout"),
	line("ko-fn", "각주 글", "footnote"),
];
const plain = translationScene(
	{
		locale: "en",
		seed: (fixtures) => addPost(fixtures, { ko: { ...KO, blocks: FOOTNOTES }, en: EN }),
		failOn: { "translationStatus.get": "INTERNAL_ERROR" },
	},
	{ locale: "en", seed: (fixtures) => addPost(fixtures, { ko: { ...KO, blocks: FOOTNOTES } }) },
);

export const PlainSourceKeepsEverything: Story = {
	name: "회귀: 번역 전이나 상태를 읽지 못한 원문에서도 맞춤 블록이 보이고 각주가 주소를 바꾸는 링크가 되지 않는다",
	render: plain.render,
	play: async () => {
		// 맞춤 블록은 종류와 글로, 각주는 번호와 글로 보인다. 각주 표시를 누르면 주소를 바꾸지 않고 각주로 초점이 간다.
		const read = async () => {
			const pane = await sourcePane();
			const shown = await waitFor(() => {
				const raw = pane.querySelector("[data-monti-raw-block]")?.textContent;
				const note = pane.querySelector('[data-slot="footnote-item"]')?.textContent;
				if (!raw || !note) throw new Error("원문 칸 본문이 아직 그려지지 않았다");
				return [raw, note];
			});
			const hash = window.location.hash;
			await userEvent.click(within(pane).getByRole("link", { name: "각주 1" }));
			const back = within(pane).getByRole("button", { name: "각주 1의 본문 자리로" });
			await waitFor(() => expect(document.activeElement).toBe(back));
			return [...shown, window.location.hash === hash];
		};
		await loadedTitle("Hello");
		const withoutStatus = await read();
		plain.show(1);
		await startButton();
		expect([withoutStatus, await read()]).toEqual(Array(2).fill(["[callout] 알림 글", "1.각주 글", true]));
	},
};

const item = (id: string, value: string, attrs?: Block["attrs"]): Block => ({
	id,
	type: "listItem",
	children: [line(`${id}-p`, value)],
	...(attrs ? { attrs } : {}),
});
const listed = {
	...KO,
	blocks: [
		{ id: "ul", type: "bulletList", children: [item("ul-1", "점 항목")] },
		{ id: "ol", type: "orderedList", attrs: { start: 3 }, children: [item("ol-1", "셋째"), item("ol-2", "넷째")] },
		{
			id: "todo",
			type: "checklist",
			children: [item("todo-1", "끝낸 일", { checked: true }), item("todo-2", "남은 일", { checked: false })],
		},
		{ id: "file", type: "file", attrs: { url: "https://example.dev/guide.pdf", label: "안내서" } },
		{ id: "bad-file", type: "file", attrs: { url: "javascript:alert(1)", label: "위험한 파일" } },
		{ id: "media-file", type: "file", attrs: { mediaId: COVER_ID } },
	],
};
const detached = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: listed, en: EN }),
});

export const ListMarkersAndFiles: Story = {
	name: "회귀: 원문 칸의 목록 항목에 점 · 번호 · 체크 표시가 보이고, 파일은 새 창으로 열린다",
	render: detached.render,
	play: async () => {
		// 점 · 번호는 글자가 아니라 편집기 목록과 같은 `list-style` 표시다.
		const bullet = (await sourceProse("점 항목")).closest("li");
		const bulletStyle = bullet && [getComputedStyle(bullet).display, getComputedStyle(bullet).listStyleType];
		const third = await sourceProse("셋째");
		const ordered = third.closest("ol");
		const orderedItems = [...(ordered?.querySelectorAll(":scope > li") ?? [])].map((li) => li.textContent);
		const orderedStyle = ordered && [ordered.getAttribute("start"), getComputedStyle(ordered).listStyleType];
		const checkStates = await Promise.all(
			["끝낸 일", "남은 일"].map(async (content) => {
				const prose = await sourceProse(content);
				const box = prose.closest("li, .node-taskItem")?.querySelector('[role="checkbox"]');
				return [prose.textContent, box?.getAttribute("aria-checked")];
			}),
		);
		expect([bulletStyle, orderedStyle, orderedItems, checkStates]).toEqual([
			["list-item", "disc"],
			["3", "decimal"],
			["셋째", "넷째"],
			[
				["끝낸 일", "true"],
				["남은 일", "false"],
			],
		]);

		const linkOf = async (label: string) => {
			const link = (await sourceProse(label)).querySelector("a[href]");
			return link && ["href", "target", "rel"].map((name) => link.getAttribute(name));
		};
		const safely = ["_blank", "noopener noreferrer"];
		expect([await linkOf("안내서"), await linkOf("위험한 파일"), await linkOf("cover-hero.png")]).toEqual([
			["https://example.dev/guide.pdf", ...safely],
			null,
			["/fixture-media/picture-1.svg", ...safely],
		]);
	},
};

const openIssues = () => openStatusPopup("확인할 일");
const issueRow = (popup: HTMLElement, name: RegExp) => within(popup).getByRole("button", { name });

const tagged = { ...KO, fields: { ...KO.fields, tags: [TAG_ID] }, blocks: [] };
const filled = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: tagged,
			en: { ...EN, fields: { title: "Hello", tags: [TAG_ID] } },
			seen: seenOf(tagged, {}, { unseen: ["tags"] }),
		}),
});

export const JumpToFilledTags: Story = {
	name: "회귀: 이미 고른 값이 있는 태그로 바로 가면 값을 지우는 단추가 아니라 입력 칸에 초점이 간다",
	render: filled.render,
	play: async ({ canvas }) => {
		await loadedTitle("Hello");
		await userEvent.click(issueRow(await openIssues(), /^태그/));
		await waitFor(() => expect(canvas.getByRole("combobox", { name: "태그" })).toHaveFocus());
	},
};

const refreshing = translationScene({
	locale: "en",
	seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN }),
});

export const ConfirmRereadsSource: Story = {
	name: "회귀: 원문 확인이 되든 거절되든, 그사이 다른 곳에서 고친 원문을 다시 읽어 보인다",
	render: refreshing.render,
	play: async () => {
		await sourceBlock("첫째 원문");
		const rewrite = async (blocks: Block[]) => {
			const { entries } = refreshing.elsewhere();
			const { updated_at } = await entries.get({ id: POST_ID, locale: "ko", draft: true });
			const expected_updated_at = updated_at;
			await entries.update({ id: POST_ID, locale: "ko", body: { blocks }, expected_updated_at });
		};
		const contents = async () => {
			const pane = await sourcePane();
			return within(pane)
				.getAllByRole("group")
				.map((block) => sourceProseFor(pane, block)?.textContent);
		};

		await rewrite([line("ko-1", "고친 원문"), line("ko-2", "둘째 원문")]);
		await pressInBlock("첫째 원문", "번역 안 함");
		await waitFor(async () => expect(await contents()).toEqual(["안녕", "고친 원문", "둘째 원문"]));

		await rewrite([line("ko-1", "또 고친 원문")]);
		await pressInBlock("둘째 원문", "번역 안 함");
		await waitFor(async () => expect(await contents()).toEqual(["안녕", "또 고친 원문"]));
	},
};

const sideRecovering = translationScene({
	side: true,
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			collection: "tags",
			ko: { slug: "design", fields: { name: "디자인" } },
			en: { slug: "design", fields: { name: "Design" } },
		}),
	failOn: () => ({ "translationStatus.get": failOnce(() => true) }),
});

export const SidePanelRetrySource: Story = {
	name: "회귀: 상세 패널에서 원문이나 상태를 읽지 못하면 알리고, 다시 시도하면 원문 값이 보인다",
	render: sideRecovering.render,
	play: async ({ canvas }) => {
		const alert = await canvas.findByRole("alert");
		expect(alert).toHaveTextContent("원문을 불러오지 못했어요");
		await userEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
		expect(await canvas.findByRole("button", { name: "이름 미확인" })).toBeVisible();
		expect(canvas.queryByRole("alert")).toBeNull();
	},
};

const titleFocusScene = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: KO,
			en: EN,
			seen: seenOf(KO, {
				"ko-gone": { link: "en-1", was: line("ko-gone", "옛 원문") },
			}),
		}),
});

export const TitleFocusAndOrphanRelink: Story = {
	name: "회귀: 제목 칸에 초점을 두면 원문 제목이 강조되고, 새 원문을 삭제된 원문 자리에 연결하면 원문 삭제 경고가 사라진다",
	render: titleFocusScene.render,
	play: async ({ canvas, canvasElement }) => {
		const box = await loadedTitle("Hello");
		await userEvent.click(box);
		await waitFor(async () => expect((await sourceBlock("안녕")).dataset.active).toBe("true"));
		box.blur();
		await waitFor(async () => expect((await sourceBlock("안녕")).dataset.active).toBeUndefined());

		await screen.findByRole("button", { name: "원문 삭제" });
		const body = await findBody(canvasElement);
		const orphan = body.querySelector<HTMLElement>('[data-block-id="en-1"]') as HTMLElement;
		const place = () => [orphan.getBoundingClientRect().top, orphan.getBoundingClientRect().height, body.scrollHeight];
		const linkingKeepsPlace = async () => {
			const before = place();
			await pressInBlock("첫째 원문", "연결");
			await screen.findByText("연결할 번역 블록을 클릭하세요");
			return [before, place()];
		};
		// 연결 모드에 들어가도 원문 삭제 블록의 상자가 그대로라 행 맞춤을 켜든 끄든 본문이 밀리지 않는다.
		const [alignedBefore, alignedDuring] = await linkingKeepsPlace();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByText("연결할 번역 블록을 클릭하세요")).toBeNull());
		const toggle = canvas.getByRole("button", { name: "행 맞춤" });
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "false");
		const badge = screen.getByRole("button", { name: "원문 삭제" }).getBoundingClientRect();
		const [before, during] = await linkingKeepsPlace();
		// `원문 삭제` 단추 자리를 눌러도 단추가 아니라 블록이 눌린다.
		const hit = document.elementFromPoint(badge.left + badge.width / 2, badge.top + badge.height / 2);
		expect([alignedDuring, during, hit?.closest('[data-block-id="en-1"]') === orphan]).toEqual([
			alignedBefore,
			before,
			true,
		]);
		await userEvent.click(await within(body).findByText("First"));
		expect(screen.queryByRole("dialog")).toBeNull();
		await waitFor(() => expect(screen.queryByRole("button", { name: "원문 삭제" })).toBeNull());

		// 다음 스토리에 영향이 없도록 다시 켜 둔다.
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
	},
};

const alignedKo = {
	...KO,
	fields: { title: "긴 원문 제목을 여러 줄로 접히게 만들어 번역 첫 문단의 행 맞춤을 확인합니다 ".repeat(5) },
};
const alignedEn = { ...EN, fields: { title: "Short" } };

const alignedScene = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: alignedKo,
			en: alignedEn,
			seen: seenOf(alignedKo, { "ko-1": { link: "en-1" } }),
		}),
});

export const RowAlignmentAndToggle: Story = {
	name: "회귀: 행 맞춤이 켜지면 긴 원문 제목 아래 연결된 첫 번역 블록의 높이가 맞고, 토글해도 편집기가 유지된다",
	render: alignedScene.render,
	play: async ({ canvas, canvasElement }) => {
		await loadedTitle("Short");
		const sourceEl = await sourceProse("첫째 원문");
		const targetEl = canvasElement.querySelector<HTMLElement>('[data-block-id="en-1"]');
		expect(targetEl).toBeTruthy();

		const delta = () =>
			Math.abs(sourceEl.getBoundingClientRect().top - (targetEl as HTMLElement).getBoundingClientRect().top);
		await waitFor(() => expect(delta()).toBeLessThanOrEqual(2));

		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard(" edit");
		const toggle = canvas.getByRole("button", { name: "행 맞춤" });
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "false");
		await waitFor(() => expect(delta()).toBeGreaterThan(30));
		expect(body.textContent).toContain("edit");

		// 다음 스토리에 영향이 없도록 다시 켜 둔다.
		await userEvent.click(toggle);
		await expect(toggle).toHaveAttribute("aria-pressed", "true");
		await waitFor(() => expect(delta()).toBeLessThanOrEqual(2));
	},
};

const longAlignKo = {
	slug: "long-align",
	fields: { title: "긴 행 맞춤 회귀" },
	blocks: Array.from({ length: 12 }, (_, i) =>
		line(`sk-${i + 1}`, i % 2 === 0 ? `원문 긴 문단 ${i + 1} `.repeat(18) : `원문 짧은 문단 ${i + 1}`),
	),
};
const longAlignEn = {
	slug: "long-align",
	fields: { title: "Long aligned regression" },
	blocks: Array.from({ length: 12 }, (_, i) =>
		line(`tk-${i + 1}`, i % 2 === 1 ? `Long translated paragraph ${i + 1} `.repeat(18) : `Short ${i + 1}`),
	),
};
const longAlignScene = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: longAlignKo,
			en: longAlignEn,
			seen: seenOf(
				longAlignKo,
				Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`sk-${i + 1}`, { link: `tk-${i + 1}` }])),
			),
		}),
});

/** 원문 칸과 번역 칸의 제목 위 메타 줄 글자와, 그 줄과 제목의 높이. */
const paneHeads = (root: HTMLElement) =>
	["source-split-source", "source-split-target"].map((slot) => {
		const pane = root.querySelector(`[data-slot="${slot}"]`);
		const meta = pane?.querySelector('[data-slot="document-canvas-meta"]');
		return {
			label: meta?.textContent,
			metaTop: meta?.getBoundingClientRect().top,
			titleTop: pane?.querySelector("[data-align-key]")?.getBoundingClientRect().top,
		};
	});

export const TitlesLevel: Story = {
	name: "회귀: 원문 언어는 번역의 상태 줄과, 원문 제목은 번역 제목과 같은 높이에 선다",
	render: longAlignScene.render,
	play: async ({ canvas, canvasElement }) => {
		await loadedTitle("Long aligned regression");
		const toggle = await canvas.findByRole("button", { name: "행 맞춤" });
		// 모서리 묶음에는 단추만 남는다.
		expect(toggle.closest('[data-slot="source-split-header"]')?.textContent).toBe("");
		expect(paneHeads(canvasElement).map(({ label }) => label)).toEqual(["원문 · 한국어", "초안"]);
		// `행 맞춤`은 브라우저에 기억되므로 처음 값(켜짐)으로 끝낸다.
		for (const aligned of ["false", "true"]) {
			if (toggle.getAttribute("aria-pressed") !== aligned) await userEvent.click(toggle);
			await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", aligned));
			await waitFor(() => {
				const [source, target] = paneHeads(canvasElement);
				expect([source?.metaTop, source?.titleTop]).toEqual([target?.metaTop, target?.titleTop]);
			});
		}
	},
};

export const AlignedScrollStaysPut: Story = {
	name: "회귀: 행 맞춤 글 하단에서 타이핑하거나 행 맞춤을 꺼도 스크롤이 맨 위로 튀지 않는다",
	render: longAlignScene.render,
	play: async ({ canvas, canvasElement }) => {
		await loadedTitle("Long aligned regression");
		const sharedVp = () =>
			canvasElement.querySelector<HTMLElement>(
				'[data-slot="source-split"] [data-slot="scroll-area"][data-scroll="on"] > [data-slot="scroll-area-viewport"]',
			);
		const lastTarget = () => canvasElement.querySelector<HTMLElement>('[data-block-id="tk-12"]');
		await waitFor(() => expect((sharedVp()?.scrollHeight ?? 0) > 1500).toBe(true));
		const vp = sharedVp() as HTMLElement;
		vp.scrollTop = vp.scrollHeight;
		vp.dispatchEvent(new Event("scroll"));
		await waitFor(() => expect(vp.scrollTop).toBeGreaterThan(500));
		const beforeType = vp.scrollTop;

		await putCaret(lastTarget());
		await userEvent.keyboard("!");
		await waitFor(() => expect(lastTarget()?.textContent).toContain("!"));
		expect(Math.abs(vp.scrollTop - beforeType)).toBeLessThan(80);

		// 커서를 둘 때 맨 위로 갔다가 글자를 치며 돌아온다. 돌아온 자리는 다음 프레임의 scroll 이벤트로 기억되므로 그 뒤에 끈다.
		await new Promise(requestAnimationFrame);
		const toggle = canvas.getByRole("button", { name: "행 맞춤" });
		await userEvent.click(toggle);
		const splitTargetVp = canvasElement.querySelector<HTMLElement>(
			'[data-slot="source-split-target"] [data-slot="scroll-area"][data-scroll="on"] > [data-slot="scroll-area-viewport"]',
		);
		await waitFor(() => expect(splitTargetVp?.scrollTop ?? 0).toBeGreaterThan(300));
		await userEvent.click(toggle);
	},
};

const leafKo = {
	...KO,
	blocks: [line("ko-1", "체크 원문"), line("ko-2", "각주 원문")],
};
const leafEn = {
	...EN,
	blocks: [
		{
			id: "en-todo",
			type: "checklist",
			children: [item("en-todo-1", "Check item", { checked: false })],
		},
		{ ...line("en-p-ref", "Ref"), content: [text("Ref"), { type: "footnoteRef" as const, id: "en-fn" }] },
		line("en-fn", "Footnote text", "footnote"),
	],
};
const leafLinkScene = translationScene(
	{
		locale: "en",
		seed: (fixtures) => addPost(fixtures, { ko: leafKo, en: leafEn }),
	},
	{
		locale: "en",
		seed: (fixtures) =>
			addPost(fixtures, { ko: leafKo, en: { slug: "empty-en", fields: { title: "Empty" }, blocks: [] } }),
	},
);

export const LinkingLeafFootnoteAndEmptyBody: Story = {
	name: "회귀: 클릭 연결은 체크박스를 누르지 않고 안쪽 문단·각주를 연결하며, 빈 번역의 임시 문단은 무시한다",
	render: leafLinkScene.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		const checkbox = within(body).getByRole("checkbox");
		expect(checkbox.getAttribute("aria-checked")).toBe("false");

		await pressInBlock("체크 원문", "연결");
		// 사람이 누를 때처럼 누름과 뗌 사이에 화면이 몇 번 그려져도 체크박스는 바뀌지 않는다.
		const mouse = (type: string) => checkbox.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));
		mouse("mousedown");
		await new Promise((resolve) => setTimeout(resolve, 80));
		mouse("mouseup");
		mouse("click");
		await waitFor(() =>
			expect(leafLinkScene.calls("translationStatus.update")).toEqual([
				{ id: POST_ID, locale: "en", blocks: { "ko-1": { link: "en-todo-1-p" } } },
			]),
		);
		expect(checkbox.getAttribute("aria-checked")).toBe("false");

		await pressInBlock("각주 원문", "연결");
		await userEvent.click(await within(body).findByText("Footnote text"));
		await waitFor(() =>
			expect(leafLinkScene.calls("translationStatus.update").at(-1)).toEqual({
				id: POST_ID,
				locale: "en",
				blocks: { "ko-2": { link: "en-fn" } },
			}),
		);

		leafLinkScene.show(1);
		await loadedTitle("Empty");
		const emptyBody = await findBody(canvasElement);
		await pressInBlock("체크 원문", "연결");
		await userEvent.click(emptyBody.querySelector("p") as HTMLElement);
		expect(screen.getByText("연결할 번역 블록을 클릭하세요")).toBeVisible();
		expect(leafLinkScene.calls("translationStatus.update")).toEqual([]);
	},
};

const orphanListEn = {
	...EN,
	blocks: [line("en-1", "First"), { id: "en-ul", type: "bulletList", children: [item("en-ul-1", "Orphan in list")] }],
};
const orphanInList = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: KO,
			en: orphanListEn,
			seen: seenOf(KO, { "ko-gone": { link: "en-ul-1-p", was: line("ko-gone", "지워진 목록 원문") } }),
		}),
});

export const DeleteOrphanInList: Story = {
	name: "회귀: 목록 안 번역 블록을 번역 삭제하면 빈 목록까지 지우고 먼저 저장한 뒤 원문 삭제 기록을 지운다",
	render: orphanInList.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		await userEvent.click(await screen.findByRole("button", { name: "원문 삭제" }));
		await userEvent.click(await screen.findByRole("button", { name: "번역 삭제" }));
		await waitFor(() => expect(orphanInList.calls("translationStatus.update").length).toBe(1));
		const cleared = orphanInList.log().find((call) => call.op === "translationStatus.update");
		expect([
			body.querySelector("ul"),
			body.textContent?.includes("First"),
			cleared?.input,
			cleared?.after.includes("entries.update"),
		]).toEqual([null, true, { id: POST_ID, locale: "en", blocks: { "ko-gone": null } }, true]);
	},
};

export const EnterLinksCursorBlock: Story = {
	name: "회귀: 클릭 연결 모드에서 커서가 놓인 번역 블록에서 Enter를 누르면 문단을 가르지 않고 그 블록과 연결한다",
	render: cancellingLink.render,
	play: async ({ canvasElement }) => {
		await loadedTitle("Hello");
		const body = await findBody(canvasElement);
		await putCaret(body.querySelector("p"));
		await pressInBlock("첫째 원문", "연결");
		await screen.findByText("연결할 번역 블록을 클릭하세요");
		await putCaret(body.querySelector("p"));
		await userEvent.keyboard("{Enter}");
		await waitFor(() =>
			expect([cancellingLink.calls("translationStatus.update"), body.querySelectorAll("p").length]).toEqual([
				[{ id: POST_ID, locale: "en", blocks: { "ko-1": { link: "en-1" } } }],
				1,
			]),
		);
	},
};

const cyclingKo = {
	...KO,
	blocks: [line("ko-1", "바뀐 원문"), line("ko-2", "미확인 하나"), line("ko-3", "미확인 둘")],
};
const cyclingScene = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: cyclingKo,
			en: { ...EN, blocks: [line("en-1", "First"), line("en-2", "Second")] },
			seen: seenOf(cyclingKo, {
				"ko-1": { link: "en-1", was: line("ko-1", "옛 원문") },
				"ko-gone": { link: "en-2", was: line("ko-gone", "지운 원문") },
			}),
		}),
});

export const JumpKeepsShortcutFocus: Story = {
	name: "회귀: 확인할 일 줄에서 Enter를 눌러도 초점이 그 줄에 남고, 원문 삭제 카드나 원문 블록의 단추로 옮겨 가지 않는다",
	render: cyclingScene.render,
	play: async () => {
		const removedCard = () => screen.queryByRole("dialog", { name: "연결했던 원문이 삭제되었어요" });
		/** 줄에 초점을 두고 `Enter`를 누른 뒤, 화면이 다 옮겨 간 다음에도 초점이 그 줄에 남는지 본다. */
		const enterOn = async (name: RegExp, arrived: () => Promise<void> | void) => {
			const button = issueRow(await openIssues(), name);
			button.focus();
			await userEvent.keyboard("{Enter}");
			await waitFor(arrived);
			await new Promise((done) => setTimeout(done, 300));
			expect(document.activeElement).toBe(button);
		};
		await sourceBlock("바뀐 원문");
		await screen.findByRole("button", { name: "원문 삭제" });

		await enterOn(/원문 바뀜/, async () => expect((await openCard()).textContent).toContain("옛"));
		await enterOn(/원문 삭제/, () => {
			expect(removedCard()).not.toBeNull();
			expect(document.querySelector('[data-slot="source-block-card"]')).toBeNull();
		});
		expect(screen.getByRole("button", { name: "번역 유지" })).not.toHaveFocus();
		await enterOn(/원문 바뀜/, async () => {
			expect((await openCard()).textContent).toContain("옛");
			expect(removedCard()).toBeNull();
		});

		/** 강조된 원문 블록은 숨던 단추(`번역 안 함`)도 드러난다. */
		const highlighted = async (content: string) => {
			const block = await sourceBlock(content);
			expect(block).toHaveAttribute("data-active", "true");
			expect(getComputedStyle(within(block).getByRole("button", { name: "번역 안 함" })).opacity).toBe("1");
		};
		await enterOn(/미확인 하나/, () => highlighted("미확인 하나"));
		await enterOn(/미확인 둘/, () => highlighted("미확인 둘"));
		expect([cyclingScene.calls("entries.update"), cyclingScene.calls("translationStatus.update")]).toEqual([[], []]);
	},
};

const coverKo = { ...KO, fields: { ...KO.fields, cover: COVER_ID } };
const coverChanged = translationScene({
	locale: "en",
	seed: (fixtures) =>
		addPost(fixtures, {
			ko: coverKo,
			en: { ...EN, fields: { title: "Hello", cover: COVER_ID } },
			seen: seenOf(coverKo, {}, { fieldsWas: { cover: OTHER_ID } }),
		}),
});

export const JumpToChosenMediaFocusesChange: Story = {
	name: "ADM-TRN-43 확인할 일 팝업에서 이미지가 선택된 미디어 필드로 이동하면 바꾸기 단추로 초점을 옮긴다",
	render: coverChanged.render,
	play: async ({ canvas }) => {
		await loadedTitle("Hello");
		const closed = canvas.queryByRole("region", { name: "글 설정" });
		const popup = await openStatusPopup("확인할 일");
		await userEvent.click(await within(popup).findByRole("button", { name: /대표 이미지/ }));
		const panel = await canvas.findByRole("region", { name: "글 설정" });
		// ADM-TRN-43.1
		expect([closed, panel.isConnected]).toEqual([null, true]);
		// ADM-TRN-43.2
		await waitFor(() => expect(within(panel).getByRole("button", { name: "바꾸기" })).toHaveFocus());
	},
};
