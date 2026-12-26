import { QueryClient } from "@tanstack/react-query";
import type { CoreTemplate, Schema } from "../data/types.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../shared/api/memory-client.ts";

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
