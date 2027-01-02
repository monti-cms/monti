// 편집 화면 스토리가 함께 쓰는 틀과 조작. 화면 코드는 이 파일을 가져오지 않는다.

import { WorkspaceShell } from "@monti-cms/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";
import { type ReactNode, useState } from "react";
import { configure, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { Block, Doc } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { type MemoryClientOptions, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import type { UploadTransport } from "../../../shared/api/upload-transport.ts";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { type SiteBlocks, SiteBlocksContext } from "../../../shared/lib/site-blocks.ts";
import { EditorPage, type EditorPageProps } from "./editor-page.tsx";
import { EntrySideEditor, type EntrySideEditorProps } from "./entry-side-editor.tsx";
import { DRAFT_ID, ENTRY_ID, recordCalls, seedFixtures } from "./story-fixtures.ts";

// 편집 화면 스토리의 `findBy*`와 `waitFor`가 기다리는 최대 시간. 기본값 1초는 느린 CI에서 메뉴나 창을 찾기 전에 끝난다.
// 조건이 맞으면 바로 넘어가므로 통과하는 스토리는 느려지지 않는다. 시험 하나의 제한(15초)보다 짧아야 무엇을 못 찾았는지가 오류에 남는다.
configure({ asyncUtilTimeout: 5000 });

export function EditorHarness({
	client,
	uploadTransport,
	onQueryClient,
	...props
}: Omit<EditorPageProps, "onBack" | "onOpenEntry"> & {
	client: AdminClient;
	uploadTransport?: UploadTransport;
	onQueryClient?: (queryClient: QueryClient) => void;
	onBack?: () => void;
	onOpenEntry?: (next: { id: string; locale?: string; replace?: boolean }) => void;
}) {
	const [currentId, setCurrentId] = useState(props.id);
	const [currentLocale, setCurrentLocale] = useState(props.locale);

	return (
		<EditorProviders client={client} uploadTransport={uploadTransport} onQueryClient={onQueryClient}>
			<EditorPage
				{...props}
				id={currentId}
				locale={currentLocale}
				onBack={props.onBack ?? fn()}
				onOpenEntry={(next) => {
					props.onOpenEntry?.(next);
					setCurrentId(next.id);
					if (next.locale) setCurrentLocale(next.locale);
				}}
			/>
		</EditorProviders>
	);
}

/** 편집 화면 스토리의 공급자(말 · 클라이언트 · 쿼리)와 화면 크기 틀. 전송기를 주지 않으면 바로 성공한다. */
export function EditorProviders({
	client,
	uploadTransport,
	onQueryClient,
	children,
}: {
	client: AdminClient;
	uploadTransport?: UploadTransport;
	onQueryClient?: (queryClient: QueryClient) => void;
	children: ReactNode;
}) {
	const [queryClient] = useState(
		() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } }),
	);
	onQueryClient?.(queryClient);
	return (
		<I18nProvider language="ko">
			<AdminClientProvider client={client} transport={uploadTransport ?? memoryTransport}>
				<QueryClientProvider client={queryClient}>
					<div className="h-screen w-full overflow-hidden">{children}</div>
				</QueryClientProvider>
			</AdminClientProvider>
		</I18nProvider>
	);
}

/** TipTap 본문 첫 문단의 부분 텍스트를 선택해 서식 막대를 띄운다. */
export function selectTextInEditor(canvasElement: HTMLElement, word: string) {
	// 원문 칸의 읽기 전용 본문이 아니라 고칠 수 있는 본문이다.
	const textbox = canvasElement.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]');
	if (!textbox) throw new Error("ProseMirror not found");
	textbox.focus();
	const walker = document.createTreeWalker(textbox, NodeFilter.SHOW_TEXT);
	let node: Text | null = null;
	while (walker.nextNode()) {
		const cur = walker.currentNode as Text;
		if (cur.data.includes(word)) {
			node = cur;
			break;
		}
	}
	if (!node) throw new Error(`Word not found: ${word}`);
	const start = node.data.indexOf(word);
	const range = document.createRange();
	range.setStart(node, start);
	range.setEnd(node, start + word.length);
	const sel = window.getSelection();
	sel?.removeAllRanges();
	sel?.addRange(range);
	document.dispatchEvent(new Event("selectionchange"));
}

interface SceneOptions extends MemoryClientOptions {
	/** 파일 전송기. 없으면 바로 성공한다. */
	uploadTransport?: UploadTransport;
	onQueryClient?: (queryClient: QueryClient) => void;
	/** 여는 글. 기본은 `ENTRY_ID`(이미 발행한 뒤 고친 글)다. */
	id?: string;
	/** 사이트가 관리자에 준 맞춤 블록. 기본은 없음이다. */
	site?: SiteBlocks;
}

const NO_SITE: SiteBlocks = {};

/** 글 하나를 연 편집 화면과, 그 화면이 부른 작업의 기록. 자동 저장은 시험이 끝날 때까지 돌지 않는다. */
export function editorScene(
	mutate: (fixtures: Fixtures) => void,
	{ uploadTransport, onQueryClient, id = ENTRY_ID, site = NO_SITE, ...options }: SceneOptions = {},
) {
	let calls: Record<string, unknown[]> = {};
	return {
		render: () => {
			const recorder = recordCalls(seedFixtures(mutate, options));
			calls = recorder.calls;
			return (
				<SiteBlocksContext value={site}>
					<EditorHarness
						client={recorder.client}
						collection="posts"
						id={id}
						autosaveDelayMs={600_000}
						uploadTransport={uploadTransport}
						onQueryClient={onQueryClient}
					/>
				</SiteBlocksContext>
			);
		},
		/** `작업`을 부른 입력들. */
		calls: <T,>(operation: string) => (calls[operation] ?? []) as T[],
	};
}

/** 자동 브라우저 시험에서는 숫자 칸의 소수점 버퍼까지 실제 글쇠로 검증한다. Storybook에서 직접 볼 때도 같은 순서로 조작한다. */
export async function retypeNumber(input: HTMLElement, digits: string) {
	if (import.meta.env.MODE === "test") {
		const { userEvent: native } = await import("vitest/browser");
		await native.clear(input);
		await native.click(input);
		for (const digit of digits) await native.keyboard(digit);
	} else {
		await userEvent.clear(input);
		if (digits) await userEvent.type(input, digits);
	}
}

/** 이름이 `name`인 버튼을 화면 어디서든(창 안 포함) 찾아 누른다. */
export async function press(name: string) {
	await userEvent.click(await screen.findByRole("button", { name }));
}

/**
 * 본문으로 초점이 돌아오기를 기다린다. 더하기 · 되돌리기 · 정렬 단추는 다음 프레임에 초점을 돌려주므로, 그 전에 누른 글쇠는
 * 본문에 닿지 않거나 엉뚱한 곳에 들어간다.
 */
export const focusReturns = (body: HTMLElement) =>
	waitFor(() => {
		if (document.activeElement !== body) throw new Error("본문에 초점이 없다");
	});

/**
 * 초점이 있는 곳에서 실제 글쇠처럼 Escape를 누른다. `userEvent`는 `keyCode`를 보내지 않아, 본문에서 그 값을 보고 글쇠를 가로채는
 * ProseMirror가 움직이지 않는다.
 */
export function pressEscape() {
	const key = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true };
	const target = document.activeElement ?? document.body;
	target.dispatchEvent(new KeyboardEvent("keydown", key));
	target.dispatchEvent(new KeyboardEvent("keyup", key));
}

/** 1×1 PNG. 올린 이미지의 미리보기가 실제로 열린다. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** 올릴 파일. 이미지면 열리는 그림을 담는다. */
export function uploadFile(name: string, type: string): File {
	const bytes = Uint8Array.from(atob(PNG), (char) => char.charCodeAt(0));
	return new File([type.startsWith("image/") ? bytes : "bytes"], name, { type });
}

/** 파일 하나를 쥔 붙여넣기 · 끌어 놓기 자료. */
export function carryFile(name: string, type: string): DataTransfer {
	const data = new DataTransfer();
	data.items.add(uploadFile(name, type));
	return data;
}

/** `target`의 줄 끝에 파일을 끌어 놓는다. */
export function dropFile(target: Element, name: string, type: string) {
	const { right, top, height } = target.getBoundingClientRect();
	const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, cancelable: true };
	target.dispatchEvent(new DragEvent("drop", { ...at, dataTransfer: carryFile(name, type) }));
}

/** 창 안의 파일 칸에 파일을 준다. 종류 제한(`accept`)을 무시하고 고른 것처럼 한다. */
export async function chooseFile(name: string, type: string) {
	const input = await screen.findByLabelText("올리기", { selector: "input" });
	await userEvent.setup({ applyAccept: false }).upload(input, uploadFile(name, type));
}

/** 미디어 피커에서 `names`를 고르고 `선택`을 누른다. */
export async function pick(...names: string[]) {
	for (const name of names) await userEvent.click(await screen.findByText(name, { selector: "label" }));
	const choose = await screen.findByRole("button", { name: "선택" });
	await waitFor(() => {
		if (choose.matches(":disabled")) throw new Error(`${names.join(", ")}이 골라지지 않았다`);
	});
	await userEvent.click(choose);
}

/** 편집 화면에 고친 것이 없는지: `저장됨`이라고 말하고 `저장`은 눌리지 않게 서 있다. */
export const isSaved = (canvasElement: HTMLElement) =>
	within(canvasElement).queryByText("저장됨") !== null &&
	within(canvasElement).queryByRole("button", { name: "저장" })?.matches(":disabled") === true;

/** 상세 패널에 고친 것이 없는지: `저장됨`이라고 말하고 `저장`은 서지 않는다. */
export const isPanelSaved = (canvasElement: HTMLElement) =>
	within(canvasElement).queryByText("저장됨") !== null &&
	within(canvasElement).queryByRole("button", { name: "저장" }) === null;

/** 상단바(상세 패널에서는 바닥)의 `저장`을 누른다. 고친 것이 화면에 반영될 때까지 기다린다. */
export async function pressSave(canvasElement: HTMLElement) {
	const save = await within(canvasElement).findByRole("button", { name: "저장" });
	await waitFor(() => {
		if (save.matches(":disabled")) throw new Error("저장할 것이 아직 없다");
	});
	await userEvent.click(save);
}

export function SideEditorHarness({
	client,
	...props
}: Omit<EntrySideEditorProps, "onClose" | "onOpenEntry"> & {
	client: AdminClient;
	onClose?: EntrySideEditorProps["onClose"];
	onOpenEntry?: EntrySideEditorProps["onOpenEntry"];
}) {
	const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
	return (
		<I18nProvider language="ko">
			<QueryClientProvider client={queryClient}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<WorkspaceShell>
						<div className="flex h-full justify-end p-2">
							<EntrySideEditor {...props} onClose={props.onClose ?? fn()} onOpenEntry={props.onOpenEntry ?? fn()} />
						</div>
					</WorkspaceShell>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

/** 본문이 `blocks`인 초안을 연 편집 화면. */
export function bodyScene(blocks: Block[], files: Fixtures["media"] = [], options: SceneOptions = {}) {
	return editorScene(
		(fixtures) => {
			const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
			if (draft) draft.body = { blocks };
			fixtures.media = files;
		},
		{ id: DRAFT_ID, ...options },
	);
}

/** 빈 문단 하나. */
export const EMPTY_PARAGRAPH: Block = { id: "p-1", type: "paragraph", content: [] };

/** `저장`을 누르고 서버로 간 본문 블록들을 돌려준다. */
export async function saveBody(canvasElement: HTMLElement, scene: ReturnType<typeof editorScene>): Promise<Block[]> {
	const updates = () => scene.calls<{ body?: Doc }>("entries.update");
	const before = updates().length;
	await pressSave(canvasElement);
	await waitFor(() => {
		if (updates().length === before || !isSaved(canvasElement)) throw new Error("아직 저장되지 않았다");
	});
	return updates().at(-1)?.body?.blocks ?? [];
}

/** 본문 칸. */
export const findBody = (canvasElement: HTMLElement) =>
	within(canvasElement).findByRole<HTMLElement>("textbox", { name: "본문" });

/** 본문에 붙은 편집기. 고른 자리와 트랜잭션을 그 자리에서 다룬다. */
export const editorOf = (body: HTMLElement) => (body as unknown as { editor: Editor }).editor;

/** 본문의 `element` 안 글 끝(`start`면 맨 앞)에 커서를 둔다. */
export async function putCaret(element: Element | null | undefined, edge: "start" | "end" = "end") {
	const body = element?.closest<HTMLElement>(".ProseMirror");
	if (!element || !body) throw new Error("본문에서 커서를 둘 곳을 찾지 못했다");
	body.focus();
	const range = document.createRange();
	range.selectNodeContents(element);
	range.collapse(edge === "start");
	const selection = window.getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
	document.dispatchEvent(new Event("selectionchange"));
	await new Promise((resolve) => setTimeout(resolve, 30));
}

/** `clipboardData`를 쥔 자르기(`cut`)나 붙여넣기(`paste`)를 본문에 보낸다. */
export function clip(body: HTMLElement, type: "cut" | "paste", clipboardData: DataTransfer) {
	body.dispatchEvent(new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true }));
}

/** 커서 자리에 HTML을 붙여넣는다. */
export function pasteHtml(body: HTMLElement, html: string) {
	const data = new DataTransfer();
	data.setData("text/html", html);
	clip(body, "paste", data);
}

/** 커서 자리에 `/`와 이름을 쳐서 블록을 넣는다. */
export async function slash(label: string) {
	await userEvent.keyboard(`/${label.replaceAll(" ", "").slice(0, 1)}`);
	await userEvent.click(await screen.findByRole("option", { name: label }));
}

/** 본문의 `element`를 가리켜 나온 손잡이(표면 `표 메뉴`)를 눌러 메뉴를 열고, 항목 이름들을 돌려준다. */
export async function openBlockMenu(element: Element | null | undefined, grip = "옮기기 · 메뉴"): Promise<string[]> {
	if (!element) throw new Error("본문에서 블록을 찾지 못했다");
	await userEvent.hover(element);
	await press(grip);
	await screen.findByRole("menuitem", { name: "복제" });
	const items = (await screen.findByRole("menu")).querySelectorAll('[role^="menuitem"]');
	return [...items].map((item) => item.textContent ?? "");
}

/** 열린 손잡이 메뉴에서 `name`을 고르고 메뉴가 닫힐 때까지 기다린다. */
export async function chooseInMenu(name: string) {
	await userEvent.click(await screen.findByRole("menuitem", { name }));
	await menuClosed();
}

/** 메뉴가 다 닫힐 때까지 기다린다. */
export const menuClosed = () =>
	waitFor(() => {
		if (screen.queryByRole("menu")) throw new Error("메뉴가 아직 열려 있다");
	});

type Inline = NonNullable<Block["content"]>[number];

/** 글 하나. `marks`를 주면 그 서식이 걸린 글이다. */
export const text = (value: string, marks?: Extract<Inline, { type: "text" }>["marks"]): Inline => ({
	type: "text",
	text: value,
	...(marks ? { marks } : {}),
});

/** 글줄 블록 하나. */
export const line = (id: string, value: string, type = "paragraph", attrs?: Block["attrs"]): Block => ({
	id,
	type,
	content: [text(value)],
	...(attrs ? { attrs } : {}),
});

/** 커서가 놓인 요소 중 `selector`에 맞는 가장 가까운 것. */
export function caretIn(selector: string): Element | null {
	const { anchorNode } = window.getSelection() ?? {};
	const at = anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement;
	return at?.closest(selector) ?? null;
}
