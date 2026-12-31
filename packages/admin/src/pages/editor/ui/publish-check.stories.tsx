import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block } from "../../../data/types.ts";
import { openStatusPopup } from "../../../fixtures/status-bar.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import type { BodyDiagnoseContext, BodyDiagnostic } from "../../../shared/lib/editor-body.ts";
import type { SiteBlocks } from "../../../shared/lib/site-blocks.ts";
import { selectIn } from "./code-story.tsx";
import { clip, EditorHarness, editorOf, line, press, pressSave, putCaret, uploadFile } from "./story-harness.tsx";
import { addPost, pressInBlock, seenOf, sourcePane, translationScene } from "./translation-story-scene.tsx";

// 맞춤 마크의 본문 진단(`diagnose`)과 발행 전 확인(docs/acceptance/admin/pages/editor/custom-blocks.md).

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/PublishCheck",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const SECRET = "진단의 비밀 스택";
const LABEL = "<img src=x onerror=alert(1)> 끊긴 표시";
const contexts: BodyDiagnoseContext[] = [];
const siteOf = (diagnose: (context: BodyDiagnoseContext) => unknown): SiteBlocks => ({
	marks: [{ type: "checkMark" }],
	editorMarks: {
		checkMark: {
			diagnose: (context) => {
				contexts.push(context);
				return diagnose(context) as readonly BodyDiagnostic[];
			},
		},
	},
});
const warnOf = ({ id }: Block): BodyDiagnostic => ({
	id,
	label: LABEL,
	tone: "warning",
	blockId: id,
	warnOnPublish: true,
});
const textOf = ({ content = [] }: Block) => content.map((each) => ("text" in each ? each.text : "")).join("");
/** `나쁨`이라고 적은 문단마다 경고 하나. */
const checking = siteOf(({ doc }) => doc.blocks.filter((block) => textOf(block).includes("나쁨")).map(warnOf));
/** 원문 블록 `ko-1`이 이어져 있지 않으면 경고. 이어진 블록을 아직 읽지 못했으면 묻지 않는다. */
const linking = siteOf(({ doc, blockLinks, blockLinksLoaded }) =>
	blockLinksLoaded && !blockLinks?.["ko-1"] ? doc.blocks.slice(0, 1).map(warnOf) : [],
);

/** `hold`를 켠 동안 `run`을 부르지 않고 기다린다. */
function gate() {
	let open = () => {};
	let wait = Promise.resolve();
	return {
		hold: () => {
			wait = new Promise((resolve) => {
				open = resolve;
			});
		},
		release: () => open(),
		through:
			<I, O>(run: (input: I) => Promise<O>) =>
			async (input: I): Promise<O> => {
				await wait;
				return run(input);
			},
	};
}
const saving = gate();
const reading = gate();
const gated = (client: AdminClient): AdminClient => ({
	...client,
	entries: { ...client.entries, update: saving.through(client.entries.update) },
	translationStatus: { ...client.translationStatus, get: reading.through(client.translationStatus.get) },
});

const post = (title: string, siteBlocks: SiteBlocks) => ({
	siteBlocks,
	override: gated,
	seed: (fixtures: Parameters<typeof addPost>[0]) =>
		addPost(fixtures, {
			ko: { slug: "check", fields: { title }, blocks: [line("b-1", "나쁨 하나"), line("b-2", "좋은 글")] },
		}),
});
const KO = { slug: "check-ko", fields: { title: "원문" }, blocks: [line("ko-1", "이어진 원문")] };
const EN = { slug: "check-en", fields: { title: "Check" }, blocks: [line("en-1", "Linked")] };
const neutral = { id: "tip", label: "살펴볼 것" };
const scene = translationScene(
	post("글", checking),
	post("", checking),
	{ ...post("글", checking), uploadTransport: () => new Promise(() => {}) },
	{
		siteBlocks: checking,
		side: true,
		seed: (fixtures) => addPost(fixtures, { collection: "tags", ko: { slug: "tag", fields: { name: "이름" } } }),
	},
	{
		siteBlocks: linking,
		locale: "en",
		override: gated,
		seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN, seen: seenOf(KO, { "ko-1": { link: "en-1" } }) }),
	},
	{
		siteBlocks: linking,
		locale: "en",
		override: gated,
		seed: (fixtures) => addPost(fixtures, { ko: KO, en: EN, seen: seenOf(KO, { "ko-1": { link: "en-1" } }) }),
	},
	...[
		() => {
			throw new Error(SECRET);
		},
		() => Promise.reject(new Error(SECRET)),
		() => ({ length: 1 }),
		() => [null, "글자", { id: "", label: "빈 이름" }, { id: "x", label: 3 }, neutral, neutral],
	].map((diagnose) => post("글", siteOf(diagnose))),
);

const publishes = () => scene.calls("entries.publish") as { published_at?: string }[];
const findBodyNow = () => screen.findByRole<HTMLElement>("textbox", { name: "본문" });
const settle = () => new Promise((resolve) => setTimeout(resolve, 80));
/** 떠 있는 확인 창. 닫히며 사라지는 중인 창은 세지 않는다. */
const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]:not([data-closed])');
/** 뜬 확인 창. `count`건을 알려야 한다. */
const asked = (count: number) =>
	waitFor(() => {
		const found = dialog();
		if (!found?.textContent?.includes(`${count}건`)) throw new Error(`${count}건을 묻는 확인 창이 없다`);
		return found;
	});
const answer = async (name: string) => {
	await userEvent.click(within(dialog() as HTMLElement).getByRole("button", { name }));
};
const published = (count: number) =>
	waitFor(() => {
		if (publishes().length !== count) throw new Error(`발행이 ${count}번이 아니다: ${publishes().length}`);
		if (dialog()) throw new Error("확인 창이 아직 떠 있다");
	});
/** 블록 `id`를 화면에 들인 횟수를 센다. */
function watchScroll(body: HTMLElement, id: string) {
	const element = body.querySelector<HTMLElement>(`[data-block-id="${id}"]`);
	if (!element) throw new Error(`블록 ${id}가 없다`);
	const seen = { times: 0 };
	element.scrollIntoView = () => {
		seen.times += 1;
	};
	return seen;
}
const scrolled = (seen: { times: number }, times: number) =>
	waitFor(() => {
		if (seen.times !== times) throw new Error(`${times}번 옮겨 가지 않았다: ${seen.times}`);
	});
const write = (body: HTMLElement, id: string, value: string) => {
	selectIn(body, id, 0);
	editorOf(body).commands.insertContent(value);
};
const reopen = async (at: number) => {
	contexts.length = 0;
	const before = document.querySelector('.ProseMirror[contenteditable="true"]');
	scene.show(at);
	await waitFor(() => {
		if (before?.isConnected) throw new Error("앞 화면이 아직 남아 있다");
	});
};

export const PublishCheck: Story = {
	name: "ADM-CBL-30 EditorMarkConfig.diagnose가 확인할 일 경고와 warnOnPublish 발행 전 확인 대화창을 제공하고 초안 변경 재진단·번역 blockLinks·예외 격리를 보장한다",
	parameters: { layoutLint: { allowConsoleError: [SECRET] } },
	render: scene.render,
	play: async () => {
		const body = await findBodyNow();
		const arrivals = watchScroll(body, "b-1");
		const list = await openStatusPopup("확인할 일");
		// ADM-CBL-30.1
		expect([within(list).getAllByText(LABEL).length, list.querySelector("img")]).toEqual([1, null]);
		await userEvent.click(within(list).getByText(LABEL));
		await scrolled(arrivals, 1);

		await press("발행하기");
		await asked(1);
		await answer("돌아가서 확인");
		await scrolled(arrivals, 2);
		// ADM-CBL-30.2
		expect([dialog(), publishes()]).toEqual([null, []]);

		// 창이 열린 사이에 고친 본문은 확인하지 않은 것이다.
		await press("발행하기");
		await asked(1);
		write(body, "b-2", "나쁨 둘 ");
		await answer("그대로 발행");
		await asked(2);
		// ADM-CBL-30.2
		expect(publishes()).toEqual([]);
		await answer("그대로 발행");
		await published(1);

		const republish = async () => {
			await waitFor(() => {
				if (document.querySelector('[role="alertdialog"], [role="menu"]'))
					throw new Error("앞 창이 아직 닫히는 중이다");
			});
			await press("발행 및 글 작업");
			const again = await screen.findByRole("menuitem", { name: "현재 시각으로 다시 발행" });
			await waitFor(() => {
				if (getComputedStyle(again).pointerEvents === "none") throw new Error("메뉴를 아직 누를 수 없다");
			});
			await userEvent.click(again);
			await asked(2);
		};
		await republish();
		await answer("돌아가서 확인");
		await scrolled(arrivals, 3);
		// ADM-CBL-30.2
		expect(publishes()).toHaveLength(1);
		await republish();
		await answer("그대로 발행");
		await published(2);
		// ADM-CBL-30.2
		expect(publishes().map((each) => typeof each.published_at)).toEqual(["undefined", "string"]);

		// 앞선 저장을 기다리는 동안 생긴 경고는 저장하기 직전에 다시 묻는다.
		for (const id of ["b-1", "b-2"]) {
			selectIn(body, id, 0, 2);
			editorOf(body).commands.insertContent("고침");
		}
		saving.hold();
		await pressSave(document.body);
		await press("발행하기");
		await settle();
		// ADM-CBL-30.2
		expect(dialog()).toBeNull();
		write(body, "b-1", "나쁨 ");
		saving.release();
		await asked(1);
		// ADM-CBL-30.2
		expect(publishes()).toHaveLength(2);
		await answer("그대로 발행");
		await published(3);

		// 빠진 칸과 올리는 파일을 먼저 알린다. 본문이 없는 글은 묻지 않는다.
		await reopen(1);
		await findBodyNow();
		await press("발행하기");
		await screen.findByText(/^발행하려면 먼저 채워야 할 항목이 있어요/);
		// ADM-CBL-30.1
		expect([dialog(), publishes()]).toEqual([null, []]);
		await reopen(2);
		const uploading = await findBodyNow();
		await putCaret(uploading.querySelector("p"));
		const files = new DataTransfer();
		files.items.add(uploadFile("spec.pdf", "application/pdf"));
		clip(uploading, "paste", files);
		await within(uploading).findByText(/^올리는 중/);
		await press("발행하기");
		await settle();
		// ADM-CBL-30.1
		expect([dialog(), publishes()]).toEqual([null, []]);
		await reopen(3);
		await press("공개하기");
		await published(1);
		// ADM-CBL-30.1
		expect(contexts).toEqual([]);

		// 번역 상태를 기다리는 동안 필수 제목을 지우면 끊긴 링크 창 대신 필수 필드 안내가 먼저 뜬다.
		reading.hold();
		await reopen(4);
		await findBodyNow();
		await press("발행하기");
		await settle();
		const titleBox = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "제목" });
		await userEvent.clear(titleBox);
		reading.release();
		await screen.findByText(/^발행하려면 먼저 채워야 할 항목이 있어요/);
		// ADM-CBL-30.1
		expect([dialog(), publishes()]).toEqual([null, []]);

		// 번역 글은 이어진 블록을 다 읽은 뒤에 살핀다.
		reading.hold();
		await reopen(5);
		const translated = await findBodyNow();
		await press("발행하기");
		await settle();
		// ADM-CBL-30.3
		expect([new Set(contexts.map((each) => each.blockLinksLoaded)), dialog(), publishes()]).toEqual([
			new Set([false]),
			null,
			[],
		]);
		reading.release();
		await published(1);
		const { blockLinks, blockLinksLoaded } = contexts.at(-1) ?? {};
		// ADM-CBL-30.3
		expect([blockLinks, blockLinksLoaded]).toEqual([{ "ko-1": "en-1" }, true]);
		write(translated, "en-1", "Still ");
		saving.hold();
		await pressSave(document.body);
		await press("발행하기");
		await sourcePane();
		await pressInBlock("이어진 원문", "연결 끊기");
		await openStatusPopup("확인할 일").then((popup) => within(popup).findByText(LABEL));
		saving.release();
		await asked(1);
		// ADM-CBL-30.2
		expect(publishes()).toHaveLength(1);
		await answer("돌아가서 확인");

		const rejections: unknown[] = [];
		const onRejection = (event: PromiseRejectionEvent) => rejections.push(event.reason);
		window.addEventListener("unhandledrejection", onRejection);
		for (const [at, labels] of [
			[6, []],
			[7, []],
			[8, []],
			[9, [neutral.label]],
		] as const) {
			await reopen(at);
			await findBodyNow();
			const bar = document.querySelector('[data-slot="status-bar"]');
			const hasIssues = bar?.textContent?.includes("확인할 일") ?? false;
			const popup = hasIssues ? await openStatusPopup("확인할 일") : null;
			const found = popup
				? within(popup)
						.getAllByRole("button")
						.map((each) => each.textContent)
				: [];
			// ADM-CBL-30.3
			expect(found.filter((each) => labels.some((label) => each?.includes(label)))).toHaveLength(labels.length);
			await press("발행하기");
			await published(1);
			// ADM-CBL-30.3
			expect((await findBodyNow()).textContent).toContain("나쁨 하나");
		}
		await settle();
		window.removeEventListener("unhandledrejection", onRejection);
		// ADM-CBL-30.3
		expect(rejections).toEqual([]);
	},
};
