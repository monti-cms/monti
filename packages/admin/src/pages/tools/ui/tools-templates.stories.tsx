import { Button } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { QueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { CoreTemplate as Template } from "../../../data/types.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { type AdminPlugin, type AdminPluginPageProps, defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { templateQueries } from "../../../entities/schema/api/queries.ts";
import {
	createInvalidationTracker,
	createTemplateStoryClient,
	FIELD_ONLY_SCHEMA,
	ignoreCaughtError,
} from "../../../fixtures/story-helpers.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import type { MemoryClient } from "../../../shared/api/memory-client.ts";
import type { ToolsActiveTab } from "./tools-page.tsx";
import { ToolsStoryHost } from "./tools-story-host.tsx";

configure({ asyncUtilTimeout: 5000 });

const BASE_TIME = Date.UTC(2026, 11, 20, 9, 0);

function makeTemplate(id: string, collection: string, name: string, hoursAgo: number): Template {
	const at = new Date(BASE_TIME - hoursAgo * 3_600_000);
	return {
		id,
		collection,
		name,
		content: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: name }] }] },
		created_at: at,
		updated_at: at,
	};
}

function threeTemplates() {
	return [
		makeTemplate("t1", "posts", "공지 틀", 1),
		makeTemplate("t2", "posts", "리뷰 틀", 2),
		makeTemplate("t3", "notes", "회의록", 3),
	];
}

function ToolsTemplatesHost({
	client,
	queryClient,
	plugins = [],
	initialTab = { kind: "builtin", tab: "templates" },
	onEditTemplate,
}: {
	client: MemoryClient;
	queryClient?: QueryClient;
	plugins?: readonly AdminPlugin[];
	initialTab?: ToolsActiveTab;
	onEditTemplate?: (id: string) => void;
}) {
	return (
		<ToolsStoryHost
			client={client}
			queryClient={queryClient}
			plugins={plugins}
			initialTab={initialTab}
			onEditTemplate={onEditTemplate}
		/>
	);
}

const meta = {
	title: "Tests/Pages/Tools/TemplatesAndPlugins",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const AdmTls9: Story = {
	name: "ADM-TLS-9 템플릿 탭에서 컬렉션 필터로 특정 컬렉션의 템플릿만 걸러 본다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient(threeTemplates()));
		return <ToolsTemplatesHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("공지 틀");
		await userEvent.click(canvas.getByRole("button", { name: "컬렉션" }));
		await userEvent.click(await screen.findByRole("button", { name: "글" }));
		// ADM-TLS-9.1
		expect(canvas.getByText("공지 틀")).toBeVisible();
		// ADM-TLS-9.1
		expect(canvas.getByText("리뷰 틀")).toBeVisible();
		// ADM-TLS-9.1
		expect(canvas.queryByText("회의록")).toBeNull();
		// ADM-TLS-9.2
		expect(canvas.getByRole("button", { name: "글 필터 지우기" })).toBeVisible();
		// ADM-TLS-9.3
		expect(canvas.getByText("2개")).toBeVisible();
	},
};

export const AdmTls10: Story = {
	name: "ADM-TLS-10 템플릿 탭에서 이름으로 템플릿을 검색한다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient(threeTemplates()));
		return <ToolsTemplatesHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("공지 틀");
		const search = canvas.getByRole("searchbox", { name: "이름으로 찾기" });
		await userEvent.type(search, "리뷰{Enter}");
		await waitFor(() => {
			// ADM-TLS-10.1
			expect(canvas.queryByText("공지 틀")).toBeNull();
		});
		// ADM-TLS-10.1
		expect(canvas.getByText("리뷰 틀")).toBeVisible();
		// ADM-TLS-10.2
		expect(canvas.getByText("1개")).toBeVisible();
	},
};

export const AdmTls11: Story = {
	name: "ADM-TLS-11 템플릿 행을 클릭하면 그 템플릿 편집 화면을 여는 콜백이 호출된다",
	render: () => {
		const [state] = useState(() => {
			const edited: string[] = [];
			return { client: createTemplateStoryClient([makeTemplate("t-notice", "posts", "공지 틀", 1)]), edited };
		});
		(window as unknown as { __tls11Edited?: string[] }).__tls11Edited = state.edited;
		return <ToolsTemplatesHost client={state.client} onEditTemplate={(id) => state.edited.push(id)} />;
	},
	play: async ({ canvas }) => {
		const row = (await canvas.findByText("공지 틀")).closest("tr") as HTMLElement;
		await userEvent.click(row);
		// ADM-TLS-11.1
		expect((window as unknown as { __tls11Edited?: string[] }).__tls11Edited).toEqual(["t-notice"]);
	},
};

export const AdmTls12: Story = {
	name: "ADM-TLS-12 템플릿 삭제는 즉시 삭제 안내 확인창에서 승인할 때만 실행되고 목록과 미디어 목록을 새로 고친다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createTemplateStoryClient(threeTemplates().slice(0, 2));
			const orig = client.templates.delete;
			client.templates.delete = async (input) => {
				calls.push(input);
				return orig(input);
			};
			const tracker = createInvalidationTracker([...mediaQueries.all, "list"], { items: [], total: 0 });
			return { client, ...tracker, calls };
		});
		(window as unknown as { __tls12?: { calls: unknown[]; invalidated: string[][] } }).__tls12 = {
			calls: state.calls,
			invalidated: state.invalidated,
		};
		return <ToolsTemplatesHost client={state.client} queryClient={state.queryClient} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("공지 틀");
		await userEvent.click(canvas.getByRole("button", { name: "공지 틀 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await waitFor(() => {
			// ADM-TLS-12.1
			expect(within(dialog).getByText("휴지통을 거치지 않고 즉시 삭제되며 복원할 수 없어요.")).toBeVisible();
		});
		await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
		await waitFor(() => {
			// ADM-TLS-12.2
			expect((window as unknown as { __tls12?: { calls: unknown[] } }).__tls12?.calls).toEqual([{ id: "t1" }]);
		});
		await waitFor(() => {
			// ADM-TLS-12.3
			expect(canvas.queryByText("공지 틀")).toBeNull();
		});
		// ADM-TLS-12.4
		expect(canvas.getByText("템플릿을 삭제했어요")).toBeVisible();
		const keys = (window as unknown as { __tls12?: { invalidated: string[][] } }).__tls12?.invalidated ?? [];
		// ADM-TLS-12.5
		expect(keys.some((key) => key[0] === templateQueries.all[0])).toBe(true);
		// ADM-TLS-12.6
		expect(keys.some((key) => key[0] === mediaQueries.all[0])).toBe(true);
	},
};

function TransferTabBody({ api }: AdminPluginPageProps) {
	const [result, setResult] = useState<string | null>(null);
	const handleExport = async () => {
		const res = (await api.resource<{ export: (input: object) => Promise<{ count: number }> }>("data").export({})) as {
			count: number;
		};
		setResult(`내보낸 글 ${res.count}편`);
	};
	return (
		<div className="flex flex-col items-start gap-3">
			<Button variant="primary" onClick={() => void handleExport()}>
				내보내기
			</Button>
			{result ? <p className="m-0">{result}</p> : null}
		</div>
	);
}

export const AdmTls13: Story = {
	name: "ADM-TLS-13 열린 플러그인 도구 탭이 전달받은 API로 서버 데이터를 불러온다",
	render: () => {
		const [state] = useState(() => {
			let calls = 0;
			const client = createTemplateStoryClient([], {
				pluginHandlers: {
					data: {
						export: {
							kind: "read",
							handle: () => {
								calls += 1;
								return { out: { count: 7 } };
							},
						},
					},
				},
			});
			const plugin = defineAdminPlugin({
				name: "transfer",
				toolsTabs: [{ id: "data", label: "데이터", Component: TransferTabBody }],
			});
			return { client, plugin, getCalls: () => calls };
		});
		(window as unknown as { __tls13Calls?: () => number }).__tls13Calls = state.getCalls;
		return (
			<ToolsTemplatesHost
				client={state.client}
				plugins={[state.plugin]}
				initialTab={{ kind: "plugin", plugin: "transfer", tab: "data" }}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "내보내기" }));
		await waitFor(() => {
			// ADM-TLS-13.1
			expect((window as unknown as { __tls13Calls?: () => number }).__tls13Calls?.()).toBe(1);
		});
		// ADM-TLS-13.2
		expect(await canvas.findByText("내보낸 글 7편")).toBeVisible();
	},
};

export const AdmTls22: Story = {
	name: "ADM-TLS-22 본문이 있는 컬렉션이 없으면 새 템플릿 버튼을 비활성화하고 안내를 보여 준다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([], { schema: FIELD_ONLY_SCHEMA }));
		return <ToolsTemplatesHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("템플릿을 만들 수 있는 컬렉션이 없어요");
		// ADM-TLS-22.1
		expect(canvas.getByRole("button", { name: "새 템플릿" })).toBeDisabled();
		// ADM-TLS-22.2
		expect(canvas.getByText("본문이 있는 컬렉션이 있어야 템플릿을 만들 수 있어요.")).toBeVisible();
	},
};

export const AdmTls23: Story = {
	name: "ADM-TLS-23 템플릿 목록 조회에 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다",
	render: () => {
		const [client] = useState(() => {
			let attempts = 0;
			return createTemplateStoryClient([makeTemplate("t-ok", "posts", "복구된 틀", 1)], {
				failOn: {
					"templates.list": () => {
						attempts += 1;
						return attempts === 1 ? "INTERNAL_ERROR" : undefined;
					},
				},
			});
		});
		return <ToolsTemplatesHost client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-TLS-23.1
		expect(await canvas.findByText("템플릿을 불러오지 못했어요")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		// ADM-TLS-23.2
		expect(await canvas.findByText("복구된 틀")).toBeVisible();
	},
};

export const AdmTls24: Story = {
	name: "ADM-TLS-24 템플릿 삭제가 실패하면 오류를 안내하고 템플릿 목록을 새로 고친다",
	render: () => {
		const [state] = useState(() => {
			let listCalls = 0;
			const client = createTemplateStoryClient([makeTemplate("t-fail", "posts", "이미 없는 틀", 1)]);
			const origList = client.templates.list;
			client.templates.list = async (input) => {
				listCalls += 1;
				return origList(input);
			};
			client.templates.delete = async () => {
				throw new AdminClientError("NOT_FOUND", "missing");
			};
			return { client, getListCalls: () => listCalls };
		});
		(window as unknown as { __tls24ListCalls?: () => number }).__tls24ListCalls = state.getListCalls;
		return <ToolsTemplatesHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("이미 없는 틀");
		const before = (window as unknown as { __tls24ListCalls?: () => number }).__tls24ListCalls?.() ?? 0;
		await userEvent.click(canvas.getByRole("button", { name: "이미 없는 틀 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
		// ADM-TLS-24.1
		expect(await canvas.findByText("찾을 수 없어요.")).toBeVisible();
		await waitFor(() => {
			// ADM-TLS-24.2
			expect((window as unknown as { __tls24ListCalls?: () => number }).__tls24ListCalls?.()).toBeGreaterThan(before);
		});
	},
};

export const AdmTls25: Story = {
	name: "ADM-TLS-25 등록되지 않은 플러그인 도구 탭을 열면 탭 줄을 유지한 채 안내 문구를 보여 준다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([]));
		return <ToolsTemplatesHost client={client} initialTab={{ kind: "plugin", plugin: "missing", tab: "none" }} />;
	},
	play: async ({ canvas }) => {
		// ADM-TLS-25.1
		expect(canvas.getByRole("tab", { name: "API 키" })).toBeVisible();
		// ADM-TLS-25.1
		expect(canvas.getByRole("tab", { name: "템플릿" })).toBeVisible();
		// ADM-TLS-25.2
		expect(await canvas.findByText("페이지를 찾을 수 없어요")).toBeVisible();
	},
};

export const AdmTls26: Story = {
	name: "ADM-TLS-26 오류가 난 플러그인 도구 탭에서도 다른 탭은 유지되고 다시 시도로 복구된다",
	parameters: ignoreCaughtError("broken-tools-tab"),
	render: () => {
		const [state] = useState(() => {
			const flag = { ok: false };
			const BrokenTab = () => {
				if (!flag.ok) throw new Error("broken-tools-tab");
				return <p className="m-0">도구 탭 복구 완료</p>;
			};
			const plugin = defineAdminPlugin({
				name: "broken",
				toolsTabs: [{ id: "panel", label: "고장 탭", Component: BrokenTab }],
			});
			return { client: createTemplateStoryClient([]), plugin, flag };
		});
		(window as unknown as { __tls26Flag?: { ok: boolean } }).__tls26Flag = state.flag;
		return (
			<ToolsTemplatesHost
				client={state.client}
				plugins={[state.plugin]}
				initialTab={{ kind: "plugin", plugin: "broken", tab: "panel" }}
			/>
		);
	},
	play: async ({ canvas }) => {
		// ADM-TLS-26.1
		expect(canvas.getByRole("tab", { name: "API 키" })).toBeVisible();
		// ADM-TLS-26.2
		expect(await canvas.findByText("화면을 열지 못했어요")).toBeVisible();
		const flag = (window as unknown as { __tls26Flag?: { ok: boolean } }).__tls26Flag;
		if (flag) flag.ok = true;
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		// ADM-TLS-26.3
		expect(await canvas.findByText("도구 탭 복구 완료")).toBeVisible();
	},
};

export const AdmTls32: Story = {
	name: "ADM-TLS-32 템플릿 검색 결과가 없으면 결과 없음 안내와 필터 초기화 버튼을 보여 준다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([makeTemplate("t1", "posts", "공지 틀", 1)]));
		return <ToolsTemplatesHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("공지 틀");
		const search = canvas.getByRole("searchbox", { name: "이름으로 찾기" });
		await userEvent.type(search, "없는틀{Enter}");
		// ADM-TLS-32.1
		expect(await canvas.findByText("맞는 템플릿이 없어요")).toBeVisible();
		// ADM-TLS-32.2
		expect(canvas.getByRole("button", { name: "필터 지우기" })).toBeVisible();
	},
};
