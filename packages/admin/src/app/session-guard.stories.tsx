import type { Meta, StoryObj } from "@storybook/react-vite";
import type { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, type RouterHistory } from "@tanstack/react-router";
import { configure, expect, screen, userEvent, waitFor } from "storybook/test";
import { sessionQueries, signOut } from "../entities/session/api/queries.ts";
import { idOf } from "../fixtures/builders.ts";
import { conversationOf } from "../fixtures/conversation.ts";
import { type AdminClient, AdminClientError } from "../shared/api/client.ts";
import { createMemoryClient } from "../shared/api/memory-client.ts";
import { createAdminQueryClient } from "../shared/api/provider.tsx";
import { MontiAdminApp } from "./monti-admin.tsx";

configure({ asyncUtilTimeout: 5000 });

const POST_FIRST = idOf(1, 1);
const TAG_FIRST = idOf(1, 2001);
const MEDIA_FOLDER = idOf(2, 4);

const settleUi = () => new Promise<void>((resolve) => setTimeout(resolve, 200));

interface Deferred<T> {
	promise: Promise<T>;
	resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

interface GuardHarness {
	client: AdminClient;
	queryClient: QueryClient;
	history: RouterHistory;
	protectedCalls: string[];
	sessionGetCount: () => number;
	setSessionMode: (mode: "live" | "null" | "error") => void;
	setDeleteFails: (fails: boolean) => void;
	setTrashUnauthorized: (on: boolean) => void;
	holdEntriesUpdate: () => void;
}

function createGuardHarness(options: {
	initialPath: string;
	signedIn: boolean;
	sessionGate?: Promise<void>;
	initialSessionMode?: "live" | "null" | "error";
}): GuardHarness {
	localStorage.clear();
	const base = createMemoryClient({ scenario: "default", signedIn: options.signedIn });
	const protectedCalls: string[] = [];
	let sessionGets = 0;
	let sessionMode: "live" | "null" | "error" = options.initialSessionMode ?? "live";
	let deleteFails = false;
	let trashUnauthorized = false;
	let holdUpdate = false;

	const spyResource = <T extends object>(name: string, resource: T): T =>
		new Proxy(resource, {
			get(target, prop, receiver) {
				const value = Reflect.get(target, prop, receiver);
				if (typeof value !== "function") return value;
				return (...args: unknown[]) => {
					const op = `${name}.${String(prop)}`;
					protectedCalls.push(op);
					if (trashUnauthorized && op === "trash.restore") {
						return Promise.reject(new AdminClientError("UNAUTHORIZED", "expired"));
					}
					if (holdUpdate && op === "entries.update") {
						return new Promise(() => {});
					}
					return (value as (...a: unknown[]) => unknown).apply(target, args);
				};
			},
		});

	const client: AdminClient = {
		schema: spyResource("schema", base.schema),
		config: spyResource("config", base.config),
		entries: spyResource("entries", base.entries),
		folders: spyResource("folders", base.folders),
		media: spyResource("media", base.media),
		keys: spyResource("keys", base.keys),
		templates: spyResource("templates", base.templates),
		trash: spyResource("trash", base.trash),
		translationStatus: spyResource("translationStatus", base.translationStatus),
		session: {
			get: async (input) => {
				sessionGets += 1;
				if (options.sessionGate && sessionGets === 1) await options.sessionGate;
				if (sessionMode === "error") throw new AdminClientError("INTERNAL_ERROR", "session down");
				if (sessionMode === "null") return { admin: null };
				return base.session.get(input);
			},
			create: (input) => base.session.create(input),
			delete: (input) => {
				if (deleteFails) return Promise.reject(new AdminClientError("INTERNAL_ERROR", "delete failed"));
				return base.session.delete(input);
			},
		},
	};

	const queryClient = createAdminQueryClient();
	const history = createMemoryHistory({ initialEntries: [options.initialPath] });

	return {
		client,
		queryClient,
		history,
		protectedCalls,
		sessionGetCount: () => sessionGets,
		setSessionMode: (mode) => {
			sessionMode = mode;
		},
		setDeleteFails: (fails) => {
			deleteFails = fails;
		},
		setTrashUnauthorized: (on) => {
			trashUnauthorized = on;
		},
		holdEntriesUpdate: () => {
			holdUpdate = true;
		},
	};
}

function GuardScene({ harness }: { harness: GuardHarness }) {
	return (
		<MontiAdminApp
			client={harness.client}
			queryClient={harness.queryClient}
			script={conversationOf("default")}
			history={harness.history}
		/>
	);
}

const meta = {
	title: "Tests/AppAuthGuard",
	component: GuardScene,
	parameters: { layout: "fullscreen" },
} satisfies Meta<typeof GuardScene>;
export default meta;

type Story = StoryObj<typeof meta>;

let pendingGate: Deferred<void>;
let pendingHarness: GuardHarness;

export const BlocksProtectedUntilSessionResolved: Story = {
	name: "ADM-APP-1 세션을 확인하기 전에는 보호 화면과 보호 API를 열지 않고, 인증이 확인되면 요청한 화면을 연다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		pendingGate = deferred<void>();
		pendingHarness = createGuardHarness({
			initialPath: "/media",
			signedIn: true,
			sessionGate: pendingGate.promise,
		});
		return <GuardScene harness={pendingHarness} />;
	},
	play: async ({ canvas }) => {
		await waitFor(() => {
			// ADM-APP-1.1
			expect(pendingHarness.sessionGetCount()).toBe(1);
		});
		// ADM-APP-1.1
		expect(pendingHarness.protectedCalls).toEqual([]);
		// ADM-APP-1.1
		expect(canvas.queryByRole("navigation")).toBeNull();
		// ADM-APP-1.1
		expect(canvas.queryByRole("heading", { name: /^미디어/ })).toBeNull();

		pendingGate.resolve();
		await waitFor(() => {
			// ADM-APP-1.2
			expect(canvas.getByRole("heading", { name: /^미디어/ })).toBeVisible();
		});
		// ADM-APP-1.2
		expect(canvas.getByRole("navigation")).toBeVisible();
	},
};

let unauthHarness: GuardHarness;

export const RedirectsToSignInAndReturns: Story = {
	name: "ADM-APP-2 미인증 상태로 보호 화면에 들어가면 현재 경로를 next에 담아 로그인 화면으로 이동하고, 로그인 뒤 원래 화면으로 돌아온다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		unauthHarness = createGuardHarness({
			initialPath: `/media?folder=${MEDIA_FOLDER}`,
			signedIn: false,
		});
		return <GuardScene harness={unauthHarness} />;
	},
	play: async ({ canvas }) => {
		const emailInput = await canvas.findByLabelText("이메일");
		// ADM-APP-2.1
		expect(unauthHarness.protectedCalls).toEqual([]);
		// ADM-APP-2.1
		expect(unauthHarness.history.location.pathname).toBe("/sign-in");
		// ADM-APP-2.1
		expect(decodeURIComponent(unauthHarness.history.location.search)).toContain(`/media?folder=${MEDIA_FOLDER}`);

		await userEvent.type(emailInput, "admin@example.dev");
		await userEvent.type(canvas.getByLabelText("비밀번호"), "pw{Enter}");

		await waitFor(() => {
			// ADM-APP-2.2
			expect(canvas.getByRole("heading", { name: /미디어.*표지|표지/ })).toBeVisible();
		});
		// ADM-APP-2.2
		expect(unauthHarness.history.location.pathname).toBe("/media");
		// ADM-APP-2.2
		expect(unauthHarness.history.location.search).toContain(MEDIA_FOLDER);
	},
};

let initialErrorHarness: GuardHarness;

export const InitialSessionErrorRecoversOnRetry: Story = {
	name: "ADM-APP-3 초기 세션 확인 조회가 실패하면 로그인 화면으로 보내지 않고 오류 안내와 다시 시도 버튼을 보여 주며, 재시도 성공 시 원래 화면을 연다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		initialErrorHarness = createGuardHarness({
			initialPath: "/trash",
			signedIn: true,
			initialSessionMode: "error",
		});
		return <GuardScene harness={initialErrorHarness} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const retryButton = await canvas.findByRole("button", { name: "다시 시도" });
		// ADM-APP-3.1
		expect(initialErrorHarness.history.location.pathname).toBe("/trash");
		// ADM-APP-3.1
		expect(canvasElement.querySelector("[data-slot='auth-shell']")).not.toBeNull();
		// ADM-APP-3.1
		expect(canvas.getByText("세션을 확인하지 못했어요")).toBeVisible();
		// ADM-APP-3.1
		expect(retryButton).toBeVisible();

		initialErrorHarness.setSessionMode("live");
		await userEvent.click(retryButton);

		await waitFor(() => {
			// ADM-APP-3.2
			expect(canvas.getByRole("heading", { name: /^휴지통/ })).toBeVisible();
		});
	},
};

let cancelExpiryHarness: GuardHarness;

export const UnsavedExpiryCancelThenExitViaSidebar: Story = {
	name: "ADM-APP-4 편집기에 저장하지 않은 변경이 있는 상태에서 세션이 만료되어 이탈 확인 창을 취소하면 작업을 유지하고, 이후 다른 화면으로 이동하려 할 때 로그인으로 간다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		cancelExpiryHarness = createGuardHarness({
			initialPath: `/c/posts/${POST_FIRST}`,
			signedIn: true,
		});
		cancelExpiryHarness.holdEntriesUpdate();
		return <GuardScene harness={cancelExpiryHarness} />;
	},
	play: async ({ canvas }) => {
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 수정중");

		cancelExpiryHarness.setSessionMode("null");
		await cancelExpiryHarness.queryClient.invalidateQueries({ queryKey: sessionQueries.all });

		const dialogHeading = await screen.findByRole("heading", { name: "저장하지 않고 나갈까요?" });
		await waitFor(() => {
			// ADM-APP-4.1
			expect(dialogHeading).toBeVisible();
		});
		// ADM-APP-4.1
		expect(titleInput).toBeVisible();

		await userEvent.click(screen.getByRole("button", { name: "취소" }));
		await waitFor(() => {
			// ADM-APP-4.2
			expect(screen.queryByRole("heading", { name: "저장하지 않고 나갈까요?" })).toBeNull();
		});
		// ADM-APP-4.2
		expect(canvas.getByRole("textbox", { name: "제목" })).toBeVisible();
		// ADM-APP-4.2
		expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("블로그를 다시 만든 이유 수정중");

		await cancelExpiryHarness.queryClient.refetchQueries({ queryKey: sessionQueries.all });
		await settleUi();
		// ADM-APP-4.2
		expect(screen.queryByRole("heading", { name: "저장하지 않고 나갈까요?" })).toBeNull();

		await userEvent.click(canvas.getByRole("button", { name: /^미디어/ }));
		await screen.findByRole("heading", { name: "저장하지 않고 나갈까요?" });
		const callsBeforeLeave = cancelExpiryHarness.protectedCalls.length;
		await userEvent.click(screen.getByRole("button", { name: "나가기" }));

		await waitFor(() => {
			// ADM-APP-4.3
			expect(cancelExpiryHarness.history.location.pathname).toBe("/sign-in");
		});
		// ADM-APP-4.3
		expect(canvas.getByLabelText("이메일")).toBeVisible();
		// ADM-APP-4.3
		expect(cancelExpiryHarness.protectedCalls.slice(callsBeforeLeave)).not.toContain("media.list");
	},
};

let leaveExpiryHarness: GuardHarness;

export const UnsavedExpiryConfirmLeavesToSignIn: Story = {
	name: "ADM-APP-5 편집기에 저장하지 않은 변경이 있는 상태에서 세션이 만료되어 이탈 확인 창에서 나가기를 누르면 현재 글 경로를 담아 로그인 화면으로 이동한다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		leaveExpiryHarness = createGuardHarness({
			initialPath: `/c/posts/${POST_FIRST}`,
			signedIn: true,
		});
		leaveExpiryHarness.holdEntriesUpdate();
		return <GuardScene harness={leaveExpiryHarness} />;
	},
	play: async ({ canvas }) => {
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 작성중");

		leaveExpiryHarness.setSessionMode("null");
		await leaveExpiryHarness.queryClient.invalidateQueries({ queryKey: sessionQueries.all });

		await screen.findByRole("heading", { name: "저장하지 않고 나갈까요?" });
		await userEvent.click(screen.getByRole("button", { name: "나가기" }));

		await waitFor(() => {
			// ADM-APP-5.1
			expect(leaveExpiryHarness.history.location.pathname).toBe("/sign-in");
		});
		// ADM-APP-5.1
		expect(decodeURIComponent(leaveExpiryHarness.history.location.search)).toContain(`/c/posts/${POST_FIRST}`);
	},
};

let unauthApiHarness: GuardHarness;

export const ProtectedApiUnauthorizedRechecksSession: Story = {
	name: "ADM-APP-6 인증된 화면에서 보호 API가 UNAUTHORIZED로 실패하면 세션을 다시 확인하고, 만료되었으면 로그인 화면으로 이동한다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		unauthApiHarness = createGuardHarness({
			initialPath: "/trash",
			signedIn: true,
		});
		return <GuardScene harness={unauthApiHarness} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: /^휴지통/ });
		const beforeGets = unauthApiHarness.sessionGetCount();

		unauthApiHarness.setTrashUnauthorized(true);
		unauthApiHarness.setSessionMode("null");

		await userEvent.click(await canvas.findByRole("button", { name: "old-notice 더보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "복원" }));

		await waitFor(() => {
			// ADM-APP-6.1
			expect(unauthApiHarness.sessionGetCount()).toBeGreaterThan(beforeGets);
		});
		await waitFor(() => {
			// ADM-APP-6.2
			expect(unauthApiHarness.history.location.pathname).toBe("/sign-in");
		});
		// ADM-APP-6.2
		expect(decodeURIComponent(unauthApiHarness.history.location.search)).toContain("/trash");
	},
};

let bgErrorHarness: GuardHarness;

export const BackgroundSessionErrorKeepsWorkspaceOpen: Story = {
	name: "ADM-APP-7 이미 인증되어 작업 중인 화면에서 백그라운드 세션 재조회가 실패해도 작업 화면을 닫지 않는다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		bgErrorHarness = createGuardHarness({
			initialPath: `/c/posts/${POST_FIRST}`,
			signedIn: true,
		});
		bgErrorHarness.holdEntriesUpdate();
		return <GuardScene harness={bgErrorHarness} />;
	},
	play: async ({ canvas }) => {
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 유지됨");

		bgErrorHarness.setSessionMode("error");
		await bgErrorHarness.queryClient.refetchQueries({ queryKey: sessionQueries.all });
		await waitFor(() => {
			// ADM-APP-7.1
			expect(bgErrorHarness.queryClient.getQueryState(sessionQueries.currentKey)?.status).toBe("error");
		});
		await settleUi();

		// ADM-APP-7.1
		expect(bgErrorHarness.history.location.pathname).toBe(`/c/posts/${POST_FIRST}`);
		// ADM-APP-7.1
		expect(canvas.queryByText("세션을 확인하지 못했어요")).toBeNull();
		// ADM-APP-7.1
		expect(canvas.getByRole("textbox", { name: "제목" })).toBeVisible();
		// ADM-APP-7.1
		expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("블로그를 다시 만든 이유 유지됨");
	},
};

let signOutHarness: GuardHarness;

export const SignOutClearsCacheAndRedirectsWithoutRefetch: Story = {
	name: "ADM-APP-8 로그아웃에 성공하면 보호 화면을 닫고 세션과 보호 데이터 캐시를 비운 뒤 로그인 화면으로 이동한다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		signOutHarness = createGuardHarness({
			initialPath: "/c/posts",
			signedIn: true,
		});
		return <GuardScene harness={signOutHarness} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: /^글/ });
		let deleteCalled = false;
		const origDelete = signOutHarness.client.session.delete;
		signOutHarness.client.session.delete = (input) => {
			deleteCalled = true;
			return origDelete(input);
		};
		const callsBeforeSignOut = signOutHarness.protectedCalls.length;

		await signOut(signOutHarness.client, signOutHarness.queryClient);

		// ADM-APP-8.1
		expect(deleteCalled).toBe(true);

		await waitFor(() => {
			// ADM-APP-8.2
			expect(signOutHarness.history.location.pathname).toBe("/sign-in");
		});
		// ADM-APP-8.2
		expect(await canvas.findByLabelText("이메일")).toBeVisible();

		await waitFor(() => {
			const remainingProtected = signOutHarness.queryClient
				.getQueryCache()
				.getAll()
				.filter((query) => query.queryKey[0] !== sessionQueries.all[0]);
			// ADM-APP-8.3
			expect(remainingProtected).toHaveLength(0);
		});
		// ADM-APP-8.3
		expect(signOutHarness.queryClient.getQueryData(sessionQueries.currentKey)).toEqual({ admin: null });
		// ADM-APP-8.3
		expect(signOutHarness.protectedCalls.slice(callsBeforeSignOut)).toEqual([]);
	},
};

let signOutFailHarness: GuardHarness;

export const SignOutFailureKeepsSessionAndWorkspace: Story = {
	name: "ADM-APP-9 로그아웃 요청이 실패하면 세션과 보호 데이터 캐시를 유지하고 현재 화면에 머문다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		signOutFailHarness = createGuardHarness({
			initialPath: "/c/posts",
			signedIn: true,
		});
		signOutFailHarness.setDeleteFails(true);
		return <GuardScene harness={signOutFailHarness} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("heading", { name: /^글/ });
		let rejected = false;
		try {
			await signOut(signOutFailHarness.client, signOutFailHarness.queryClient);
		} catch {
			rejected = true;
		}
		// ADM-APP-9.1
		expect(rejected).toBe(true);
		// ADM-APP-9.1
		expect(signOutFailHarness.history.location.pathname).toBe("/c/posts");
		// ADM-APP-9.1
		expect(
			(signOutFailHarness.queryClient.getQueryData(sessionQueries.currentKey) as { admin: unknown } | undefined)?.admin,
		).not.toBeNull();
		// ADM-APP-9.1
		expect(
			signOutFailHarness.queryClient
				.getQueryCache()
				.getAll()
				.some((query) => query.queryKey[0] !== sessionQueries.all[0]),
		).toBe(true);
	},
};

let sideSearchHarness: GuardHarness;

export const RegressionSideEditorSearchAfterDeclinedExpiry: Story = {
	name: "회귀: 사이드 편집기에서 만료 확인을 취소한 뒤 목록을 검색해도 편집기와 미저장 내용이 사라지지 않는다",
	args: { harness: undefined as unknown as GuardHarness },
	render: () => {
		sideSearchHarness = createGuardHarness({
			initialPath: `/c/tags?entry=${TAG_FIRST}`,
			signedIn: true,
		});
		sideSearchHarness.holdEntriesUpdate();
		return <GuardScene harness={sideSearchHarness} />;
	},
	play: async ({ canvas }) => {
		const nameInput = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.type(nameInput, " 편집중");

		sideSearchHarness.setSessionMode("null");
		await sideSearchHarness.queryClient.invalidateQueries({ queryKey: sessionQueries.all });

		const dialogHeading = await screen.findByRole("heading", { name: "저장하지 않고 나갈까요?" });
		await waitFor(() => expect(dialogHeading).toBeVisible());
		await userEvent.click(screen.getByRole("button", { name: "취소" }));
		await waitFor(() => expect(screen.queryByRole("heading", { name: "저장하지 않고 나갈까요?" })).toBeNull());

		const searchInput = canvas.getByRole("searchbox");
		await userEvent.type(searchInput, "안내{Enter}");
		await settleUi();

		expect(sideSearchHarness.history.location.pathname).toBe("/c/tags");
		expect(decodeURIComponent(sideSearchHarness.history.location.search)).toContain("q=안내");
		expect(screen.queryByRole("heading", { name: "저장하지 않고 나갈까요?" })).toBeNull();
		expect(canvas.getByRole("textbox", { name: "이름" })).toBeVisible();
		expect(canvas.getByRole("textbox", { name: "이름" })).toHaveValue("안내 편집중");
	},
};
