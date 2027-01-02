import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { CoreApiKey as ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { type AdminPlugin, defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { createPendingGate } from "../../../fixtures/story-helpers.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../../../shared/api/memory-client.ts";
import type { Language } from "../../../shared/i18n/i18n.tsx";
import type { ToolsActiveTab } from "./tools-page.tsx";
import { ToolsStoryHost } from "./tools-story-host.tsx";

configure({ asyncUtilTimeout: 5000 });

const BASE_TIME = Date.UTC(2026, 11, 20, 9, 0);

function makeKey(id: string, service: string, name: string, last4: string, hoursAgo: number): ApiKey {
	return { id, service, name, last4, base_url: null, created_at: new Date(BASE_TIME - hoursAgo * 3_600_000) };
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

/** `role`의 창이 사라질 때까지 기다린다. */
function waitUntilGone(role: "dialog" | "listbox") {
	return waitFor(() => {
		if (screen.queryByRole(role) !== null) throw new Error(`${role}이 아직 열려 있다`);
	});
}

/** 대화창의 `공급자`에서 `label`을 고른다. */
async function pickProvider(dialog: HTMLElement, label: string) {
	await userEvent.click(within(dialog).getByRole("combobox", { name: "공급자" }));
	await userEvent.click(await screen.findByRole("option", { name: label }));
	await waitUntilGone("listbox");
}

/** 대화창의 `공급자`에 골라져 있는 이름. */
function pickedProvider(dialog: HTMLElement) {
	const picker = within(dialog).getByRole("combobox", { name: "공급자" });
	return picker.querySelector('[data-slot="select-value"]')?.textContent;
}

/** 제목이 `title`로 시작하는 구역. */
function sectionOf(canvas: ReturnType<typeof within>, title: string) {
	const heading = canvas.getByRole("heading", { level: 2, name: (name: string) => name.startsWith(title) });
	return within(heading.closest("section") as HTMLElement);
}

const aiPlugin = defineAdminPlugin({
	name: "ai",
	settingsTabs: [{ id: "model", label: "AI", Component: () => null }],
});

function ToolsKeysHost({
	client,
	plugins = [aiPlugin],
	initialTab = { kind: "builtin", tab: "keys" },
	language,
}: {
	client: MemoryClient;
	plugins?: readonly AdminPlugin[];
	initialTab?: ToolsActiveTab;
	language?: Language;
}) {
	return <ToolsStoryHost client={client} plugins={plugins} initialTab={initialTab} language={language} />;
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
	name: "ADM-TLS-1 기본 도구 화면에서 저장된 API 키를 플러그인별로 묶어 마스킹해 보여 주고 등록된 도구 탭을 표시한다",
	render: () => {
		const [client] = useState(() =>
			createKeysClient([
				makeKey("k-old", "anthropic", "Claude 기본", "Zq07", 48),
				makeKey("k-openai", "openai", "작업용 OpenAI", "a1F9", 5),
				makeKey("k-new", "anthropic", "번역 전용", "8k2M", 1),
			]),
		);
		return <ToolsKeysHost client={client} plugins={[aiPlugin, dataPlugin]} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("Claude 기본");
		const tabs = canvas.getAllByRole("tab");
		// ADM-TLS-1.1
		expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["API 키", "템플릿", "데이터"]);
		// ADM-TLS-1.2
		expect(tabs[0]).toHaveAttribute("aria-selected", "true");
		const rows = sectionOf(canvas, "AI").getAllByRole("listitem");
		// ADM-TLS-1.3
		expect(rows.map((row) => row.textContent)).toEqual([
			"번역 전용Anthropic••••8k2M",
			"작업용 OpenAIOpenAI••••a1F9",
			"Claude 기본Anthropic••••Zq07",
		]);
		// ADM-TLS-1.4
		expect(canvas.getByText("키 3개")).toBeVisible();
		// ADM-TLS-1.4
		expect(canvas.queryByRole("button", { name: "새 키" })).toBeNull();
	},
};

export const AdmTls2: Story = {
	name: "ADM-TLS-2 플러그인의 키 추가 버튼으로 공급자를 고르고 이름과 비밀 키를 입력해 API 키를 등록한다",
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
		const dialog = await openCreateKeyDialog(canvas, "AI 키 추가");
		await pickProvider(dialog, "Google");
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
		expect(await sectionOf(canvas, "AI").findByText("번역용 Gemini")).toBeVisible();
		// ADM-TLS-2.3
		expect(sectionOf(canvas, "AI").getAllByRole("listitem")[0]).toHaveTextContent(/^번역용 GeminiGoogle••••9876/);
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
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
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
			provider: pickedProvider(dialog),
		}).toEqual({ title: "API 키 수정", inputs: ["작업용 OpenAI"], provider: "OpenAI" });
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
				{ id: "k-edit2", service: "openai", name: "교체한 OpenAI", secret: "sk-new-7777" },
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
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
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
		const dialog = await openCreateKeyDialog(canvas, "AI 키 추가");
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
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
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
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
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
		// ADM-TLS-33.1
		expect(canvas.queryByText("Google")).toBeNull();
		const dialog = await openCreateKeyDialog(canvas, "AI 키 추가");
		await userEvent.type(within(dialog).getByLabelText("이름"), "둘째 키");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-second-2222");
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		await canvas.findByText("둘째 키");
		// ADM-TLS-33.2
		expect(
			sectionOf(canvas, "AI")
				.getAllByRole("listitem")
				.map((row) => row.textContent),
		).toEqual([expect.stringContaining("둘째 키OpenAI"), expect.stringContaining("기존 키OpenAI")]);
		// ADM-TLS-33.3
		expect(canvas.getByRole("button", { name: "AI 키 추가" })).toBeVisible();
	},
};

const MAIL_SERVICES: readonly KeyServiceInfo[] = [
	{ service: "openai", label: "OpenAI", plugin: "@monti-cms/ai" },
	{ service: "resend", label: "Resend", description: "뉴스레터를 보낼 때 쓴다.", plugin: "newsletter" },
	{ service: "google", label: "Google", plugin: "@monti-cms/ai" },
];

export const AdmTls34: Story = {
	name: "ADM-TLS-34 API 키가 필요한 서비스를 요구한 플러그인마다 묶어 보여 준다",
	render: () => {
		const [client] = useState(() => createKeysClient([], { keyServices: MAIL_SERVICES }));
		return <ToolsKeysHost client={client} plugins={[aiPlugin]} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("button", { name: "Resend 키 등록" });
		// ADM-TLS-34.1
		expect(canvas.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
			"AI@monti-cms/ai",
			"newsletter",
		]);
		const ai = await openCreateKeyDialog(canvas, "AI 키 등록");
		await userEvent.click(within(ai).getByRole("combobox", { name: "공급자" }));
		await screen.findByRole("listbox");
		const providers = screen.getAllByRole("option").map((option) => option.textContent);
		// ADM-TLS-34.2
		expect(providers).toEqual(["OpenAI", "Google"]);
		await userEvent.keyboard("{Escape}");
		await userEvent.click(within(ai).getByRole("button", { name: "취소" }));
		await waitUntilGone("dialog");
		const mail = await openCreateKeyDialog(canvas, "Resend 키 등록");
		// ADM-TLS-34.3
		await waitFor(() => expect(within(mail).getByText("뉴스레터를 보낼 때 쓴다.")).toBeVisible());
	},
};

export const AdmTls35: Story = {
	name: "ADM-TLS-35 요구하는 플러그인이 없는 저장된 키는 맨 아래에 따로 모여 삭제만 할 수 있다",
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
		const heading = await canvas.findByRole("heading", { name: /^사용하지 않는 키/ });
		const section = heading.closest("section") as HTMLElement;
		// ADM-TLS-35.1
		expect(
			within(section)
				.getAllByRole("listitem")
				.map((row) => row.textContent),
		).toEqual(["예전 메일 키resend••••0000"]);
		await userEvent.click(canvas.getByRole("button", { name: "예전 메일 키 더 보기" }));
		await screen.findByRole("menu");
		// ADM-TLS-35.2
		expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["삭제"]);
		await userEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
		const dialog = within(await screen.findByRole("alertdialog"));
		await userEvent.click(dialog.getByRole("button", { name: "삭제" }));
		await waitFor(() => {
			// ADM-TLS-35.3
			expect(canvas.queryByRole("heading", { name: /^사용하지 않는 키/ })).toBeNull();
		});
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
		expect(await sectionOf(canvas, "AI").findByText("복구된 키")).toBeVisible();
		// ADM-TLS-36.3
		expect(readCount()).toBeGreaterThan(before);
	},
};

const KIMI_URL = "https://api.moonshot.ai/v1";
const kimiKey = (): ApiKey => ({
	...makeKey("k-kimi", "openai-compatible", "Kimi 작업용", "9f2A", 1),
	base_url: KIMI_URL,
});

interface KeyCalls {
	checks: unknown[];
	creates: unknown[];
	updates: unknown[];
}

/** 스토리의 `render`가 모으는 `keys` 호출을 `play`에서 꺼내 쓰는 자리. */
const baseUrlCalls: { current: KeyCalls } = { current: { checks: [], creates: [], updates: [] } };

/** `keys.check` · `keys.create` · `keys.update`가 받은 값을 모으며 실제로도 처리하는 클라이언트. */
function createRecordingClient(items: readonly ApiKey[]): MemoryClient {
	const client = createKeysClient(items);
	const { check, create, update } = client.keys;
	const calls: KeyCalls = { checks: [], creates: [], updates: [] };
	client.keys.check = async (input) => {
		calls.checks.push(input);
		return check(input);
	};
	client.keys.create = async (input) => {
		calls.creates.push(input);
		return create(input);
	};
	client.keys.update = async (input) => {
		calls.updates.push(input);
		return update(input);
	};
	baseUrlCalls.current = calls;
	return client;
}

function RecordingHost({ items, language }: { items: readonly ApiKey[]; language?: Language }) {
	const [client] = useState(() => createRecordingClient(items));
	return <ToolsKeysHost client={client} language={language} />;
}

export const AdmTls37: Story = {
	name: "ADM-TLS-37 API 주소를 받는 공급자를 고르면 Base URL을 함께 적어 연결을 확인하고 등록한다",
	render: () => <RecordingHost items={[]} />,
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
		const before = within(dialog).queryByLabelText("Base URL");
		await pickProvider(dialog, "OpenAI 호환");
		const baseUrl = within(dialog).getByLabelText("Base URL");
		// ADM-TLS-37.1
		expect([before, baseUrl.getAttribute("placeholder")]).toEqual([null, KIMI_URL]);
		await userEvent.type(within(dialog).getByLabelText("이름"), "Kimi 작업용");
		await userEvent.type(baseUrl, ` ${KIMI_URL}/ `);
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-kimi-9f2A");
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		await within(dialog).findByText("연결을 확인했어요");
		const sent = { service: "openai-compatible", secret: "sk-kimi-9f2A", base_url: KIMI_URL };
		// ADM-TLS-37.2
		expect(baseUrlCalls.current.checks).toEqual([sent]);
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		await waitFor(() => {
			// ADM-TLS-37.3
			expect(baseUrlCalls.current.creates).toEqual([{ ...sent, name: "Kimi 작업용" }]);
		});
		const row = (await canvas.findByText("Kimi 작업용")).closest("li");
		// ADM-TLS-37.4
		expect(row).toHaveTextContent(/^Kimi 작업용api\.moonshot\.ai••••9f2A/);
	},
};

export const AdmTls38: Story = {
	name: "ADM-TLS-38 Base URL이 비었거나 공개 https 주소가 아니면 확인도 등록도 하지 않고 칸 아래에 안내한다",
	render: () => <RecordingHost items={[]} />,
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
		await pickProvider(dialog, "OpenAI 호환");
		const baseUrl = within(dialog).getByLabelText("Base URL");
		await userEvent.type(within(dialog).getByLabelText("이름"), "Kimi 작업용");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-kimi-9f2A");
		await userEvent.click(within(dialog).getByRole("button", { name: "등록" }));
		// ADM-TLS-38.1
		expect(baseUrl).toHaveAccessibleDescription("채워 주세요.");
		for (const invalid of ["http://api.moonshot.ai/v1", "https://localhost:11434/v1"]) {
			await userEvent.clear(baseUrl);
			await userEvent.type(baseUrl, invalid);
			for (const name of ["연결 확인", "등록"]) {
				await userEvent.click(within(dialog).getByRole("button", { name }));
				// ADM-TLS-38.2
				expect(baseUrl).toHaveAccessibleDescription(
					"계정 정보·쿼리·해시 없이 https://로 시작하는 공개 주소를 적어 주세요.",
				);
				await waitFor(() => {
					// ADM-TLS-38.3
					expect(baseUrl).toHaveFocus();
				});
			}
		}
		// ADM-TLS-38.4
		expect(baseUrlCalls.current).toEqual({ checks: [], creates: [], updates: [] });
	},
};

export const AdmTls39: Story = {
	name: "ADM-TLS-39 API 주소가 있는 키를 수정할 때 Base URL과 비밀 키를 함께 바꿔 연결을 확인하고 저장한다",
	render: () => <RecordingHost items={[kimiKey()]} />,
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "Kimi 작업용");
		const baseUrl = within(dialog).getByLabelText("Base URL");
		// ADM-TLS-39.1
		expect({
			title: within(dialog).getByRole("heading").textContent,
			provider: pickedProvider(dialog),
			value: baseUrl,
		}).toEqual({
			title: "API 키 수정",
			provider: "OpenAI 호환",
			value: expect.objectContaining({ value: KIMI_URL }),
		});
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		await within(dialog).findByText("연결을 확인했어요");
		await userEvent.clear(baseUrl);
		await userEvent.type(baseUrl, "https://api.moonshot.cn/v1");
		await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-new-7777");
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		await within(dialog).findByText("연결을 확인했어요");
		const sent = { service: "openai-compatible", secret: "sk-new-7777", base_url: "https://api.moonshot.cn/v1" };
		// ADM-TLS-39.2
		expect(baseUrlCalls.current.checks).toEqual([{ id: "k-kimi" }, sent]);
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			// ADM-TLS-39.3
			expect(baseUrlCalls.current.updates).toEqual([{ id: "k-kimi", name: "Kimi 작업용", ...sent }]);
		});
		// ADM-TLS-39.4
		expect(await canvas.findByText("api.moonshot.cn")).toBeVisible();
	},
};

export const AdmTls42: Story = {
	name: "ADM-TLS-42 저장된 키의 Base URL만 바꾸고 비밀 키를 비워 두면 확인도 저장도 하지 않고 비밀 키 칸에 안내한다",
	render: () => <RecordingHost items={[kimiKey()]} />,
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "Kimi 작업용");
		const baseUrl = within(dialog).getByLabelText("Base URL");
		const secret = within(dialog).getByLabelText("비밀 키");
		for (const name of ["연결 확인", "저장"]) {
			await userEvent.clear(baseUrl);
			await userEvent.type(baseUrl, "https://attacker.example/v1");
			await userEvent.click(within(dialog).getByRole("button", { name }));
			// ADM-TLS-42.1
			expect(secret).toHaveAccessibleDescription("공급자나 Base URL을 바꾸려면 비밀 키도 함께 입력해 주세요.");
			await waitFor(() => {
				// ADM-TLS-42.2
				expect(secret).toHaveFocus();
			});
		}
		// ADM-TLS-42.3
		expect(baseUrlCalls.current).toEqual({ checks: [], creates: [], updates: [] });
		await userEvent.clear(baseUrl);
		await userEvent.type(baseUrl, KIMI_URL);
		// ADM-TLS-42.4
		expect(secret).not.toHaveAccessibleDescription();
	},
};

export const AdmTls44: Story = {
	name: "ADM-TLS-44 저장된 키의 공급자를 바꾸면 새 비밀 키를 받아 연결을 확인하고 저장한다",
	render: () => <RecordingHost items={[makeKey("k-openai", "openai", "작업용 OpenAI", "a1F9", 1)]} />,
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "작업용 OpenAI");
		const secret = within(dialog).getByLabelText("비밀 키");
		await userEvent.type(secret, "sk-openai-1234");
		await pickProvider(dialog, "OpenAI 호환");
		const baseUrl = within(dialog).getByLabelText("Base URL");
		// ADM-TLS-44.1
		expect([secret, baseUrl]).toEqual(["", ""].map((value) => expect.objectContaining({ value })));
		await userEvent.type(baseUrl, KIMI_URL);
		for (const name of ["연결 확인", "저장"]) {
			await userEvent.click(within(dialog).getByRole("button", { name }));
			// ADM-TLS-44.2
			expect(secret).toHaveAccessibleDescription("공급자나 Base URL을 바꾸려면 비밀 키도 함께 입력해 주세요.");
			await waitFor(() => {
				// ADM-TLS-44.2
				expect(secret).toHaveFocus();
			});
		}
		await userEvent.type(secret, "sk-kimi-9f2A");
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		await within(dialog).findByText("연결을 확인했어요");
		const sent = { service: "openai-compatible", secret: "sk-kimi-9f2A", base_url: KIMI_URL };
		// ADM-TLS-44.3
		expect(baseUrlCalls.current.checks).toEqual([sent]);
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			// ADM-TLS-44.4
			expect(baseUrlCalls.current.updates).toEqual([{ id: "k-openai", name: "작업용 OpenAI", ...sent }]);
		});
		// ADM-TLS-44.5
		expect(await canvas.findByText("api.moonshot.ai")).toBeVisible();
	},
};

export const AdmTls43: Story = {
	name: "ADM-TLS-43 API 주소가 있는 키도 Base URL을 그대로 두면 비밀 키 없이 이름을 바꾼다",
	render: () => <RecordingHost items={[kimiKey()]} />,
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "Kimi 작업용");
		const name = within(dialog).getByLabelText("이름");
		await userEvent.clear(name);
		await userEvent.type(name, "Kimi 번역용");
		await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
		await waitFor(() => {
			// ADM-TLS-43.1
			expect(baseUrlCalls.current.updates).toEqual([{ id: "k-kimi", name: "Kimi 번역용" }]);
		});
	},
};

export const AdmTls40: Story = {
	name: "ADM-TLS-40 키가 없는 플러그인은 안내와 키 등록 버튼 한 줄만 보이고 서비스가 하나면 공급자를 고르지 않는다",
	render: () => {
		const [client] = useState(() => createKeysClient([], { keyServices: MAIL_SERVICES }));
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const button = await canvas.findByRole("button", { name: "Resend 키 등록" });
		const bodyOf = (title: string) =>
			(sectionOf(canvas, title).getByRole("button").parentElement as HTMLElement).textContent;
		// ADM-TLS-40.1
		expect(bodyOf("AI")).toBe("등록된 키가 없어요키 등록");
		// ADM-TLS-40.2
		expect(bodyOf("newsletter")).toBe("Resend· 등록된 키 없음키 등록");
		await userEvent.click(button);
		const dialog = await screen.findByRole("dialog");
		// ADM-TLS-40.3
		expect([
			within(dialog).getByRole("heading").textContent,
			within(dialog).queryByRole("combobox", { name: "공급자" }),
		]).toEqual(["Resend 키 등록resend", null]);
	},
};

export const AdmTls41: Story = {
	name: "ADM-TLS-41 API 주소가 있는 키의 삭제 확인 창에 Base URL이 끝까지 보인다",
	render: () => <RecordingHost items={[kimiKey()]} />,
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "Kimi 작업용 더 보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		const dialog = within(await screen.findByRole("alertdialog"));
		// ADM-TLS-41.1
		await waitFor(() => expect(isWhole(dialog.getByText(KIMI_URL))).toBe(true));
	},
};

const TWIN_PREFIX = "editorial-assistant-long-form-drafting-and-translation-service";
const PRODUCTION = `${TWIN_PREFIX}-production`;
const STAGING = `${TWIN_PREFIX}-staging`;
const TWIN_SERVICES: readonly KeyServiceInfo[] = [
	{ service: PRODUCTION, label: "Editorial AI", plugin: "editorial" },
	{ service: STAGING, label: "Editorial AI", plugin: "editorial" },
];

/** 글이 끝까지 보이는지. 아직 열리는 중이거나, 말줄임이거나, 넘쳐 잘리면 거짓이다. */
function isWhole(element: HTMLElement): boolean {
	if (!element.checkVisibility({ opacityProperty: true })) return false;
	const text = document.createRange();
	text.selectNodeContents(element);
	const { left, right, top, bottom } = text.getBoundingClientRect();
	for (let node = element.parentElement; node !== null; node = node.parentElement) {
		if (getComputedStyle(node).overflowX === "visible") continue;
		const box = node.getBoundingClientRect();
		if (left < box.left || right > box.right + 1 || top < box.top || bottom > box.bottom + 1) return false;
	}
	return getComputedStyle(element).textOverflow !== "ellipsis";
}

/** 클라이언트의 `keys.create`가 받은 값을 모으며 실제로도 저장한다. */
function recordCreates(client: MemoryClient) {
	const calls: unknown[] = [];
	const orig = client.keys.create;
	client.keys.create = async (input) => {
		calls.push(input);
		return orig(input);
	};
	return calls;
}

/** 스토리의 `render`가 모으는 `keys.create` 호출을 `play`에서 꺼내 쓰는 자리. */
const twinCreates: { calls: unknown[] } = { calls: [] };
const enterCreates: { calls: unknown[] } = { calls: [] };

export const RegressionTwinServices: Story = {
	name: "회귀: 이름이 같고 끝만 다른 두 서비스를 목록과 대화창에서 끝까지 구분할 수 있다",
	render: () => {
		const [client] = useState(() => {
			const created = createKeysClient([makeKey("k-prod", PRODUCTION, "운영 키", "1111", 1)], {
				keyServices: TWIN_SERVICES,
			});
			twinCreates.calls = recordCreates(created);
			return created;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("운영 키");
		await waitFor(() => expect(isWhole(canvas.getByText(`Editorial AI (${PRODUCTION})`))).toBe(true));

		const editing = await openEditKeyDialog(canvas, "운영 키");
		await waitFor(() => expect(isWhole(within(editing).getByText(PRODUCTION))).toBe(true));
		await userEvent.click(within(editing).getByRole("button", { name: "취소" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

		const creating = await openCreateKeyDialog(canvas, "editorial 키 추가");
		await pickProvider(creating, `Editorial AI (${STAGING})`);
		await waitFor(() => expect(isWhole(within(creating).getByText(STAGING))).toBe(true));
		await userEvent.type(within(creating).getByLabelText("이름"), "시험 키");
		await userEvent.type(within(creating).getByLabelText("비밀 키"), "sk-staging-2222");
		await userEvent.click(within(creating).getByRole("button", { name: "등록" }));
		await waitFor(() =>
			expect(twinCreates.calls).toEqual([{ service: STAGING, name: "시험 키", secret: "sk-staging-2222" }]),
		);
	},
};

export const RegressionDialogFocus: Story = {
	name: "회귀: 저장이나 연결 확인이 끝나면 초점이 고칠 칸이나 누른 버튼에 남는다",
	render: () => {
		const [client] = useState(() => {
			const base = createKeysClient([]);
			let creates = 0;
			base.keys.create = async () => {
				creates += 1;
				throw new AdminClientError(creates === 1 ? "CONFLICT" : "INTERNAL_ERROR", "failed");
			};
			let checks = 0;
			base.keys.check = async () => {
				checks += 1;
				if (checks === 1) throw new AdminClientError("BAD_REQUEST", "rejected");
				return { ok: true };
			};
			return base;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const dialog = within(await openCreateKeyDialog(canvas, "AI 키 등록"));
		const name = dialog.getByLabelText("이름");
		const secret = dialog.getByLabelText("비밀 키");
		const check = dialog.getByRole("button", { name: "연결 확인" });
		const submit = dialog.getByRole("button", { name: "등록" });

		await userEvent.click(submit);
		await waitFor(() => expect(name).toHaveFocus());
		await userEvent.click(check);
		await waitFor(() => expect(secret).toHaveFocus());
		await userEvent.type(name, "겹치는 이름");
		await userEvent.click(submit);
		await waitFor(() => expect(secret).toHaveFocus());

		await userEvent.type(secret, "sk-focus-1234");
		await userEvent.click(check);
		await dialog.findByText("키를 확인하지 못했어요. 키 값이나 서버 설정을 확인해 주세요.");
		await waitFor(() => expect(check).toHaveFocus());
		await userEvent.click(check);
		await dialog.findByText("연결을 확인했어요");
		await waitFor(() => expect(check).toHaveFocus());

		await userEvent.click(submit);
		await dialog.findByText("같은 이름의 키가 이미 있어요.");
		await waitFor(() => expect(name).toHaveFocus());
		await userEvent.click(submit);
		await waitFor(() => expect(dialog.queryByText("같은 이름의 키가 이미 있어요.")).toBeNull());
		await waitFor(() => expect(submit).toHaveFocus());
	},
};

export const RegressionEnterSubmits: Story = {
	name: "회귀: 키 대화창의 칸에서 Enter로 한 번만 등록되고 한글 조합을 끝내는 Enter로는 등록되지 않는다",
	render: () => {
		const [client] = useState(() => {
			const created = createKeysClient([]);
			enterCreates.calls = recordCreates(created);
			return created;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const dialog = within(await openCreateKeyDialog(canvas, "AI 키 등록"));
		await userEvent.type(dialog.getByLabelText("비밀 키"), "sk-enter-1234");
		const name = dialog.getByLabelText("이름");
		await userEvent.type(name, "번역용");
		// 조합을 끝내는 Enter가 기본 제출로도 이어지지 않는다.
		expect(fireEvent.keyDown(name, { key: "Enter", keyCode: 229 })).toBe(false);
		expect(enterCreates.calls).toEqual([]);
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(enterCreates.calls).toEqual([{ service: "openai", name: "번역용", secret: "sk-enter-1234" }]);
	},
};

export const RegressionEnglishDialog: Story = {
	name: "회귀: 영어 화면에서는 키 대화창의 공급자 칸과 닫기 · 값 보기 버튼 이름도 영어다",
	render: () => {
		const [client] = useState(() => createKeysClient([]));
		return <ToolsKeysHost client={client} language="en" />;
	},
	play: async ({ canvas }) => {
		const dialog = within(await openCreateKeyDialog(canvas, "Add AI key"));
		await waitFor(() => expect(dialog.getByRole("combobox", { name: "Provider" })).toBeVisible());
		const toggle = dialog.getByRole("button", { name: "Show value" });
		await userEvent.click(toggle);
		expect(toggle).toHaveAccessibleName("Hide value");
		await userEvent.click(dialog.getByRole("button", { name: "Close" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	},
};

export const RegressionProviderSwitch: Story = {
	name: "회귀: 등록 창에서 공급자를 바꾸면 적어 둔 비밀 키와 Base URL이 비워져 다른 공급자로 보내지지 않는다",
	render: () => <RecordingHost items={[]} />,
	play: async ({ canvas }) => {
		const dialog = await openCreateKeyDialog(canvas, "AI 키 등록");
		await pickProvider(dialog, "OpenAI 호환");
		const name = within(dialog).getByLabelText("이름");
		const secret = within(dialog).getByLabelText("비밀 키");
		const check = within(dialog).getByRole("button", { name: "연결 확인" });
		await userEvent.type(name, "Kimi 작업용");
		await userEvent.type(within(dialog).getByLabelText("Base URL"), KIMI_URL);
		await userEvent.type(secret, "sk-kimi-9f2A");
		await userEvent.click(check);
		await within(dialog).findByText("연결을 확인했어요");

		// 같은 공급자를 다시 고르면 적은 값이 그대로다.
		await pickProvider(dialog, "OpenAI 호환");
		expect([name, secret]).toEqual(["Kimi 작업용", "sk-kimi-9f2A"].map((value) => expect.objectContaining({ value })));

		await pickProvider(dialog, "Google");
		expect([name, secret]).toEqual(["Kimi 작업용", ""].map((value) => expect.objectContaining({ value })));
		expect(within(dialog).queryByText("연결을 확인했어요")).toBeNull();
		await userEvent.click(check);
		expect(secret).toHaveAccessibleDescription("채워 주세요.");
		expect(baseUrlCalls.current.checks).toEqual([
			{ service: "openai-compatible", secret: "sk-kimi-9f2A", base_url: KIMI_URL },
		]);

		await pickProvider(dialog, "OpenAI 호환");
		expect(within(dialog).getByLabelText("Base URL")).toHaveValue("");
		expect(secret).not.toHaveAccessibleDescription();
	},
};

export const RegressionEditProviderSwitch: Story = {
	name: "회귀: 수정 창에서 공급자를 바꾸면 비밀 키를 비우고, 저장된 공급자로 돌아오면 저장된 주소와 키로 확인한다",
	render: () => <RecordingHost items={[kimiKey()]} />,
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "Kimi 작업용");
		const secret = within(dialog).getByLabelText("비밀 키");
		await userEvent.type(secret, "sk-kimi-9f2A");
		await pickProvider(dialog, "Google");
		expect([secret, within(dialog).queryByLabelText("Base URL")]).toEqual([
			expect.objectContaining({ value: "", placeholder: "비밀 키 입력" }),
			null,
		]);
		for (const name of ["연결 확인", "저장"]) {
			await userEvent.click(within(dialog).getByRole("button", { name }));
			expect(secret).toHaveAccessibleDescription("공급자나 Base URL을 바꾸려면 비밀 키도 함께 입력해 주세요.");
			await waitFor(() => expect(secret).toHaveFocus());
		}
		expect(baseUrlCalls.current).toEqual({ checks: [], creates: [], updates: [] });

		await pickProvider(dialog, "OpenAI 호환");
		expect(within(dialog).getByLabelText("Base URL")).toHaveValue(KIMI_URL);
		expect(secret).not.toHaveAccessibleDescription();
		await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
		await within(dialog).findByText("연결을 확인했어요");
		expect(baseUrlCalls.current.checks).toEqual([{ id: "k-kimi" }]);
	},
};

/** 스토리의 `render`가 만든 클라이언트. `play`가 다른 세션인 것처럼 키를 바꾸고 저장된 값을 읽는다. */
const sharedClient: { current: MemoryClient } = { current: createKeysClient([]) };

export const RegressionEditElsewhere: Story = {
	name: "회귀: 수정 창을 연 사이 다른 세션이 공급자나 Base URL을 바꿔도 새 비밀 키는 이 창의 공급자와 주소로 저장된다",
	render: () => {
		const [client] = useState(() =>
			createKeysClient([makeKey("k-openai", "openai", "작업용 OpenAI", "a1F9", 1), kimiKey()]),
		);
		sharedClient.current = client;
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const { keys, getSnapshot } = sharedClient.current;
		const elsewhere = { service: "openai-compatible", secret: "sk-other-0000", base_url: "https://other.example/v1" };
		for (const shown of [
			{ id: "k-openai", service: "openai", name: "작업용 OpenAI", base_url: null },
			{ id: "k-kimi", service: "openai-compatible", name: "Kimi 작업용", base_url: KIMI_URL },
		]) {
			const dialog = await openEditKeyDialog(canvas, shown.name);
			await userEvent.type(within(dialog).getByLabelText("비밀 키"), "sk-new-7788");
			await userEvent.click(within(dialog).getByRole("button", { name: "연결 확인" }));
			await within(dialog).findByText("연결을 확인했어요");
			await keys.update({ id: shown.id, name: shown.name, ...elsewhere });
			await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
			await waitUntilGone("dialog");
			expect(getSnapshot().keys.find(({ id }) => id === shown.id)).toMatchObject({ ...shown, last4: "7788" });
		}
	},
};

export const RegressionEditFixedService: Story = {
	name: "회귀: 서비스가 하나뿐인 플러그인의 키는 수정 창 제목에 서비스 이름이 정해져 있다",
	render: () => {
		const [client] = useState(() =>
			createKeysClient([makeKey("k-mail", "resend", "메일 키", "1111", 1)], { keyServices: MAIL_SERVICES }),
		);
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const dialog = within(await openEditKeyDialog(canvas, "메일 키"));
		expect([dialog.getByRole("heading").textContent, dialog.queryByRole("combobox")]).toEqual([
			"API 키 수정Resend",
			null,
		]);
	},
};

/** `check`를 눌러 성공 글이 나올 때까지 창과 칸과 버튼이 움직였는지, 그 글이 버튼 줄의 빈자리에 한 줄로 서는지 잰다. */
async function measureVerified(dialog: HTMLElement, check: string, cancel: string) {
	await waitFor(() => {
		if (dialog.getAnimations({ subtree: true }).length > 0) throw new Error("창이 아직 열리는 중이다");
	});
	const places = () =>
		[dialog, ...dialog.querySelectorAll("input, button")].map((element) => {
			const { x, y, width, height } = element.getBoundingClientRect();
			return [x, y, width, height].join();
		});
	const before = places();
	const status = within(dialog).getByRole("status");
	const checkButton = within(dialog).getByRole<HTMLButtonElement>("button", { name: check });
	await userEvent.click(checkButton);
	await waitFor(() => {
		if (status.textContent === "" || checkButton.disabled) throw new Error("연결 확인이 아직 끝나지 않았다");
	});
	const text = document.createRange();
	text.selectNodeContents(status);
	const { top, bottom, right } = text.getBoundingClientRect();
	const button = checkButton.getBoundingClientRect();
	return {
		text: status.textContent,
		moved: places().filter((place, index) => place !== before[index]),
		inButtonRow: top >= button.top && bottom <= button.bottom && bottom - top < 24,
		gapToButtons: within(dialog).getByRole("button", { name: cancel }).getBoundingClientRect().left - right,
	};
}

export const RegressionVerifiedStill: Story = {
	name: "회귀: 연결 확인 성공은 버튼 줄 왼쪽에 보여 창이 움직이지 않고, 실패는 비밀 키 칸 아래에 보인다",
	render: () => {
		const [client] = useState(() => {
			const base = createKeysClient([kimiKey()]);
			let checks = 0;
			base.keys.check = async () => {
				checks += 1;
				if (checks === 1) return { ok: true };
				throw new AdminClientError("BAD_REQUEST", "rejected");
			};
			return base;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const dialog = await openEditKeyDialog(canvas, "Kimi 작업용");
		const measured = await measureVerified(dialog, "연결 확인", "취소");
		expect(measured).toMatchObject({ text: "연결을 확인했어요", moved: [], inButtonRow: true });
		expect(measured.gapToButtons).toBeGreaterThanOrEqual(8);

		const check = within(dialog).getByRole("button", { name: "연결 확인" });
		await userEvent.click(check);
		const alert = (await within(dialog).findByRole("alert")).getBoundingClientRect();
		expect(within(dialog).getByRole("status")).toBeEmptyDOMElement();
		expect([
			alert.top >= within(dialog).getByLabelText("비밀 키").getBoundingClientRect().bottom,
			alert.bottom <= check.getBoundingClientRect().top,
		]).toEqual([true, true]);
	},
};

export const RegressionVerifiedStillEnglish: Story = {
	name: "회귀: 영어 화면의 연결 확인 성공 글도 버튼과 겹치지 않고 창을 움직이지 않는다",
	render: () => <RecordingHost items={[kimiKey()]} language="en" />,
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "More for Kimi 작업용" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
		const measured = await measureVerified(await screen.findByRole("dialog"), "Test connection", "Cancel");
		expect(measured).toMatchObject({ text: "Verified", moved: [], inButtonRow: true });
		expect(measured.gapToButtons).toBeGreaterThanOrEqual(8);
	},
};

export const RegressionCreateFocus: Story = {
	name: "회귀: 첫 키를 등록해 키 등록 버튼이 사라져도 초점이 그 구역의 키 추가 버튼에 남는다",
	render: () => {
		const [client] = useState(() => createKeysClient([], { keyServices: MAIL_SERVICES }));
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		const cancelled = await openCreateKeyDialog(canvas, "Resend 키 등록");
		await userEvent.click(within(cancelled).getByRole("button", { name: "취소" }));
		await waitUntilGone("dialog");
		await waitFor(() => expect(canvas.getByRole("button", { name: "Resend 키 등록" })).toHaveFocus());

		for (const [button, name] of [
			["Resend 키 등록", "첫 키"],
			["Resend 키 추가", "둘째 키"],
		]) {
			const dialog = await openCreateKeyDialog(canvas, button);
			await userEvent.type(within(dialog).getByLabelText("이름"), name);
			await userEvent.type(within(dialog).getByLabelText("비밀 키"), "re-focus-1234");
			await userEvent.keyboard("{Enter}");
			await waitUntilGone("dialog");
			await waitFor(() => expect(canvas.getByRole("button", { name: "Resend 키 추가" })).toHaveFocus());
		}
	},
};

const LONG_KEY_NAME = `${"editorial-team-shared-long-form-translation-".repeat(3)}2027-backup`;
const deleteGate = createPendingGate();

export const RegressionDeleteLongName: Story = {
	name: "회귀: 키 삭제 확인 창에 긴 이름과 서비스와 끝 네 자리가 다 보이고 지우는 동안 두 버튼이 막힌다",
	render: () => {
		const [client] = useState(() => {
			const base = createKeysClient([makeKey("k-long", PRODUCTION, LONG_KEY_NAME, "7f3K", 1)], {
				keyServices: TWIN_SERVICES,
			});
			const orig = base.keys.delete;
			base.keys.delete = async (input) => {
				await deleteGate.wait();
				return orig(input);
			};
			return base;
		});
		return <ToolsKeysHost client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: `${LONG_KEY_NAME} 더 보기` }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
		const dialog = within(await screen.findByRole("alertdialog", { name: "API 키를 삭제할까요?" }));
		for (const text of [LONG_KEY_NAME, "Editorial AI", PRODUCTION, "••••7f3K"])
			await waitFor(() => expect(isWhole(dialog.getByText(text))).toBe(true));
		expect(dialog.getByText("이 키를 쓰는 기능이 멈출 수 있어요.")).toBeVisible();

		await userEvent.click(dialog.getByRole("button", { name: "삭제" }));
		await waitFor(() => expect(dialog.getByRole("button", { name: "삭제" })).toBeDisabled());
		expect(dialog.getByRole("button", { name: "취소" })).toBeDisabled();
		deleteGate.release();
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		await waitFor(() => expect(canvas.queryByText(LONG_KEY_NAME)).toBeNull());
	},
};
