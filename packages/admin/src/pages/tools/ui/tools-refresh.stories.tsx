import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { CoreApiKey, CoreTemplate, KeyServiceInfo } from "../../../data/types.ts";
import { defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { createStoryQueryClient, createTemplateStoryClient } from "../../../fixtures/story-helpers.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../../../shared/api/memory-client.ts";
import type { BuiltinToolsTab } from "./tools-page.tsx";
import { ToolsStoryHost } from "./tools-story-host.tsx";

const meta: Meta = { title: "Tests/Pages/Tools/BackgroundRefresh", parameters: { layout: "fullscreen" } };
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Pick<ReturnType<typeof within>, "findByText" | "findByRole" | "queryByText" | "queryByRole">;

const staleNotice = "최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.";
const at = new Date("2026-12-20T09:00:00Z");
const aiPlugin = defineAdminPlugin({ name: "ai", settingsTabs: [{ id: "model", label: "AI", Component: () => null }] });
const key = (name: string): CoreApiKey => ({
	id: "key-refresh",
	service: "openai",
	name,
	last4: "1234",
	base_url: null,
	created_at: at,
});
const template = (name: string): CoreTemplate => ({
	id: "tpl-refresh",
	collection: "posts",
	name,
	content: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: name }] }] },
	created_at: at,
	updated_at: at,
});

/** 목록과 그 보조 조회 중 하나만 실패시키며, 응답 상태와 실제 화면을 함께 기록한다. */
function refreshScene(input: {
	tab: BuiltinToolsTab;
	operations: readonly string[];
	names: readonly [string, string];
	auxiliary: {
		before: string;
		after: string;
		change: (client: MemoryClient) => void;
		visible: (canvas: Canvas, name: string, label: string) => boolean;
	};
	createClient: (name: string, options: MemoryClientOptions) => MemoryClient;
	sceneRows: (name: string) => Partial<Fixtures>;
	relatedVisible: (canvas: Canvas, name: string) => boolean;
}) {
	const { tab, operations, names, createClient, sceneRows, relatedVisible, auxiliary } = input;
	let queryClient: ReturnType<typeof createStoryQueryClient>;
	let client: MemoryClient;
	let failure: string | null = null;
	const calls: string[] = [];
	return {
		render: () => {
			failure = null;
			calls.length = 0;
			queryClient = createStoryQueryClient();
			const failOn = Object.fromEntries(
				operations.map((operation) => [
					operation,
					() => {
						calls.push(operation);
						return failure === operation ? ("INTERNAL_ERROR" as const) : undefined;
					},
				]),
			);
			client = createClient(names[0], { failOn });
			return (
				<ToolsStoryHost
					client={client}
					queryClient={queryClient}
					plugins={tab === "keys" ? [aiPlugin] : []}
					initialTab={{ kind: "builtin", tab }}
				/>
			);
		},
		async observe(canvas: Canvas) {
			const failures = [];
			const recoveries = [];
			for (const [index, operation] of operations.entries()) {
				await canvas.findByText(names[index], { exact: true });
				failure = operation;
				await queryClient.invalidateQueries();
				// 캐시 응답이 끝나도 React가 새 상태를 화면에 그리기까지 기다린다.
				await canvas.findByText(staleNotice);
				const retryButton = await canvas.findByRole("button", { name: "다시 시도" });
				failures.push({
					operation,
					failed: queryClient
						.getQueryCache()
						.findAll({ queryKey: operation.split(".") })
						.some((query) => query.state.status === "error"),
					row: canvas.queryByText(names[index], { exact: true })?.isConnected ?? false,
					related: relatedVisible(canvas, names[index]),
					notice: canvas.queryByText(staleNotice) !== null,
					retry: canvas.queryByRole("button", { name: "다시 시도" }) !== null,
				});
				failure = null;
				const changedName = index === 0 ? names[1] : auxiliary.after;
				if (index === 0) client.updateSnapshot((prev) => ({ ...prev, ...sceneRows(changedName) }));
				else auxiliary.change(client);
				calls.length = 0;
				await userEvent.click(retryButton);
				if (index === 0) await canvas.findByText(changedName, { exact: true });
				else
					await waitFor(() => {
						if (!auxiliary.visible(canvas, names[1], changedName))
							throw new Error("아직 갱신한 이름을 표시하지 않는다");
					});
				await waitFor(() => {
					if (canvas.queryByText(staleNotice)) throw new Error("아직 재조회 안내가 남아 있다");
				});
				recoveries.push({
					calls: [...calls],
					changed:
						index === 0
							? canvas.queryByText(names[0], { exact: true }) === null
							: !auxiliary.visible(canvas, names[1], auxiliary.before) &&
								auxiliary.visible(canvas, names[1], auxiliary.after),
					noticeGone: canvas.queryByText(staleNotice) === null,
					retryGone: canvas.queryByRole("button", { name: "다시 시도" }) === null,
				});
			}
			return { failures, recoveries };
		},
	};
}

let keyServices: KeyServiceInfo[] = [];
const keysRefresh = refreshScene({
	tab: "keys",
	operations: ["keys.list", "keys.services"],
	names: ["기존 키", "첫 갱신 키"],
	auxiliary: {
		before: "이전 공급자",
		after: "갱신 공급자",
		change: () => {
			keyServices[0] = { ...keyServices[0], label: "갱신 공급자" };
		},
		visible: (canvas, name, label) => {
			const row = canvas.queryByText(name, { exact: true })?.closest('[data-slot="api-key-row"]');
			return (
				row !== null && row !== undefined && within(row as HTMLElement).queryByText(label, { exact: true }) !== null
			);
		},
	},
	createClient: (name, options) => {
		keyServices = [{ service: "openai", label: "이전 공급자", plugin: "ai" }];
		const client = createMemoryClient({ scenario: "empty", keyServices, ...options });
		client.updateSnapshot((prev) => ({ ...prev, keys: [key(name)] }));
		return client;
	},
	sceneRows: (name) => ({ keys: [key(name)] }),
	relatedVisible: (canvas) => canvas.queryByRole("heading", { level: 2, name: /^AI/ }) !== null,
});

const templatesRefresh = refreshScene({
	tab: "templates",
	operations: ["templates.list", "schema.get"],
	names: ["기존 틀", "첫 갱신 틀"],
	auxiliary: {
		before: "글",
		after: "갱신 컬렉션",
		change: (client) =>
			client.updateSnapshot((prev) => ({
				...prev,
				schema: {
					...prev.schema,
					collections: {
						...prev.schema.collections,
						posts: { ...prev.schema.collections.posts, label: "갱신 컬렉션" },
					},
				},
			})),
		visible: (canvas, name, label) => {
			const row = canvas.queryByText(name, { exact: true })?.closest("tr");
			return row !== null && row !== undefined && within(row).queryByText(label, { exact: true }) !== null;
		},
	},
	createClient: (name, options) => createTemplateStoryClient([template(name)], options),
	sceneRows: (name) => ({ templates: [template(name)] }),
	relatedVisible: (canvas, name) => {
		const row = canvas.queryByText(name, { exact: true })?.closest("tr");
		return row !== null && row !== undefined && within(row).queryByText("글", { exact: true }) !== null;
	},
});

export const KeysRefresh: Story = {
	name: "ADM-TLS-45 백그라운드 API 키 재조회에 실패해도 기존 목록을 유지한다",
	render: keysRefresh.render,
	play: async ({ canvas }) => {
		const { failures, recoveries } = await keysRefresh.observe(canvas);
		// ADM-TLS-45.1
		expect(failures).toEqual([
			{ operation: "keys.list", failed: true, row: true, related: true, notice: true, retry: true },
			{ operation: "keys.services", failed: true, row: true, related: true, notice: true, retry: true },
		]);
		// ADM-TLS-45.2
		expect(recoveries).toEqual([
			{ calls: ["keys.list"], changed: true, noticeGone: true, retryGone: true },
			{ calls: ["keys.services"], changed: true, noticeGone: true, retryGone: true },
		]);
	},
};

export const TemplatesRefresh: Story = {
	name: "ADM-TLS-46 백그라운드 템플릿 재조회에 실패해도 기존 목록을 유지한다",
	render: templatesRefresh.render,
	play: async ({ canvas }) => {
		const result = await templatesRefresh.observe(canvas);
		// ADM-TLS-46.1
		expect(result.failures).toEqual([
			{ operation: "templates.list", failed: true, row: true, related: true, notice: true, retry: true },
			{ operation: "schema.get", failed: true, row: true, related: true, notice: true, retry: true },
		]);
		// ADM-TLS-46.2
		expect(result.recoveries).toEqual([
			{ calls: ["templates.list"], changed: true, noticeGone: true, retryGone: true },
			{ calls: ["schema.get"], changed: true, noticeGone: true, retryGone: true },
		]);
	},
};

const initialSchema = (() => {
	let failure = true;
	const calls: string[] = [];
	return {
		render: () => {
			failure = true;
			calls.length = 0;
			const client = createTemplateStoryClient([template("스키마 확인 틀")], {
				failOn: {
					"schema.get": () => {
						calls.push("schema.get");
						return failure ? "INTERNAL_ERROR" : undefined;
					},
					"templates.list": () => {
						calls.push("templates.list");
						return undefined;
					},
				},
			});
			return <ToolsStoryHost client={client} initialTab={{ kind: "builtin", tab: "templates" }} />;
		},
		retry: async (canvas: Canvas) => {
			failure = false;
			calls.length = 0;
			await userEvent.click(await canvas.findByRole("button", { name: "다시 시도" }));
			return calls;
		},
	};
})();

export const InitialSchemaFailure: Story = {
	name: "ADM-TLS-47 템플릿 화면에서 스키마를 처음 불러오지 못하면 조회 오류를 안내하고 다시 시도로 복구한다",
	render: initialSchema.render,
	play: async ({ canvas }) => {
		await canvas.findByText("템플릿을 불러오지 못했어요");
		// ADM-TLS-47.1
		expect({
			retry: canvas.queryByRole("button", { name: "다시 시도" }) !== null,
			row: canvas.queryByText("스키마 확인 틀") !== null,
			rawCollection: canvas.queryByText("posts", { exact: true }) !== null,
		}).toEqual({ retry: true, row: false, rawCollection: false });
		const calls = await initialSchema.retry(canvas);
		const row = (await canvas.findByText("스키마 확인 틀")).closest("tr");
		// ADM-TLS-47.2
		expect({
			calls,
			label: row !== null && within(row).queryByText("글", { exact: true }) !== null,
			retry: canvas.queryByRole("button", { name: "다시 시도" }) === null,
		}).toEqual({ calls: ["schema.get"], label: true, retry: true });
	},
};

/** 삭제는 실제 메모리 작업을 한 번 실행하고, 그 뒤의 읽기만 실패시킨다. */
function deletionRefresh(tab: BuiltinToolsTab, name: string, success: string) {
	let failedRead = false;
	let deletes = 0;
	const reads: string[] = [];
	const listOperation = `${tab}.list`;
	return {
		render: () => {
			failedRead = false;
			deletes = 0;
			reads.length = 0;
			const options: MemoryClientOptions = {
				failOn: {
					[`${tab}.delete`]: () => {
						deletes += 1;
						failedRead = true;
						return undefined;
					},
					[listOperation]: () => {
						reads.push(listOperation);
						return failedRead ? "INTERNAL_ERROR" : undefined;
					},
					[tab === "keys" ? "keys.services" : "schema.get"]: () => {
						reads.push(tab === "keys" ? "keys.services" : "schema.get");
						return undefined;
					},
				},
			};
			const client =
				tab === "keys"
					? createMemoryClient({ scenario: "empty", ...options })
					: createTemplateStoryClient([template(name)], options);
			if (tab === "keys") client.updateSnapshot((prev) => ({ ...prev, keys: [key(name)] }));
			return (
				<ToolsStoryHost
					client={client}
					initialTab={{ kind: "builtin", tab }}
					plugins={tab === "keys" ? [aiPlugin] : []}
				/>
			);
		},
		async remove(canvas: Canvas) {
			await canvas.findByText(name);
			await userEvent.click(await canvas.findByRole("button", { name: `${name} 더 보기` }));
			await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
			const dialog = await screen.findByRole("alertdialog");
			await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
			await canvas.findByText(success);
			await canvas.findByText(staleNotice);
			return {
				deletes,
				success: canvas.queryByText(success) !== null,
				notice: canvas.queryByText(staleNotice) !== null,
				retry: canvas.queryByRole("button", { name: "다시 시도" }) !== null,
			};
		},
		async retry(canvas: Canvas) {
			failedRead = false;
			reads.length = 0;
			await userEvent.click(await canvas.findByRole("button", { name: "다시 시도" }));
			await waitFor(() => {
				if (canvas.queryByText(name) || canvas.queryByText(staleNotice)) throw new Error("아직 예전 목록이 남아 있다");
			});
			return {
				deletes,
				reads: [...reads],
				rowGone: canvas.queryByText(name) === null,
				noticeGone: canvas.queryByText(staleNotice) === null,
			};
		},
	};
}

const keyDelete = deletionRefresh("keys", "삭제할 키", "키를 삭제했어요");
const templateDelete = deletionRefresh("templates", "삭제할 틀", "템플릿을 삭제했어요");

export const KeyDeletionRefreshFailure: Story = {
	name: "ADM-TLS-48 API 키 삭제가 성공하고 목록 재조회만 실패하면 새로 불러오는 방법을 안내한다",
	render: keyDelete.render,
	play: async ({ canvas }) => {
		// ADM-TLS-48.1
		expect(await keyDelete.remove(canvas)).toEqual({ deletes: 1, success: true, notice: true, retry: true });
		// ADM-TLS-48.2
		expect(await keyDelete.retry(canvas)).toEqual({
			deletes: 1,
			reads: ["keys.list"],
			rowGone: true,
			noticeGone: true,
		});
	},
};

export const TemplateDeletionRefreshFailure: Story = {
	name: "ADM-TLS-49 템플릿 삭제가 성공하고 목록 재조회만 실패하면 새로 불러오는 방법을 안내한다",
	render: templateDelete.render,
	play: async ({ canvas }) => {
		const removed = await templateDelete.remove(canvas);
		// ADM-TLS-49.1
		expect(removed).toEqual({ deletes: 1, success: true, notice: true, retry: true });
		// ADM-TLS-49.2
		expect(await templateDelete.retry(canvas)).toEqual({
			deletes: 1,
			reads: ["templates.list"],
			rowGone: true,
			noticeGone: true,
		});
	},
};
