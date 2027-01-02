import type { Meta, StoryObj } from "@storybook/react-vite";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { Doc, CoreTemplate as Template } from "../../../data/types.ts";
import { mediaQueries } from "../../../entities/media/api/queries.ts";
import { templateQueries } from "../../../entities/schema/api/queries.ts";
import {
	createInvalidationTracker,
	createPendingGate,
	createStoryQueryClient,
	createTemplateStoryClient,
	FIELD_ONLY_SCHEMA,
} from "../../../fixtures/story-helpers.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { type MemoryClient, memoryTransport } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { conflictBodyColumns, conflictDoc } from "./story-conflict.ts";
import { makeCoverMedia } from "./story-fixtures.ts";
import { TemplateEditorPage } from "./template-editor-page.tsx";

configure({ asyncUtilTimeout: 5000 });

const EXISTING_ID = "00000005-0000-4000-8000-000000000001";

function existingTemplate(): Template {
	const at = new Date(Date.UTC(2026, 11, 20, 9, 0));
	return {
		id: EXISTING_ID,
		collection: "posts",
		name: "공지 틀",
		content: { blocks: [{ id: "b1", type: "paragraph", content: [{ type: "text", text: "기본 공지" }] }] },
		created_at: at,
		updated_at: at,
	};
}

function TemplateEditorHost({
	id,
	client,
	queryClient: providedQueryClient,
	onBack = () => undefined,
	onOpenTemplate = () => undefined,
}: {
	id: string;
	client: MemoryClient;
	queryClient?: QueryClient;
	onBack?: () => void;
	onOpenTemplate?: (next: { id: string; replace?: boolean }) => void;
}) {
	const [queryClient] = useState(() => providedQueryClient ?? createStoryQueryClient());
	return (
		<I18nProvider language="ko">
			<QueryClientProvider client={queryClient}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<div className="flex h-screen flex-col">
						<TemplateEditorPage id={id} onBack={onBack} onOpenTemplate={onOpenTemplate} />
					</div>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

function BackTrackingEditor({ id, client, storeKey }: { id: string; client: MemoryClient; storeKey: string }) {
	const [counter] = useState(() => ({ backs: 0 }));
	(window as unknown as Record<string, () => number>)[storeKey] = () => counter.backs;
	return (
		<TemplateEditorHost
			id={id}
			client={client}
			onBack={() => {
				counter.backs += 1;
			}}
		/>
	);
}

function makeStaleTemplateClient(
	latestUpdatedAt: string,
	onUpdate?: (input: { expected_updated_at?: string; name?: string; content?: unknown }) => Promise<unknown>,
	body?: { mine: Doc; latest: Doc },
) {
	const initial = existingTemplate();
	if (body) initial.content = body.mine;
	let getCount = 0;
	const client = createTemplateStoryClient([initial]);
	if (body) client.updateSnapshot((prev) => ({ ...prev, media: [makeCoverMedia()] }));
	client.templates.get = async () => {
		getCount += 1;
		return {
			...initial,
			name: getCount === 1 ? initial.name : "다른 탭 수정본",
			content: getCount === 1 ? initial.content : (body?.latest ?? initial.content),
			created_at: initial.created_at.toISOString(),
			updated_at: getCount === 1 ? initial.updated_at.toISOString() : latestUpdatedAt,
		};
	};
	client.templates.update = async (input) => {
		if (onUpdate) return (await onUpdate(input)) as Awaited<ReturnType<MemoryClient["templates"]["update"]>>;
		throw new AdminClientError("CONFLICT", "stale");
	};
	return { client, initial };
}

async function openTemplateDeleteConfirm(canvas: ReturnType<typeof within>, name: string) {
	await canvas.findByRole("textbox", { name: "제목" });
	await userEvent.click(canvas.getByRole("button", { name: `${name} 더 보기` }));
	await userEvent.click(await screen.findByRole("menuitem", { name: "삭제" }));
	return screen.findByRole("alertdialog");
}

const meta = {
	title: "Tests/Pages/Editor/TemplateEditor",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const RegressionCollectionLabelOneLine: Story = {
	name: "회귀: 새 템플릿의 컬렉션 라벨은 넓은 판에서도 좁은 판에서도 한 줄로 선다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([]));
		return <TemplateEditorHost id="new" client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const select = await canvas.findByRole("combobox", { name: "컬렉션" });
		const label = canvas.getByText("컬렉션", { selector: "span" });
		for (const width of ["", "40rem", "24rem"]) {
			canvasElement.style.width = width;
			const [text, box] = [label.getBoundingClientRect(), select.getBoundingClientRect()];
			expect([text.height < 20, text.right <= box.left]).toEqual([true, true]);
		}
		canvasElement.style.width = "";
	},
};

export const AdmTpl1: Story = {
	name: "ADM-TPL-1 새 템플릿 편집 화면에서 컬렉션과 이름과 본문을 입력해 저장한다",
	render: () => {
		const [state] = useState(() => {
			const createCalls: unknown[] = [];
			const opened: unknown[] = [];
			const client = createTemplateStoryClient([]);
			const origCreate = client.templates.create;
			client.templates.create = async (input) => {
				createCalls.push(input);
				return origCreate(input);
			};
			const { queryClient, invalidated } = createInvalidationTracker([...mediaQueries.all, "list"], {
				items: [],
				total: 0,
			});
			return { client, queryClient, createCalls, opened, invalidated };
		});
		(window as unknown as { __tpl1?: typeof state }).__tpl1 = state;
		return (
			<TemplateEditorHost
				id="new"
				client={state.client}
				queryClient={state.queryClient}
				onOpenTemplate={(next) => state.opened.push(next)}
			/>
		);
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.click(canvas.getByRole("combobox", { name: "컬렉션" }));
		await userEvent.click(await screen.findByRole("option", { name: "노트" }));
		await userEvent.type(title, "회의록 틀");
		const body = await canvas.findByRole("textbox", { name: "본문" });
		await userEvent.click(body);
		await userEvent.type(body, "안건 정리");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await waitFor(() => {
			// ADM-TPL-1.1
			expect((window as unknown as { __tpl1?: { createCalls: unknown[] } }).__tpl1?.createCalls).toHaveLength(1);
		});
		const call = (
			window as unknown as { __tpl1?: { createCalls: { collection: string; name: string; content: unknown }[] } }
		).__tpl1?.createCalls[0];
		// ADM-TPL-1.1
		expect(call?.collection).toBe("notes");
		// ADM-TPL-1.1
		expect(call?.name).toBe("회의록 틀");
		// ADM-TPL-1.1
		expect(JSON.stringify(call?.content)).toContain("안건 정리");
		await waitFor(() => {
			// ADM-TPL-1.2
			expect(
				(window as unknown as { __tpl1?: { opened: { id: string; replace?: boolean }[] } }).__tpl1?.opened,
			).toEqual([{ id: expect.any(String), replace: true }]);
		});
		// ADM-TPL-1.3
		expect(canvas.getByText("템플릿을 만들었어요")).toBeVisible();
		const invalidated = (window as unknown as { __tpl1?: { invalidated: string[][] } }).__tpl1?.invalidated ?? [];
		// ADM-TPL-1.4
		expect(
			invalidated.some((key) => key[0] === templateQueries.all[0]) &&
				invalidated.some((key) => key[0] === mediaQueries.all[0]),
		).toBe(true);
	},
};

export const AdmTpl2: Story = {
	name: "ADM-TPL-2 기존 템플릿 편집 화면에서 이름과 본문을 수정해 저장한다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createTemplateStoryClient([existingTemplate()]);
			const orig = client.templates.update;
			client.templates.update = async (input) => {
				calls.push(input);
				return orig(input);
			};
			return { client, calls };
		});
		(window as unknown as { __tpl2Calls?: unknown[] }).__tpl2Calls = state.calls;
		return <TemplateEditorHost id={EXISTING_ID} client={state.client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		// ADM-TPL-2.1
		expect(canvas.queryByRole("combobox", { name: "컬렉션" })).toBeNull();
		// ADM-TPL-2.1
		expect(canvasElement.querySelector('[data-slot="template-collection-readonly"]')?.textContent).toBe("글");
		await userEvent.clear(title);
		await userEvent.type(title, "월간 공지 틀");
		const body = await canvas.findByRole("textbox", { name: "본문" });
		await userEvent.click(body);
		await userEvent.type(body, " 추가 문장");
		fireEvent.keyDown(window, { key: "s", ctrlKey: true });
		await waitFor(() => {
			// ADM-TPL-2.2
			expect((window as unknown as { __tpl2Calls?: unknown[] }).__tpl2Calls).toEqual([
				expect.objectContaining({
					id: EXISTING_ID,
					name: "월간 공지 틀",
					expected_updated_at: "2026-12-20T09:00:00.000Z",
				}),
			]);
		});
		// ADM-TPL-2.3
		expect(await canvas.findByText("템플릿을 저장했어요")).toBeVisible();
		// ADM-TPL-2.4
		expect(canvasElement.querySelector('[data-slot="template-save-status"]')?.textContent).toBe("저장됨");
	},
};

export const AdmTpl3: Story = {
	name: "ADM-TPL-3 저장하지 않은 변경이 있을 때 나가기 확인에서 취소하면 편집을 이어 간다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([existingTemplate()]));
		return <BackTrackingEditor id={EXISTING_ID} client={client} storeKey="__tpl3Backs" />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(title);
		await userEvent.type(title, "수정 중");
		await userEvent.click(canvas.getByRole("button", { name: "목록으로" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
		// ADM-TPL-3.1
		expect((window as unknown as { __tpl3Backs?: () => number }).__tpl3Backs?.()).toBe(0);
		// ADM-TPL-3.2
		expect(title).toHaveValue("수정 중");
	},
};

export const AdmTpl4: Story = {
	name: "ADM-TPL-4 저장하지 않은 변경이 있을 때 나가기 확인에서 승인하면 목록으로 돌아간다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([existingTemplate()]));
		return <BackTrackingEditor id={EXISTING_ID} client={client} storeKey="__tpl4Backs" />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, " 바꿈");
		await userEvent.click(canvas.getByRole("button", { name: "목록으로" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "나가기" }));
		await waitFor(() => {
			// ADM-TPL-4.1
			expect((window as unknown as { __tpl4Backs?: () => number }).__tpl4Backs?.()).toBe(1);
		});
	},
};

export const AdmTpl5: Story = {
	name: "ADM-TPL-5 기존 템플릿 편집 화면 메뉴에서 확인 후 삭제하면 목록으로 돌아간다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createTemplateStoryClient([existingTemplate()]);
			const orig = client.templates.delete;
			client.templates.delete = async (input) => {
				calls.push(input);
				return orig(input);
			};
			const { queryClient, invalidated } = createInvalidationTracker([...mediaQueries.all, "list"], {
				items: [],
				total: 0,
			});
			return { client, queryClient, calls, invalidated, backs: 0 };
		});
		(window as unknown as { __tpl5?: typeof state }).__tpl5 = state;
		return (
			<TemplateEditorHost
				id={EXISTING_ID}
				client={state.client}
				queryClient={state.queryClient}
				onBack={() => {
					state.backs += 1;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		const dialog = await openTemplateDeleteConfirm(canvas, "공지 틀");
		const warning = within(dialog).getByText("휴지통을 거치지 않고 즉시 삭제되며 복원할 수 없어요.");
		// ADM-TPL-5.1
		await waitFor(() => expect(warning).toBeVisible());
		await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
		const readState = () =>
			(window as unknown as { __tpl5?: { calls: unknown[]; invalidated: string[][]; backs: number } }).__tpl5;
		// ADM-TPL-5.2
		await waitFor(() => expect(readState()?.calls).toEqual([{ id: EXISTING_ID }]));
		const invalidated = (window as unknown as { __tpl5?: { invalidated: string[][] } }).__tpl5?.invalidated ?? [];
		// ADM-TPL-5.3
		expect(
			invalidated.some((key) => key[0] === templateQueries.all[0]) &&
				invalidated.some((key) => key[0] === mediaQueries.all[0]),
		).toBe(true);
		// ADM-TPL-5.4
		expect((window as unknown as { __tpl5?: { backs: number } }).__tpl5?.backs).toBe(1);
	},
};

export const AdmTpl6: Story = {
	name: "ADM-TPL-6 템플릿을 불러오다 오류가 나면 다시 시도로 복구한다",
	render: () => {
		const [client] = useState(() => {
			let attempts = 0;
			return createTemplateStoryClient([existingTemplate()], {
				failOn: {
					"templates.get": () => {
						attempts += 1;
						return attempts === 1 ? "INTERNAL_ERROR" : undefined;
					},
				},
			});
		});
		return <TemplateEditorHost id={EXISTING_ID} client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-TPL-6.1
		expect(await canvas.findByText("템플릿을 불러오지 못했어요")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		// ADM-TPL-6.2
		expect(await canvas.findByRole("textbox", { name: "제목" })).toHaveValue("공지 틀");
	},
};

export const AdmTpl7: Story = {
	name: "ADM-TPL-7 없는 템플릿이나 잘못된 주소로 들어오면 찾을 수 없음 안내를 보여 주고 목록으로 돌아간다",
	render: () => {
		const [client] = useState(() => {
			const base = createTemplateStoryClient([]);
			base.templates.get = async () => {
				throw new AdminClientError("NOT_FOUND", "missing");
			};
			return base;
		});
		return <BackTrackingEditor id={EXISTING_ID} client={client} storeKey="__tpl7Backs" />;
	},
	play: async ({ canvas }) => {
		// ADM-TPL-7.1
		expect(await canvas.findByText("템플릿을 찾을 수 없어요")).toBeVisible();
		const buttons = canvas.getAllByRole("button", { name: "목록으로" });
		await userEvent.click(buttons[buttons.length - 1]);
		// ADM-TPL-7.2
		expect((window as unknown as { __tpl7Backs?: () => number }).__tpl7Backs?.()).toBe(1);
	},
};

export const AdmTpl8: Story = {
	name: "ADM-TPL-8 본문이 있는 컬렉션이 없으면 새 템플릿을 만들 수 없다는 안내를 보여 준다",
	render: () => {
		const [client] = useState(() => createTemplateStoryClient([], { schema: FIELD_ONLY_SCHEMA }));
		return <BackTrackingEditor id="new" client={client} storeKey="__tpl8Backs" />;
	},
	play: async ({ canvas }) => {
		// ADM-TPL-8.1
		expect(await canvas.findByText("템플릿을 만들 수 있는 컬렉션이 없어요")).toBeVisible();
		const buttons = canvas.getAllByRole("button", { name: "목록으로" });
		await userEvent.click(buttons[buttons.length - 1]);
		// ADM-TPL-8.2
		expect((window as unknown as { __tpl8Backs?: () => number }).__tpl8Backs?.()).toBe(1);
	},
};

export const AdmTpl9: Story = {
	name: "ADM-TPL-9 이름이 비어 있으면 템플릿을 저장하지 않고 필수 입력 오류를 안내한다",
	render: () => {
		const [state] = useState(() => {
			const calls: unknown[] = [];
			const client = createTemplateStoryClient([]);
			const orig = client.templates.create;
			client.templates.create = async (input) => {
				calls.push(input);
				return orig(input);
			};
			return { client, calls };
		});
		(window as unknown as { __tpl9Calls?: unknown[] }).__tpl9Calls = state.calls;
		return <TemplateEditorHost id="new" client={state.client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		// ADM-TPL-9.1
		expect((window as unknown as { __tpl9Calls?: unknown[] }).__tpl9Calls).toHaveLength(0);
		// ADM-TPL-9.2
		expect(await canvas.findByText("이름을 입력해 주세요.")).toBeVisible();
	},
};

export const AdmTpl10: Story = {
	name: "ADM-TPL-10 기존 템플릿을 이미 있는 이름으로 바꾸려 하면 이름 중복 오류를 안내하고 편집 내용을 유지한다",
	render: () => {
		const [client] = useState(() => {
			const base = createTemplateStoryClient([existingTemplate()]);
			base.templates.update = async () => {
				throw new AdminClientError("CONFLICT", "duplicate");
			};
			return base;
		});
		return <TemplateEditorHost id={EXISTING_ID} client={client} />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(title);
		await userEvent.type(title, "리뷰 틀");
		const body = await canvas.findByRole("textbox", { name: "본문" });
		await userEvent.click(body);
		await userEvent.type(body, " 추가 초안");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		// ADM-TPL-10.1
		expect(await canvas.findByText("같은 컬렉션에 같은 이름의 템플릿이 이미 있어요.")).toBeVisible();
		// ADM-TPL-10.1
		expect(screen.queryByRole("dialog")).toBeNull();
		// ADM-TPL-10.2
		expect(title).toHaveValue("리뷰 틀");
		// ADM-TPL-10.2
		expect(body.textContent).toContain("추가 초안");
	},
};

export const AdmTpl11: Story = {
	name: "ADM-TPL-11 다른 곳에서 먼저 수정된 템플릿을 저장하면 비교 대화창에서 최신본을 불러올 수 있다",
	render: () => {
		const [client] = useState(
			() =>
				makeStaleTemplateClient("2026-12-20T10:00:00.000Z", undefined, {
					mine: conflictDoc("3개", "내 설명"),
					latest: conflictDoc("9개", "최신 설명"),
				}).client,
		);
		return <TemplateEditorHost id={EXISTING_ID} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(title);
		await userEvent.type(title, "내가 고친 공지 틀");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		const dialog = await screen.findByRole("dialog");
		await waitFor(() => {
			// ADM-TPL-11.1
			expect(within(dialog).getByText("내가 고친 공지 틀")).toBeVisible();
			// ADM-TPL-11.1
			expect(within(dialog).getByText("다른 탭 수정본")).toBeVisible();
		});
		// ADM-TPL-11.3
		expect(conflictBodyColumns(dialog)).toEqual([
			["같은 본문", "이름 | 수량", "상자 | 3개", "내 설명"],
			["같은 본문", "이름 | 수량", "상자 | 9개", "최신 설명"],
		]);
		await userEvent.click(within(dialog).getByRole("button", { name: "최신본 불러오기" }));
		await waitFor(() => {
			// ADM-TPL-11.2
			expect(title).toHaveValue("다른 탭 수정본");
		});
		// ADM-TPL-11.2
		expect(canvasElement.querySelector('[data-slot="template-save-status"]')?.textContent).toBe("저장됨");
	},
};

export const AdmTpl12: Story = {
	name: "ADM-TPL-12 다른 곳에서 먼저 수정된 템플릿을 내 내용으로 덮어쓰면 비교한 최신 시각으로 다시 저장한다",
	render: () => {
		const [state] = useState(() => {
			const latestUpdatedAt = "2026-12-20T10:00:00.000Z";
			const updateCalls: { expected_updated_at?: string }[] = [];
			const { client, initial } = makeStaleTemplateClient(latestUpdatedAt, async (input) => {
				updateCalls.push(input);
				if (input.expected_updated_at !== latestUpdatedAt) {
					throw new AdminClientError("CONFLICT", "stale");
				}
				return {
					...initial,
					name: input.name ?? initial.name,
					content: (input.content as Template["content"]) ?? initial.content,
					created_at: initial.created_at.toISOString(),
					updated_at: "2026-12-20T10:01:00.000Z",
				};
			});
			return { client, updateCalls, latestUpdatedAt };
		});
		(window as unknown as { __tpl12?: typeof state }).__tpl12 = state;
		return <TemplateEditorHost id={EXISTING_ID} client={state.client} />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(title);
		await userEvent.type(title, "내 수정본");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		const dialog = await screen.findByRole("dialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "내 수정본 유지" }));
		await waitFor(() => {
			const state = (
				window as unknown as { __tpl12?: { updateCalls: { expected_updated_at?: string }[]; latestUpdatedAt: string } }
			).__tpl12;
			// ADM-TPL-12.1
			expect(state?.updateCalls[1]?.expected_updated_at).toBe(state?.latestUpdatedAt);
		});
		await waitFor(() => {
			// ADM-TPL-12.2
			expect(screen.queryByRole("dialog")).toBeNull();
		});
		// ADM-TPL-12.2
		expect(canvas.getByText("템플릿을 저장했어요")).toBeVisible();
	},
};

export const AdmTpl13: Story = {
	name: "ADM-TPL-13 템플릿을 저장하는 동안 중복 저장과 삭제가 차단된다",
	render: () => {
		const [state] = useState(() => {
			const gate = createPendingGate();
			const client = createTemplateStoryClient([existingTemplate()]);
			const orig = client.templates.update;
			client.templates.update = async (input) => {
				await gate.wait();
				return orig(input);
			};
			return { client, getCalls: gate.getCalls, release: gate.release };
		});
		(window as unknown as { __tpl13?: typeof state }).__tpl13 = state;
		return <TemplateEditorHost id={EXISTING_ID} client={state.client} />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, " 2");
		const saveBtn = canvas.getByRole("button", { name: "저장" });
		const moreBtn = canvas.getByRole("button", { name: "공지 틀 더 보기" });
		fireEvent.click(saveBtn);
		fireEvent.click(saveBtn);
		await waitFor(() => {
			// ADM-TPL-13.1
			expect(saveBtn).toBeDisabled();
			// ADM-TPL-13.1
			expect(moreBtn).toBeDisabled();
		});
		(window as unknown as { __tpl13?: { release: () => void } }).__tpl13?.release();
		await canvas.findByText("템플릿을 저장했어요");
		// ADM-TPL-13.2
		expect((window as unknown as { __tpl13?: { getCalls: () => number } }).__tpl13?.getCalls()).toBe(1);
	},
};

export const AdmTpl16: Story = {
	name: "ADM-TPL-16 템플릿 삭제가 실패하면 오류를 안내하고 편집 화면을 유지한다",
	render: () => {
		const [client] = useState(() => {
			const base = createTemplateStoryClient([existingTemplate()]);
			base.templates.delete = async () => {
				throw new AdminClientError("NOT_FOUND", "missing");
			};
			return base;
		});
		return <BackTrackingEditor id={EXISTING_ID} client={client} storeKey="__tpl16Backs" />;
	},
	play: async ({ canvas }) => {
		const dialog = await openTemplateDeleteConfirm(canvas, "공지 틀");
		await userEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
		// ADM-TPL-16.1
		expect(await canvas.findByText("찾을 수 없어요.")).toBeVisible();
		// ADM-TPL-16.2
		expect((window as unknown as { __tpl16Backs?: () => number }).__tpl16Backs?.()).toBe(0);
		// ADM-TPL-16.2
		expect(canvas.getByRole("textbox", { name: "제목" })).toBeVisible();
	},
};

export const RegressionMidFlightAndBackgroundError: Story = {
	name: "회귀: 저장 중 이어서 입력한 초안과 백그라운드 재조회 실패에서도 편집 내용이 유지된다",
	render: () => {
		const [state] = useState(() => {
			const gate = createPendingGate();
			let failNextGet = false;
			const client = createTemplateStoryClient([existingTemplate()]);
			const origGet = client.templates.get;
			client.templates.get = async (input) => {
				if (failNextGet) throw new AdminClientError("INTERNAL_ERROR", "bg-fail");
				return origGet(input);
			};
			const origUpdate = client.templates.update;
			client.templates.update = async (input) => {
				await gate.wait();
				return origUpdate(input);
			};
			const tracker = createInvalidationTracker(["dummy"], null);
			return {
				client,
				queryClient: tracker.queryClient,
				release: gate.release,
				enableBgFail: () => {
					failNextGet = true;
				},
			};
		});
		(window as unknown as { __tplReg?: typeof state }).__tplReg = state;
		return <TemplateEditorHost id={EXISTING_ID} client={state.client} queryClient={state.queryClient} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(title);
		await userEvent.type(title, "1차 저장");
		fireEvent.click(canvas.getByRole("button", { name: "저장" }));
		await waitFor(() => expect(canvas.getByRole("button", { name: "저장" })).toBeDisabled());
		await userEvent.type(title, " + 추가입력");
		const reg = (
			window as unknown as { __tplReg?: { release: () => void; enableBgFail: () => void; queryClient: QueryClient } }
		).__tplReg;
		reg?.release();
		await canvas.findByText("템플릿을 저장했어요");
		expect(title).toHaveValue("1차 저장 + 추가입력");
		expect(canvasElement.querySelector('[data-slot="template-save-status"]')?.textContent).toBe("저장 안 됨");
		reg?.enableBgFail();
		await reg?.queryClient.refetchQueries({ queryKey: templateQueries.all });
		expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("1차 저장 + 추가입력");
	},
};
