import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider, type QueryState, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useState } from "react";
import { configure, expect, fireEvent, userEvent, waitFor } from "storybook/test";
import { sessionQueries } from "../../../entities/session/api/queries.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import {
	createMemoryClient,
	type MemoryClient,
	type MemoryClientOptions,
	memoryTransport,
} from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { SignInPage } from "./sign-in-page.tsx";

configure({ asyncUtilTimeout: 5000 });

type NavCall = [to: string, options: { replace: true }];

interface StoryState {
	client: MemoryClient;
	queryClient: QueryClient;
	events: string[];
	createCalls: unknown[];
	navCalls: NavCall[];
	cachedStateAtNav?: QueryState<unknown, Error>;
	cachedSessionAtNav?: unknown;
	releaseCreate?: () => void;
	releaseStaleGet?: () => void;
}

let activeState: StoryState | null = null;

function requireState(): StoryState {
	if (activeState === null) throw new Error("스토리 상태가 초기화되지 않았다");
	return activeState;
}

function makeQueryClient() {
	return new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
	});
}

function createSpyState(options: MemoryClientOptions = {}, extra?: { holdCreate?: boolean; delaySecondGet?: boolean }) {
	const events: string[] = [];
	const createCalls: unknown[] = [];
	const navCalls: NavCall[] = [];
	const queryClient = makeQueryClient();
	const client = createMemoryClient({ scenario: "default", signedIn: false, ...options });
	const origCreate = client.session.create;
	const origGet = client.session.get;
	let getCount = 0;
	let releaseCreate: (() => void) | undefined;

	client.session.create = async (input) => {
		createCalls.push(input);
		events.push("create");
		if (extra?.holdCreate) {
			await new Promise<void>((resolve) => {
				releaseCreate = resolve;
			});
		}
		return origCreate(input);
	};
	client.session.get = async (input) => {
		getCount += 1;
		if (extra?.delaySecondGet && getCount > 1) await new Promise((resolve) => setTimeout(resolve, 40));
		const res = await origGet(input);
		events.push("get");
		return res;
	};

	const state: StoryState = { client, queryClient, events, createCalls, navCalls };
	Object.defineProperty(state, "releaseCreate", { get: () => releaseCreate });
	activeState = state;
	return state;
}

/** 준비 단계에서 조건이 맞을 때까지 기다린다(`expect` 없이). */
async function waitUntil(check: () => boolean, message: string): Promise<void> {
	await waitFor(() => {
		if (!check()) throw new Error(message);
	});
}

async function submitCredentials(
	canvas: {
		findByLabelText: (label: string) => Promise<HTMLElement>;
		getByLabelText: (label: string) => HTMLElement;
		getByRole: (role: string, options: { name: string }) => HTMLElement;
	},
	email: string,
	password: string,
) {
	const emailInput = await canvas.findByLabelText("이메일");
	const passwordInput = canvas.getByLabelText("비밀번호");
	await userEvent.type(emailInput, email);
	await userEvent.type(passwordInput, password);
	await userEvent.click(canvas.getByRole("button", { name: "로그인" }));
	return { emailInput, passwordInput };
}

function SignInStoryHost({ state, next, extra }: { state: StoryState; next?: string; extra?: ReactNode }) {
	return (
		<I18nProvider language="ko">
			<QueryClientProvider client={state.queryClient}>
				<AdminClientProvider client={state.client} transport={memoryTransport}>
					<div className="flex h-screen flex-col">
						{extra}
						<SignInPage
							next={next}
							onSignedIn={(to, options) => {
								const key = sessionQueries.current(state.client).queryKey;
								state.cachedStateAtNav = state.queryClient.getQueryState(key);
								state.cachedSessionAtNav = state.queryClient.getQueryData(key);
								state.events.push("navigate");
								state.navCalls.push([to, options]);
							}}
						/>
					</div>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

const meta = {
	title: "Tests/Pages/SignIn",
	parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const EnterSignInRefreshesSession: Story = {
	name: "ADM-SGN-1 이메일과 비밀번호를 입력해 Enter로 로그인하면 세션을 갱신한 뒤 돌아갈 주소로 이동한다",
	render: () => {
		const [state] = useState(() => {
			const s = createSpyState({}, { delaySecondGet: true });
			s.client.updateSnapshot((prev) => ({
				...prev,
				admin: { ...prev.admin, email: "Admin@Example.DEV" },
			}));
			return s;
		});
		return <SignInStoryHost state={state} next="/c/posts?folder=1" />;
	},
	play: async ({ canvas }) => {
		const s = requireState();
		const emailInput = await canvas.findByLabelText("이메일");
		const passwordInput = canvas.getByLabelText("비밀번호");
		await userEvent.type(emailInput, "  Admin@Example.DEV  ");
		await userEvent.type(passwordInput, "  pw 123  {Enter}");
		await waitUntil(() => s.navCalls.length > 0, "이동 콜백 대기");
		// ADM-SGN-1.1
		expect(s.createCalls).toEqual([{ email: "Admin@Example.DEV", password: "  pw 123  " }]);
		// ADM-SGN-1.2
		expect(s.events).toEqual(["get", "create", "get", "navigate"]);
		// ADM-SGN-1.3
		expect(s.navCalls).toEqual([["/c/posts?folder=1", { replace: true }]]);
	},
};

export const AlreadySignedInRedirectsWithoutForm: Story = {
	name: "ADM-SGN-2 이미 로그인된 상태에서 로그인 화면에 들어오면 폼을 보이지 않고 바로 돌아갈 주소로 이동한다",
	render: () => {
		const [state] = useState(() => createSpyState({ signedIn: true, delayMs: { "session.get": 120 } }));
		return <SignInStoryHost state={state} next="/media" />;
	},
	play: async ({ canvas }) => {
		const s = requireState();
		// ADM-SGN-2.1
		expect(canvas.queryByRole("button", { name: "로그인" })).toBeNull();
		await waitUntil(() => s.navCalls.length > 0, "이미 로그인 이동 대기");
		// ADM-SGN-2.1
		expect(canvas.queryByRole("button", { name: "로그인" })).toBeNull();
		// ADM-SGN-2.2
		expect(s.navCalls).toEqual([["/media", { replace: true }]]);
	},
};

export const InvalidInputShowsFieldErrors: Story = {
	name: "ADM-SGN-3 이메일 형식이 맞지 않거나 비밀번호가 비어 있으면 요청을 보내지 않고 입력 칸에 오류를 표시한다",
	render: () => {
		const [state] = useState(() => createSpyState());
		return <SignInStoryHost state={state} />;
	},
	play: async ({ canvas }) => {
		const s = requireState();
		const emailInput = await canvas.findByLabelText("이메일");
		const passwordInput = canvas.getByLabelText("비밀번호");
		await userEvent.type(emailInput, "not-an-email");
		await userEvent.click(canvas.getByRole("button", { name: "로그인" }));
		// ADM-SGN-3.1
		expect(s.createCalls).toHaveLength(0);
		// ADM-SGN-3.2
		expect(canvas.getByText("이메일 형식이 맞지 않아요.")).toBeVisible();
		// ADM-SGN-3.3
		expect(canvas.getByText("채워 주세요.")).toBeVisible();
		// ADM-SGN-3.4
		expect(emailInput).toHaveAttribute("aria-invalid", "true");
		// ADM-SGN-3.4
		expect(passwordInput).toHaveAttribute("aria-invalid", "true");
	},
};

export const RetypingClearsFieldErrors: Story = {
	name: "ADM-SGN-4 입력 오류가 표시된 칸에 값을 다시 입력하면 해당 칸의 오류가 지워진다",
	render: () => {
		const [state] = useState(() => createSpyState());
		return <SignInStoryHost state={state} />;
	},
	play: async ({ canvas }) => {
		const emailInput = await canvas.findByLabelText("이메일");
		const passwordInput = canvas.getByLabelText("비밀번호");
		await userEvent.click(canvas.getByRole("button", { name: "로그인" }));
		await waitUntil(() => canvas.queryAllByText("채워 주세요.").length === 2, "두 칸 오류 표시 대기");

		await userEvent.type(emailInput, "a");
		// ADM-SGN-4.1
		expect(emailInput).not.toHaveAttribute("aria-invalid", "true");
		// ADM-SGN-4.1
		expect(canvas.getAllByText("채워 주세요.")).toHaveLength(1);

		await userEvent.type(passwordInput, "1");
		// ADM-SGN-4.2
		expect(passwordInput).not.toHaveAttribute("aria-invalid", "true");
		// ADM-SGN-4.2
		expect(canvas.queryByText("채워 주세요.")).toBeNull();
	},
};

export const WrongCredentialsKeepsEmailAndFocusesPassword: Story = {
	name: "ADM-SGN-5 이메일이나 비밀번호가 틀리면 자격 증명 오류를 알리고 이메일을 유지한 채 비밀번호 칸으로 초점을 돌려준다",
	render: () => {
		const [state] = useState(() => createSpyState({ failOn: { "session.create": "UNAUTHORIZED" } }));
		return <SignInStoryHost state={state} />;
	},
	play: async ({ canvas }) => {
		const s = requireState();
		const { emailInput, passwordInput } = await submitCredentials(canvas, "wrong@example.dev", "bad-pw");

		const alert = await canvas.findByRole("alert");
		// ADM-SGN-5.1
		expect(alert).toHaveTextContent("이메일 또는 비밀번호가 맞지 않아요.");
		// ADM-SGN-5.2
		expect(emailInput).toHaveValue("wrong@example.dev");
		await waitUntil(() => document.activeElement === passwordInput, "비밀번호 칸 초점 복구 대기");
		// ADM-SGN-5.3
		expect(document.activeElement).toBe(passwordInput);
		// ADM-SGN-5.4
		expect(s.navCalls).toHaveLength(0);
	},
};

export const InternalErrorHidesRawMessage: Story = {
	name: "ADM-SGN-6 서버나 네트워크 오류로 로그인에 실패하면 내부 오류 원문을 감춘 일반 안내를 표시한다",
	render: () => {
		const [state] = useState(() =>
			createSpyState({ failOn: { "session.create": new AdminClientError("INTERNAL_ERROR", "secret-db-stack") } }),
		);
		return <SignInStoryHost state={state} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await submitCredentials(canvas, "admin@example.dev", "pw");

		const alert = await canvas.findByRole("alert");
		// ADM-SGN-6.1
		expect(alert).toHaveTextContent("로그인하지 못했어요. 다시 시도해 주세요.");
		// ADM-SGN-6.2
		expect(canvasElement.textContent).not.toContain("secret-db-stack");
	},
};

export const PendingSubmitDisablesControlsAndBlocksDuplicates: Story = {
	name: "ADM-SGN-7 로그인 요청이 진행 중일 때는 입력과 버튼을 비활성화해 중복 제출을 막는다",
	render: () => {
		const [state] = useState(() => createSpyState({}, { holdCreate: true }));
		return <SignInStoryHost state={state} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const s = requireState();
		const adminEmail = s.client.getSnapshot().admin.email;
		const emailInput = await canvas.findByLabelText("이메일");
		const passwordInput = canvas.getByLabelText("비밀번호");
		const submitButton = canvas.getByRole("button", { name: "로그인" });
		await userEvent.type(emailInput, adminEmail);
		await userEvent.type(passwordInput, "pw");
		await userEvent.click(submitButton);
		await waitUntil(() => Boolean(s.releaseCreate), "로그인 요청 대기");

		// ADM-SGN-7.1
		expect(submitButton).toBeDisabled();
		// ADM-SGN-7.2
		expect(emailInput).toBeDisabled();
		// ADM-SGN-7.2
		expect(passwordInput).toBeDisabled();

		const form = canvasElement.querySelector("form");
		if (form) fireEvent.submit(form);
		s.releaseCreate?.();
		await waitUntil(() => s.navCalls.length > 0, "완료 후 이동 대기");

		// ADM-SGN-7.3
		expect(s.createCalls).toHaveLength(1);
		// ADM-SGN-7.4
		expect(s.navCalls).toEqual([["/", { replace: true }]]);
	},
};

export const SessionGetFailureStillAllowsSignIn: Story = {
	name: "ADM-SGN-8 세션 확인 조회가 실패해도 로그인 폼을 그대로 열어 로그인할 수 있다",
	render: () => {
		const [state] = useState(() => createSpyState({ failOn: { "session.get": "INTERNAL_ERROR" } }));
		return <SignInStoryHost state={state} />;
	},
	play: async ({ canvas }) => {
		const s = requireState();
		const adminEmail = s.client.getSnapshot().admin.email;
		const emailInput = await canvas.findByLabelText("이메일");
		// ADM-SGN-8.1
		expect(emailInput).toBeVisible();

		await submitCredentials(canvas, adminEmail, "pw");
		await waitUntil(() => s.navCalls.length > 0, "세션 재조회 실패 후 이동 대기");

		// ADM-SGN-8.2
		expect(s.createCalls).toHaveLength(1);
		// ADM-SGN-8.3
		expect(s.cachedStateAtNav).toBeUndefined();
		// ADM-SGN-8.3
		expect(s.navCalls).toEqual([["/", { replace: true }]]);
	},
};

function FailedQueryProbe({ onFetch }: { onFetch: () => void }) {
	useQuery({
		queryKey: ["probe", "failed"],
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
		queryFn: async () => {
			onFetch();
			throw new Error("401");
		},
	});
	return null;
}

export const InvalidatesFailedQueriesAndCancelsStaleRefetch: Story = {
	name: "회귀: 제출 중 겹친 session.get을 취소해 최신 세션을 캐시하고, 로그인 성공 시 실패한 쿼리를 다시 읽는다",
	render: () => {
		const [state] = useState(() => {
			const s = createSpyState();
			const origGet = s.client.session.get;
			let getCalls = 0;
			let releaseStale: (() => void) | undefined;
			s.client.session.get = async (input) => {
				getCalls += 1;
				if (getCalls === 2) {
					// 제출 전에 시작된 낡은 재조회가 create 이후에 null을 돌려주는 경합을 만든다.
					await new Promise<void>((resolve) => {
						releaseStale = resolve;
					});
					return { admin: null };
				}
				return origGet(input);
			};
			Object.defineProperty(s, "releaseStaleGet", { get: () => releaseStale });
			return s;
		});
		return (
			<SignInStoryHost
				state={state}
				extra={
					<FailedQueryProbe
						onFetch={() => {
							state.events.push("probe");
						}}
					/>
				}
			/>
		);
	},
	play: async ({ canvas }) => {
		const s = requireState();
		const emailInput = await canvas.findByLabelText("이메일");
		const passwordInput = canvas.getByLabelText("비밀번호");
		await userEvent.type(emailInput, s.client.getSnapshot().admin.email);
		await userEvent.type(passwordInput, "pw");
		// 제출 직전 탭 복귀 재조회를 일으키고 응답을 붙잡아 둔 채 로그인한다.
		void s.queryClient.refetchQueries({ queryKey: sessionQueries.all });
		await waitUntil(() => Boolean(s.releaseStaleGet), "낡은 재조회 시작 대기");
		await userEvent.click(canvas.getByRole("button", { name: "로그인" }));
		await waitUntil(() => s.createCalls.length === 1, "로그인 요청 대기");
		s.releaseStaleGet?.();
		await waitUntil(() => s.navCalls.length > 0, "이동 대기");

		expect((s.cachedSessionAtNav as { admin: { email: string } | null } | undefined)?.admin?.email).toBe(
			s.client.getSnapshot().admin.email,
		);
		expect(s.events.filter((e) => e === "probe").length).toBeGreaterThanOrEqual(2);
	},
};

export const RedirectsAfterFailedSubmitWhenOtherTabSignedIn: Story = {
	name: "회귀: 제출 중 다른 탭 로그인으로 세션이 채워지고 이 탭 제출이 실패해도 빈 화면에 멈추지 않고 이동한다",
	render: () => {
		const [state] = useState(() =>
			createSpyState({ failOn: { "session.create": "INTERNAL_ERROR" } }, { holdCreate: true }),
		);
		return <SignInStoryHost state={state} next="/media" />;
	},
	play: async ({ canvas }) => {
		const s = requireState();
		const admin = s.client.getSnapshot().admin;
		await submitCredentials(canvas, admin.email, "pw");
		await waitUntil(() => Boolean(s.releaseCreate), "제출 진행 대기");
		s.queryClient.setQueryData(sessionQueries.current(s.client).queryKey, { admin });
		// 제출이 끝나기 전까지는 폼이 유지되고 조기 이동하지 않아야 한다.
		await new Promise((resolve) => setTimeout(resolve, 40));
		expect(s.navCalls).toHaveLength(0);
		expect(canvas.getByRole("button", { name: "로그인" })).toBeVisible();
		s.releaseCreate?.();
		await waitUntil(() => s.navCalls.length > 0, "제출 종료 후 자동 이동 대기");
		expect(s.navCalls).toEqual([["/media", { replace: true }]]);
	},
};
