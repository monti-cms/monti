import { QueryClient } from "@tanstack/react-query";
import type { within } from "storybook/test";
import type { CoreTemplate, Schema } from "../data/types.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../shared/api/memory-client.ts";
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

/** 실패시킬 조회 하나를 고르고 화면 전체 재조회와 복구를 실행하는 스토리 도우미. */
export function createBackgroundRefreshWitness(input: {
	createClient: (patch: (base: Fixtures) => Partial<Fixtures>, options?: MemoryClientOptions) => MemoryClient;
	cases: readonly { operation: string; key: readonly unknown[] }[];
	names: readonly string[];
	folderName: string;
	errorMessage: string;
	sceneRows: (title: string) => Partial<Fixtures>;
}) {
	const { cases, names, folderName, errorMessage, sceneRows } = input;
	let queryClient: QueryClient;
	let client: MemoryClient;
	let failure: string | null = null;
	return {
		setup() {
			failure = null;
			const failOn = Object.fromEntries(
				cases.map(({ operation }) => [
					operation,
					() => (failure === operation ? ("INTERNAL_ERROR" as const) : undefined),
				]),
			);
			client = input.createClient(() => sceneRows(names[0]), { failOn });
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
		})),
		async observe(canvas: Pick<ReturnType<typeof within>, "findByRole" | "queryByRole" | "queryByText">) {
			const failures = [];
			const recoveries = [];
			for (const [index, { operation, key }] of cases.entries()) {
				await canvas.findByRole("link", { name: names[index] });
				failure = operation;
				await queryClient.invalidateQueries();
				// 조회의 완료와 브라우저에 그려진 화면을 모두 관찰한다.
				await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
				failures.push({
					operation,
					failed: queryClient
						.getQueryCache()
						.findAll({ queryKey: key })
						.some((q) => q.state.status === "error"),
					row: canvas.queryByRole("link", { name: names[index] })?.isConnected ?? false,
					folder: canvas.queryByText(folderName)?.isConnected ?? false,
					error: canvas.queryByText(errorMessage) !== null,
				});
				failure = null;
				client.updateSnapshot((prev) => ({ ...prev, ...sceneRows(names[index + 1]) }));
				await queryClient.invalidateQueries();
				await canvas.findByRole("link", { name: names[index + 1] });
				recoveries.push(canvas.queryByRole("link", { name: names[index] }) === null);
			}
			return { failures, recoveries };
		},
	};
}
