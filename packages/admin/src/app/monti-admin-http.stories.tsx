import { PageHeader, PageShell } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useQuery } from "@tanstack/react-query";
import { Inbox, Puzzle } from "lucide-react";
import { StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { configure, expect, fn, screen, spyOn, userEvent, waitFor, within } from "storybook/test";
import {
	type AdminPluginApi,
	type AdminPluginPageProps,
	type AdminPluginPopupProps,
	defineAdminPlugin,
} from "../entities/plugin/plugin.ts";
import { installFakeXhr } from "../fixtures/fake-xhr.ts";
import {
	createSinglePostServer,
	createStoryServer,
	errorJson,
	renameOnlyPost,
	type StoryServer,
} from "../fixtures/story-http-server.ts";
import { AdminClientError } from "../shared/api/client.ts";
import { createMemoryClient } from "../shared/api/memory-client.ts";
import type { UploadTransport } from "../shared/api/upload-transport.ts";
import { MontiAdmin, type MontiAdminProps } from "./monti-admin.tsx";
import { MontiAdminDemo } from "./monti-admin-demo.tsx";

// 공개 `<MontiAdmin />`의 HTTP 서버 연결과 브라우저 경로 스토리 (`ADM-APP-47`~`56`, `59`, `60`, `62`, `63`). 서버는 `fetch`로 넘긴 가짜다.

configure({ asyncUtilTimeout: 5000 });

const SESSION = /^GET \/session$/;
const LIST = /^GET \/entries$/;
const REGISTER = /^POST \/media$/;

/** 마지막에 그린 관리자의 props를 바꿔 다시 그린다. `null`이면 관리자를 내린다. */
let rerender: (props: MontiAdminProps | null) => void;

function AdminHost({ initial }: { initial: MontiAdminProps }) {
	const [props, setProps] = useState<MontiAdminProps | null>(initial);
	rerender = setProps;
	return props && <MontiAdmin {...props} />;
}

const meta = {
	title: "Tests/App/MontiAdminHttp",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
		// 주소의 경로까지 바꾸므로, 스토리북 화면의 주소를 통째로 되돌린다.
		const { href } = window.location;
		return () => goTo(href);
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** 창의 주소를 바꾼다. */
const goTo = (path: string) => window.history.replaceState(null, "", path);

/** 이 주소에서 스토리를 연다. */
const openAt = (path: string) => () => goTo(path);

/** 경로와 쿼리, 해시까지의 주소. */
const address = () => window.location.href.slice(window.location.origin.length);

/** 조건이 참이 될 때까지 기다린다. */
async function waitUntil(ready: () => boolean, message: string) {
	await waitFor(() => {
		if (!ready()) throw new Error(message);
	});
}

/** 더 보낼 요청이나 다시 그릴 것이 있으면 드러날 만큼 기다린다. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 150));

const postLink = (name: string) => screen.queryByRole("link", { name });
const sidebar = () => within(document.querySelector('[data-slot="sidebar"]') as HTMLElement);

let server47: StoryServer;
export const DefaultsToApiPath: Story = {
	name: "ADM-APP-47 별도 서버 주소 없이 관리자 앱을 열면 기본 API 주소로 세션을 확인하고 글 목록을 연다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		server47 = createSinglePostServer("/api", "서버의 글");
		return <AdminHost initial={{ fetch: server47.fetch }} />;
	},
	play: async () => {
		const link = await screen.findByRole("link", { name: "서버의 글" });
		// ADM-APP-47.1
		expect(server47.sent(SESSION).map(({ credentials }) => credentials)).toEqual(["same-origin"]);
		// ADM-APP-47.2
		expect(server47.sent(LIST).length).toBeGreaterThan(0);
		// ADM-APP-47.3
		expect(link).toBeVisible();
	},
};

function InboxPageView({ api }: AdminPluginPageProps) {
	const { data = [] } = useQuery({
		queryKey: ["inbox"],
		queryFn: () => api.resource("inbox").list() as Promise<{ id: string; title: string }[]>,
	});
	return (
		<PageShell flushBottom header={<PageHeader title="받은함" />}>
			{data.map(({ id, title }) => (
				<p key={id} className="m-0 pt-4">
					{title}
				</p>
			))}
		</PageShell>
	);
}

const inboxPlugin = defineAdminPlugin({
	name: "inbox",
	pages: [{ id: "list", label: "받은함", icon: Inbox, Component: InboxPageView }],
});

let server48: StoryServer;
export const AppliesConnectionOptionsToPlugins: Story = {
	name: "ADM-APP-48 관리자 앱에 서버 주소와 쿠키 정책, 헤더, 플러그인을 넘기면 코어와 플러그인 API에 모두 적용된다",
	beforeEach: openAt("/admin/p/inbox/list"),
	render: () => {
		server48 = createStoryServer("/cms/api");
		server48.on(/^GET \/inbox$/, () => Response.json([{ id: "m-1", title: "서버가 준 문의" }]));
		return (
			<AdminHost
				initial={{
					baseUrl: "/cms/api",
					credentials: "include",
					headers: async () => ({ "X-App": "monti" }),
					fetch: server48.fetch,
					plugins: [inboxPlugin],
				}}
			/>
		);
	},
	play: async () => {
		const item = await screen.findByText("서버가 준 문의");
		const policyOf = (match: RegExp) =>
			server48.sent(match).map(({ credentials, headers }) => [credentials, headers.get("x-app")]);
		// ADM-APP-48.1
		expect(policyOf(SESSION)).toEqual([["include", "monti"]]);
		// ADM-APP-48.2
		expect(policyOf(/^GET \/inbox$/)).toEqual([["include", "monti"]]);
		// ADM-APP-48.3
		expect(item).toBeVisible();
	},
};

type Ticket = Parameters<UploadTransport>[0];

/** 업로드 티켓을 저장소 주소(`https:`)로 발급하고 적어 두는 서버. */
function createUploadServer() {
	const server = createStoryServer("/api");
	const tickets: Ticket[] = [];
	server.on(/^POST \/media\/startUpload$/, async ({ body }) => {
		const { key } = await server.client.media.startUpload(body as { mime_type: string; size: number });
		const ticket = { key, url: `https://store.example/${key}?sig=s`, headers: { "x-upload": "signed" } };
		tickets.push(ticket);
		return Response.json(ticket);
	});
	return { server, tickets };
}

/** 미디어 화면이 서면 파일 하나를 골라 올린다. */
async function uploadPdf(canvasElement: HTMLElement): Promise<File> {
	await screen.findByRole("heading", { name: /^미디어/ });
	const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"][aria-label="올리기"]');
	if (input === null) throw new Error("올리기 칸이 없다");
	const file = new File(["pdf-bytes"], "spec.pdf", { type: "application/pdf" });
	await userEvent.upload(input, file);
	return file;
}

const registeredKeys = (server: StoryServer) => server.sent(REGISTER).map(({ body }) => (body as { key: string }).key);

let upload50: ReturnType<typeof createUploadServer>;
export const UploadsWithDefaultTransport: Story = {
	name: "ADM-APP-50 관리자 앱에서 미디어를 올리면 업로드 주소를 발급받아 기본 파일 전송기로 보낸 뒤 등록한다",
	beforeEach: openAt("/admin/media"),
	render: () => {
		upload50 = createUploadServer();
		return <AdminHost initial={{ fetch: upload50.server.fetch }} />;
	},
	play: async ({ canvasElement }) => {
		const { server, tickets } = upload50;
		const xhr = installFakeXhr();
		try {
			const file = await uploadPdf(canvasElement);
			await waitUntil(() => xhr.sent.length === 1, "파일을 아직 보내지 않았다");
			await settle();
			// ADM-APP-50.1
			expect(server.sent(/^POST \/media\/startUpload$/)).toHaveLength(1);
			// ADM-APP-50.2
			expect(server.sent(REGISTER)).toHaveLength(0);
			// ADM-APP-50.3
			expect(xhr.sent[0]).toMatchObject({
				method: "PUT",
				url: tickets[0]?.url,
				headers: tickets[0]?.headers,
				body: file,
			});
			xhr.sent[0]?.respond(204);
			// ADM-APP-50.4
			await waitFor(() => expect(registeredKeys(server)).toEqual([tickets[0]?.key]));
			// ADM-APP-50.5
			expect(await screen.findByRole("link", { name: "spec.pdf" })).toBeVisible();
		} finally {
			xhr.restore();
		}
	},
};

let upload51: ReturnType<typeof createUploadServer>;
const transport51 = fn<UploadTransport>();
export const UploadsWithInjectedTransport: Story = {
	name: "ADM-APP-51 관리자 앱에 파일 전송기를 직접 넘기면 기본 XHR 대신 주입한 전송기로 미디어를 올린다",
	beforeEach: openAt("/admin/media"),
	render: () => {
		upload51 = createUploadServer();
		transport51.mockReset().mockResolvedValue(undefined);
		return <AdminHost initial={{ fetch: upload51.server.fetch, transport: transport51 }} />;
	},
	play: async ({ canvasElement }) => {
		const { server, tickets } = upload51;
		const xhr = installFakeXhr();
		try {
			const file = await uploadPdf(canvasElement);
			const registered = await screen.findByRole("link", { name: "spec.pdf" });
			// ADM-APP-51.1
			expect(xhr.sent).toHaveLength(0);
			// ADM-APP-51.2
			expect(transport51.mock.calls.map(([ticket, sent]) => [ticket, sent === file])).toEqual([[tickets[0], true]]);
			// ADM-APP-51.3
			expect(registeredKeys(server)).toEqual([tickets[0]?.key]);
			// ADM-APP-51.4
			expect(registered).toBeVisible();
		} finally {
			xhr.restore();
		}
	},
};

let server49: StoryServer;
export const ExpiredSessionReturnsToSignIn: Story = {
	name: "ADM-APP-49 지정한 서버 주소의 HTTP 보호 요청이 인증 오류로 실패하면 그 주소의 세션을 다시 확인해 로그인 화면으로 이동한다",
	beforeEach: openAt("/admin/trash"),
	render: () => {
		let expired = false;
		server49 = createStoryServer("/cms/api");
		server49.on(/^DELETE \/trash/, () => {
			expired = true;
			return errorJson("UNAUTHORIZED", "로그인이 필요해요");
		});
		server49.on(SESSION, () => (expired ? Response.json({ admin: null }) : undefined));
		return <AdminHost initial={{ baseUrl: "/cms/api", fetch: server49.fetch }} />;
	},
	play: async () => {
		const [more] = await screen.findAllByRole("button", { name: /더보기$/ });
		await userEvent.click(more as HTMLElement);
		await userEvent.click(await screen.findByRole("menuitem", { name: "영구 삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		const before = server49.sent(SESSION).length;
		await userEvent.click(within(dialog).getByRole("button", { name: "영구 삭제" }));
		// ADM-APP-49.1
		await waitFor(() => expect(server49.sent(SESSION).length).toBeGreaterThan(before));
		// ADM-APP-49.2
		await waitFor(() => expect(address()).toBe("/admin/sign-in?next=%2Ftrash"));
		await screen.findByLabelText("이메일");
	},
};

const newToolPlugin = defineAdminPlugin({
	name: "new-tool",
	pages: [{ id: "main", label: "새 도구", icon: Puzzle, Component: () => null }],
});

let before52: StoryServer;
export const KeepsSessionWhenCallbacksChange: Story = {
	name: "ADM-APP-52 같은 서버 주소와 쿠키 정책에서 콜백과 플러그인만 바뀌어 다시 렌더링되어도 재인증이나 화면 초기화 없이 새 값을 반영한다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		before52 = createSinglePostServer("/api", "서버의 글");
		return <AdminHost initial={{ baseUrl: "/api", credentials: "same-origin", fetch: before52.fetch }} />;
	},
	play: async () => {
		const link = await screen.findByRole("link", { name: "서버의 글" });
		await waitUntil(() => before52.pending() === 0, "첫 화면의 요청이 아직 남아 있다");
		const sentBefore = before52.requests.length;
		const after = createStoryServer("/api", before52.client);
		rerender({
			baseUrl: "/api",
			credentials: "same-origin",
			fetch: after.fetch,
			headers: { "X-Next": "v2" },
			plugins: [newToolPlugin],
		});
		const newTool = await sidebar().findByRole("button", { name: "새 도구" });
		await settle();
		// ADM-APP-52.1
		expect([before52.sent(SESSION).length, after.sent(SESSION).length]).toEqual([1, 0]);
		// ADM-APP-52.2
		expect(link.isConnected).toBe(true);
		// ADM-APP-52.2
		expect(link).toBeVisible();
		// ADM-APP-52.3
		expect(newTool).toBeVisible();

		await userEvent.click(sidebar().getByRole("button", { name: /^미디어/ }));
		await screen.findByRole("heading", { name: /^미디어/ });
		// ADM-APP-52.4
		await waitFor(() =>
			expect({
				old: before52.requests.length - sentBefore,
				media: after.sent(/^GET \/media$/).length > 0,
				headers: [...new Set(after.requests.map(({ headers }) => headers.get("x-next")))],
			}).toEqual({ old: 0, media: true, headers: ["v2"] }),
		);
	},
};

let upload55: ReturnType<typeof createUploadServer>;
const firstTransport55 = fn<UploadTransport>();
const secondTransport55 = fn<UploadTransport>();
export const SwapsTransportWithoutReauth: Story = {
	name: "ADM-APP-55 같은 서버 주소와 쿠키 정책에서 파일 전송기만 바뀌어 다시 렌더링되면 재인증 없이 다음 업로드부터 새 전송기를 쓴다",
	beforeEach: openAt("/admin/media"),
	render: () => {
		upload55 = createUploadServer();
		firstTransport55.mockReset().mockResolvedValue(undefined);
		secondTransport55.mockReset().mockResolvedValue(undefined);
		const { fetch } = upload55.server;
		return <AdminHost initial={{ baseUrl: "/api", credentials: "same-origin", fetch, transport: firstTransport55 }} />;
	},
	play: async ({ canvasElement }) => {
		const { server, tickets } = upload55;
		await screen.findByRole("heading", { name: /^미디어/ });
		rerender({ baseUrl: "/api", credentials: "same-origin", fetch: server.fetch, transport: secondTransport55 });
		await settle();
		// ADM-APP-55.1
		expect(server.sent(SESSION)).toHaveLength(1);
		const file = await uploadPdf(canvasElement);
		await screen.findByRole("link", { name: "spec.pdf" });
		// ADM-APP-55.2
		expect(firstTransport55).not.toHaveBeenCalled();
		// ADM-APP-55.3
		expect(secondTransport55.mock.calls.map(([ticket, sent]) => [ticket, sent === file])).toEqual([[tickets[0], true]]);
	},
};

/** 제목이 `title`인 글 하나가 컬렉션 `posts`와 `notes`에 하나씩 있는 서버. `config.get`은 `extra`를 더해 답한다. */
function createPreviewServer(basePath: string, extra: object) {
	const server = createSinglePostServer(basePath, "처음 제목");
	server.client.updateSnapshot((prev) => {
		const [post] = prev.entries;
		if (!post) return prev;
		const { posts } = prev.schema.collections;
		const note = { ...post, id: "note-1", collection: "notes", fields: { ...post.fields, title: "메모 제목" } };
		return {
			...prev,
			schema: { ...prev.schema, collections: { ...prev.schema.collections, notes: { ...posts, label: "메모" } } },
			entries: [post, note],
		};
	});
	server.on(/^GET \/config$/, async () => Response.json({ ...(await server.client.config.get({})), ...extra }));
	const { id = "", locale = "" } = server.client.getSnapshot().entries[0] ?? {};
	return { server, id, locale };
}

const titleInput = () => screen.findByRole("textbox", { name: "제목" });
const previewButton = () => screen.queryByRole("button", { name: "미리보기" });

const PATCH = /^PATCH \/entries\//;

/** `window.open`이 돌려주는 탭. 무엇을 했는지만 적는다. */
const fakeTab = () => ({ opener: window as Window | null, location: { replace: fn() }, close: fn() });

let failSave = false;
let preview56: ReturnType<typeof createPreviewServer>;
export const OpensPreviewFromConfig: Story = {
	name: "ADM-APP-56 <code>config.get</code>의 <code>previewCollections</code>에 포함된 컬렉션 편집기에서는 <code>미리보기</code> 버튼이 자동으로 표시되어 클릭 시 탭을 먼저 확보한 뒤 변경 저장 완료 후 <code>&lt;baseUrl&gt;/preview?id=&lt;id&gt;&amp;locale=&lt;locale&gt;</code>로 이동하고, 포함되지 않은 컬렉션에서는 버튼이 숨겨진다",
	beforeEach: () => {
		preview56 = createPreviewServer("/cms/api", { previewCollections: ["posts"] });
		failSave = false;
		preview56.server.on(PATCH, () => (failSave ? errorJson("INTERNAL_ERROR", "저장하지 못했다") : undefined));
		goTo(`/admin/c/posts/${preview56.id}`);
	},
	render: () => <AdminHost initial={{ baseUrl: "/cms/api/", fetch: preview56.server.fetch }} />,
	play: async () => {
		const { server, id, locale } = preview56;
		const tabs: ReturnType<typeof fakeTab>[] = [];
		const open = spyOn(window, "open").mockImplementation(() => {
			const tab = fakeTab();
			tabs.push(tab);
			return tab as unknown as Window;
		});
		const saves = () => server.sent(PATCH).length;
		try {
			const title = await titleInput();
			const button = await screen.findByRole("button", { name: "미리보기" });
			// ADM-APP-56.1
			expect(button).toBeVisible();

			const releaseSave = server.hold(PATCH);
			await userEvent.type(title, " 하나");
			await userEvent.click(button);
			// ADM-APP-56.2
			expect([open.mock.calls, tabs[0]?.opener, tabs[0]?.location.replace.mock.calls]).toEqual([
				[["", "_blank"]],
				null,
				[],
			]);
			await waitUntil(() => saves() === 1, "저장을 아직 보내지 않았다");
			releaseSave();
			await waitUntil(() => tabs[0]?.location.replace.mock.calls.length === 1, "탭이 아직 이동하지 않았다");
			// ADM-APP-56.2
			expect([server.pending(), tabs[0]?.location.replace.mock.calls]).toEqual([
				0,
				[[`/cms/api/preview?id=${id}&locale=${locale}`]],
			]);

			failSave = true;
			await userEvent.type(title, " 둘");
			await userEvent.click(button);
			await waitUntil(() => tabs[1]?.close.mock.calls.length === 1, "확보한 탭을 아직 닫지 않았다");
			// ADM-APP-56.3
			expect([saves(), tabs[1]?.location.replace.mock.calls]).toEqual([2, []]);
			failSave = false;
			await userEvent.click(screen.getByRole("button", { name: "저장" }));
			await waitUntil(() => saves() === 3 && server.pending() === 0, "남은 변경을 아직 저장하지 않았다");
		} finally {
			open.mockRestore();
		}

		goTo("/admin/c/notes/note-1");
		await screen.findByDisplayValue("메모 제목");
		// ADM-APP-56.4
		expect(previewButton()).toBeNull();
	},
};

let previewNew: ReturnType<typeof createPreviewServer>;
export const RegressionPreviewsNewEntry: Story = {
	name: "회귀: 새 글에서 미리보기를 누르면 첫 저장으로 주소가 바뀌어도 확보한 탭이 그 글로 이동한다",
	beforeEach: () => {
		previewNew = createPreviewServer("/api", { previewCollections: ["posts"] });
		goTo("/admin/c/posts/new");
	},
	render: () => <AdminHost initial={{ baseUrl: "/api", fetch: previewNew.server.fetch }} />,
	play: async () => {
		const tab = fakeTab();
		const open = spyOn(window, "open").mockReturnValue(tab as unknown as Window);
		try {
			await userEvent.type(await titleInput(), "새로 쓴 글");
			await userEvent.click(await screen.findByRole("button", { name: "미리보기" }));
			await waitUntil(() => tab.location.replace.mock.calls.length === 1, "탭이 아직 이동하지 않았다");
		} finally {
			open.mockRestore();
		}
		const made = previewNew.server.client.getSnapshot().entries.find(({ fields }) => fields.title === "새로 쓴 글");
		expect(tab.location.replace.mock.calls).toEqual([[`/api/preview?id=${made?.id}&locale=${made?.locale}`]]);
		expect(tab.close).not.toHaveBeenCalled();
		await waitFor(() => expect(window.location.pathname).toBe(`/admin/c/posts/${made?.id}`));
	},
};

let preview59: ReturnType<typeof createPreviewServer>;
export const HidesPreviewWithoutConfig: Story = {
	name: "ADM-APP-59 <code>config.get</code> 응답에 <code>previewCollections</code>가 없으면 편집기가 정상 열리고 미리보기 버튼은 숨겨진다",
	beforeEach: () => {
		preview59 = createPreviewServer("/api", {});
		goTo(`/admin/c/posts/${preview59.id}`);
	},
	render: () => <AdminHost initial={{ baseUrl: "/api", fetch: preview59.server.fetch }} />,
	play: async () => {
		const title = await titleInput();
		await waitUntil(() => preview59.server.sent(/^GET \/config$/).length > 0, "설정을 아직 읽지 않았다");
		await waitUntil(() => preview59.server.pending() === 0, "첫 화면의 요청이 아직 남아 있다");
		await settle();
		// ADM-APP-59.1
		expect(title).toBeVisible();
		// ADM-APP-59.2
		expect(previewButton()).toBeNull();
	},
};

let noStorage: StoryServer;
export const RegressionNoStorageReadsNoMedia: Story = {
	name: "회귀: 저장소가 없는 사이트에서는 글 목록 · 편집기 · 미디어 고르기가 미디어를 조회하지 않는다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		noStorage = createStoryServer("/api", createMemoryClient({ storage: false }));
		return <AdminHost initial={{ fetch: noStorage.fetch }} />;
	},
	play: async () => {
		const covered = noStorage.client.getSnapshot().entries.find(({ fields }) => typeof fields.cover === "string");
		const quiet = async () => {
			await waitUntil(() => noStorage.pending() === 0, "화면의 요청이 아직 남아 있다");
			await settle();
		};
		await screen.findAllByRole("row");
		await quiet();
		goTo(`/admin/c/posts/${covered?.id}`);
		await titleInput();
		await userEvent.click(screen.getByRole("button", { name: "글 설정" }));
		await userEvent.click(await screen.findByRole("button", { name: "바꾸기" }));
		const empty = await within(await screen.findByRole("dialog")).findByText("아직 파일이 없어요");
		// 창이 나타나는 동안에는 아직 비쳐 보인다.
		await waitFor(() => expect(empty).toBeVisible());
		await quiet();
		expect(noStorage.sent(/^GET \/media/)).toEqual([]);
	},
};

/** 옛 연결의 글이 보이는 상태에서, 창에 다시 초점이 와서 새로 읽은 같은 목록 요청을 붙잡아 둔다. 돌려준 함수로 푼다. */
async function holdOldList(server: StoryServer, title: string): Promise<() => void> {
	await screen.findByRole("link", { name: title });
	await waitUntil(() => server.pending() === 0, "첫 화면의 요청이 아직 남아 있다");
	const listed = server.sent(LIST).length;
	const release = server.hold(LIST);
	window.dispatchEvent(new Event("visibilitychange"));
	await waitUntil(() => server.sent(LIST).length === listed * 2, "목록을 다시 읽지 않았다");
	await settle();
	return release;
}

/** 붙잡혀 있던 옛 연결의 목록에 새 제목을 실어 뒤늦게 답한다. */
async function answerLate(server: StoryServer, release: () => void, title: string) {
	renameOnlyPost(server, title);
	release();
	await waitUntil(() => server.pending() === 0, "옛 서버가 아직 답하지 않았다");
	await settle();
}

const requestLines = (server: StoryServer, from = 0) =>
	server.requests.slice(from).map(({ method, path }) => `${method} ${path}`);

let siteA: StoryServer;
let siteB: StoryServer;
export const IsolatesPreviousBaseUrl: Story = {
	name: "ADM-APP-53 서버 주소가 바뀌면 새 세션 확인 전 이전 화면과 보호 호출을 차단하고 뒤늦게 도착한 이전 응답이 새 화면에 섞이지 않는다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		siteA = createSinglePostServer("/site-a/api", "site-a 글");
		siteB = createSinglePostServer("/site-b/api", "site-b 글");
		return <AdminHost initial={{ baseUrl: "/site-a/api", fetch: siteA.fetch }} />;
	},
	play: async () => {
		const releaseOldList = await holdOldList(siteA, "site-a 글");
		const releaseSession = siteB.hold(SESSION);
		const releaseList = siteB.hold(LIST);
		const sentToA = siteA.requests.length;
		rerender({ baseUrl: "/site-b/api", fetch: siteB.fetch });
		await waitUntil(() => siteB.requests.length > 0, "새 서버를 아직 부르지 않았다");
		await settle();
		// ADM-APP-53.1
		expect(screen.queryByText(/site-a/)).toBeNull();
		// ADM-APP-53.2
		expect([requestLines(siteA, sentToA), requestLines(siteB)]).toEqual([[], ["GET /session"]]);
		// ADM-APP-53.3
		expect(siteB.sent(SESSION)).toHaveLength(1);

		releaseSession();
		await waitUntil(() => siteB.sent(LIST).length > 0, "새 서버의 목록을 아직 읽지 않았다");
		await settle();
		// ADM-APP-53.4
		expect(screen.queryByText(/site-a/)).toBeNull();
		// ADM-APP-53.5
		expect(siteB.sent(LIST).length).toBeGreaterThan(0);

		releaseList();
		await screen.findByRole("link", { name: "site-b 글" });
		await answerLate(siteA, releaseOldList, "site-a 늦은 글");
		// ADM-APP-53.6
		expect([postLink("site-b 글")?.isConnected, screen.queryByText(/site-a/)]).toEqual([true, null]);
	},
};

let sameOrigin: StoryServer;
let include: StoryServer;
export const IsolatesPreviousCredentials: Story = {
	name: "ADM-APP-54 쿠키 정책이 바뀌면 새 세션 확인 전 이전 화면과 보호 호출을 차단하고 뒤늦게 도착한 이전 응답이 새 화면에 섞이지 않는다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		sameOrigin = createSinglePostServer("/api", "이전 세션 글");
		include = createSinglePostServer("/api", "새 세션 글");
		return <AdminHost initial={{ baseUrl: "/api", credentials: "same-origin", fetch: fetchByCredentials }} />;
	},
	play: async () => {
		const releaseOldList = await holdOldList(sameOrigin, "이전 세션 글");
		const releaseSession = include.hold(SESSION);
		const releaseList = include.hold(LIST);
		const sentBefore = sameOrigin.requests.length;
		rerender({ baseUrl: "/api", credentials: "include", fetch: fetchByCredentials });
		await waitUntil(() => include.requests.length > 0, "새 쿠키 정책으로 아직 부르지 않았다");
		await settle();
		// ADM-APP-54.1
		expect(screen.queryByText(/이전 세션/)).toBeNull();
		// ADM-APP-54.2
		expect([requestLines(sameOrigin, sentBefore), requestLines(include)]).toEqual([[], ["GET /session"]]);
		// ADM-APP-54.3
		expect(include.sent(SESSION).map(({ credentials }) => credentials)).toEqual(["include"]);

		releaseSession();
		await waitUntil(() => include.sent(LIST).length > 0, "새 세션의 목록을 아직 읽지 않았다");
		await settle();
		// ADM-APP-54.4
		expect(screen.queryByText(/이전 세션/)).toBeNull();
		// ADM-APP-54.5
		expect([...new Set(include.sent(LIST).map(({ credentials }) => credentials))]).toEqual(["include"]);

		releaseList();
		await screen.findByRole("link", { name: "새 세션 글" });
		await answerLate(sameOrigin, releaseOldList, "이전 세션 늦은 글");
		// ADM-APP-54.6
		expect([postLink("새 세션 글")?.isConnected, screen.queryByText(/이전 세션/)]).toEqual([true, null]);
	},
};

/** 쿠키 정책마다 다른 세션으로 답하는 서버 하나. */
const fetchByCredentials: NonNullable<MontiAdminProps["fetch"]> = (input, init) =>
	(init?.credentials === "include" ? include : sameOrigin).fetch(input, init);

let closing: ReturnType<typeof createUploadServer>;
let opening: StoryServer;
let finishTransfer: () => void;
export const RegressionClosedConnectionSendsNothing: Story = {
	name: "회귀: 파일을 보내는 중에 서버 주소가 바뀌면, 전송이 끝나도 이전 서버에 파일을 등록하지 않는다",
	beforeEach: openAt("/admin/media"),
	render: () => {
		closing = createUploadServer();
		opening = createStoryServer("/site-b/api");
		const transfer = new Promise<void>((resolve) => {
			finishTransfer = resolve;
		});
		return <AdminHost initial={{ fetch: closing.server.fetch, transport: () => transfer }} />;
	},
	play: async ({ canvasElement }) => {
		const { server, tickets } = closing;
		await uploadPdf(canvasElement);
		await waitUntil(() => tickets.length === 1 && server.pending() === 0, "업로드가 아직 시작되지 않았다");
		await settle();
		const releaseSession = opening.hold(SESSION);
		const sentBefore = server.requests.length;
		rerender({ baseUrl: "/site-b/api", fetch: opening.fetch });
		await waitUntil(() => opening.requests.length > 0, "새 서버를 아직 부르지 않았다");
		finishTransfer();
		await settle();
		expect([requestLines(server, sentBefore), requestLines(opening)]).toEqual([[], ["GET /session"]]);
		releaseSession();
		expect(await screen.findByRole("heading", { name: /^미디어/ })).toBeVisible();
	},
};

let strictA: StoryServer;
let strictB: StoryServer;
export const RegressionStrictMode: Story = {
	name: "회귀: StrictMode가 정리를 한 번 더 돌려도 글 목록이 서고, 서버 주소를 바꾸면 새 서버의 글로 바뀐다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		strictA = createSinglePostServer("/site-a/api", "site-a 글");
		strictB = createSinglePostServer("/site-b/api", "site-b 글");
		return (
			<StrictMode>
				<AdminHost initial={{ baseUrl: "/site-a/api", fetch: strictA.fetch }} />
			</StrictMode>
		);
	},
	play: async () => {
		expect(await screen.findByRole("link", { name: "site-a 글" })).toBeVisible();
		rerender({ baseUrl: "/site-b/api", fetch: strictB.fetch });
		expect(await screen.findByRole("link", { name: "site-b 글" })).toBeVisible();
		expect(screen.queryByText(/site-a/)).toBeNull();
	},
};

/** 다른 화면으로 가는 링크를 상태 줄 창 · 페이지 · 설정 탭에 하나씩 둔 플러그인. */
const linkedPlugin = defineAdminPlugin({
	name: "inbox",
	statusBar: [
		{
			id: "summary",
			label: "문의",
			icon: Inbox,
			Popup: ({ api }: AdminPluginPopupProps) => (
				<>
					<a href={api.href("/tools/keys")}>창의 키 링크</a>
					<button type="button" onClick={() => api.navigate("/p/inbox/list")}>
						받은함 열기
					</button>
				</>
			),
		},
	],
	pages: [
		{
			id: "list",
			label: "받은함",
			icon: Inbox,
			Component: ({ api }) => <a href={api.href("/settings/inbox/model")}>페이지의 설정 링크</a>,
		},
	],
	settingsTabs: [
		{ id: "model", label: "받은함 설정", Component: ({ api }) => <a href={api.href("/tools/keys")}>탭의 키 링크</a> },
	],
});

const linkTo = async (name: string) => (await screen.findByRole("link", { name })).getAttribute("href");
const openPopup = async () => userEvent.click(await screen.findByRole("button", { name: "문의" }));

async function openMedia() {
	await userEvent.click(await sidebar().findByRole("button", { name: /^미디어/ }));
	await screen.findByRole("heading", { name: /^미디어/ });
}

let server60: StoryServer;
export const MovesByBrowserPath: Story = {
	name: 'ADM-APP-60 MontiAdmin은 기본 basePath("/admin")와 커스텀·루트 basePath에서 해시 없는 브라우저 경로 라우팅으로 동작하고, 내부 링크와 모든 플러그인 표면(상태 줄·페이지·설정 탭)의 api.href·api.navigate도 경로 형식으로 동작한다',
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		server60 = createSinglePostServer("/api", "서버의 글");
		return <AdminHost initial={{ fetch: server60.fetch, plugins: [linkedPlugin] }} />;
	},
	play: async () => {
		const reopen = (path: string, basePath: string) => {
			goTo(path);
			rerender({ basePath, fetch: server60.fetch, plugins: [linkedPlugin] });
		};
		const { entries, folders } = server60.client.getSnapshot();
		const post = entries.find(({ collection }) => collection === "posts");
		const folder = folders.find(({ name }) => name === "표지");
		const postHref = await linkTo("서버의 글");
		await openPopup();
		const popupHref = await linkTo("창의 키 링크");
		await userEvent.click(screen.getByRole("button", { name: "받은함 열기" }));
		// ADM-APP-60.3
		expect(await screen.findByRole("link", { name: "페이지의 설정 링크" })).toBeVisible();
		// ADM-APP-60.3
		expect(window.location.pathname).toBe("/admin/p/inbox/list");
		await openMedia();
		// ADM-APP-60.1
		expect([window.location.pathname, window.location.hash]).toEqual(["/admin/media", ""]);
		// ADM-APP-60.2
		expect([postHref?.split("?")[0], await linkTo("표지"), popupHref]).toEqual([
			`/admin/c/posts/${post?.id}`,
			`/admin/media?folder=${folder?.id}`,
			"/admin/tools/keys",
		]);

		reopen("/cms/c/posts", "/cms");
		await screen.findByRole("link", { name: "서버의 글" });
		await openMedia();
		const mediaPath = window.location.pathname;
		await openPopup();
		const customPopupHref = await linkTo("창의 키 링크");
		goTo("/cms/p/inbox/list");
		const pageHref = await linkTo("페이지의 설정 링크");
		goTo("/cms/settings/inbox/model");
		// ADM-APP-60.4
		expect([mediaPath, customPopupHref, pageHref, await linkTo("탭의 키 링크")]).toEqual([
			"/cms/media",
			"/cms/tools/keys",
			"/cms/settings/inbox/model",
			"/cms/tools/keys",
		]);

		reopen("/c/posts", "/");
		await screen.findByRole("link", { name: "서버의 글" });
		await openMedia();
		// ADM-APP-60.5
		expect(window.location.pathname).toBe("/media");
	},
};

let server62: StoryServer;
export const ReturnsToPathAfterSignIn: Story = {
	name: "ADM-APP-62 미인증 상태로 브라우저 경로의 보호 화면에 진입하면 라우터 상대 <code>next</code>로 로그인 화면에 갔다가 원래 경로와 폴더로 <code>replace</code> 복귀한다",
	beforeEach: () => {
		goTo("/before");
		window.history.pushState(null, "", "/admin/media?folder=f1");
	},
	render: () => {
		server62 = createStoryServer("/api", createMemoryClient({ signedIn: false }));
		server62.client.updateSnapshot((prev) => {
			const old = prev.folders.find(({ name }) => name === "표지")?.id;
			return {
				...prev,
				folders: prev.folders.map((folder) => (folder.id === old ? { ...folder, id: "f1" } : folder)),
				media: prev.media.map((file) => (file.folder_id === old ? { ...file, folder_id: "f1" } : file)),
			};
		});
		return <AdminHost initial={{ fetch: server62.fetch }} />;
	},
	play: async () => {
		const email = await screen.findByLabelText("이메일");
		const { pathname, search, hash } = window.location;
		// ADM-APP-62.1
		expect([pathname, new URLSearchParams(search).get("next"), hash]).toEqual([
			"/admin/sign-in",
			"/media?folder=f1",
			"",
		]);

		await userEvent.type(email, "admin@example.dev");
		await userEvent.type(screen.getByLabelText("비밀번호"), "pw{Enter}");
		const file = await screen.findByRole("link", { name: "cover-spring.jpg" });
		// ADM-APP-62.2
		expect([window.location.pathname, window.location.search]).toEqual(["/admin/media", "?folder=f1"]);
		// ADM-APP-62.2
		expect(screen.getByRole("heading", { name: /표지/ })).toBeVisible();
		// ADM-APP-62.2
		expect(file).toBeVisible();

		window.history.back();
		// ADM-APP-62.3
		await waitFor(() => expect(address()).toBe("/before"));
	},
};

let oldPath: StoryServer;
let newPath: StoryServer;
export const IsolatesPreviousBasePath: Story = {
	name: "ADM-APP-63 <code>MontiAdmin</code>의 <code>basePath</code>가 바뀌어 다시 렌더링되면 새 세션 확인 전 이전 화면과 보호 호출을 차단하고 뒤늦은 이전 응답을 격리한 채 새 <code>basePath</code> 기준으로 동작한다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		oldPath = createSinglePostServer("/api", "이전 경로 글");
		newPath = createSinglePostServer("/api", "새 경로 글");
		return <AdminHost initial={{ basePath: "/admin", fetch: oldPath.fetch }} />;
	},
	play: async () => {
		const releaseOldList = await holdOldList(oldPath, "이전 경로 글");
		const releaseSession = newPath.hold(SESSION);
		const releaseList = newPath.hold(LIST);
		const sentBefore = oldPath.requests.length;
		goTo("/cms/c/posts");
		rerender({ basePath: "/cms", fetch: newPath.fetch });
		await waitUntil(() => newPath.requests.length > 0, "새 세션을 아직 확인하지 않았다");
		await settle();
		// ADM-APP-63.1
		expect(screen.queryByText(/이전 경로/)).toBeNull();
		// ADM-APP-63.2
		expect([requestLines(oldPath, sentBefore), requestLines(newPath)]).toEqual([[], ["GET /session"]]);

		releaseSession();
		await waitUntil(() => newPath.sent(LIST).length > 0, "새 목록을 아직 읽지 않았다");
		await settle();
		// ADM-APP-63.3
		expect(screen.queryByText(/이전 경로/)).toBeNull();

		releaseList();
		await screen.findByRole("link", { name: "새 경로 글" });
		await answerLate(oldPath, releaseOldList, "이전 경로 늦은 글");
		// ADM-APP-63.4
		expect([postLink("새 경로 글")?.isConnected, screen.queryByText(/이전 경로/)]).toEqual([true, null]);
		const post = newPath.client.getSnapshot().entries.find(({ collection }) => collection === "posts");
		// ADM-APP-63.5
		expect((await linkTo("새 경로 글"))?.split("?")[0]).toBe(`/cms/c/posts/${post?.id}`);
	},
};

/** 창의 기록 함수와, 라우터가 창에 거는 이벤트의 리스너. */
function watchWindow() {
	const { pushState, replaceState } = window.history;
	const events = ["popstate", "beforeunload"];
	const listeners: unknown[] = [];
	const add = spyOn(window, "addEventListener");
	const remove = spyOn(window, "removeEventListener");
	const addReal = add.getMockImplementation() ?? EventTarget.prototype.addEventListener;
	const removeReal = remove.getMockImplementation() ?? EventTarget.prototype.removeEventListener;
	add.mockImplementation((...args: Parameters<typeof addEventListener>) => {
		if (events.includes(args[0])) listeners.push(args[1]);
		addReal.apply(window, args);
	});
	remove.mockImplementation((...args: Parameters<typeof removeEventListener>) => {
		const index = listeners.indexOf(args[1]);
		if (index !== -1) listeners.splice(index, 1);
		removeReal.apply(window, args);
	});
	return {
		listeners,
		isUnpatched: () => window.history.pushState === pushState && window.history.replaceState === replaceState,
		stop: () => {
			add.mockRestore();
			remove.mockRestore();
		},
	};
}

let watched: ReturnType<typeof watchWindow>;
let leaving: StoryServer;
export const RegressionRestoresWindow: Story = {
	name: "회귀: StrictMode로 띄우고 연결을 바꿔도 창에는 히스토리 하나만 붙어 있고, 관리자를 내리면 window.history와 리스너가 띄우기 전으로 돌아간다",
	beforeEach: () => {
		goTo("/admin/c/posts");
		watched = watchWindow();
		return () => watched.stop();
	},
	render: () => {
		leaving = createSinglePostServer("/api", "서버의 글");
		return (
			<StrictMode>
				<AdminHost initial={{ fetch: leaving.fetch }} />
			</StrictMode>
		);
	},
	play: async () => {
		await screen.findByRole("link", { name: "서버의 글" });
		const attached = () => [watched.isUnpatched(), watched.listeners.length];
		const first = attached();
		rerender({ credentials: "include", fetch: leaving.fetch });
		await waitUntil(() => leaving.sent(SESSION).at(-1)?.credentials === "include", "새 연결을 아직 열지 않았다");
		await screen.findByRole("link", { name: "서버의 글" });
		expect([first, attached()]).toEqual([
			[false, 2],
			[false, 2],
		]);
		rerender(null);
		await waitFor(() => expect(attached()).toEqual([true, 0]));
	},
};

let switching: StoryServer;
let heldApi: AdminPluginApi;
const holdApiPlugin = defineAdminPlugin({
	name: "hold",
	statusBar: [
		{
			id: "api",
			label: "이동",
			icon: Inbox,
			Popup: ({ api }: AdminPluginPopupProps) => {
				heldApi = api;
				return <p>열림</p>;
			},
		},
	],
});
export const RegressionSwitchesBasePathAtOnce: Story = {
	name: "회귀: 호스트가 주소를 쓰자마자 basePath를 동기로 바꿔도 새 주소에서 시작하고, 이전 연결의 이동은 앞서 예약했든 나중에 불렀든 버려진다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		switching = createSinglePostServer("/api", "서버의 글");
		return <AdminHost initial={{ fetch: switching.fetch, plugins: [holdApiPlugin] }} />;
	},
	play: async () => {
		const addresses: string[] = [];
		for (const [from, to] of [
			["/admin", "/cms"],
			["/cms", "/admin"],
		] as const) {
			await userEvent.click(await screen.findByRole("button", { name: "이동" }));
			await screen.findByText("열림");
			const old = heldApi;
			// 두 번째에는 이전 연결의 이동이 아직 예약된 채로 바꾼다.
			if (from === "/cms") old.navigate("/trash");
			goTo(`${to}/c/posts`);
			flushSync(() => rerender({ basePath: to, fetch: switching.fetch, plugins: [holdApiPlugin] }));
			old.navigate("/media");
			await screen.findByRole("link", { name: "서버의 글" });
			await settle();
			addresses.push(address());
		}
		expect(addresses).toEqual(["/cms/c/posts", "/admin/c/posts"]);
	},
};

const INITIAL_LIST_ERROR = "목록을 불러오지 못했어요";
const INITIAL_EDITOR_ERROR = "글을 불러오지 못했어요";
const MISSING_EDITOR = "글을 찾을 수 없어요";
/** 목록 화면의 첫 묶음만 센다. 사이드바의 컬렉션별 건수 조회는 다른 쿼리다. */
const isFirstPostBatch = ({ query }: { query: URLSearchParams }) =>
	query.get("collection") === "posts" && query.get("limit") === "50" && query.get("offset") === "0";
const listReads = (server: StoryServer) => server.sent(LIST).filter(isFirstPostBatch).length;
let demoReadCalls = 0;
const retryDemoPlugin = defineAdminPlugin({
	name: "read-retry",
	pages: [
		{
			id: "check",
			label: "조회 확인",
			icon: Puzzle,
			Component: function RetryDemoRead() {
				const query = useQuery({
					queryKey: ["demo-retry"],
					queryFn: async () => {
						demoReadCalls++;
						throw new AdminClientError("INTERNAL_ERROR", "데모 조회 실패");
					},
				});
				return (
					<PageShell header={<PageHeader title="조회 확인" />}>
						<output>{query.isError ? "데모 조회 실패" : "읽는 중"}</output>
					</PageShell>
				);
			},
		},
	],
});

let retryOnce: StoryServer;
let retryAlways: StoryServer;
type EditorRetryMode = "editor-once" | "editor-always" | "editor-missing";
type RetryMode = "once" | "always" | "demo" | EditorRetryMode;
let showRetryScene: (mode: RetryMode) => void;
let editorRetry: Record<EditorRetryMode, { server: StoryServer; id: string }>;

function createEditorRetryServer(mode: EditorRetryMode) {
	const server = createSinglePostServer(`/${mode}/api`, "복구한 작업본");
	const id = server.client.getSnapshot().entries.find(({ collection }) => collection === "posts")?.id;
	if (!id) throw new Error("편집할 글이 없다");
	server.on(/^GET \/entries\//, (request) => {
		if (request.path !== `/entries/${id}` || request.query.get("draft") !== "true") return undefined;
		if (mode === "editor-missing") return errorJson("NOT_FOUND", "글이 없다");
		if (mode === "editor-always" || editorReads({ server, id }) === 1)
			return errorJson("INTERNAL_ERROR", "작업본 읽기 실패");
		return undefined;
	});
	return { server, id };
}

function editorReads({ server, id }: { server: StoryServer; id: string }) {
	return server
		.sent(/^GET \/entries\//)
		.filter(({ path, query }) => path === `/entries/${id}` && query.get("draft") === "true").length;
}

function openRetryEditor(mode: EditorRetryMode) {
	flushSync(() => {
		goTo(`/admin/c/posts/${editorRetry[mode].id}`);
		showRetryScene(mode);
	});
}

/** 공개 진입점의 연결과 메모리 데모를 각각 새로 연다. */
function RetryReadHost() {
	const [scene, setScene] = useState<RetryMode>("once");
	showRetryScene = setScene;
	switch (scene) {
		case "once":
			return <MontiAdmin key="once" baseUrl="/retry-once/api" fetch={retryOnce.fetch} />;
		case "always":
			return <MontiAdmin key="always" baseUrl="/retry-always/api" fetch={retryAlways.fetch} />;
		case "demo":
			return <MontiAdminDemo plugins={[retryDemoPlugin]} />;
		default:
			return <MontiAdmin key={scene} baseUrl={`/${scene}/api`} fetch={editorRetry[scene].server.fetch} />;
	}
}

export const RecoversTransientReadFailure: Story = {
	name: "ADM-APP-81 운영 화면의 읽기 일시 실패는 자동 복구하고 계속 실패하면 기존 안내를 보인다",
	beforeEach: openAt("/admin/c/posts"),
	render: () => {
		retryOnce = createSinglePostServer("/retry-once/api", "자동 복구 글");
		retryAlways = createSinglePostServer("/retry-always/api", "계속 실패하는 글");
		demoReadCalls = 0;
		editorRetry = {
			"editor-once": createEditorRetryServer("editor-once"),
			"editor-always": createEditorRetryServer("editor-always"),
			"editor-missing": createEditorRetryServer("editor-missing"),
		};
		retryOnce.on(LIST, (request) =>
			isFirstPostBatch(request) && listReads(retryOnce) === 1 ? errorJson("INTERNAL_ERROR", "잠깐 실패") : undefined,
		);
		retryAlways.on(LIST, (request) =>
			isFirstPostBatch(request) ? errorJson("INTERNAL_ERROR", "계속 실패") : undefined,
		);
		return <RetryReadHost />;
	},
	play: async ({ canvasElement }) => {
		let errorShown = canvasElement.textContent?.includes(INITIAL_LIST_ERROR) ?? false;
		const observer = new MutationObserver(() => {
			errorShown ||= canvasElement.textContent?.includes(INITIAL_LIST_ERROR) ?? false;
		});
		observer.observe(canvasElement, { childList: true, subtree: true, characterData: true });
		try {
			await waitUntil(
				() => postLink("자동 복구 글") !== null || screen.queryByText(INITIAL_LIST_ERROR) !== null,
				"목록의 첫 결과 대기",
			);
		} finally {
			observer.disconnect();
		}
		const recovered = postLink("자동 복구 글");
		errorShown ||= screen.queryByText(INITIAL_LIST_ERROR) !== null;
		// ADM-APP-81.1
		expect({
			reads: listReads(retryOnce),
			errorShown,
			visible: recovered !== null && recovered.getBoundingClientRect().width > 0,
		}).toEqual({ reads: 2, errorShown: false, visible: true });

		showRetryScene("always");
		const failure = await screen.findByText(INITIAL_LIST_ERROR);
		const button = await screen.findByRole("button", { name: "다시 시도" });
		await settle();
		// ADM-APP-81.2
		expect({
			reads: listReads(retryAlways),
			notice: failure.getBoundingClientRect().width > 0,
			retry: button.getBoundingClientRect().width > 0,
		}).toEqual({ reads: 2, notice: true, retry: true });

		flushSync(() => {
			goTo("/admin#/p/read-retry/check");
			showRetryScene("demo");
		});
		const demoError = await screen.findByText("데모 조회 실패");
		// 운영 캐시의 첫 재시도 시간이 지나도 데모는 다시 읽지 않는다.
		await new Promise((resolve) => setTimeout(resolve, 1100));
		// ADM-APP-81.3
		expect({ reads: demoReadCalls, visible: demoError.getBoundingClientRect().width > 0 }).toEqual({
			reads: 1,
			visible: true,
		});

		openRetryEditor("editor-once");
		let editorErrorShown = false;
		const editorObserver = new MutationObserver(() => {
			editorErrorShown ||= canvasElement.textContent?.includes(INITIAL_EDITOR_ERROR) ?? false;
		});
		editorObserver.observe(canvasElement, { childList: true, subtree: true, characterData: true });
		try {
			await waitUntil(
				() =>
					screen.queryByRole("textbox", { name: "제목" }) !== null || screen.queryByText(INITIAL_EDITOR_ERROR) !== null,
				"작업본의 첫 결과 대기",
			);
		} finally {
			editorObserver.disconnect();
		}
		const title = screen.queryByRole("textbox", { name: "제목" });
		editorErrorShown ||= screen.queryByText(INITIAL_EDITOR_ERROR) !== null;
		// ADM-APP-81.4
		expect({
			reads: editorReads(editorRetry["editor-once"]),
			errorShown: editorErrorShown,
			title: title instanceof HTMLTextAreaElement ? title.value : undefined,
			editable:
				title instanceof HTMLTextAreaElement &&
				!title.disabled &&
				!title.readOnly &&
				title.getBoundingClientRect().width > 0,
			writes: editorRetry["editor-once"].server.sent(PATCH).length,
		}).toEqual({ reads: 2, errorShown: false, title: "복구한 작업본", editable: true, writes: 0 });

		openRetryEditor("editor-always");
		const editorFailure = await screen.findByText(INITIAL_EDITOR_ERROR);
		const editorRetryButton = await screen.findByRole("button", { name: "다시 시도" });
		// ADM-APP-81.4
		expect({
			reads: editorReads(editorRetry["editor-always"]),
			notice: editorFailure.getBoundingClientRect().width > 0,
			retry: editorRetryButton.getBoundingClientRect().width > 0,
			writes: editorRetry["editor-always"].server.sent(PATCH).length,
		}).toEqual({ reads: 2, notice: true, retry: true, writes: 0 });

		openRetryEditor("editor-missing");
		const missing = await screen.findByText(MISSING_EDITOR);
		await new Promise((resolve) => setTimeout(resolve, 1100));
		// ADM-APP-81.5
		expect({
			reads: editorReads(editorRetry["editor-missing"]),
			notice: missing.getBoundingClientRect().width > 0,
			writes: editorRetry["editor-missing"].server.sent(PATCH).length,
		}).toEqual({ reads: 1, notice: true, writes: 0 });
	},
};
