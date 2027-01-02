import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import type { CoreApiKey, CoreTemplate } from "../../../data/types.ts";
import { defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { createStoryQueryClient, createTemplateStoryClient } from "../../../fixtures/story-helpers.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../../../shared/api/memory-client.ts";
import type { BuiltinToolsTab } from "./tools-page.tsx";
import { ToolsStoryHost } from "./tools-story-host.tsx";

const meta: Meta = { title: "Tests/Pages/Tools/BackgroundRefresh", parameters: { layout: "fullscreen" } };
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Pick<ReturnType<typeof within>, "findByText" | "queryByText" | "queryByRole">;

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
	names: readonly string[];
	createClient: (name: string, options: MemoryClientOptions) => MemoryClient;
	sceneRows: (name: string) => Partial<Fixtures>;
	relatedVisible: (canvas: Canvas, name: string) => boolean;
}) {
	const { tab, operations, names, createClient, sceneRows, relatedVisible } = input;
	let queryClient: ReturnType<typeof createStoryQueryClient>;
	let client: MemoryClient;
	let failure: string | null = null;
	return {
		render: () => {
			failure = null;
			queryClient = createStoryQueryClient();
			const failOn = Object.fromEntries(
				operations.map((operation) => [
					operation,
					() => (failure === operation ? ("INTERNAL_ERROR" as const) : undefined),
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
				await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
				failures.push({
					operation,
					failed: queryClient
						.getQueryCache()
						.findAll({ queryKey: operation.split(".") })
						.some((query) => query.state.status === "error"),
					row: canvas.queryByText(names[index], { exact: true })?.isConnected ?? false,
					related: relatedVisible(canvas, names[index]),
					error: canvas.queryByRole("button", { name: "다시 시도" }) !== null,
				});
				failure = null;
				client.updateSnapshot((prev) => ({ ...prev, ...sceneRows(names[index + 1]) }));
				await queryClient.invalidateQueries();
				await canvas.findByText(names[index + 1], { exact: true });
				recoveries.push(canvas.queryByText(names[index], { exact: true }) === null);
			}
			return { failures, recoveries };
		},
	};
}

const keysRefresh = refreshScene({
	tab: "keys",
	operations: ["keys.list", "keys.services"],
	names: ["기존 키", "첫 갱신 키", "둘째 갱신 키"],
	createClient: (name, options) => {
		const client = createMemoryClient({ scenario: "empty", ...options });
		client.updateSnapshot((prev) => ({ ...prev, keys: [key(name)] }));
		return client;
	},
	sceneRows: (name) => ({ keys: [key(name)] }),
	relatedVisible: (canvas) => canvas.queryByRole("heading", { level: 2, name: /^AI/ }) !== null,
});

const templatesRefresh = refreshScene({
	tab: "templates",
	operations: ["templates.list", "schema.get"],
	names: ["기존 틀", "첫 갱신 틀", "둘째 갱신 틀"],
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
			{ operation: "keys.list", failed: true, row: true, related: true, error: false },
			{ operation: "keys.services", failed: true, row: true, related: true, error: false },
		]);
		// ADM-TLS-45.2
		expect(recoveries).toEqual([true, true]);
	},
};

export const TemplatesRefresh: Story = {
	name: "ADM-TLS-46 백그라운드 템플릿 재조회에 실패해도 기존 목록을 유지한다",
	render: templatesRefresh.render,
	play: async ({ canvas }) => {
		const result = await templatesRefresh.observe(canvas);
		// ADM-TLS-46.1
		expect(result.failures).toEqual([
			{ operation: "templates.list", failed: true, row: true, related: true, error: false },
			{ operation: "schema.get", failed: true, row: true, related: true, error: false },
		]);
		// ADM-TLS-46.2
		expect(result.recoveries).toEqual([true, true]);
	},
};
