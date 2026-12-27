import type { Meta, StoryObj } from "@storybook/react-vite";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { Schema } from "../../../data/types.ts";
import { type AdminPluginPageProps, defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { configQueries } from "../../../entities/schema/api/queries.ts";
import { createPendingGate, createStoryQueryClient, ignoreCaughtError } from "../../../fixtures/story-helpers.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { SettingsStoryHost } from "./settings-story-host.tsx";

// 설정 화면(사이트 · 언어 · 컬렉션 · 플러그인 설정 탭) 스토리 (`ADM-SET-1..11`, `17..24`, `27..28`, `34`, `36..39`, `57`).

configure({ asyncUtilTimeout: 5000 });

const meta = {
	title: "Tests/Pages/Settings",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

function SearchStatusTab({ api }: AdminPluginPageProps) {
	const query = useQuery({
		queryKey: ["search", "status"],
		queryFn: () => api.resource<{ status: (input: object) => Promise<{ indexed: number }> }>("search").status({}),
	});
	if (query.isPending) return <p className="m-0">검색 상태 확인 중…</p>;
	return <p className="m-0">색인 문서 {query.data?.indexed ?? 0}건</p>;
}

const searchSettingsPlugin = defineAdminPlugin({
	name: "search",
	settingsTabs: [{ id: "index", label: "검색", Component: SearchStatusTab }],
});

function createSearchSettingsClient() {
	return createMemoryClient({
		pluginHandlers: {
			search: { status: { kind: "read", handle: () => ({ out: { indexed: 42 } }) } },
		},
	});
}

function createTwoLocaleClient(dev = true) {
	const client = createMemoryClient({ dev });
	client.updateSnapshot((prev) => ({
		...prev,
		schema: { ...prev.schema, locales: ["ko", "en"] },
	}));
	return client;
}

function createThreeLocaleClient() {
	const client = createMemoryClient({ dev: true });
	client.updateSnapshot((prev) => ({
		...prev,
		schema: { ...prev.schema, locales: ["ko", "en", "ja"] },
	}));
	return client;
}

function createConfigSpyClient(onCall: (input: { name?: string }) => Promise<void> | void) {
	const base = createMemoryClient({ dev: true });
	const origUpdate = base.config.update;
	base.config.update = async (input) => {
		await onCall(input);
		return origUpdate(input);
	};
	return base;
}

type SchemaUpdateCall = Parameters<AdminClient["schema"]["update"]>[0];

function createSchemaSpyClient(
	base: ReturnType<typeof createMemoryClient>,
	onCall: (input: SchemaUpdateCall) => Promise<void> | void,
) {
	const origUpdate = base.schema.update;
	base.schema.update = async (input) => {
		await onCall(structuredClone(input));
		return origUpdate(input);
	};
	return { client: base, collections: structuredClone(base.getSnapshot().schema.collections) };
}

function LanguagesSpyHost({
	locales = 2,
	onUpdate,
}: {
	locales?: 2 | 3;
	onUpdate: (input: SchemaUpdateCall) => Promise<void> | void;
}) {
	const [client] = useState(
		() =>
			createSchemaSpyClient(locales === 3 ? createThreeLocaleClient() : createTwoLocaleClient(true), onUpdate).client,
	);
	return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
}

async function editSiteName(canvas: ReturnType<typeof within>, value: string) {
	const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
	await userEvent.clear(input);
	await userEvent.type(input, value);
	return input;
}

async function openLocaleMenuItem(canvas: ReturnType<typeof within>, locale: string, itemName: string) {
	await userEvent.click(await canvas.findByRole("button", { name: `${locale} 더 보기` }));
	await userEvent.click(await screen.findByRole("menuitem", { name: itemName }));
}

const ALL_EIGHT_SCHEMA: Schema = {
	locales: ["ko", "en"],
	collections: {
		posts: {
			label: "글",
			description: "블로그에 발행하는 글과 연재물",
			body: true,
			fields: {
				title: { type: "text", label: "제목", required: true, max: 80 },
				views: { type: "number", label: "조회수" },
				pinned: { type: "boolean", label: "상단 고정" },
				publishedOn: { type: "date", label: "발행일" },
				category: { type: "select", label: "카테고리", options: ["안내", "소식"], many: true },
				gallery: { type: "media", label: "갤러리", many: true },
				tags: { type: "relation", label: "태그", to: "tags", many: true },
				hero: {
					type: "conditional",
					label: "히어로",
					required: true,
					options: {
						image: {
							fields: {
								image: { type: "media", label: "대표 이미지", required: true },
								align: { type: "select", label: "정렬", options: ["wide", "center"] },
							},
						},
						quote: { fields: { text: { type: "text", label: "인용문", max: 200 } } },
						video: { fields: {} },
					},
				},
			},
		},
		tags: {
			label: "태그",
			fields: { name: { type: "text", label: "이름", required: true } },
		},
	},
};

export const AdmSet1: Story = {
	name: "ADM-SET-1 기본 설정 화면에서 현재 사이트 이름과 내장 탭과 등록된 플러그인 설정 탭을 순서대로 표시하고 내부 설정은 노출하지 않는다",
	render: () => {
		const [client] = useState(() => {
			const base = createSearchSettingsClient();
			const origGet = base.config.get;
			base.config.get = async (input) => ({
				...(await origGet(input)),
				plugins: [{ name: "internal-secret-plugin" }],
			});
			return base;
		});
		return <SettingsStoryHost client={client} plugins={[searchSettingsPlugin]} />;
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		const tabs = canvas.getAllByRole("tab");
		// ADM-SET-1.1
		expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["사이트", "언어", "컬렉션", "관리자", "검색"]);
		// ADM-SET-1.2
		expect(tabs[0]).toHaveAttribute("aria-selected", "true");
		// ADM-SET-1.3
		expect(input).toHaveValue("Monti 블로그");
		// ADM-SET-1.4
		expect(canvas.queryByText(/internal-secret-plugin/)).toBeNull();
	},
};

let set2Calls: unknown[] = [];
export const AdmSet2: Story = {
	name: "ADM-SET-2 개발 서버에서 사이트 이름을 수정해 저장하면 서버 설정과 화면이 갱신된다",
	render: () => {
		const [client] = useState(() => {
			set2Calls = [];
			return createConfigSpyClient((input) => {
				set2Calls.push(input);
			});
		});
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		const input = await editSiteName(canvas, "  Monti 저널  ");
		const saveButton = canvas.getByRole("button", { name: "저장" });
		await userEvent.click(saveButton);
		// ADM-SET-2.1
		await waitFor(() => expect(set2Calls).toEqual([{ name: "Monti 저널" }]));
		// ADM-SET-2.2
		expect(input).toHaveValue("Monti 저널");
		// ADM-SET-2.3
		await waitFor(() => expect(saveButton).toBeDisabled());
		// ADM-SET-2.4
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
	},
};

let set3Calls = 0;
export const AdmSet3: Story = {
	name: "ADM-SET-3 사이트 이름을 수정한 뒤 되돌리기를 누르면 저장된 이름으로 복원된다",
	render: () => {
		const [client] = useState(() => {
			set3Calls = 0;
			return createConfigSpyClient(() => {
				set3Calls += 1;
			});
		});
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		const input = await editSiteName(canvas, "임시 이름");
		await userEvent.click(canvas.getByRole("button", { name: "되돌리기" }));
		// ADM-SET-3.1
		expect(set3Calls).toBe(0);
		// ADM-SET-3.2
		expect(input).toHaveValue("Monti 블로그");
	},
};

export const AdmSet4: Story = {
	name: "ADM-SET-4 운영 서버에서는 사이트 이름이 읽기 전용으로 표시되고 수정 컨트롤이 나타나지 않는다",
	render: () => {
		const [client] = useState(() => createMemoryClient({ dev: false }));
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-SET-4.1
		expect(await canvas.findByText("Monti 블로그")).toBeVisible();
		// ADM-SET-4.2
		expect([
			canvas.queryByRole("textbox", { name: "사이트 이름" }),
			canvas.queryByRole("button", { name: "저장" }),
		]).toEqual([null, null]);
	},
};

let set5SchemaCalls: SchemaUpdateCall[] = [];
export const AdmSet5: Story = {
	name: "ADM-SET-5 언어 탭에서 콘텐츠 언어 목록과 원문 라벨을 보여 주고 개발 서버에서 새 언어를 추가한다",
	render: () => {
		const [client] = useState(() => {
			set5SchemaCalls = [];
			return createSchemaSpyClient(createTwoLocaleClient(true), (input) => {
				set5SchemaCalls.push(input);
			}).client;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("button", { name: "ko 더 보기" });
		const koRow = canvasElement.querySelector('[data-locale="ko"]') as HTMLElement;
		// ADM-SET-5.1
		expect(within(koRow).getByText("원문")).toBeVisible();
		const codeInput = canvas.getByRole("textbox", { name: "새 언어 코드" });
		await userEvent.type(codeInput, " ja ");
		await userEvent.click(canvas.getByRole("button", { name: "언어 추가" }));
		// ADM-SET-5.2
		await waitFor(() =>
			expect(set5SchemaCalls).toEqual([{ locales: ["ko", "en", "ja"], expected: { locales: ["ko", "en"] } }]),
		);
		// ADM-SET-5.3
		await waitFor(() => expect(canvasElement.querySelector('[data-locale="ja"]')).not.toBeNull());
		// ADM-SET-5.4
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
	},
};

let set6SchemaCalls: SchemaUpdateCall[] = [];
export const AdmSet6: Story = {
	name: "ADM-SET-6 개발 서버의 언어 탭에서 보조 언어 순서를 옮겨 저장하고 첫 번째 원문 언어 자리는 고정한다",
	render: () => {
		const [client] = useState(() => {
			set6SchemaCalls = [];
			return createSchemaSpyClient(createThreeLocaleClient(), (input) => {
				set6SchemaCalls.push(input);
			}).client;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const jaMore = await canvas.findByRole("button", { name: "ja 더 보기" });
		await userEvent.click(jaMore);
		await userEvent.click(await screen.findByRole("menuitem", { name: "위로" }));
		// ADM-SET-6.1
		await waitFor(() =>
			expect(set6SchemaCalls).toEqual([{ locales: ["ko", "ja", "en"], expected: { locales: ["ko", "en", "ja"] } }]),
		);
		await waitFor(() => {
			const rows = [...canvasElement.querySelectorAll('[data-slot="settings-locale-row"]')];
			const order = rows.map((el) => el.getAttribute("data-locale"));
			const koSource = rows[0] ? within(rows[0] as HTMLElement).queryByText("원문")?.textContent : null;
			// ADM-SET-6.2
			expect([order, koSource]).toEqual([["ko", "ja", "en"], "원문"]);
		});
	},
};

let set7SchemaCalls: SchemaUpdateCall[] = [];
export const AdmSet7: Story = {
	name: "ADM-SET-7 개발 서버의 언어 탭에서 원문으로 정하기 확인 대화창에서 승인하면 첫 번째 언어로 옮긴다",
	render: () => {
		set7SchemaCalls = [];
		return (
			<LanguagesSpyHost
				onUpdate={(input) => {
					set7SchemaCalls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await openLocaleMenuItem(canvas, "en", "원문으로 정하기");
		const dialog = await screen.findByRole("alertdialog");
		await within(dialog).findByRole("button", { name: "원문으로 정하기" });
		// ADM-SET-7.1
		expect([within(dialog).getByText(/기본 언어로 선택돼요/).textContent !== "", set7SchemaCalls.length]).toEqual([
			true,
			0,
		]);
		await userEvent.click(within(dialog).getByRole("button", { name: "원문으로 정하기" }));
		// ADM-SET-7.2
		await waitFor(() =>
			expect(set7SchemaCalls).toEqual([{ locales: ["en", "ko"], expected: { locales: ["ko", "en"] } }]),
		);
		await waitFor(() => {
			const first = canvasElement.querySelector('[data-slot="settings-locale-row"]') as HTMLElement;
			// ADM-SET-7.3
			expect([first.getAttribute("data-locale"), within(first).getByText("원문").textContent]).toEqual(["en", "원문"]);
		});
	},
};

let set34Calls = 0;
export const AdmSet34: Story = {
	name: "ADM-SET-34 개발 서버의 언어 탭에서 원문으로 정하기 확인 대화창에서 취소하면 원문 언어가 그대로 남는다",
	render: () => {
		set34Calls = 0;
		return (
			<LanguagesSpyHost
				onUpdate={() => {
					set34Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await openLocaleMenuItem(canvas, "en", "원문으로 정하기");
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(await within(dialog).findByRole("button", { name: "취소" }));
		// ADM-SET-34.1
		expect(set34Calls).toBe(0);
		const first = canvasElement.querySelector('[data-slot="settings-locale-row"]') as HTMLElement;
		// ADM-SET-34.2
		expect(first.getAttribute("data-locale")).toBe("ko");
	},
};

let set8Calls = 0;
export const AdmSet8: Story = {
	name: "ADM-SET-8 개발 서버의 언어 탭에서 언어 빼기 확인 대화창에서 취소하면 언어가 그대로 남는다",
	render: () => {
		set8Calls = 0;
		return (
			<LanguagesSpyHost
				onUpdate={() => {
					set8Calls += 1;
				}}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await openLocaleMenuItem(canvas, "en", "en 빼기");
		await userEvent.click(await within(await screen.findByRole("alertdialog")).findByRole("button", { name: "취소" }));
		// ADM-SET-8.1
		expect(set8Calls).toBe(0);
		const locales = [...canvasElement.querySelectorAll('[data-slot="settings-locale-row"]')].map((el) =>
			el.getAttribute("data-locale"),
		);
		// ADM-SET-8.2
		expect(locales).toEqual(["ko", "en"]);
	},
};

let set9SchemaCalls: SchemaUpdateCall[] = [];
export const AdmSet9: Story = {
	name: "ADM-SET-9 개발 서버의 언어 탭에서 언어 빼기 확인 대화창에서 승인하면 해당 언어가 제외된다",
	render: () => {
		set9SchemaCalls = [];
		return (
			<LanguagesSpyHost
				onUpdate={(input) => {
					set9SchemaCalls.push(input);
				}}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await openLocaleMenuItem(canvas, "en", "en 빼기");
		await userEvent.click(await within(await screen.findByRole("alertdialog")).findByRole("button", { name: "빼기" }));
		// ADM-SET-9.1
		await waitFor(() => expect(set9SchemaCalls).toEqual([{ locales: ["ko"], expected: { locales: ["ko", "en"] } }]));
		await waitFor(() => {
			const locales = [...canvasElement.querySelectorAll('[data-slot="settings-locale-row"]')].map((el) =>
				el.getAttribute("data-locale"),
			);
			// ADM-SET-9.2
			expect(locales).toEqual(["ko"]);
		});
	},
};

export const AdmSet10: Story = {
	name: "ADM-SET-10 운영 서버의 언어 탭에서는 언어 목록이 읽기 전용으로 표시되고 편집 메뉴가 나타나지 않는다",
	render: () => {
		const [client] = useState(() => createTwoLocaleClient(false));
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("원문");
		// ADM-SET-10.1
		expect([
			within(canvasElement.querySelector('[data-locale="ko"]') as HTMLElement).getByText("원문").textContent,
			canvasElement.querySelector('[data-locale="en"]') !== null,
		]).toEqual(["원문", true]);
		// ADM-SET-10.2
		expect([
			canvas.queryByRole("textbox", { name: "새 언어 코드" }),
			canvas.queryByRole("button", { name: "en 더 보기" }),
		]).toEqual([null, null]);
	},
};

export const AdmSet11: Story = {
	name: "ADM-SET-11 운영 서버의 컬렉션 탭에서 컬렉션을 전환하며 8종 필드 표와 조건부 하위 필드를 읽기 전용으로 표시한다",
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient({ dev: false });
			base.updateSnapshot((prev) => ({ ...prev, schema: structuredClone(ALL_EIGHT_SCHEMA) }));
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByText("블로그에 발행하는 글과 연재물");
		const table = canvas.getByRole("table");
		const tableText = table.textContent ?? "";
		const requiredCount = within(table).getAllByText("필수").length;
		// ADM-SET-11.1
		expect([
			canvas.getByText("본문").textContent,
			canvas.getByText("필드 8개").textContent,
			requiredCount,
			tableText.includes("텍스트") &&
				tableText.includes("숫자") &&
				tableText.includes("토글") &&
				tableText.includes("날짜") &&
				tableText.includes("선택") &&
				tableText.includes("미디어") &&
				tableText.includes("관계") &&
				tableText.includes("조건부"),
			tableText.includes("최대 80자") &&
				tableText.includes("안내, 소식 (여러 개)") &&
				tableText.includes("→ 태그 (여러 개)") &&
				tableText.includes("대표 이미지") &&
				tableText.includes("인용문") &&
				tableText.includes("하위 필드 없음"),
		]).toEqual(["본문", "필드 8개", 3, true, true]);

		await userEvent.click(canvas.getByRole("button", { name: /^태그/ }));
		await waitFor(() => {
			// ADM-SET-11.2
			expect([canvas.queryByText("본문"), canvas.getByRole("table").textContent?.includes("name")]).toEqual([
				null,
				true,
			]);
		});
		// ADM-SET-11.3
		expect([
			canvas.queryByRole("button", { name: "컬렉션 추가" }),
			canvas.queryByRole("button", { name: "수정" }),
			canvas.queryByRole("button", { name: "삭제" }),
			canvas.queryByRole("button", { name: "필드 추가" }),
			canvas.queryByRole("button", { name: /더 보기/ }),
		]).toEqual([null, null, null, null, null]);
	},
};

export const AdmSet17: Story = {
	name: "ADM-SET-17 등록된 플러그인 설정 탭에서 해당 내용을 볼 수 있다",
	render: () => {
		const [client] = useState(createSearchSettingsClient);
		return (
			<SettingsStoryHost
				initialTab={{ kind: "plugin", plugin: "search", tab: "index" }}
				client={client}
				plugins={[searchSettingsPlugin]}
			/>
		);
	},
	play: async ({ canvas }) => {
		const tab = await canvas.findByRole("tab", { name: "검색" });
		// ADM-SET-17.1
		expect(tab).toHaveAttribute("aria-selected", "true");
		// ADM-SET-17.2
		expect(await canvas.findByText("색인 문서 42건")).toBeVisible();
	},
};

let set18Calls = 0;
export const AdmSet18: Story = {
	name: "ADM-SET-18 사이트 이름이 비어 있거나 공백만 있으면 저장을 거절하고 입력 안내를 보여 준다",
	render: () => {
		const [client] = useState(() => {
			set18Calls = 0;
			return createConfigSpyClient(() => {
				set18Calls += 1;
			});
		});
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		await editSiteName(canvas, "   ");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		// ADM-SET-18.1
		expect(set18Calls).toBe(0);
		// ADM-SET-18.2
		expect(await canvas.findByText("사이트 이름을 입력해 주세요.")).toBeVisible();
	},
};

export const AdmSet19: Story = {
	name: "ADM-SET-19 사이트 이름 저장이 서버에서 거절되면 입력 중인 이름을 유지하고 오류 안내를 표시한다",
	render: () => {
		const [client] = useState(() => createMemoryClient({ dev: true, failOn: { "config.update": "FORBIDDEN" } }));
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "새 이름");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		// ADM-SET-19.2
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		// ADM-SET-19.1
		expect(input).toHaveValue("새 이름");
	},
};

let set20Calls = 0;
let set20Release: (() => void) | null = null;
export const AdmSet20: Story = {
	name: "ADM-SET-20 사이트 이름 저장이 진행 중일 때 저장과 되돌리기를 막고 요청을 한 번만 보낸다",
	render: () => {
		const [client] = useState(() => {
			set20Calls = 0;
			const gate = createPendingGate();
			set20Release = gate.release;
			return createConfigSpyClient(async () => {
				set20Calls += 1;
				await gate.wait();
			});
		});
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		await editSiteName(canvas, "진행 중 이름");
		const saveButton = canvas.getByRole("button", { name: "저장" });
		const revertButton = canvas.getByRole("button", { name: "되돌리기" });
		await userEvent.click(saveButton);
		// ADM-SET-20.2
		await waitFor(() => expect(saveButton).toBeDisabled());
		// ADM-SET-20.3
		expect(revertButton).toBeDisabled();
		await userEvent.click(saveButton, { pointerEventsCheck: 0 });
		// ADM-SET-20.1
		expect(set20Calls).toBe(1);
		set20Release?.();
		await canvas.findByText("설정을 저장했어요");
	},
};

let set36FailRefetch = false;
let set36QueryClient: ReturnType<typeof createStoryQueryClient> | null = null;
export const AdmSet36: Story = {
	name: "ADM-SET-36 사이트 이름을 고치는 중 백그라운드 설정 재조회가 실패해도 입력 중인 초안이 유지된다",
	render: () => {
		const [state] = useState(() => {
			set36FailRefetch = false;
			const base = createMemoryClient({ dev: true });
			const origGet = base.config.get;
			base.config.get = async (input) => {
				if (set36FailRefetch) throw new AdminClientError("INTERNAL_ERROR", "재조회 실패");
				return origGet(input);
			};
			const queryClient = createStoryQueryClient();
			set36QueryClient = queryClient;
			return { client: base, queryClient };
		});
		return <SettingsStoryHost client={state.client} queryClient={state.queryClient} />;
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "작성 중인 이름");
		set36FailRefetch = true;
		await set36QueryClient?.refetchQueries({ queryKey: configQueries.all });
		await new Promise((resolve) => setTimeout(resolve, 100));
		// ADM-SET-36.1
		expect(canvas.queryByText("설정을 불러오지 못했어요")).toBeNull();
		// ADM-SET-36.2
		expect(canvas.getByRole("textbox", { name: "사이트 이름" })).toHaveValue("작성 중인 이름");
	},
};

let set21Calls = 0;
export const AdmSet21: Story = {
	name: "ADM-SET-21 언어 탭에서 이미 있는 언어 코드는 대소문자가 달라도 추가를 거절한다",
	render: () => {
		const [client] = useState(() => {
			set21Calls = 0;
			return createSchemaSpyClient(createTwoLocaleClient(true), () => {
				set21Calls += 1;
			}).client;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "새 언어 코드" });
		await userEvent.type(input, "EN");
		await userEvent.click(canvas.getByRole("button", { name: "언어 추가" }));
		// ADM-SET-21.1
		expect(set21Calls).toBe(0);
		// ADM-SET-21.2
		expect(await canvas.findByText("이미 등록된 언어예요.")).toBeVisible();
	},
};

let set37Calls = 0;
export const AdmSet37: Story = {
	name: "ADM-SET-37 언어 탭에서 공백이나 슬래시가 섞인 잘못된 언어 코드는 추가를 거절한다",
	render: () => {
		const [client] = useState(() => {
			set37Calls = 0;
			return createSchemaSpyClient(createTwoLocaleClient(true), () => {
				set37Calls += 1;
			}).client;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "새 언어 코드" });
		await userEvent.type(input, "fr / 1");
		await userEvent.click(canvas.getByRole("button", { name: "언어 추가" }));
		// ADM-SET-37.1
		expect(set37Calls).toBe(0);
		// ADM-SET-37.2
		expect(await canvas.findByText("공백이나 슬래시, 제어 문자는 쓸 수 없어요.")).toBeVisible();
	},
};

let set38Calls = 0;
let set38Release: (() => void) | null = null;
export const AdmSet38: Story = {
	name: "ADM-SET-38 언어 변경이 진행 중이거나 서버에서 거절되면 중복 요청을 막고 기존 목록과 입력값을 유지한다",
	render: () => {
		const [client] = useState(() => {
			set38Calls = 0;
			const gate = createPendingGate();
			set38Release = gate.release;
			const base = createTwoLocaleClient(true);
			base.schema.update = async () => {
				set38Calls += 1;
				await gate.wait();
				throw new AdminClientError("FORBIDDEN", "권한 없음");
			};
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const input = await canvas.findByRole("textbox", { name: "새 언어 코드" });
		const addButton = canvas.getByRole("button", { name: "언어 추가" });
		await userEvent.type(input, "ja");
		await userEvent.click(addButton);
		// ADM-SET-38.2
		await waitFor(() => expect(addButton).toBeDisabled());
		await userEvent.click(addButton, { pointerEventsCheck: 0 });
		// ADM-SET-38.1
		expect(set38Calls).toBe(1);
		set38Release?.();
		// ADM-SET-38.3
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		const locales = [...canvasElement.querySelectorAll('[data-slot="settings-locale-row"]')].map((el) =>
			el.getAttribute("data-locale"),
		);
		// ADM-SET-38.4
		expect([locales, (input as HTMLInputElement).value]).toEqual([["ko", "en"], "ja"]);
	},
};

export const AdmSet22: Story = {
	name: "ADM-SET-22 콘텐츠 언어가 하나뿐이면 언어 빼기를 실행할 수 없다",
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient({ dev: true });
			base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko"] } }));
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "ko 더 보기" }));
		const removeItem = await screen.findByRole("menuitem", { name: "ko 빼기" });
		// ADM-SET-22.1
		expect(removeItem).toHaveAttribute("aria-disabled", "true");
	},
};

export const AdmSet23: Story = {
	name: "ADM-SET-23 사이트 설정을 처음 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재조회로 복구한다",
	render: () => {
		const [client] = useState(() => {
			let attempts = 0;
			const base = createMemoryClient({ dev: true });
			const origGet = base.config.get;
			base.config.get = async (input) => {
				attempts += 1;
				if (attempts === 1) throw new AdminClientError("INTERNAL_ERROR", "일시 오류");
				return origGet(input);
			};
			return base;
		});
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		const retry = await canvas.findByRole("button", { name: "다시 시도" });
		// ADM-SET-23.1
		expect(canvas.getByText("설정을 불러오지 못했어요")).toBeVisible();
		await userEvent.click(retry);
		// ADM-SET-23.2
		expect(await canvas.findByRole("textbox", { name: "사이트 이름" })).toHaveValue("Monti 블로그");
	},
};

export const AdmSet39: Story = {
	name: "ADM-SET-39 스키마를 처음 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재조회로 복구한다",
	render: () => {
		const [client] = useState(() => {
			let attempts = 0;
			const base = createTwoLocaleClient(true);
			const origGet = base.schema.get;
			base.schema.get = async (input) => {
				attempts += 1;
				if (attempts === 1) throw new AdminClientError("INTERNAL_ERROR", "일시 오류");
				return origGet(input);
			};
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const retry = await canvas.findByRole("button", { name: "다시 시도" });
		// ADM-SET-39.1
		expect(canvas.getByText("설정을 불러오지 못했어요")).toBeVisible();
		await userEvent.click(retry);
		// ADM-SET-39.2
		await waitFor(() => expect(canvasElement.querySelector('[data-locale="ko"]')).not.toBeNull());
	},
};

export const AdmSet24: Story = {
	name: "ADM-SET-24 컬렉션 탭에 등록된 컬렉션이 없으면 빈 상태 안내를 표시하고 개발 서버에서는 첫 컬렉션 추가 버튼을 제공한다",
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient({ dev: true });
			base.updateSnapshot((prev) => ({ ...prev, schema: { locales: ["ko"], collections: {} } }));
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "collections" }} client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-SET-24.1
		expect(await canvas.findByText("등록된 컬렉션이 없어요")).toBeVisible();
		// ADM-SET-24.2
		expect(await canvas.findByRole("button", { name: "컬렉션 추가" })).toBeVisible();
	},
};

export const AdmSet27: Story = {
	name: "ADM-SET-27 등록되지 않은 플러그인 설정 탭에서는 탭 줄을 유지한 채 페이지를 찾을 수 없어요 안내를 표시한다",
	render: () => (
		<SettingsStoryHost
			initialTab={{ kind: "plugin", plugin: "missing", tab: "tab" }}
			plugins={[searchSettingsPlugin]}
		/>
	),
	play: async ({ canvas }) => {
		// ADM-SET-27.1
		expect(canvas.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
			"사이트",
			"언어",
			"컬렉션",
			"관리자",
			"검색",
		]);
		// ADM-SET-27.2
		expect(await canvas.findByText("페이지를 찾을 수 없어요")).toBeVisible();
	},
};

let set28FailedOnce = false;
function FlakySettingsTab() {
	if (!set28FailedOnce) {
		set28FailedOnce = true;
		throw new Error("EXPECTED_SETTINGS_TAB_FAIL");
	}
	return <p className="m-0">복구된 설정 탭</p>;
}

export const AdmSet28: Story = {
	name: "ADM-SET-28 플러그인 설정 탭 본문에서 오류가 나도 다른 설정 탭은 그대로 동작하고 다시 시도로 복구할 수 있다",
	parameters: ignoreCaughtError("EXPECTED_SETTINGS_TAB_FAIL"),
	render: () => {
		const [plugin] = useState(() => {
			set28FailedOnce = false;
			return defineAdminPlugin({
				name: "broken",
				settingsTabs: [{ id: "tab", label: "오류 탭", Component: FlakySettingsTab }],
			});
		});
		return <SettingsStoryHost initialTab={{ kind: "plugin", plugin: "broken", tab: "tab" }} plugins={[plugin]} />;
	},
	play: async ({ canvas }) => {
		const retry = await canvas.findByRole("button", { name: "다시 시도" });
		// ADM-SET-28.1
		expect([
			canvas.getByText("화면을 열지 못했어요").textContent,
			canvas.getByRole("tab", { name: "사이트" }).textContent,
		]).toEqual(["화면을 열지 못했어요", "사이트"]);
		await userEvent.click(retry);
		// ADM-SET-28.2
		expect(await canvas.findByText("복구된 설정 탭")).toBeVisible();
	},
};

let set57Calls: SchemaUpdateCall[] = [];
let set57Client: ReturnType<typeof createMemoryClient> | null = null;
export const AdmSet57: Story = {
	name: "ADM-SET-57 언어 변경이 다른 수정과 충돌하면 자동 재제출 없이 최신 목록을 불러오고 다시 저장할 때 최신 목록에 추가한다",
	render: () => {
		const [client] = useState(() => {
			set57Calls = [];
			const base = createTwoLocaleClient(true);
			set57Client = base;
			return createSchemaSpyClient(base, (input) => {
				set57Calls.push(input);
			}).client;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const input = await canvas.findByRole("textbox", { name: "새 언어 코드" });
		set57Client?.updateSnapshot((prev) => ({
			...prev,
			schema: { ...prev.schema, locales: ["ko", "en", "fr"] },
		}));
		await userEvent.type(input, "ja");
		await userEvent.click(canvas.getByRole("button", { name: "언어 추가" }));
		// ADM-SET-57.2
		expect(await canvas.findByText(/그사이 다른 곳에서 먼저 저장했어요/)).toBeVisible();
		// ADM-SET-57.1
		expect(set57Calls).toEqual([{ locales: ["ko", "en", "ja"], expected: { locales: ["ko", "en"] } }]);
		// ADM-SET-57.3
		expect(input).toHaveValue("ja");
		await waitFor(() => {
			const locales = [...canvasElement.querySelectorAll('[data-slot="settings-locale-row"]')].map((el) =>
				el.getAttribute("data-locale"),
			);
			// ADM-SET-57.4
			expect(locales).toEqual(["ko", "en", "fr"]);
		});
		await userEvent.click(canvas.getByRole("button", { name: "언어 추가" }));
		// ADM-SET-57.5
		await waitFor(() =>
			expect(set57Calls[1]).toEqual({
				locales: ["ko", "en", "fr", "ja"],
				expected: { locales: ["ko", "en", "fr"] },
			}),
		);
	},
};
