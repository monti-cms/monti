import type { Meta, StoryObj } from "@storybook/react-vite";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { Schema } from "../../../data/types.ts";
import { type AdminPluginPageProps, defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { configQueries } from "../../../entities/schema/api/queries.ts";
import { keyboardFocus } from "../../../fixtures/keyboard-focus.ts";
import {
	answerDialog,
	type Canvas,
	cancelSaveAndRevert,
	chooseMenu,
	fill,
	findDialog,
	hasReadOnlyLock,
	headerActions,
	isHeaderLocked,
	isLockBeside,
	openLanguageAdd,
	openTab,
	pickLanguage,
	press,
	READ_ONLY,
	saveAll,
	until,
} from "../../../fixtures/story-actions.ts";
import { createPendingGate, createStoryQueryClient, ignoreCaughtError } from "../../../fixtures/story-helpers.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient } from "../../../shared/api/memory-client.ts";
import { SettingsStoryHost } from "./settings-story-host.tsx";

// 설정 화면(사이트 · 언어 · 플러그인 설정 탭) 스토리 (`ADM-SET-1..10`, `17..23`, `27..28`, `34`, `36..39`, `67`, `105`).
// 컬렉션 탭은 `collections/*.stories.tsx`에 있다.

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

const DEV_ONLY = "개발 서버에서만 수정할 수 있어요.";

async function editSiteName(canvas: ReturnType<typeof within>, value: string) {
	const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
	await userEvent.clear(input);
	await userEvent.type(input, value);
	return input;
}

const localeRows = () =>
	[...document.querySelectorAll('[data-slot="settings-locale-row"]')].map((row) => row.getAttribute("data-locale"));

/** `언어 추가`의 `직접 코드 입력`에 `code`를 적어 보낸다. */
async function submitCode(canvas: Canvas, code: string) {
	const popover = await openLanguageAdd(canvas);
	await press(popover, "직접 코드 입력");
	const input = await fill(popover, "새 언어 코드", code);
	await press(popover, "언어 추가");
	return { popover, input };
}

/** `원문` 라벨이 붙은 줄의 언어 코드. */
const sourceRow = (canvas: Canvas) =>
	canvas.getByText("원문").closest('[data-slot="settings-locale-row"]')?.getAttribute("data-locale");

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
	name: "ADM-SET-2 개발 서버에서 사이트 이름을 수정해 헤더 우측 저장으로 저장하면 서버 설정과 화면이 갱신된다",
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
		const saveButton = headerActions(canvas).getByRole("button", { name: "저장" });
		await userEvent.click(saveButton);
		// ADM-SET-2.1
		await waitFor(() => expect(set2Calls).toEqual([{ name: "Monti 저널" }]));
		// ADM-SET-2.2
		expect(input).toHaveValue("Monti 저널");
		// ADM-SET-2.3
		await waitFor(() =>
			expect([saveButton.matches(":disabled"), saveButton.getAttribute("data-variant")]).toEqual([true, "primary"]),
		);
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
		const name = await canvas.findByText("Monti 블로그");
		// ADM-SET-4.1
		expect([name.checkVisibility(), hasReadOnlyLock(canvas, "사이트 이름"), canvas.queryByText(DEV_ONLY)]).toEqual([
			true,
			true,
			null,
		]);
		await userEvent.hover(canvas.getByRole("img", READ_ONLY));
		// ADM-SET-4.1
		await waitFor(() => expect(screen.getByText(DEV_ONLY)).toBeVisible());
		// ADM-SET-4.2
		expect([canvas.queryByRole("textbox", { name: "사이트 이름" }), isHeaderLocked(canvas)]).toEqual([null, true]);
	},
};

let set5SchemaCalls: SchemaUpdateCall[] = [];
let set5Client: ReturnType<typeof createMemoryClient>;
let set5OriginalCollections: Schema["collections"] = {};
export const AdmSet5: Story = {
	name: "ADM-SET-5 언어 탭에서 콘텐츠 언어 목록과 원문 라벨을 보여 주고 이름 검색으로 새 언어를 초안에 추가해 상단 저장으로 저장한다",
	render: () => {
		const [client] = useState(() => {
			set5SchemaCalls = [];
			const spied = createSchemaSpyClient(createTwoLocaleClient(true), (input) => {
				set5SchemaCalls.push(input);
			});
			set5OriginalCollections = spied.collections;
			set5Client = spied.client;
			return spied.client;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("button", { name: "한국어 더 보기" });
		const koRow = canvasElement.querySelector('[data-locale="ko"]') as HTMLElement;
		await pickLanguage(canvas, "일본", "일본어 ja");
		await waitFor(() =>
			// ADM-SET-5.1
			expect([within(koRow).getByText("원문").checkVisibility(), localeRows(), set5SchemaCalls]).toEqual([
				true,
				["ko", "en", "ja"],
				[],
			]),
		);
		await saveAll(canvas);
		// ADM-SET-5.2
		await waitFor(() =>
			expect(set5SchemaCalls).toEqual([{ locales: ["ko", "en", "ja"], expected: { locales: ["ko", "en"] } }]),
		);
		// ADM-SET-5.4
		expect(await canvas.findByText("설정을 저장했어요")).toBeVisible();
		// ADM-SET-5.3
		expect(localeRows()).toEqual(["ko", "en", "ja"]);
		// ADM-SET-5.5
		expect(set5Client.getSnapshot().schema.collections).toEqual(set5OriginalCollections);
	},
};

let languageCalls: SchemaUpdateCall[] = [];

/** `언어` 탭에서 시작하고 `schema.update`가 받은 입력을 `languageCalls`에 적는 화면. */
function LanguagesStory({ createClient }: { createClient: () => ReturnType<typeof createMemoryClient> }) {
	const [client] = useState(() => {
		languageCalls = [];
		return createSchemaSpyClient(createClient(), (input) => {
			languageCalls.push(input);
		}).client;
	});
	return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
}

export const AdmSet105: Story = {
	name: "ADM-SET-105 개발 서버의 언어 탭에서 지역 변형 언어와 직접 입력 정규화 코드를 초안에 추가해 한 번에 저장한다",
	render: () => <LanguagesStory createClient={createTwoLocaleClient} />,
	play: async ({ canvas }) => {
		await pickLanguage(canvas, "브라질", "포르투갈어(브라질) pt-BR");
		await until(() => screen.queryByRole("dialog") === null, "언어 추가 창 닫힘");
		await submitCode(canvas, "  zh-hant-tw  ");
		const all = ["ko", "en", "pt-BR", "zh-Hant-TW"];
		// ADM-SET-105.1
		await waitFor(() => expect([languageCalls, localeRows()]).toEqual([[], all]));
		await saveAll(canvas);
		await canvas.findByText("설정을 저장했어요");
		// ADM-SET-105.2
		expect(languageCalls).toEqual([{ locales: all, expected: { locales: ["ko", "en"] } }]);
	},
};

export const AdmSet6: Story = {
	name: "ADM-SET-6 개발 서버의 언어 탭에서 보조 언어 순서를 옮겨 상단 저장으로 저장하고 첫 번째 원문 언어 자리는 고정한다",
	render: () => <LanguagesStory createClient={createThreeLocaleClient} />,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "일본어", "위로");
		await saveAll(canvas);
		// ADM-SET-6.1
		await waitFor(() =>
			expect(languageCalls).toEqual([{ locales: ["ko", "ja", "en"], expected: { locales: ["ko", "en", "ja"] } }]),
		);
		// ADM-SET-6.2
		await waitFor(() => expect([localeRows(), sourceRow(canvas)]).toEqual([["ko", "ja", "en"], "ko"]));
	},
};

export const AdmSet7: Story = {
	name: "ADM-SET-7 개발 서버의 언어 탭에서 원문으로 정한 뒤 상단 저장 확인 대화창에서 승인하면 첫 번째 언어로 반영된다",
	render: () => <LanguagesStory createClient={createTwoLocaleClient} />,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "영어", "원문으로 정하기");
		await saveAll(canvas);
		const dialog = await findDialog();
		// ADM-SET-7.1
		await waitFor(() => expect(dialog.getByText(/기본 언어가 바뀌고/)).toBeVisible());
		// ADM-SET-7.1
		expect(languageCalls).toEqual([]);
		await answerDialog("저장");
		// ADM-SET-7.2
		await waitFor(() =>
			expect(languageCalls).toEqual([{ locales: ["en", "ko"], expected: { locales: ["ko", "en"] } }]),
		);
		// ADM-SET-7.3
		await waitFor(() => expect([localeRows()[0], sourceRow(canvas)]).toEqual(["en", "en"]));
	},
};

export const AdmSet34: Story = {
	name: "ADM-SET-34 개발 서버의 언어 탭에서 원문으로 정한 뒤 상단 저장 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 복원할 수 있다",
	render: () => <LanguagesStory createClient={createTwoLocaleClient} />,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "영어", "원문으로 정하기");
		await cancelSaveAndRevert(canvas);
		// ADM-SET-34.2
		await waitFor(() => expect([localeRows(), sourceRow(canvas)]).toEqual([["ko", "en"], "ko"]));
		// ADM-SET-34.1
		expect(languageCalls).toEqual([]);
	},
};

export const AdmSet8: Story = {
	name: "ADM-SET-8 개발 서버의 언어 탭에서 언어를 뺀 뒤 상단 저장 확인 대화창에서 취소하면 서버에 반영되지 않고 되돌리기로 복원할 수 있다",
	render: () => <LanguagesStory createClient={createTwoLocaleClient} />,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "영어", "영어 삭제");
		await cancelSaveAndRevert(canvas);
		// ADM-SET-8.2
		await waitFor(() => expect(localeRows()).toEqual(["ko", "en"]));
		// ADM-SET-8.1
		expect(languageCalls).toEqual([]);
	},
};

export const AdmSet9: Story = {
	name: "ADM-SET-9 개발 서버의 언어 탭에서 언어를 뺀 뒤 상단 저장 확인 대화창에서 승인하면 해당 언어가 제외된다",
	render: () => <LanguagesStory createClient={createTwoLocaleClient} />,
	play: async ({ canvas }) => {
		await chooseMenu(canvas, "영어", "영어 삭제");
		await saveAll(canvas);
		await answerDialog("저장");
		// ADM-SET-9.1
		await waitFor(() => expect(languageCalls).toEqual([{ locales: ["ko"], expected: { locales: ["ko", "en"] } }]));
		// ADM-SET-9.2
		await waitFor(() => expect(localeRows()).toEqual(["ko"]));
	},
};

/** 첫 저장이 닿기 직전에 다른 창에서 `fr`을 먼저 더한 서버. */
function createOvertakenClient() {
	const base = createTwoLocaleClient(true);
	const update = base.schema.update;
	let calls = 0;
	base.schema.update = async (input) => {
		calls += 1;
		if (calls === 1)
			base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko", "en", "fr"] } }));
		return update(input);
	};
	return base;
}

export const AdmSet67: Story = {
	name: "ADM-SET-67 언어 변경을 상단 저장할 때 다른 수정이 먼저 저장되어 충돌하면 최신 언어 목록과 초안을 병합해 보여 주고 재저장 시 함께 반영한다",
	render: () => <LanguagesStory createClient={createOvertakenClient} />,
	play: async ({ canvas }) => {
		await pickLanguage(canvas, "일본", "일본어 ja");
		await saveAll(canvas);
		const merged = ["ko", "en", "ja", "fr"];
		// ADM-SET-67.2
		expect(await canvas.findByText("그사이 다른 곳에서 먼저 저장했어요.")).toBeVisible();
		// ADM-SET-67.2
		await waitFor(() => expect(localeRows()).toEqual(merged));
		const first = { locales: ["ko", "en", "ja"], expected: { locales: ["ko", "en"] } };
		// ADM-SET-67.1
		expect(languageCalls).toEqual([first]);
		await saveAll(canvas);
		await canvas.findByText("설정을 저장했어요");
		// ADM-SET-67.3
		expect([languageCalls, localeRows()]).toEqual([
			[first, { locales: merged, expected: { locales: ["ko", "en", "fr"] } }],
			merged,
		]);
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
			hasReadOnlyLock(canvas, "콘텐츠 언어"),
			isHeaderLocked(canvas),
			canvas.queryByText(DEV_ONLY),
		]).toEqual(["원문", true, true, true, null]);
		await keyboardFocus(canvas.getByRole("img", READ_ONLY));
		// ADM-SET-10.1
		await waitFor(() => expect(screen.getByText(DEV_ONLY)).toBeVisible());
		// ADM-SET-10.2
		expect([
			canvas.queryByRole("button", { name: "언어 추가" }),
			canvas.queryByRole("button", { name: "영어 더 보기" }),
		]).toEqual([null, null]);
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
	name: "ADM-SET-21 언어 탭에서 이미 있는 언어 코드는 대소문자가 달라도 직접 코드 입력에서 추가를 거절한다",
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
		const { popover } = await submitCode(canvas, "EN");
		// ADM-SET-21.1
		expect(set21Calls).toBe(0);
		await waitFor(() =>
			// ADM-SET-21.2
			expect(popover.getByText("이미 등록된 언어예요.")).toBeVisible(),
		);
	},
};

let set37Calls = 0;
export const AdmSet37: Story = {
	name: "ADM-SET-37 언어 탭에서 표준 BCP-47 형식이 아닌 언어 코드는 추가를 거절한다",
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
		const { popover } = await submitCode(canvas, "??");
		await waitFor(() =>
			// ADM-SET-37.2
			expect(popover.getByText("올바른 언어 코드 형식이 아니에요.")).toBeVisible(),
		);
		await fill(popover, "새 언어 코드", "fr / 1");
		await until(() => popover.queryByText("올바른 언어 코드 형식이 아니에요.") === null, "앞 오류 사라짐");
		await press(popover, "언어 추가");
		await waitFor(() =>
			// ADM-SET-37.2
			expect(popover.getByText("올바른 언어 코드 형식이 아니에요.")).toBeVisible(),
		);
		// ADM-SET-37.1
		expect(set37Calls).toBe(0);
	},
};

let set38Calls = 0;
let set38Release: (() => void) | null = null;
export const AdmSet38: Story = {
	name: "ADM-SET-38 언어 변경을 포함한 상단 저장이 진행 중이거나 서버에서 거절되면 중복 요청을 막고 초안과 오류 안내를 유지한다",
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
	play: async ({ canvas }) => {
		await submitCode(canvas, "ja");
		await until(() => screen.queryByRole("dialog") === null, "언어 추가 창 닫힘");
		const save = headerActions(canvas).getByRole("button", { name: "저장" });
		const revert = headerActions(canvas).getByRole("button", { name: "되돌리기" });
		save.click();
		save.click();
		// ADM-SET-38.2
		await waitFor(() => expect([save.matches(":disabled"), revert.matches(":disabled")]).toEqual([true, true]));
		set38Release?.();
		// ADM-SET-38.3
		expect(await canvas.findByText("이 일을 할 권한이 없어요.")).toBeVisible();
		// ADM-SET-38.1
		expect(set38Calls).toBe(1);
		// ADM-SET-38.4
		expect(localeRows()).toEqual(["ko", "en", "ja"]);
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
		await userEvent.click(await canvas.findByRole("button", { name: "한국어 더 보기" }));
		const removeItem = await screen.findByRole("menuitem", { name: "한국어 삭제" });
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

export const RegressionLanguageArrows: Story = {
	name: "회귀: 언어 추가 창에서 화살표로 검색칸과 언어들과 직접 코드 입력 사이를 옮기고 Tab은 언어 목록을 한 번에 지난다",
	render: () => <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} />,
	play: async ({ canvas }) => {
		const popover = await openLanguageAdd(canvas);
		const search = popover.getByRole("searchbox");
		await waitFor(() => expect(search).toHaveFocus());
		const items = popover.getAllByRole("button").filter((item) => item.dataset.slot === "popover-item");
		const typeCode = popover.getByRole("button", { name: "직접 코드 입력" });
		const path: [string, HTMLElement | undefined][] = [
			["{ArrowDown}", items[0]],
			["{ArrowDown}", items[1]],
			["{ArrowUp}", items[0]],
			["{Tab}", typeCode],
			["{ArrowDown}", search],
			["{ArrowUp}", typeCode],
		];
		for (const [key, target] of path) {
			await userEvent.keyboard(key);
			expect(document.activeElement).toBe(target);
		}
		await userEvent.type(search, "없는언어");
		await popover.findByRole("status");
		await userEvent.keyboard("{ArrowDown}");
		expect(typeCode).toHaveFocus();
	},
};

export const RegressionLanguageCodeForm: Story = {
	name: "회귀: 직접 코드 입력은 칸 이름을 한 번만 말하고, 언어 검색으로 돌아가는 화살표 단추가 입력칸 왼쪽 끝에 맞춰 선다",
	render: () => <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} />,
	play: async ({ canvas }) => {
		const popover = await openLanguageAdd(canvas);
		await press(popover, "직접 코드 입력");
		const input = await popover.findByRole("textbox", { name: "새 언어 코드" });
		const panel = document.querySelector('[data-slot="popover-content"]') as HTMLElement;
		await Promise.all(panel.getAnimations().map((animation) => animation.finished));
		expect([popover.queryByRole("heading"), popover.queryByText("직접 코드 입력")]).toEqual([null, null]);
		const back = popover.getByRole("button", { name: "언어 검색" });
		expect(back.querySelector("svg")).not.toBeNull();
		const box = input.getBoundingClientRect();
		expect(Math.abs(back.getBoundingClientRect().left - box.left)).toBeLessThanOrEqual(1);
		const submit = popover.getByRole("button", { name: "언어 추가" }).getBoundingClientRect();
		expect(Math.abs(submit.right - box.right)).toBeLessThanOrEqual(1);
		await userEvent.click(back);
		expect(await popover.findByRole("searchbox")).toBeVisible();
	},
};

export const RegressionLanguageNames: Story = {
	name: "회귀: 언어는 이름 뒤에 상자 없는 코드로 보이고, 메뉴는 이름으로 부르며 이름을 모르는 코드만 코드로 부른다",
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient({ dev: true });
			base.updateSnapshot((prev) => ({ ...prev, schema: { ...prev.schema, locales: ["ko", "en", "ko_KR"] } }));
			return base;
		});
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("button", { name: "영어 더 보기" });
		const rows = [...document.querySelectorAll<HTMLElement>('[data-slot="settings-locale-row"]')];
		expect(rows.map((row) => row.textContent)).toEqual(["한국어 ko원문", "영어 en", "ko_KR"]);
		// 상자가 있는 것은 `원문`뿐이다.
		expect(rows.map((row) => row.querySelectorAll('[data-slot="badge"]').length)).toEqual([1, 0, 0]);
		const code = within(rows[1] as HTMLElement).getByText("en");
		const { backgroundColor, paddingLeft, fontFamily } = getComputedStyle(code);
		expect([backgroundColor, paddingLeft, /mono/i.test(fontFamily)]).toEqual(["rgba(0, 0, 0, 0)", "0px", true]);
		await userEvent.click(canvas.getByRole("button", { name: "ko_KR 더 보기" }));
		expect(await screen.findByRole("menuitem", { name: "ko_KR 삭제" })).toBeEnabled();
	},
};

export const RegressionLanguageRows: Story = {
	name: "회귀: 언어 추가는 언어 목록 바로 아래에 서고 창도 목록을 덮지 않고 그 아래로 열린다",
	render: () => <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} />,
	play: async ({ canvas, canvasElement }) => {
		const add = await canvas.findByRole("button", { name: "언어 추가" });
		const rows = [...canvasElement.querySelectorAll('[data-slot="settings-locale-row"]')];
		const last = rows.at(-1)?.getBoundingClientRect() as DOMRect;
		const { top, bottom, left } = add.getBoundingClientRect();
		expect([left, top > last.bottom, top - last.bottom < 12]).toEqual([last.left, true, true]);
		await openLanguageAdd(canvas);
		const popover = document.querySelector('[data-slot="popover-content"]') as HTMLElement;
		await Promise.all(popover.getAnimations().map((animation) => animation.finished));
		expect(popover.getBoundingClientRect().top).toBeGreaterThanOrEqual(bottom);
	},
};

export const RegressionLanguageEnter: Story = {
	name: "회귀: 언어 검색칸에서 Enter를 누르면 첫 결과를 더하고 언어 추가로 초점이 돌아오며, 빈 검색어나 조합 중에는 더하지 않는다",
	render: () => {
		const [client] = useState(() => createTwoLocaleClient());
		return <SettingsStoryHost initialTab={{ kind: "builtin", tab: "languages" }} client={client} />;
	},
	play: async ({ canvas }) => {
		const search = (await openLanguageAdd(canvas)).getByRole("searchbox");
		await waitFor(() => expect(search).toHaveFocus());
		await userEvent.keyboard("{Enter}");
		await userEvent.type(search, "일본");
		await fireEvent.keyDown(search, { key: "Enter", isComposing: true });
		expect([localeRows(), search.checkVisibility()]).toEqual([["ko", "en"], true]);
		await userEvent.keyboard("{Enter}");
		await until(() => screen.queryByRole("dialog") === null, "언어 추가 창 닫힘");
		expect(localeRows()).toEqual(["ko", "en", "ja"]);
		await waitFor(() => expect(canvas.getByRole("button", { name: "언어 추가" })).toHaveFocus());
	},
};

const middleOf = (element: HTMLElement) => {
	const { top, bottom } = element.getBoundingClientRect();
	return (top + bottom) / 2;
};

let releaseConfig: (() => void) | null = null;
export const RegressionHeaderWhileLoading: Story = {
	name: "회귀: 설정을 읽는 동안에도 머리의 되돌리기와 저장이 눌리지 않게 서 있다",
	render: () => {
		const [client] = useState(() => {
			const gate = createPendingGate();
			releaseConfig = gate.release;
			const base = createMemoryClient();
			const get = base.config.get;
			base.config.get = async () => {
				await gate.wait();
				return get();
			};
			return base;
		});
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("heading", { name: "사이트 이름" });
		const { top } = title.getBoundingClientRect();
		expect([isHeaderLocked(canvas), canvas.queryByRole("textbox")]).toEqual([true, null]);
		releaseConfig?.();
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		expect(isHeaderLocked(canvas)).toBe(true);
		// 다 읽어도 제목은 제자리이고, 이름은 제목으로 한 번만 보인다.
		expect([title.getBoundingClientRect().top - top, canvas.getAllByText("사이트 이름")]).toEqual([
			0,
			[within(title).getByText("사이트 이름")],
		]);
		expect(Math.abs(middleOf(title) - middleOf(input))).toBeLessThanOrEqual(1);
	},
};

export const RegressionSiteNameReadOnly: Story = {
	name: "회귀: 운영 서버의 사이트 이름은 제목으로 한 번만 보이고 값은 입력칸 없이 제목과 나란히 선다",
	render: () => {
		const [client] = useState(() => createMemoryClient({ dev: false }));
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		const value = await canvas.findByText("Monti 블로그");
		const title = canvas.getByText("사이트 이름");
		expect(value.offsetHeight).toBe(32);
		expect(Math.abs(middleOf(title) - middleOf(value))).toBeLessThanOrEqual(1);
	},
};

export const RegressionSiteNameLabel: Story = {
	name: "회귀: 개발 서버에서 사이트 이름 제목을 누르면 입력칸에 초점이 간다",
	render: () => <SettingsStoryHost />,
	play: async ({ canvas }) => {
		const input = await canvas.findByRole("textbox", { name: "사이트 이름" });
		await userEvent.click(canvas.getByText("사이트 이름"));
		expect(input).toHaveFocus();
	},
};

export const RegressionDevOmitted: Story = {
	name: "회귀: 설정에 개발 서버 여부가 없으면 모든 탭을 읽기 전용으로 보여 주고 자물쇠를 세운다",
	render: () => {
		const [client] = useState(() => {
			const base = createMemoryClient({ dev: false });
			const get = base.config.get;
			base.config.get = async () => ({ ...(await get()), dev: undefined });
			return base;
		});
		return <SettingsStoryHost initialCollections={{ new: "collection" }} client={client} />;
	},
	play: async ({ canvas }) => {
		for (const [tab, title] of LOCKED_TITLES.ko) {
			await openTab(canvas, tab);
			await canvas.findByRole("img", READ_ONLY);
			expect([title, hasReadOnlyLock(canvas, title), isHeaderLocked(canvas)]).toEqual([title, true, true]);
			expect(canvas.queryByRole("textbox")).toBeNull();
		}
	},
};

const LOCKED_TITLES = {
	ko: [
		["사이트", "사이트 이름", "사이트 이름"],
		["언어", "콘텐츠 언어", "콘텐츠 언어"],
		["컬렉션", "글 posts", "posts"],
	],
	en: [
		["Site", "Site name", "Site name"],
		["Languages", "Content languages", "Content languages"],
		["Collections", "글 posts", "posts"],
	],
} as const;

/** 탭을 돌며 구역 이름마다 [이름, 자물쇠가 바로 옆 가운데에 서는지, 이름의 줄 수]를 잰다. */
async function measureLocks(canvas: Canvas, language: keyof typeof LOCKED_TITLES, readOnly: string) {
	const measured = [];
	for (const [tab, title, label] of LOCKED_TITLES[language]) {
		await openTab(canvas, tab);
		const heading = within(await canvas.findByRole("heading", { name: `${title} ${readOnly}` }));
		const [lock, name] = [heading.getByRole("img", { name: readOnly }), heading.getByText(label)];
		const lines = name.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(name).lineHeight);
		measured.push([label, isLockBeside(lock, name), Math.round(lines)]);
	}
	return measured;
}

export const RegressionLockAlignment: Story = {
	name: "회귀: 읽기 전용 자물쇠가 사이트와 콘텐츠 언어와 컬렉션 이름 바로 옆에 세로 가운데를 맞춰 한 줄로 선다",
	render: () => {
		const [client] = useState(() => createMemoryClient({ dev: false }));
		return <SettingsStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		expect(await measureLocks(canvas, "ko", "읽기 전용")).toEqual([
			["사이트 이름", true, 1],
			["콘텐츠 언어", true, 1],
			["posts", true, 1],
		]);
	},
};

export const RegressionLockAlignmentEnglish: Story = {
	name: "회귀: 영어 화면에서도 읽기 전용 자물쇠가 구역 이름과 한 줄에 선다",
	beforeEach: () => {
		localStorage.setItem("monti.admin.language", JSON.stringify("en"));
	},
	render: RegressionLockAlignment.render,
	play: async ({ canvas }) => {
		expect(await measureLocks(canvas, "en", "Read only")).toEqual([
			["Site name", true, 1],
			["Content languages", true, 1],
			["posts", true, 1],
		]);
	},
};
