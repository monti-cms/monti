import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, fireEvent, screen, userEvent, waitFor, within } from "storybook/test";
import type { CoreTrashItem as TrashItem } from "../../../data/types.ts";
import { shiftClick } from "../../../fixtures/selecting.ts";
import { createMutationRefreshWitness } from "../../../fixtures/story-helpers.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import {
	createMemoryClient,
	type MemoryClient,
	type MemoryClientOptions,
	memoryTransport,
} from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { ko } from "../../../shared/i18n/ko.ts";
import { TrashPage } from "./trash-page.tsx";

configure({ asyncUtilTimeout: 5000 });

const BASE_TIME = Date.UTC(2026, 11, 20, 9, 0);

function makeTrashItem(
	id: string,
	kind: TrashItem["kind"],
	name: string | null,
	hoursAgo: number,
	extra?: { scope?: string; mime_type?: string; url?: string | null },
): TrashItem {
	const trashed_at = new Date(BASE_TIME - hoursAgo * 3_600_000);
	if (kind === "entry") return { id, kind, scope: extra?.scope ?? "posts", name, trashed_at };
	if (kind === "folder") return { id, kind, scope: extra?.scope ?? "posts", name: name ?? "", trashed_at };
	return {
		id,
		kind,
		scope: "media",
		name: name ?? "",
		mime_type: extra?.mime_type ?? "image/png",
		url: extra && "url" in extra ? (extra.url ?? null) : "/fixture-media/picture-1.svg",
		trashed_at,
	};
}

function createTrashClient(items: readonly TrashItem[], options: MemoryClientOptions = {}): MemoryClient {
	const client = createMemoryClient({ scenario: "empty", ...options });
	client.updateSnapshot((prev) => ({
		...prev,
		trash: [...items],
	}));
	return client;
}

function createDeleteSpyClient(items: readonly TrashItem[]) {
	const calls: unknown[] = [];
	const client = createTrashClient(items);
	const origDelete = client.trash.delete;
	client.trash.delete = async (input) => {
		calls.push(input);
		return origDelete(input);
	};
	return { client, calls };
}

function threeKinds(): TrashItem[] {
	return [
		makeTrashItem("t-folder", "folder", "임시 폴더", 1),
		makeTrashItem("t-entry", "entry", "old-notice", 2),
		makeTrashItem("t-media", "media", "banner-wide.png", 3),
	];
}

function twoBasicItems(): TrashItem[] {
	return [makeTrashItem("t-entry", "entry", "old-notice", 1), makeTrashItem("t-media", "media", "banner-wide.png", 2)];
}

async function selectKindFilter(canvas: ReturnType<typeof within>, optionLabel: string) {
	await userEvent.click(canvas.getByRole("button", { name: "종류" }));
	await userEvent.click(await screen.findByRole("button", { name: optionLabel }));
}

function TrashStoryHost({
	client,
	onQueryClient,
}: {
	client: MemoryClient;
	onQueryClient?: (queryClient: QueryClient) => void;
}) {
	const [queryClient] = useState(
		() =>
			new QueryClient({
				defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
			}),
	);
	onQueryClient?.(queryClient);
	return (
		<I18nProvider language="ko">
			<QueryClientProvider client={queryClient}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<div className="flex h-screen flex-col">
						<TrashPage />
					</div>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

const meta = {
	title: "Tests/Pages/Trash",
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		localStorage.clear();
	},
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

function rowTexts(canvasElement: HTMLElement): string[] {
	return Array.from(canvasElement.querySelectorAll("tbody tr:not([data-slot='table-spacer'])")).map(
		(row) => row.querySelectorAll("td")[1]?.textContent?.trim() ?? "",
	);
}

/** 준비 단계에서 표 줄 수나 순서를 기다린다(`expect` 없이). */
async function waitUntil(check: () => boolean, message: string): Promise<void> {
	await waitFor(() => {
		if (!check()) throw new Error(message);
	});
}

export const DefaultTrashList: Story = {
	name: "ADM-TRH-1 기본 휴지통 화면에서 지운 글·폴더·미디어를 최근에 지운 순서대로 보여 준다",
	render: () => {
		const client = createTrashClient([
			makeTrashItem("t-entry-named", "entry", "old-notice", 1, { scope: "posts" }),
			makeTrashItem("t-tag", "entry", "출시 소식", 2, { scope: "tags" }),
			makeTrashItem("t-folder-posts", "folder", "임시 폴더", 4, { scope: "posts" }),
			makeTrashItem("t-folder-media", "folder", "배너 모음", 6, { scope: "media" }),
			makeTrashItem("t-entry-null", "entry", null, 8, { scope: "posts" }),
			makeTrashItem("t-media", "media", "banner-wide.png", 12, {
				mime_type: "image/png",
				url: "/fixture-media/picture-1.svg",
			}),
		]);
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 6, "6개 항목이 아직 안 뜸");
		// ADM-TRH-1.1
		expect([
			canvas.getByRole("heading", { name: /^휴지통/ }).textContent,
			canvas.getByRole("searchbox", { name: "이름으로 찾기" }).isConnected,
			canvas.getByRole("button", { name: "휴지통 비우기" }).hasAttribute("disabled"),
		]).toEqual(["휴지통6개", true, false]);
		// ADM-TRH-1.2
		expect(
			Array.from(canvasElement.querySelectorAll("tbody tr:not([data-slot='table-spacer'])")).map((row) => {
				const cells = row.querySelectorAll("td");
				return [
					cells[1]?.textContent?.trim(),
					cells[2]?.textContent?.trim(),
					cells[3]?.textContent?.trim(),
					cells[1]?.querySelector("img")?.getAttribute("src") ?? null,
				];
			}),
		).toEqual([
			["old-notice", "글", ko.format.date(new Date(BASE_TIME - 1 * 3_600_000)), null],
			["출시 소식", "태그", ko.format.date(new Date(BASE_TIME - 2 * 3_600_000)), null],
			["임시 폴더", "글 폴더", ko.format.date(new Date(BASE_TIME - 4 * 3_600_000)), null],
			["배너 모음", "미디어 폴더", ko.format.date(new Date(BASE_TIME - 6 * 3_600_000)), null],
			["이름 없음", "글", ko.format.date(new Date(BASE_TIME - 8 * 3_600_000)), null],
			[
				"banner-wide.png",
				"미디어",
				ko.format.date(new Date(BASE_TIME - 12 * 3_600_000)),
				"/fixture-media/picture-1.svg",
			],
		]);
		// ADM-TRH-1.3
		expect(canvas.getByText("이름 없음")).toBeVisible();
	},
};

export const KindFilterAndChip: Story = {
	name: "ADM-TRH-2 종류 필터로 특정 종류의 항목만 걸러 보고 활성 필터 칩으로 해제한다",
	render: () => <TrashStoryHost client={createTrashClient(threeKinds())} />,
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		await selectKindFilter(canvas, "미디어");
		// ADM-TRH-2.1
		await waitFor(() =>
			expect([
				rowTexts(canvasElement),
				canvas.getByRole("heading", { name: /^휴지통/ }).textContent,
				canvasElement.querySelector('[data-slot="data-table-active-filters"]')?.textContent?.includes("종류·미디어"),
			]).toEqual([["banner-wide.png"], "휴지통1개", true]),
		);
		await userEvent.click(canvas.getByRole("button", { name: "종류 필터 지우기" }));
		// ADM-TRH-2.2
		await waitFor(() =>
			expect([rowTexts(canvasElement).length, canvas.getByRole("heading", { name: /^휴지통/ }).textContent]).toEqual([
				3,
				"휴지통3개",
			]),
		);
	},
};

export const SearchByName: Story = {
	name: "ADM-TRH-3 이름으로 휴지통 항목을 검색한다",
	render: () => {
		const client = createTrashClient([
			makeTrashItem("t-entry", "entry", "old-notice", 1),
			makeTrashItem("t-null", "entry", null, 2),
			makeTrashItem("t-media", "media", "banner-wide.png", 3),
		]);
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		const search = canvas.getByRole("searchbox", { name: "이름으로 찾기" });
		await userEvent.type(search, "banner{Enter}");
		// ADM-TRH-3.1
		await waitFor(() =>
			expect([rowTexts(canvasElement), canvas.getByRole("heading", { name: /^휴지통/ }).textContent]).toEqual([
				["banner-wide.png"],
				"휴지통1개",
			]),
		);
		await userEvent.clear(search);
		// ADM-TRH-3.2
		await waitFor(() => expect(rowTexts(canvasElement)).toHaveLength(3));
	},
};

export const SortColumns: Story = {
	name: "ADM-TRH-4 이름과 지운 날 열 헤더를 눌러 정렬 기준과 방향을 바꾼다",
	render: () => {
		const client = createTrashClient([
			makeTrashItem("t-b", "entry", "beta-post", 1),
			makeTrashItem("t-null", "entry", null, 3),
			makeTrashItem("t-a", "entry", "alpha-post", 5),
		]);
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("button", { name: "이름" }));
		// ADM-TRH-4.1
		await waitFor(() =>
			expect([
				canvas.getByRole("columnheader", { name: "이름" }).getAttribute("aria-sort"),
				rowTexts(canvasElement),
			]).toEqual(["ascending", ["alpha-post", "beta-post", "이름 없음"]]),
		);
		await userEvent.click(canvas.getByRole("button", { name: "지운 날" }));
		await waitUntil(
			() => canvas.getByRole("columnheader", { name: "지운 날" }).getAttribute("aria-sort") === "descending",
			"지운 날 내림차순 대기",
		);
		const descOrder = rowTexts(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "지운 날" }));
		// ADM-TRH-4.2
		await waitFor(() =>
			expect([
				descOrder,
				canvas.getByRole("columnheader", { name: "지운 날" }).getAttribute("aria-sort"),
				rowTexts(canvasElement),
			]).toEqual([["beta-post", "이름 없음", "alpha-post"], "ascending", ["alpha-post", "이름 없음", "beta-post"]]),
		);
	},
};

let restoreSingleCalls: unknown[] = [];
export const RestoreSingleItem: Story = {
	name: "ADM-TRH-5 항목 메뉴에서 단건 항목을 확인 없이 바로 복원한다",
	render: () => {
		restoreSingleCalls = [];
		const client = createTrashClient([
			makeTrashItem("t-entry", "entry", "old-notice", 1, { scope: "posts" }),
			makeTrashItem("t-media-folder", "folder", "배너 모음", 2, { scope: "media" }),
		]);
		const origRestore = client.trash.restore;
		client.trash.restore = async (input) => {
			restoreSingleCalls.push(input);
			return origRestore(input);
		};
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("button", { name: "old-notice 더보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "복원" }));
		await waitUntil(() => rowTexts(canvasElement).length === 1, "글 복원 대기");
		const entryToastShown = canvas.getByText("글을 초안으로 복원했어요").isConnected;
		await userEvent.click(canvas.getByRole("button", { name: "배너 모음 더보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "복원" }));
		await waitUntil(() => canvas.queryByText("휴지통이 비었어요") !== null, "미디어 폴더 복원 대기");
		// ADM-TRH-5.1
		expect(restoreSingleCalls).toEqual([{ id: "t-entry" }, { id: "t-media-folder" }]);
		// ADM-TRH-5.2
		expect([
			entryToastShown,
			canvas.getByText("1개를 복원했어요").isConnected,
			canvas.queryByText(/초안으로 돌아가요/),
		]).toEqual([true, true, null]);
	},
};

let deleteSingleCalls: unknown[] = [];
export const DeleteSingleItem: Story = {
	name: "ADM-TRH-6 항목 메뉴에서 단건 항목을 확인 후 영구 삭제한다",
	render: () => {
		deleteSingleCalls = [];
		const client = createTrashClient([
			makeTrashItem("t-folder", "folder", "임시 폴더", 1),
			makeTrashItem("t-entry", "entry", "old-notice", 2),
		]);
		const origDelete = client.trash.delete;
		client.trash.delete = async (input) => {
			deleteSingleCalls.push(input);
			return origDelete(input);
		};
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		const folderRow = canvas.getByText("임시 폴더").closest("tr") as HTMLElement;
		fireEvent.contextMenu(folderRow);
		await userEvent.click(await screen.findByRole("menuitem", { name: "영구 삭제" }));
		const cancelDialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(cancelDialog).getByRole("button", { name: "취소" }));
		await waitUntil(() => screen.queryByRole("alertdialog") === null, "확인창이 아직 안 닫힘");
		// 닫히는 중인 우클릭 메뉴의 항목을 다음 메뉴의 것으로 잡지 않게 기다린다.
		await waitUntil(() => screen.queryByRole("menu") === null, "우클릭 메뉴가 아직 안 닫힘");
		// ADM-TRH-6.1
		expect([deleteSingleCalls.length, rowTexts(canvasElement)]).toEqual([0, ["임시 폴더", "old-notice"]]);

		await userEvent.click(canvas.getByRole("button", { name: "임시 폴더 더보기" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "영구 삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		// ADM-TRH-6.2
		await waitFor(() =>
			expect([
				within(dialog).getByText('"임시 폴더" 항목을 영구 삭제할까요?').isConnected,
				within(dialog).getByText(/폴더와 함께 버린 항목도 영구 삭제/).isConnected,
			]).toEqual([true, true]),
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "영구 삭제" }));
		// ADM-TRH-6.3
		await waitFor(() =>
			expect([
				deleteSingleCalls,
				rowTexts(canvasElement),
				canvas.getByText("1개를 영구 삭제했어요").isConnected,
			]).toEqual([[{ id: "t-folder" }], ["old-notice"], true]),
		);
	},
};

let bulkRestoreOrder: string[] = [];
export const BulkRestoreShiftSelect: Story = {
	name: "ADM-TRH-7 여러 항목을 Shift 구간 선택으로 골라 지운 시각 최신순으로 일괄 복원한다",
	render: () => {
		bulkRestoreOrder = [];
		const client = createTrashClient([
			makeTrashItem("t-media-newest", "media", "latest.png", 1),
			makeTrashItem("t-folder-later", "folder", "안내", 3),
			makeTrashItem("t-entry-earlier", "entry", "early-post", 6),
		]);
		const origRestore = client.trash.restore;
		client.trash.restore = async (input) => {
			bulkRestoreOrder.push(input.id);
			return origRestore(input);
		};
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement, userEvent: user }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		await user.click(canvas.getByRole("button", { name: "지운 날" }));
		await waitUntil(() => rowTexts(canvasElement)[0] === "early-post", "오래된 순 정렬 대기");
		await user.click(canvas.getByRole("checkbox", { name: "early-post 고르기" }));
		await shiftClick(user, canvas.getByRole("checkbox", { name: "안내 고르기" }));
		const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
		// ADM-TRH-7.1
		expect(within(bar).getByText("2개 선택")).toBeVisible();
		await user.click(within(bar).getByRole("button", { name: "복원" }));
		// ADM-TRH-7.2
		await waitFor(() =>
			expect([
				bulkRestoreOrder,
				rowTexts(canvasElement),
				canvas.getByText("2개를 복원했어요 (글은 초안으로 돌아가요)").isConnected,
			]).toEqual([["t-folder-later", "t-entry-earlier"], ["latest.png"], true]),
		);
	},
};

let bulkDeleteCalls: unknown[] = [];
export const BulkDeleteConfirm: Story = {
	name: "ADM-TRH-8 여러 항목을 골라 하단 일괄 작업 바로 확인 후 영구 삭제한다",
	render: () => {
		const { client, calls } = createDeleteSpyClient(threeKinds());
		bulkDeleteCalls = calls;
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("checkbox", { name: "임시 폴더 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "old-notice 고르기" }));
		const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await userEvent.click(within(bar).getByRole("button", { name: "영구 삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		// ADM-TRH-8.1
		expect([
			within(dialog).getByText("2개를 영구 삭제할까요?").isConnected,
			within(dialog).getByText(/폴더와 함께 버린 항목도 영구 삭제/).isConnected,
		]).toEqual([true, true]);
		await userEvent.click(within(dialog).getByRole("button", { name: "영구 삭제" }));
		// ADM-TRH-8.2
		await waitFor(() =>
			expect([
				bulkDeleteCalls,
				rowTexts(canvasElement),
				canvas.queryByRole("toolbar", { name: "일괄 작업" }),
				canvas.getByText("2개를 영구 삭제했어요").isConnected,
			]).toEqual([[{ ids: ["t-folder", "t-entry"] }], ["banner-wide.png"], null, true]),
		);
	},
};

let emptyAllCalls: unknown[] = [];
export const EmptyAllTrash: Story = {
	name: "ADM-TRH-9 휴지통 비우기로 전체 항목을 확인 후 한꺼번에 영구 삭제한다",
	render: () => {
		const { client, calls } = createDeleteSpyClient(threeKinds());
		emptyAllCalls = calls;
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		await selectKindFilter(canvas, "미디어");
		await waitUntil(() => rowTexts(canvasElement).length === 1, "미디어 필터 대기");

		await userEvent.click(canvas.getByRole("button", { name: "휴지통 비우기" }));
		const dialog = await screen.findByRole("alertdialog");
		// ADM-TRH-9.1
		await waitFor(() =>
			expect(within(dialog).getByText(/3개\(폴더와 함께 버린 항목 포함\)를 모두 영구 삭제/)).toBeVisible(),
		);
		await userEvent.click(within(dialog).getByRole("button", { name: "휴지통 비우기" }));
		// ADM-TRH-9.2
		await waitFor(() =>
			expect([
				emptyAllCalls,
				canvas.getByText("휴지통이 비었어요").isConnected,
				canvas.getByText("휴지통을 비웠어요").isConnected,
			]).toEqual([[{ all: true }], true, true]),
		);
	},
};

export const EmptyTrashState: Story = {
	name: "ADM-TRH-10 휴지통이 비어 있으면 빈 화면 안내를 보여 주고 비우기 버튼을 비활성화한다",
	render: () => <TrashStoryHost client={createTrashClient([])} />,
	play: async ({ canvas }) => {
		// ADM-TRH-10.1
		await waitFor(() => expect(canvas.getByText("휴지통이 비었어요")).toBeVisible());
		// ADM-TRH-10.2
		expect(canvas.getByRole("button", { name: "휴지통 비우기" })).toBeDisabled();
	},
};

export const SearchNoMatch: Story = {
	name: "ADM-TRH-11 검색 결과가 없으면 결과 없음 안내를 보여 주고 필터 지우기로 복구한다",
	render: () => <TrashStoryHost client={createTrashClient(twoBasicItems())} />,
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		const search = canvas.getByRole("searchbox", { name: "이름으로 찾기" });
		await userEvent.type(search, "없는항목{Enter}");
		// ADM-TRH-11.1
		await waitFor(() =>
			expect([
				canvas.getByRole("columnheader", { name: "이름" }).isConnected,
				canvas.getByText("맞는 항목이 없어요").isConnected,
				canvas.getByRole("button", { name: "필터 지우기" }).isConnected,
			]).toEqual([true, true, true]),
		);
		await userEvent.click(canvas.getByRole("button", { name: "필터 지우기" }));
		// ADM-TRH-11.2
		await waitFor(() => expect([(search as HTMLInputElement).value, rowTexts(canvasElement).length]).toEqual(["", 2]));
	},
};

export const LoadingState: Story = {
	name: "ADM-TRH-12 목록을 불러오는 동안 로딩 표시를 보여 주고 비우기 버튼을 비활성화한다",
	render: () => {
		const client = createTrashClient([makeTrashItem("t-entry", "entry", "old-notice", 1)], {
			delayMs: { "trash.list": 500 },
		});
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-TRH-12.1
		expect([canvas.getByText("불러오는 중…").isConnected, canvas.queryByText("휴지통이 비었어요")]).toEqual([
			true,
			null,
		]);
		// ADM-TRH-12.2
		expect(canvas.getByRole("button", { name: "휴지통 비우기" })).toBeDisabled();
	},
};

export const LoadErrorAndRetry: Story = {
	name: "ADM-TRH-13 목록 조회가 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다",
	render: () => {
		let attempts = 0;
		const client = createTrashClient([makeTrashItem("t-entry", "entry", "old-notice", 1)], {
			failOn: {
				"trash.list": () => {
					attempts += 1;
					return attempts === 1 ? "INTERNAL_ERROR" : undefined;
				},
			},
		});
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		// ADM-TRH-13.1
		await waitFor(() =>
			expect([
				canvas.getByText("휴지통을 불러오지 못했어요").isConnected,
				canvas.getByRole("button", { name: "다시 시도" }).isConnected,
			]).toEqual([true, true]),
		);
		// ADM-TRH-13.2
		expect(canvas.getByRole("button", { name: "휴지통 비우기" })).toBeDisabled();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		// ADM-TRH-13.3
		await waitFor(() => expect(rowTexts(canvasElement)).toEqual(["old-notice"]));
	},
};

export const PartialRestoreFailure: Story = {
	name: "ADM-TRH-14 일괄 복원 중 일부 항목이 실패해도 성공한 항목은 복원하고 실패 항목은 선택 상태로 남긴다",
	render: () => {
		const client = createTrashClient(
			[makeTrashItem("t-ok", "entry", "ok-post", 1), makeTrashItem("t-fail", "media", "stuck.png", 2)],
			{
				failOn: {
					"trash.restore": (input) =>
						(input as { id?: string } | undefined)?.id === "t-fail" ? "INTERNAL_ERROR" : undefined,
				},
			},
		);
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("checkbox", { name: "ok-post 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "stuck.png 고르기" }));
		const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await userEvent.click(within(bar).getByRole("button", { name: "복원" }));
		// ADM-TRH-14.1
		await waitFor(() =>
			expect([
				rowTexts(canvasElement),
				canvas.getByRole("checkbox", { name: "stuck.png 고르기" }).getAttribute("aria-checked"),
			]).toEqual([["stuck.png"], "true"]),
		);
		// ADM-TRH-14.2
		expect(canvas.getByText("1건 완료, 1건 실패")).toBeVisible();
	},
};

let staleDeleteListCount = 0;
export const BulkDeleteStaleFailure: Story = {
	name: "ADM-TRH-15 일괄 영구 삭제 중 대상이 이미 사라져 실패하면 오류를 알리고 목록을 새로 고친다",
	render: () => {
		staleDeleteListCount = 0;
		const client = createTrashClient([
			makeTrashItem("t-1", "entry", "old-notice", 1),
			makeTrashItem("t-2", "media", "banner-wide.png", 2),
		]);
		const origList = client.trash.list;
		client.trash.list = async (input) => {
			staleDeleteListCount += 1;
			return origList(input);
		};
		client.trash.delete = async () => {
			throw new AdminClientError("NOT_FOUND", "이 id의 휴지통 항목이 없다");
		};
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		const beforeListCalls = staleDeleteListCount;
		await userEvent.click(canvas.getByRole("checkbox", { name: "old-notice 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "banner-wide.png 고르기" }));
		const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await userEvent.click(within(bar).getByRole("button", { name: "영구 삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await userEvent.click(within(dialog).getByRole("button", { name: "영구 삭제" }));
		// ADM-TRH-15.1
		await waitFor(() => expect(canvas.getByText("이미 사라진 항목이 있어 삭제하지 않았어요.")).toBeVisible());
		// ADM-TRH-15.2
		await waitFor(() => expect(staleDeleteListCount).toBeGreaterThan(beforeListCalls));
	},
};

let doubleClickRestoreCount = 0;
export const WriteLockBlocksDoubleClick: Story = {
	name: "ADM-TRH-16 쓰기 요청 진행 중에는 중복 클릭을 차단한다",
	render: () => {
		doubleClickRestoreCount = 0;
		const client = createTrashClient(
			[makeTrashItem("t-1", "entry", "old-notice", 1), makeTrashItem("t-2", "media", "banner-wide.png", 2)],
			{ delayMs: { "trash.restore": 300 } },
		);
		const origRestore = client.trash.restore;
		client.trash.restore = async (input) => {
			doubleClickRestoreCount += 1;
			return origRestore(input);
		};
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("checkbox", { name: "old-notice 고르기" }));
		const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
		const restoreBtn = within(bar).getByRole("button", { name: "복원" });
		fireEvent.click(restoreBtn);
		const disabledInFlight = await waitFor(() => {
			if (!restoreBtn.hasAttribute("disabled")) throw new Error("요청 중 비활성화 대기");
			return true;
		});
		fireEvent.click(restoreBtn);
		// ADM-TRH-16.1
		await waitFor(() =>
			expect([disabledInFlight, rowTexts(canvasElement), doubleClickRestoreCount]).toEqual([
				true,
				["banner-wide.png"],
				1,
			]),
		);
	},
};

export const FilterChangeClearsSelection: Story = {
	name: "ADM-TRH-17 종류 필터를 바꾸면 이전 선택이 초기화된다",
	render: () => <TrashStoryHost client={createTrashClient(twoBasicItems())} />,
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("checkbox", { name: "old-notice 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await selectKindFilter(canvas, "미디어");
		await waitUntil(() => rowTexts(canvasElement).length === 1, "미디어 필터 대기");
		const closedOnFilter = canvas.queryByRole("toolbar", { name: "일괄 작업" }) === null;
		await selectKindFilter(canvas, "모두");
		await waitUntil(() => rowTexts(canvasElement).length === 2, "전체 복구 대기");
		// ADM-TRH-17.1
		expect([
			closedOnFilter,
			canvas.queryByRole("toolbar", { name: "일괄 작업" }),
			canvas.getByRole("checkbox", { name: "old-notice 고르기" }).getAttribute("aria-checked"),
		]).toEqual([true, null, "false"]);
	},
};

export const EscapeClearsSelection: Story = {
	name: "ADM-TRH-18 Escape를 누르면 다중 선택이 해제된다",
	render: () => {
		const client = createTrashClient([makeTrashItem("t-entry", "entry", "old-notice", 1)]);
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 1, "1개 항목이 아직 안 뜸");
		await userEvent.click(canvas.getByRole("checkbox", { name: "old-notice 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await userEvent.keyboard("{Escape}");
		// ADM-TRH-18.1
		await waitFor(() => expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).toBeNull());
	},
};

export const RegressionBulkContextMenu: Story = {
	name: "회귀: 휴지통 행 클릭·Shift+클릭으로 다중 선택 후 선택된 행을 우클릭하면 일괄 메뉴가 동작하고 미선택 행은 단건만 동작한다",
	render: () => <TrashStoryHost client={createTrashClient(threeKinds())} />,
	play: async ({ canvas, canvasElement, userEvent: user }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 3, "3개 항목이 아직 안 뜸");
		await user.click(canvas.getByText("임시 폴더"));
		await shiftClick(user, canvas.getByText("old-notice"));
		// 미선택 행 우클릭: 단건 메뉴
		fireEvent.contextMenu(canvas.getByText("banner-wide.png").closest("tr") as HTMLElement);
		await waitFor(() => expect(screen.getByRole("menuitem", { name: "영구 삭제" })).toBeVisible());
		// 메뉴는 초점을 받은 뒤부터 Escape를 듣는다.
		await waitFor(() => expect(screen.getByRole("menu")).toContainElement(document.activeElement as HTMLElement));
		await user.keyboard("{Escape}");
		await waitUntil(() => screen.queryByRole("menu") === null, "단건 메뉴 닫힘 대기");

		// 선택된 행 우클릭: 일괄 메뉴
		fireEvent.contextMenu(canvas.getByText("old-notice").closest("tr") as HTMLElement);
		await user.click(await screen.findByRole("menuitem", { name: "2개 영구 삭제" }));
		const dialog = await screen.findByRole("alertdialog");
		await user.click(within(dialog).getByRole("button", { name: "영구 삭제" }));
		await waitFor(() => expect(rowTexts(canvasElement)).toEqual(["banner-wide.png"]));
	},
};

export const RegressionMediaFallbackAndSelectionReset: Story = {
	name: "회귀: url이 없는 이미지와 비이미지 미디어는 아이콘으로 표시되고 검색·정렬 변경 시 선택이 초기화된다",
	render: () => {
		const client = createTrashClient([
			makeTrashItem("t-img-nourl", "media", "missing-storage.png", 1, { mime_type: "image/png", url: null }),
			makeTrashItem("t-pdf", "media", "report.pdf", 2, {
				mime_type: "application/pdf",
				url: "/fixture-media/file.svg",
			}),
		]);
		return <TrashStoryHost client={client} />;
	},
	play: async ({ canvas, canvasElement, userEvent: user }) => {
		await waitUntil(() => rowTexts(canvasElement).length === 2, "2개 항목이 아직 안 뜸");
		const rows = Array.from(canvasElement.querySelectorAll("tbody tr:not([data-slot='table-spacer'])"));
		expect(
			rows.map((row) => {
				const cells = row.querySelectorAll("td");
				return [cells[1]?.textContent?.trim(), cells[2]?.textContent?.trim(), cells[1]?.querySelector("img") !== null];
			}),
		).toEqual([
			["missing-storage.png", "미디어", false],
			["report.pdf", "미디어", false],
		]);

		// 정렬 변경 시 선택 초기화
		await user.click(canvas.getByRole("checkbox", { name: "missing-storage.png 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await user.click(canvas.getByRole("button", { name: "이름" }));
		await waitFor(() => expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).toBeNull());

		// 검색 변경 시 선택 초기화
		await user.click(canvas.getByRole("checkbox", { name: "report.pdf 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });
		const search = canvas.getByRole("searchbox", { name: "이름으로 찾기" });
		await user.type(search, "report{Enter}");
		await waitFor(() => expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).toBeNull());
	},
};

const sceneRows = (title: string) => ({ trash: [makeTrashItem("t-refetch", "entry", title, 1)] });
let refetchClient: MemoryClient;
let refetchQueries: QueryClient;
let refetchFails = false;
let refreshReadCalls = 0;
let refreshSchemaCalls = 0;

export const BackgroundRefetchFailure: Story = {
	name: "ADM-TRH-22 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다",
	render: () => {
		refetchFails = false;
		refreshReadCalls = 0;
		refreshSchemaCalls = 0;
		const options: MemoryClientOptions = {
			failOn: {
				"trash.list": () => {
					refreshReadCalls++;
					return refetchFails ? "INTERNAL_ERROR" : undefined;
				},
				"schema.get": () => {
					refreshSchemaCalls++;
					return undefined;
				},
			},
		};
		refetchClient = createTrashClient(sceneRows("old-notice").trash, options);
		return (
			<TrashStoryHost
				client={refetchClient}
				onQueryClient={(client) => {
					refetchQueries = client;
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await canvas.findByText("old-notice");
		refetchFails = true;
		await refetchQueries.invalidateQueries({ queryKey: ["trash", "list"] });
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		// ADM-TRH-22.1
		expect([
			refetchQueries.getQueryState(["trash", "list"])?.status,
			canvas.getByText("old-notice").isConnected,
			canvas.queryByText("휴지통을 불러오지 못했어요"),
			canvas.queryByText("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요.") !== null,
			canvas.queryByRole("button", { name: "다시 시도" }) !== null,
		]).toEqual(["error", true, null, true, true]);
		refetchFails = false;
		refetchClient.updateSnapshot((prev) => ({ ...prev, ...sceneRows("new-notice") }));
		const before = [refreshReadCalls, refreshSchemaCalls];
		await userEvent.click(await canvas.findByRole("button", { name: "다시 시도" }));
		await canvas.findByText("new-notice");
		// ADM-TRH-22.2
		expect([
			refreshReadCalls - before[0],
			refreshSchemaCalls - before[1],
			canvas.queryByText("old-notice"),
			canvas.queryByText("최신 목록을 불러오지 못했어요. 이전 목록을 표시하고 있어요."),
		]).toEqual([1, 0, null, null]);
	},
};

const trashMutationRefresh = createMutationRefreshWitness({
	createClient: (options) =>
		createTrashClient(
			[makeTrashItem("t-mutated", "entry", "복원할 글", 1), makeTrashItem("t-kept", "entry", "남은 글", 2)],
			options,
		),
	method: "restore",
	operation: "trash.list",
	otherReads: ["schema.get"],
	key: ["trash", "list"],
	id: "t-mutated",
	name: "복원할 글",
	keepName: "남은 글",
	feedback: (canvas) => canvas.queryByText("글을 초안으로 복원했어요") !== null,
});

export const MutationRefetchFailure: Story = {
	name: "ADM-TRH-23 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다",
	render: () => (
		<TrashStoryHost client={trashMutationRefresh.setup()} onQueryClient={trashMutationRefresh.onQueryClient} />
	),
	play: async ({ canvas }) => {
		const { failure, recovery } = await trashMutationRefresh.observe(canvas);
		// ADM-TRH-23.1
		expect(failure).toEqual({ writes: 1, changed: true, old: true, kept: true, feedback: true, stale: true });
		// ADM-TRH-23.2
		expect(recovery).toEqual({ writes: 1, changed: true, old: false, kept: true, stale: false, retryOnly: true });
	},
};
