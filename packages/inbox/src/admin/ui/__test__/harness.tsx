import type { AdminPlugin, AdminPluginApi, AdminPluginContext } from "@monti-cms/admin";
import { TooltipProvider } from "@monti-cms/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, onTestFinished, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { AdminClientError } from "../../../../../admin/src/shared/api/client.ts";
import {
	createMemoryClient,
	type MemoryClient,
	memoryTransport,
} from "../../../../../admin/src/shared/api/memory-client.ts";
import { AdminClientProvider, createAdminQueryClient } from "../../../../../admin/src/shared/api/provider.tsx";
import { I18nProvider } from "../../../../../admin/src/shared/i18n/i18n.tsx";
import { createInboxStore, stored } from "../../../../dev/memory-store.ts";
import type { PromoteResult, StoredItem } from "../../../types.ts";
import inboxAdmin from "../../index.ts";
import "../../../../dev/styles.css";

// 인박스 화면을 진짜 브라우저에 띄우는 도구. 조각은 배열 하나로 답하는 가짜 작업이, 폴더 · 미디어 · 스키마 · 설정은 관리자의 메모리
// 클라이언트가 맡는다. 본문 편집기(`DocEditor`)는 `api`가 아니라 관리자의 클라이언트로 올리므로 둘이 같은 클라이언트를 본다.

export const failure = (code: "CONFLICT" | "INTERNAL_ERROR" | "NOT_FOUND" | "BAD_REQUEST") =>
	new AdminClientError(code, code);

/** `count`개의 메모 조각. 이름이 앞선 것이 목록에서도 앞이다. */
export const notes = (...titles: string[]): StoredItem[] =>
	titles.map((title, index) =>
		stored({ id: `item-${index + 1}`, title, created_at: new Date(Date.UTC(2027, 0, 1, 0, 0, -index)) }),
	);

export const DRAFT_ENTRY = "new-draft";

/** 조각 배열로 답하는 `inbox` 작업들. 시험마다 필요한 작업만 갈아 끼운다. */
export function fakeInbox(rows: StoredItem[], warnings: PromoteResult["warnings"] = []) {
	const store = createInboxStore(rows);
	const wire = <I, O>(run: (input: I) => O) =>
		vi.fn(async (input: I) => {
			const out = run(input);
			return (out === undefined ? undefined : JSON.parse(JSON.stringify(out))) as O;
		});
	return {
		list: wire(store.list),
		get: wire(store.get),
		tags: wire(store.tags),
		create: wire(store.create),
		update: wire(store.update),
		delete: wire(store.delete),
		fetchLink: wire(store.fetchLink),
		promote: wire((input: { ids: string[]; collection: string; locale: string; body?: unknown }) => ({
			entry: { id: DRAFT_ENTRY, collection: input.collection },
			items: [],
			warnings,
		})),
	};
}

export type FakeInbox = ReturnType<typeof fakeInbox>;

/** 목록을 `count`번 묻고 그 답이 화면까지 간 뒤에 끝난다. */
export async function listAnswered(inbox: FakeInbox, count: number) {
	await vi.waitFor(() => {
		if (inbox.list.mock.settledResults.length < count) throw new Error("아직 목록을 읽지 않았다");
	});
	await new Promise((resolve) => setTimeout(resolve, 50));
}

/** 다음 `inbox.update`를 붙들어 두고, 놓아주는 손잡이를 돌려준다. */
export function holdUpdate(inbox: FakeInbox) {
	const write = inbox.update.getMockImplementation();
	if (!write) throw new Error("저장하는 작업이 없다");
	const gate = Promise.withResolvers<void>();
	inbox.update.mockImplementationOnce(async (input) => {
		await gate.promise;
		return write(input);
	});
	return gate;
}

/** 관리자 클라이언트의 작업 하나를 지켜보거나(`run` 없이) 바꿔 끼운다. */
export function spyOn(client: MemoryClient, resource: "folders" | "media", action: string, run?: () => unknown) {
	const actions = client[resource] as unknown as Record<string, (input: unknown) => Promise<unknown>>;
	const original = actions[action];
	if (!original) throw new Error(`${resource}.${action} 작업이 없다`);
	const spy = vi.fn(async (input: unknown) => (run ? run() : original(input)));
	actions[action] = spy;
	return spy;
}

// 관리자는 데스크톱 화면이다.
beforeEach(async () => {
	localStorage.clear();
	await page.viewport(1440, 900);
});

interface OpenOptions {
	plugin?: AdminPlugin;
	client?: MemoryClient;
	language?: AdminPluginApi["language"];
}

/** 관리자가 플러그인 화면을 감싸는 것과 같은 자리에 `view`를 띄운다. */
function mount(
	inbox: Partial<FakeInbox>,
	{ client = createMemoryClient(), language = "ko" }: OpenOptions,
	view: (api: AdminPluginApi) => ReactNode,
) {
	const queryClient = createAdminQueryClient();
	queryClient.setDefaultOptions({ queries: { retry: false } });
	const navigate = vi.fn<AdminPluginApi["navigate"]>();
	const insertBodyBlocks = vi.fn<AdminPluginApi["insertBodyBlocks"]>(() => true);
	const openStatusBar = vi.fn<AdminPluginApi["openStatusBar"]>();
	const uploadMedia = vi.fn(async (file: File, _options?: { folderId?: string | null }) => ({
		id: `media-${file.name}`,
		filename: file.name,
		mime_type: file.type,
	}));
	const invalidate = vi.fn(async (...scopes: string[]) => {
		await Promise.all(scopes.map((scope) => queryClient.invalidateQueries({ queryKey: [scope] })));
	});
	const resources: Record<string, unknown> = { ...client, inbox };
	const api = {
		language,
		navigate,
		insertBodyBlocks,
		openStatusBar,
		uploadMedia,
		invalidate,
		replaceEntry: vi.fn(),
		href: (to: string) => `/admin${to}`,
		resource: (name: string) => resources[name],
	} as unknown as AdminPluginApi;
	const container = document.body.appendChild(document.createElement("div"));
	container.style.height = "100dvh";
	const root = createRoot(container);
	const render = () =>
		root.render(
			<QueryClientProvider client={queryClient}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<I18nProvider language={language}>
						<TooltipProvider>{view(api)}</TooltipProvider>
					</I18nProvider>
				</AdminClientProvider>
			</QueryClientProvider>,
		);
	const close = () => {
		root.unmount();
		container.remove();
	};
	onTestFinished(close);
	render();
	return { api, navigate, insertBodyBlocks, openStatusBar, uploadMedia, invalidate, render, close };
}

/** 인박스 페이지를 연다. `search`는 주소의 쿼리 문자열이고, `visit`은 페이지를 연 채 그것만 바꾼다. `revisit`은 다른 화면에 다녀온 것과 같다. */
export function openInbox(inbox: Partial<FakeInbox>, options: OpenOptions & { search?: string } = {}) {
	const Page = (options.plugin ?? inboxAdmin).pages?.[0]?.Component;
	if (!Page) throw new Error("인박스 페이지가 등록되어 있지 않다");
	let search = options.search ?? "";
	let visits = 0;
	const opened = mount(inbox, options, (api) => <Page key={visits} api={api} search={search} />);
	return {
		...opened,
		visit: (next: string) => {
			search = next;
			opened.render();
		},
		revisit: () => {
			visits += 1;
			opened.render();
		},
	};
}

/** 상태 줄 `자료` 팝업을 연다. `move`는 팝업을 연 채 다른 글로 옮긴 것과 같다. */
export function openReferences(inbox: Partial<FakeInbox>, context: AdminPluginContext) {
	const Popup = inboxAdmin.statusBar?.[0]?.Popup;
	if (!Popup) throw new Error("자료 단추가 등록되어 있지 않다");
	let current = context;
	const opened = mount(inbox, {}, (api) => <Popup api={api} context={current} onClose={() => {}} />);
	return {
		...opened,
		move: (next: AdminPluginContext) => {
			current = next;
			opened.render();
		},
	};
}

/** 편집기 `/인박스` 슬래시 선택 창을 연다. */
export function openSlashPicker(inbox: Partial<FakeInbox>, context: AdminPluginContext) {
	const Picker = inboxAdmin.editorSlash?.[0]?.Picker;
	if (!Picker) throw new Error("슬래시 항목이 등록되어 있지 않다");
	const insert = vi.fn<AdminPluginApi["insertBodyBlocks"]>(() => true);
	const onClose = vi.fn();
	const opened = mount(inbox, {}, (api) => <Picker api={api} context={context} insert={insert} onClose={onClose} />);
	return { ...opened, insert, onClose };
}

/** 훅 하나의 값을 화면 없이 읽는다. */
export function readHook<T>(inbox: Partial<FakeInbox>, useValue: (api: AdminPluginApi) => T) {
	const result: { current: T | undefined } = { current: undefined };
	function Probe({ api }: { api: AdminPluginApi }) {
		result.current = useValue(api);
		return null;
	}
	const { invalidate } = mount(inbox, {}, (api) => <Probe api={api} />);
	return { value: () => result.current, invalidate };
}

/** 끝나는 때를 시험이 정하는 답. 실패로만 끝난다. */
export function heldFailure(code: Parameters<typeof failure>[0]) {
	const { promise, reject } = Promise.withResolvers<never>();
	return { answer: () => promise, fail: () => reject(failure(code)) };
}

export const editorContext = (entryId: string, change: Partial<AdminPluginContext> = {}): AdminPluginContext => ({
	screen: "editor",
	collection: "posts",
	entryId,
	locale: "ko",
	...change,
});

/** 지금 화면에 보이는지. 없으면 `false`다. */
export const shown = (target: Locator): boolean =>
	target.query()?.checkVisibility({ visibilityProperty: true }) ?? false;
/** 입력칸에 적힌 글. */
export const typedIn = (target: Locator): string | undefined => (target.query() as HTMLInputElement | null)?.value;

/** `content`의 한가운데와 그것이 선 패널 본문의 한가운데가 어긋난 거리(가로 · 세로 px). */
export function offCenter(content: Element): [number, number] {
	const frame = content.closest('[data-slot="floating-panel-body"]')?.getBoundingClientRect();
	if (!frame) throw new Error("패널 본문 안이 아니다");
	const box = content.getBoundingClientRect();
	return [
		Math.round(Math.abs(box.left + box.right - frame.left - frame.right) / 2),
		Math.round(Math.abs(box.top + box.bottom - frame.top - frame.bottom) / 2),
	];
}
/** 빈 상태 안내(글과 단추). */
export const emptyNotice = (text: string) => page.getByText(text).element().closest('[data-slot="empty"]') as Element;

/** 태그 칸에서 쓰던 태그를 고르고 새 태그를 만든다. 목록은 열린 채로 둔다. */
export async function pickTags(known: string, created: string) {
	await button("태그 목록 열기").click();
	await page.getByRole("option", { name: known, exact: true }).click();
	await page.getByRole("combobox", { name: "태그", exact: true }).fill(created);
	await page.getByRole("option", { name: `"${created}" 새로 만들기` }).hover();
	await userEvent.keyboard("{Enter}");
}

/** 이름이 같은 단추. */
export const button = (name: string) => page.getByRole("button", { name, exact: true });
/** 머리의 제목 메뉴에서 `인박스`나 `보관됨`으로 옮긴다. */
export async function goTo(place: "인박스" | "보관됨") {
	await page.getByRole("heading", { level: 1 }).getByRole("button").click();
	await page.getByRole("menuitemradio", { name: place, exact: true }).click();
}
/** 조각의 상세 모달. */
export const detail = () => page.getByRole("dialog");
/** 되돌리기 어려운 일을 한 번 더 묻는 확인 창. */
export const confirmation = () => page.getByRole("alertdialog");
/** 조각 카드(목록 보기에서는 줄)의 이름 링크. */
export const card = (title: string) => page.getByRole("link", { name: title, exact: true });
/** 상단 머리의 `초안 바구니` 단추. 이름에 담은 개수가 붙는다. */
export const trayButton = () => page.getByRole("button", { name: /^초안 바구니/ });
/** 오른쪽 `초안 바구니` 패널. */
export const trayPanel = () => page.getByRole("region", { name: /^초안 바구니/ });
/** 빠른 캡처 입력창. */
export const omnibar = () => page.getByRole("textbox", { name: "메모 작성하거나 링크 붙여넣기…" });
/** 상단 헤더 검색창. */
export const searchBox = () => page.getByRole("searchbox", { name: "인박스 검색" });

/** 1×1 PNG. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export function sampleFile(name: string, type: string): File {
	const bytes = Uint8Array.from(atob(PNG), (char) => char.charCodeAt(0));
	return new File([type.startsWith("image/") ? bytes : "bytes"], name, { type });
}

/** `target`에 파일 하나를 끌어 놓는다. */
export function dropFile(target: Element, file: File) {
	const { right, top, height } = target.getBoundingClientRect();
	const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, cancelable: true };
	const dataTransfer = new DataTransfer();
	dataTransfer.items.add(file);
	target.dispatchEvent(new DragEvent("dragover", { ...at, dataTransfer }));
	target.dispatchEvent(new DragEvent("drop", { ...at, dataTransfer }));
}
