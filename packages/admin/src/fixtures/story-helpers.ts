import { type InfiniteData, QueryClient } from "@tanstack/react-query";
import { userEvent, waitFor, within } from "storybook/test";
import type { CoreTemplate, Schema } from "../data/types.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../shared/api/memory-client.ts";
import { loadMoreArea, scrollerOf } from "./batches.ts";
import type { Fixtures } from "./scenarios.ts";

// 스토리북 테스트들이 공유하는 스키마 · 오류 경계 허용 · 무효화 추적 도우미.

export function ignoreCaughtError(...expectedMessages: string[]) {
	return {
		react: {
			rootOptions: {
				onCaughtError(error: unknown) {
					if (error instanceof Error && expectedMessages.includes(error.message)) return;
					console.error(error);
				},
			},
		},
	};
}

const MULTI_BODY_SCHEMA: Schema = {
	locales: ["ko"],
	collections: {
		posts: { label: "글", body: true, fields: { title: { type: "text", label: "제목" } } },
		notes: { label: "노트", body: true, fields: { title: { type: "text", label: "제목" } } },
		tags: { label: "태그", body: false, fields: { name: { type: "text", label: "이름" } } },
	},
};

export const FIELD_ONLY_SCHEMA: Schema = {
	locales: ["ko"],
	collections: {
		tags: { label: "태그", body: false, fields: { name: { type: "text", label: "이름" } } },
	},
};

export function createTemplateStoryClient(
	items: readonly CoreTemplate[],
	options: MemoryClientOptions & { schema?: Schema } = {},
): MemoryClient {
	const { schema = MULTI_BODY_SCHEMA, ...rest } = options;
	const client = createMemoryClient({ scenario: "empty", ...rest });
	client.updateSnapshot((prev) => ({
		...prev,
		schema,
		templates: [...items],
	}));
	return client;
}

export function createStoryQueryClient() {
	return new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
	});
}

export function createPendingGate() {
	let calls = 0;
	let release: (() => void) | null = null;
	const wait = () => {
		calls += 1;
		return new Promise<void>((resolve) => {
			release = resolve;
		});
	};
	return { wait, getCalls: () => calls, release: () => release?.() };
}

export function createInvalidationTracker(seedKey: readonly unknown[], seedValue: unknown) {
	const invalidated: string[][] = [];
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY }, mutations: { retry: false } },
	});
	queryClient.setQueryData(seedKey, seedValue);
	const origInvalidate = queryClient.invalidateQueries.bind(queryClient);
	queryClient.invalidateQueries = ((filters?: { queryKey?: readonly unknown[] }) => {
		if (filters?.queryKey) invalidated.push(filters.queryKey.map(String));
		return origInvalidate(filters);
	}) as typeof queryClient.invalidateQueries;
	return { queryClient, invalidated };
}

type RefreshCanvas = Pick<ReturnType<typeof within>, "findByRole" | "queryByRole" | "queryByText" | "queryAllByText">;
const STALE_NOTICE = "최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.";
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function readActivity(queries: QueryClient, key: readonly unknown[], status: "error" | "success") {
	return queries
		.getQueryCache()
		.findAll({ queryKey: key, type: "active" })
		.some((query) => query.state.status === status);
}

/** 실패시킬 조회 하나를 고르고 화면 전체 재조회와 사용자 복구를 실행한다. */
export function createBackgroundRefreshWitness(input: {
	createClient: (patch: (base: Fixtures) => Partial<Fixtures>, options?: MemoryClientOptions) => MemoryClient;
	cases: readonly {
		operation: string;
		key: readonly unknown[];
		recover?: (prev: Fixtures) => Partial<Fixtures>;
		rowName?: string;
		folderName?: string;
		label?: string;
	}[];
	rowName: string;
	folderName: string;
	errorMessage: string;
	sceneRows: (title: string) => Partial<Fixtures>;
	pagination: {
		seed: (prev: Fixtures) => Partial<Fixtures>;
		firstName: string;
	};
}) {
	const { cases, errorMessage, sceneRows } = input;
	let queryClient: QueryClient;
	let client: MemoryClient;
	let failure: string | null = null;
	let firstPageOnly = false;
	let offsets: number[] = [];
	let counts: Record<string, number>;
	return {
		setup() {
			failure = null;
			firstPageOnly = false;
			offsets = [];
			counts = {};
			const failOn = Object.fromEntries(
				cases.map(({ operation }) => [
					operation,
					(request: unknown) => {
						counts[operation] = (counts[operation] ?? 0) + 1;
						const offset = (request as { offset?: number } | undefined)?.offset;
						if (operation === cases[0].operation && offset !== undefined) offsets.push(offset);
						const firstPage = offset === 0;
						return failure === operation && (!firstPageOnly || firstPage) ? ("INTERNAL_ERROR" as const) : undefined;
					},
				]),
			);
			client = input.createClient(() => sceneRows(input.rowName), { failOn });
			return client;
		},
		onQueryClient(next: QueryClient) {
			queryClient = next;
		},
		expectedFailures: cases.map(({ operation }) => ({
			operation,
			failed: true,
			row: true,
			folder: true,
			error: false,
			stale: true,
		})),
		expectedRecoveries: cases.map(({ operation }) => ({ operation, retryOnly: true, replaced: true, stale: false })),
		async observe(canvas: RefreshCanvas) {
			const failures = [];
			const recoveries = [];
			let row = input.rowName;
			let folder = input.folderName;
			for (const each of cases) {
				const { operation, key, recover, rowName, folderName, label } = each;
				await canvas.findByRole("link", { name: row });
				failure = operation;
				await queryClient.invalidateQueries();
				await canvas.findByRole("button", { name: "다시 시도" });
				failures.push({
					operation,
					failed: readActivity(queryClient, key, "error"),
					row: canvas.queryByRole("link", { name: row })?.isConnected ?? false,
					folder: canvas.queryByText(folder)?.isConnected ?? false,
					error: canvas.queryByText(errorMessage) !== null,
					stale:
						canvas.queryByText(STALE_NOTICE) !== null && canvas.queryByRole("button", { name: "다시 시도" }) !== null,
				});
				failure = null;
				if (recover) client.updateSnapshot((prev) => ({ ...prev, ...recover(prev) }));
				const before = { ...counts };
				await userEvent.click(await canvas.findByRole("button", { name: "다시 시도" }));
				await waitFor(() => {
					if (!readActivity(queryClient, key, "success") || canvas.queryByText(STALE_NOTICE)) {
						throw new Error("아직 실패한 조회가 복구되지 않았다");
					}
				});
				const oldRow = row;
				const oldFolder = folder;
				row = rowName ?? row;
				folder = folderName ?? folder;
				await canvas.findByRole("link", { name: row });
				await waitFor(() => {
					if (!canvas.queryByText(folder) || (label && !canvas.queryByText(label)))
						throw new Error("조회 값 반영 대기");
				});
				recoveries.push({
					operation,
					retryOnly: cases.every(
						({ operation: tested }) => (counts[tested] ?? 0) - (before[tested] ?? 0) === (tested === operation ? 1 : 0),
					),
					replaced:
						(oldRow === row || canvas.queryByRole("link", { name: oldRow }) === null) &&
						(oldFolder === folder || canvas.queryByText(oldFolder) === null),
					stale: canvas.queryByText(STALE_NOTICE) !== null,
				});
			}
			const { operation, key } = cases[0];
			const { seed, firstName } = input.pagination;
			client.updateSnapshot((prev) => ({ ...prev, ...seed(prev) }));
			await queryClient.invalidateQueries({ queryKey: key });
			const first = await canvas.findByRole("link", { name: firstName });
			const scroller = scrollerOf(first);
			scroller.scrollTop = 0;
			const query = queryClient.getQueryCache().findAll({ queryKey: key, type: "active" })[0];
			const pages = () => (query.state.data as InfiniteData<unknown> | undefined)?.pages.length ?? 0;
			await waitFor(() => {
				if (!loadMoreArea() || query.state.fetchStatus !== "idle" || pages() === 0)
					throw new Error("다음 묶음이 남은 목록 대기");
			});
			const previous = query.state.data;
			const loaded = pages();
			failure = operation;
			firstPageOnly = true;
			await queryClient.invalidateQueries({ queryKey: key });
			const bottom = await waitFor(() => {
				const area = loadMoreArea();
				if (!area) throw new Error("이어 불러오기 자리가 없다");
				return area;
			});
			const bottomRetry = await within(bottom).findByRole("button", { name: "다시 시도" });
			const before = counts[operation];
			const beforeOffsets = offsets.length;
			scroller.scrollTop = scroller.scrollHeight;
			// 끝에 닿은 스크롤의 관찰자가 다음 묶음을 저절로 부를 기회를 준다.
			await new Promise((resolve) => setTimeout(resolve, 300));
			const buttonRect = bottomRetry.getBoundingClientRect();
			const scrollerRect = scroller.getBoundingClientRect();
			const pagination = {
				kept: query.state.data === previous && pages() === loaded,
				paused: counts[operation] === before,
				stale: within(bottom).queryByText(STALE_NOTICE) !== null,
				bottomVisible: buttonRect.top >= scrollerRect.top && buttonRect.bottom <= scrollerRect.bottom,
				refetchedFirst: false,
				resumed: false,
			};
			failure = null;
			firstPageOnly = false;
			await userEvent.click(bottomRetry);
			await waitFor(() => {
				if (query.state.status !== "success" || canvas.queryAllByText(STALE_NOTICE).length > 0)
					throw new Error("실패한 목록 조회 복구 대기");
			});
			pagination.refetchedFirst = offsets[beforeOffsets] === 0;
			scroller.scrollTop = scroller.scrollHeight;
			await waitFor(() => {
				if (pages() <= loaded) throw new Error("복구 뒤 이어 불러오기 대기");
			});
			pagination.resumed = true;
			return { failures, recoveries, pagination };
		},
	};
}

/** 실제 메뉴의 성공한 변경 뒤 그 목록 읽기만 실패시킨다. */
export function createMutationRefreshWitness(input: {
	createClient: (options: MemoryClientOptions) => MemoryClient;
	method: "move" | "restore";
	operation: string;
	otherReads: readonly string[];
	key: readonly unknown[];
	id: string;
	name: string;
	keepName: string;
	feedback: (canvas: RefreshCanvas) => boolean;
}) {
	const { method, operation, key, id, name, keepName, feedback } = input;
	const operations = [operation, ...input.otherReads];
	let queryClient: QueryClient;
	let client: MemoryClient;
	let fail = false;
	let writes = 0;
	let counts: Record<string, number>;
	const hasItem = (canvas: RefreshCanvas, text: string) =>
		method === "restore" ? canvas.queryByText(text) !== null : canvas.queryByRole("link", { name: text }) !== null;
	const changed = () => client.getSnapshot().trash.some((row) => row.id === id) === (method === "move");
	return {
		expectedFailure: { writes: 1, changed: true, old: true, kept: true, feedback: true, stale: true },
		expectedRecovery: { writes: 1, changed: true, old: false, kept: true, stale: false, retryOnly: true },
		setup() {
			fail = false;
			writes = 0;
			counts = {};
			client = input.createClient({
				failOn: Object.fromEntries(
					operations.map((read) => [
						read,
						() => {
							counts[read] = (counts[read] ?? 0) + 1;
							return fail && read === operation ? ("INTERNAL_ERROR" as const) : undefined;
						},
					]),
				),
			});
			const original = client.trash[method];
			client.trash[method] = async (request) => {
				const result = await original(request);
				writes += 1;
				fail = true;
				return result;
			};
			return client;
		},
		onQueryClient(next: QueryClient) {
			queryClient = next;
		},
		async observe(canvas: RefreshCanvas) {
			await userEvent.click(await canvas.findByRole("button", { name: `${name} 더보기` }));
			await userEvent.click(
				await within(document.body).findByRole("menuitem", { name: method === "move" ? "휴지통으로" : "복원" }),
			);
			await waitFor(() => {
				if (!readActivity(queryClient, key, "error")) throw new Error("변경 뒤 읽기 실패 대기");
			});
			await nextFrame();
			const failure = {
				writes,
				changed: changed(),
				old: hasItem(canvas, name),
				kept: hasItem(canvas, keepName),
				feedback: feedback(canvas),
				stale: canvas.queryByText(STALE_NOTICE) !== null,
			};
			fail = false;
			const before = { ...counts };
			await userEvent.click(await canvas.findByRole("button", { name: "다시 시도" }));
			await waitFor(() => {
				if (!readActivity(queryClient, key, "success") || hasItem(canvas, name) || canvas.queryByText(STALE_NOTICE)) {
					throw new Error("다시 읽은 목록 반영 대기");
				}
			});
			const recovery = {
				writes,
				changed: changed(),
				old: hasItem(canvas, name),
				kept: hasItem(canvas, keepName),
				stale: canvas.queryByText(STALE_NOTICE) !== null,
				retryOnly: operations.every(
					(read) => (counts[read] ?? 0) - (before[read] ?? 0) === (read === operation ? 1 : 0),
				),
			};
			return { failure, recovery };
		},
	};
}
