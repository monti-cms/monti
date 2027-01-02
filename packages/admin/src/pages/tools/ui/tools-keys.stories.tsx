import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { CoreApiKey as ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { type AdminPlugin, defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { createPendingGate } from "../../../fixtures/story-helpers.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../../../shared/api/memory-client.ts";
import type { ToolsActiveTab } from "./tools-page.tsx";
import { ToolsStoryHost } from "./tools-story-host.tsx";

configure({ asyncUtilTimeout: 5000 });

const BASE_TIME = Date.UTC(2026, 11, 20, 9, 0);

function makeKey(id: string, service: string, name: string, last4: string, hoursAgo: number): ApiKey {
	return { id, service, name, last4, created_at: new Date(BASE_TIME - hoursAgo * 3_600_000) };
}

function createKeysClient(items: readonly ApiKey[], options: MemoryClientOptions = {}): MemoryClient {
	const client = createMemoryClient({ scenario: "empty", ...options });
	client.updateSnapshot((prev) => ({ ...prev, keys: [...items] }));
	return client;
}

function spyKeyEdit(item: ApiKey) {
	const calls: unknown[] = [];
	const client = createKeysClient([item]);
	const orig = client.keys.update;
	client.keys.update = async (input) => {
		calls.push(input);
		return orig(input);
	};
	return { client, calls };
}

function spyKeyDelete(items: readonly ApiKey[]) {
	const calls: unknown[] = [];
	const client = createKeysClient(items);
	const orig = client.keys.delete;
	client.keys.delete = async (input) => {
		calls.push(input);
		return orig(input);
	};
	return { client, calls };
}

function spyKeyListWithFail(item: ApiKey, action: "check" | "delete") {
	let listCalls = 0;
	const client = createKeysClient([item]);
	const origList = client.keys.list;
	client.keys.list = async (input) => {
		listCalls += 1;
		return origList(input);
	};
	client.keys[action] = async () => {
		throw new AdminClientError("NOT_FOUND", "missing");
	};
	return { client, getListCalls: () => listCalls };
}

async function openEditKeyDialog(canvas: ReturnType<typeof within>, keyName: string) {
	await canvas.findByText(keyName);
	await userEvent.click(canvas.getByRole("button", { name: `${keyName} 더 보기` }));
	await userEvent.click(await screen.findByRole("menuitem", { name: "수정" }));
	return screen.findByRole("dialog");
}

async function openCreateKeyDialog(canvas: ReturnType<typeof within>, button: string) {
	await userEvent.click(await canvas.findByRole("button", { name: button }));
	return screen.findByRole("dialog");
}

/** 서비스 하나의 묶음. */
function serviceOf(canvas: ReturnType<typeof within>, label: string) {
	return within(canvas.getByRole("group", { name: label }));
}

function ToolsKeysHost({
	client,
	plugins = [],
	initialTab = { kind: "builtin", tab: "keys" },
}: {
	client: MemoryClient;
	plugins?: readonly AdminPlugin[];
	initialTab?: ToolsActiveTab;
}) {
	return <ToolsStoryHost client={client} plugins={plugins} initialTab={initialTab} />;
}

const dataPlugin = defineAdminPlugin({
	name: "transfer",
	toolsTabs: [{ id: "data", label: "데이터", Component: () => <p className="m-0">데이터 탭</p> }],
});

const meta = {
	title: "Tests/Pages/Tools/Keys",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const AdmTls1: Story = {
	name: "ADM-TLS-1 기본 도구 화면에서 저장된 API 키를 서비스별로 묶어 마스킹해 보여 주고 등록된 도구 탭을 표시한다",
	render: () => {
		const [client] = useState(() =>
			createKeysClient([
				makeKey("k-old", "anthropic", "Claude 기본", "Zq07", 48),
				makeKey("k-openai", "openai", "작업용 OpenAI", "a1F9", 5),
				makeKey("k-new", "anthropic", "번역 전용", "8k2M", 1),
			]),
		);
		return <ToolsKeysHost client={client} plugins={[dataPlugin]} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Claude 기본");
		const tabs = canvas.getAllByRole("tab");
		// ADM-TLS-1.1
		expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["API 키", "템플릿", "데이터"]);
		// ADM-TLS-1.2
		expect(tabs[0]).toHaveAttribute("aria-selected", "true");
		const rows = serviceOf(canvas, "Anthropic").getAllByRole("listitem");
		// ADM-TLS-1.3
		expect(rows.map((row) => row.textContent)).toEqual(["번역 전용••••8k2M12. 20", "Claude 기본••••Zq0712. 18"]);
		// ADM-TLS-1.4
		expect(canvas.getByText("키 3개")).toBeVisible();
		// ADM-TLS-1.4
		expect(canvas.queryByRole("button", { name: "새 키" })).toBeNull();
	},
};

export const AdmTls2: Story = {
	name: "ADM-TLS-2 서비스의 키 등록 버튼으로 이름과 비밀 키만 입력해 API 키를 등록한다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createKeysClient([makeKey("k-1", "openai", "기존 키", "1111", 2)]);
			const orig = client.keys.create;
			client.keys.create = async (input) => {
				calls.push(input);
				return orig(input);
			};
			return { client, calls };
		});
		(window as unknown as { __tls2Calls?: unknown[] }).__tls2Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("기존 키");
		const dialog = await openCreateKeyDialog(canvas, "Google 키 등록");
		await userEvent.type(within(dialog).getByLabelText("이름"), "번역용 Gemini");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "gk-test-9876");
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		await waitFor(() => {
			// ADM-TLS-2.1
			expect((window as unknown as { __tls2Calls?: unknown[] }).__tls2Calls).toEqual([
				{ service: "google", name: "번역용 Gemini", secret: "gk-test-9876" },
			]);
		});
		await waitFor(() => {
			// ADM-TLS-2.2
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		// ADM-TLS-2.3
		expect(await serviceOf(canvas, "Google").findByText("번역용 Gemini")).toBeVisible();
		// ADM-TLS-2.3
		expect(serviceOf(canvas, "Google").getByText("••••9876")).toBeVisible();
		// ADM-TLS-2.4
		expect(canvas.getByText("키를 등록했어요")).toBeVisible();
	},
};

export const AdmTls3: Story = {
	name: "ADM-TLS-3 키 등록 대화창에서 저장하기 전에 입력한 키의 연결을 미리 확인한다",
	render: () => {
		const [state] = useState(() => {
			const checkCalls: unknown[] = [];
			const createCalls: unknown[] = [];
			const client = createKeysClient([]);
			client.keys.check = async (input) => {
				checkCalls.push(input);
				return { ok: true };
			};
			const origCreate = client.keys.create;
			client.keys.create = async (input) => {
				createCalls.push(input);
				return origCreate(input);
			};
			return { client, checkCalls, createCalls };
		});
		(window as unknown as { __tls3?: { checkCalls: unknown[]; createCalls: unknown[] } }).__tls3 = {
			checkCalls: state.checkCalls,
			createCalls: state.createCalls,
		};
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "OpenAI 키 등록");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), " sk-check-1234 ");
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		await waitFor(() => {
			// ADM-TLS-3.1
			expect((window as unknown as { __tls3?: { checkCalls: unknown[] } }).__tls3?.checkCalls).toEqual([
				{ service: "openai", secret: "sk-check-1234" },
			]);
		});
		// ADM-TLS-3.2
		expect(await within(dialog).findByText("연결을 확인했어요")).toBeVisible();
		// ADM-TLS-3.3
		expect((window as unknown as { __tls3?: { createCalls: unknown[] } }).__tls3?.createCalls).toHaveLength(0);
	},
};

export const AdmTls4: Story = {
	name: "ADM-TLS-4 저장된 API 키의 메뉴에서 연결을 확인한다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createKeysClient([makeKey("k-check", "openai", "작업용 OpenAI", "a1F9", 1)]);
			client.keys.check = async (input) => {
				calls.push(input);
				return { ok: true };
			};
			return { client, calls };
		});
		(window as unknown as { __tls4Calls?: unknown[] }).__tls4Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("작업용 OpenAI");
		await userEvent.click(canvas.getByRole("button", { name: "작업용 OpenAI 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "연결 확인" }));
		await waitFor(() => {
			// ADM-TLS-4.1
			expect((window as unknown as { __tls4Calls?: unknown[] }).__tls4Calls).toEqual([{ id: "k-check" }]);
		});
		// ADM-TLS-4.2
		expect(await canvas.findByText("연결을 확인했어요")).toBeVisible();
	},
};

export const AdmTls5: Story = {
	name: "ADM-TLS-5 API 키 수정 대화창에서 이름만 바꾸면 기존 키를 유지한다",
	render: () => {
		const [state] = useState(() => spyKeyEdit(makeKey("k-edit", "openai", "작업용 OpenAI", "a1F9", 1)));
		(window as unknown as { __tls5Calls?: unknown[] }).__tls5Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "작업용 OpenAI");
		// ADM-TLS-5.1
		expect({
			title: within(dialog).getByRole("heading").textContent,
			inputs: within(dialog)
				.getAllByRole("textbox")
				.map((input) => (input as HTMLInputElement).value),
			picker: within(dialog).queryByRole("combobox"),
		}).toEqual({ title: "API 키 수정openai", inputs: ["작업용 OpenAI"], picker: null });
		const nameInput = within(dialog).getByLabelText("이름");
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "운영용 OpenAI");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			// ADM-TLS-5.2
			expect((window as unknown as { __tls5Calls?: unknown[] }).__tls5Calls).toEqual([
				{ id: "k-edit", name: "운영용 OpenAI" },
			]);
		});
		// ADM-TLS-5.3
		expect(await canvas.findByText("운영용 OpenAI")).toBeVisible();
		// ADM-TLS-5.4
		expect(canvas.getByText("••••a1F9")).toBeVisible();
	},
};

export const AdmTls6: Story = {
	name: "ADM-TLS-6 API 키 수정 대화창에서 새 비밀 키를 함께 입력하면 끝 4자리도 함께 바뀐다",
	render: () => {
		const [state] = useState(() => spyKeyEdit(makeKey("k-edit2", "openai", "작업용 OpenAI", "a1F9", 1)));
		(window as unknown as { __tls6Calls?: unknown[] }).__tls6Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "작업용 OpenAI");
		const nameInput = within(dialog).getByLabelText("이름");
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "교체한 OpenAI");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-new-7777");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			// ADM-TLS-6.1
			expect((window as unknown as { __tls6Calls?: unknown[] }).__tls6Calls).toEqual([
				{ id: "k-edit2", name: "교체한 OpenAI", secret: "sk-new-7777" },
			]);
		});
		// ADM-TLS-6.2
		expect(await canvas.findByText("교체한 OpenAI")).toBeVisible();
		// ADM-TLS-6.2
		expect(canvas.getByText("••••7777")).toBeVisible();
	},
};

export const AdmTls7: Story = {
	name: "ADM-TLS-7 API 키 삭제 확인 대화창에서 취소하면 키가 그대로 남는다",
	render: () => {
		const [state] = useState(() =>
			spyKeyDelete([makeKey("k-a", "openai", "첫째 키", "1111", 1), makeKey("k-b", "anthropic", "둘째 키", "2222", 2)]),
		);
		(window as unknown as { __tls7Calls?: unknown[] }).__tls7Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		const first = await canvas.findByText("첫째 키");
		fireEvent.contextMenu(first.closest("li") as HTMLElement);
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
		await waitFor(() => {
			// ADM-TLS-7.1
			expect((window as unknown as { __tls7Calls?: unknown[] }).__tls7Calls).toHaveLength(0);
		});
		// ADM-TLS-7.2
		expect(canvas.getByText("첫째 키")).toBeVisible();
		// ADM-TLS-7.2
		expect(canvas.getByText("둘째 키")).toBeVisible();
	},
};

export const AdmTls8: Story = {
	name: "ADM-TLS-8 API 키 삭제 확인 대화창에서 승인하면 키가 삭제된다",
	render: () => {
		const [state] = useState(() =>
			spyKeyDelete([makeKey("k-a", "openai", "첫째 키", "1111", 1), makeKey("k-b", "anthropic", "둘째 키", "2222", 2)]),
		);
		(window as unknown as { __tls8Calls?: unknown[] }).__tls8Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("첫째 키");
		await userEvent.click(canvas.getByRole("button", { name: "첫째 키 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
		await waitFor(() => {
			// ADM-TLS-8.1
			expect((window as unknown as { __tls8Calls?: unknown[] }).__tls8Calls).toEqual([{ id: "k-a" }]);
		});
		await waitFor(() => {
			// ADM-TLS-8.2
			expect(canvas.queryByText("첫째 키")).toBeNull();
		});
		// ADM-TLS-8.3
		expect(canvas.getByText("키를 삭제했어요")).toBeVisible();
	},
};

export const AdmTls14: Story = {
	name: "ADM-TLS-14 API 키가 필요한 플러그인도 저장된 키도 없으면 등록 버튼 없이 안내만 보여 준다",
	render: () => {
		const [client] = useState(() => createKeysClient([], { keyServices: [] }));
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-TLS-14.1
		expect(await canvas.findByText("API 키가 필요한 플러그인이 없어요")).toBeVisible();
		// ADM-TLS-14.2
		expect(canvas.queryAllByRole("button")).toEqual([]);
	},
};

export const AdmTls15: Story = {
	name: "ADM-TLS-15 API 키 목록 조회에 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다",
	render: () => {
		const [client] = useState(() => {
			let attempts = 0;
			return createKeysClient([makeKey("k-ok", "openai", "복구된 키", "9999", 1)], {
				failOn: {
					"keys.list": () => {
						attempts += 1;
						return attempts === 1 ? "INTERNAL_ERROR" : undefined;
					},
				},
			});
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-TLS-15.1
		expect(await canvas.findByText("API 키 목록을 불러오지 못했어요")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		// ADM-TLS-15.2
		expect(await canvas.findByText("복구된 키")).toBeVisible();
	},
};

export const AdmTls16: Story = {
	name: "ADM-TLS-16 키 등록 대화창에 필수 값이 비어 있으면 저장하지 않고 오류를 안내한다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createKeysClient([]);
			const orig = client.keys.create;
			client.keys.create = async (input) => {
				calls.push(input);
				return orig(input);
			};
			return { client, calls };
		});
		(window as unknown as { __tls16Calls?: unknown[] }).__tls16Calls = state.calls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "OpenAI 키 등록");
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		// ADM-TLS-16.1
		expect((window as unknown as { __tls16Calls?: unknown[] }).__tls16Calls).toHaveLength(0);
		// ADM-TLS-16.2
		expect(within(dialog).getAllByText("채워 주세요.")).toHaveLength(2);
	},
};

export const AdmTls17: Story = {
	name: "ADM-TLS-17 이미 있는 이름으로 API 키를 등록하면 이름 중복 오류를 안내하고 비밀 키 원문은 노출하지 않는다",
	render: () => {
		const [client] = useState(() => {
			const base = createKeysClient([makeKey("k-1", "openai", "작업용 OpenAI", "a1F9", 1)]);
			base.keys.create = async () => {
				throw new AdminClientError("CONFLICT", "duplicate sk-secret-do-not-leak");
			};
			return base;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("작업용 OpenAI");
		const dialog = await openCreateKeyDialog(canvas, "OpenAI 키 추가");
		await userEvent.type(within(dialog).getByLabelText("이름"), "작업용 OpenAI");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-secret-do-not-leak");
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		// ADM-TLS-17.1
		expect(await within(dialog).findByText("같은 이름의 키가 이미 있어요.")).toBeVisible();
		// ADM-TLS-17.2
		expect(dialog.textContent).not.toContain("sk-secret-do-not-leak");
	},
};

export const AdmTls18: Story = {
	name: "ADM-TLS-18 API 키를 저장하는 동안 버튼을 다시 눌러도 중복 요청이 보내지지 않는다",
	render: () => {
		const [state] = useState(() => {
			const gate = createPendingGate();
			const client = createKeysClient([]);
			const orig = client.keys.create;
			client.keys.create = async (input) => {
				await gate.wait();
				return orig(input);
			};
			return { client, getCalls: gate.getCalls, release: gate.release };
		});
		(window as unknown as { __tls18?: { getCalls: () => number; release: () => void } }).__tls18 = {
			getCalls: state.getCalls,
			release: state.release,
		};
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "OpenAI 키 등록");
		await userEvent.type(within(dialog).getByLabelText("이름"), "중복방지 키");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-lock-1234");
		const submit = within(dialog).getByRole("button", { name: "등록" });
		fireEvent.click(submit);
		fireEvent.click(submit);
		await waitFor(() => {
			// ADM-TLS-18.1
			expect(submit).toBeDisabled();
		});
		(window as unknown as { __tls18?: { release: () => void } }).__tls18?.release();
		await canvas.findByText("중복방지 키");
		// ADM-TLS-18.2
		expect((window as unknown as { __tls18?: { getCalls: () => number } }).__tls18?.getCalls()).toBe(1);
	},
};

export const AdmTls19: Story = {
	name: "ADM-TLS-19 API 키 연결 확인이 실패하면 원인 범위에 맞는 오류를 안내하고 비밀 키 원문은 노출하지 않는다",
	render: () => {
		const [client] = useState(() => {
			const base = createKeysClient([]);
			base.keys.check = async () => {
				throw new AdminClientError("BAD_REQUEST", "rejected sk-bad-secret-9999");
			};
			return base;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "OpenAI 키 등록");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-bad-secret-9999");
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		// ADM-TLS-19.1
		expect(
			await within(dialog).findByText("키를 확인하지 못했어요. 키 값이나 서버 설정을 확인해 주세요."),
		).toBeVisible();
		// ADM-TLS-19.2
		expect(dialog.textContent).not.toContain("sk-bad-secret-9999");
	},
};

export const AdmTls20: Story = {
	name: "ADM-TLS-20 저장된 API 키의 연결 확인이 대상을 찾지 못하면 안내를 표시하고 키 목록을 새로 고친다",
	render: () => {
		const [state] = useState(() => spyKeyListWithFail(makeKey("k-gone", "openai", "사라진 키", "0000", 1), "check"));
		(window as unknown as { __tls20ListCalls?: () => number }).__tls20ListCalls = state.getListCalls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("사라진 키");
		const before = (window as unknown as { __tls20ListCalls?: () => number }).__tls20ListCalls?.() ?? 0;
		await userEvent.click(canvas.getByRole("button", { name: "사라진 키 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "연결 확인" }));
		// ADM-TLS-20.1
		expect(await canvas.findByText("키를 찾을 수 없거나 이 서비스의 연결을 확인할 수 없어요.")).toBeVisible();
		await waitFor(() => {
			// ADM-TLS-20.2
			expect((window as unknown as { __tls20ListCalls?: () => number }).__tls20ListCalls?.()).toBeGreaterThan(before);
		});
	},
};

export const AdmTls21: Story = {
	name: "ADM-TLS-21 API 키 삭제가 실패하면 오류를 안내하고 키 목록을 새로 고친다",
	render: () => {
		const [state] = useState(() =>
			spyKeyListWithFail(makeKey("k-fail", "openai", "이미 지워진 키", "4444", 1), "delete"),
		);
		(window as unknown as { __tls21ListCalls?: () => number }).__tls21ListCalls = state.getListCalls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("이미 지워진 키");
		const readCount = () => (window as unknown as { __tls21ListCalls?: () => number }).__tls21ListCalls?.() ?? 0;
		const before = readCount();
		await userEvent.click(canvas.getByRole("button", { name: "이미 지워진 키 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "삭제" }));
		// ADM-TLS-21.1
		expect(await canvas.findByText("찾을 수 없어요.")).toBeVisible();
		await waitFor(() => {
			// ADM-TLS-21.2
			expect(readCount()).toBeGreaterThan(before);
		});
	},
};

export const AdmTls33: Story = {
	name: "ADM-TLS-33 한 서비스에 API 키를 여러 개 등록할 수 있다",
	render: () => {
		const [client] = useState(() => createKeysClient([makeKey("k-1", "openai", "기존 키", "1111", 2)]));
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("기존 키");
		const google = canvas.getByRole("group", { name: "Google" });
		// ADM-TLS-33.1
		expect(google.textContent).toBe("Googlegoogle· 등록된 키 없음키 등록");
		const dialog = await openCreateKeyDialog(canvas, "OpenAI 키 추가");
		await userEvent.type(within(dialog).getByLabelText("이름"), "둘째 키");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-second-2222");
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		await canvas.findByText("둘째 키");
		// ADM-TLS-33.2
		expect(
			serviceOf(canvas, "OpenAI")
				.getAllByRole("listitem")
				.map((row) => row.textContent),
		).toEqual([expect.stringContaining("둘째 키"), expect.stringContaining("기존 키")]);
		// ADM-TLS-33.3
		expect(canvas.getByRole("button", { name: "OpenAI 키 추가" })).toBeVisible();
	},
};

const MAIL_SERVICES: readonly KeyServiceInfo[] = [
	{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
	{ service: "resend", label: "Resend", description: "뉴스레터를 보낼 때 쓴다.", plugin: "newsletter" },
	{ service: "google", label: "Google", plugin: "@monti-cms/ai" },
];

const aiPlugin = defineAdminPlugin({
	name: "ai",
	settingsTabs: [{ id: "model", label: "AI", Component: () => null }],
});

export const AdmTls34: Story = {
	name: "ADM-TLS-34 API 키가 필요한 서비스를 요구한 플러그인마다 묶어 보여 준다",
	render: () => {
		const [client] = useState(() => createKeysClient([], { keyServices: MAIL_SERVICES }));
		return <ToolsKeysHost client={client} plugins={[aiPlugin]} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("group", { name: "Resend" });
		// ADM-TLS-34.1
		expect(canvas.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
			"AI@monti-cms/ai",
			"newsletter",
		]);
		// ADM-TLS-34.2
		expect(canvas.getAllByRole("group").map((group) => group.getAttribute("aria-label"))).toEqual([
			"OpenAI",
			"Google",
			"Resend",
		]);
		// ADM-TLS-34.3
		expect(serviceOf(canvas, "Resend").getByText("뉴스레터를 보낼 때 쓴다.")).toBeVisible();
	},
};

export const AdmTls35: Story = {
	name: "ADM-TLS-35 요구하는 플러그인이 없는 저장된 키는 맨 아래에 따로 모여 수정과 삭제만 할 수 있다",
	render: () => {
		const [client] = useState(() =>
			createKeysClient([
				makeKey("k-orphan", "resend", "예전 메일 키", "0000", 888),
				makeKey("k-1", "openai", "작업용 OpenAI", "a1F9", 1),
			]),
		);
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const heading = await canvas.findByRole("heading", { name: /연결되지 않은 키/ });
		const section = heading.closest("section") as HTMLElement;
		// ADM-TLS-35.1
		expect(
			within(section)
				.getAllByRole("listitem")
				.map((row) => row.textContent),
		).toEqual(["예전 메일 키resend••••000011. 13"]);
		await userEvent.click(canvas.getByRole("button", { name: "예전 메일 키 더 보기" }));
		await screen.findByRole("menu");
		// ADM-TLS-35.2
		expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["수정", "삭제"]);
		await userEvent.click(screen.getByRole("menuitem", { name: "수정" }));
		const dialog = await screen.findByRole("dialog");
		// ADM-TLS-35.3
		expect(within(dialog).queryByRole("button", { name: "연결 확인" })).toBeNull();
	},
};

export const AdmTls36: Story = {
	name: "ADM-TLS-36 API 키가 필요한 서비스를 불러오지 못하면 오류 안내를 보여 주고 다시 시도로 키와 함께 복구한다",
	render: () => {
		const [state] = useState(() => {
			let attempts = 0;
			let listCalls = 0;
			const client = createKeysClient([makeKey("k-ok", "openai", "복구된 키", "9999", 1)], {
				failOn: {
					"keys.services": () => {
						attempts += 1;
						return attempts === 1 ? "INTERNAL_ERROR" : undefined;
					},
				},
			});
			const origList = client.keys.list;
			client.keys.list = async (input) => {
				listCalls += 1;
				return origList(input);
			};
			return { client, getListCalls: () => listCalls };
		});
		(window as unknown as { __tls36ListCalls?: () => number }).__tls36ListCalls = state.getListCalls;
		return <ToolsKeysHost client={state.client} />;
	},
	play: async ({ canvas }) => {
		// ADM-TLS-36.1
		expect(await canvas.findByText("API 키 목록을 불러오지 못했어요")).toBeVisible();
		const readCount = () => (window as unknown as { __tls36ListCalls?: () => number }).__tls36ListCalls?.() ?? 0;
		const before = readCount();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		// ADM-TLS-36.2
		expect(await serviceOf(canvas, "OpenAI").findByText("복구된 키")).toBeVisible();
		// ADM-TLS-36.3
		expect(readCount()).toBeGreaterThan(before);
	},
};
