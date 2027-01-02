import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, fireEvent, fn, spyOn, userEvent, waitFor, within } from "storybook/test";
import type {
	CoreEntry as Entry,
	CoreFolder as Folder,
	CoreMediaDetail as MediaDetail,
	MediaListInput,
} from "../../../data/types.ts";
import { type AdminPlugin, defineAdminPlugin } from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import {
	allLoaded,
	collectByScrolling,
	failBatchOnce,
	loadMoreArea,
	scrollToEnd,
	waitForFailedBatch,
} from "../../../fixtures/batches.ts";
import { fixtureVersions } from "../../../fixtures/builders.ts";
import { shortDoc } from "../../../fixtures/docs.ts";
import { keyboardFocus, OUTLINED } from "../../../fixtures/keyboard-focus.ts";
import { withTouchOnly } from "../../../fixtures/pointer-gesture.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { shiftClick, touchTileActions } from "../../../fixtures/selecting.ts";
import { observeDialogExit, stableDialogExit } from "../../../fixtures/story-actions.ts";
import {
	createBackgroundRefreshWitness,
	createMutationRefreshWitness,
	ignoreCaughtError,
} from "../../../fixtures/story-helpers.ts";
import {
	longRejectedFiles,
	uploadNoticeGeometry,
	uploadRejectionWitness,
} from "../../../fixtures/upload-rejections.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import {
	createMemoryClient,
	type MemoryClient,
	type MemoryClientOptions,
	memoryTransport,
} from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import type { UploadTransport } from "../../../shared/api/upload-transport.ts";
import { I18nProvider, type Language } from "../../../shared/i18n/i18n.tsx";
import { type AdminAddress, AdminAddressContext } from "../../../shared/lib/admin-address.ts";
import type { OpenEntryTarget } from "./media-detail-panel.tsx";
import { MediaPage, type MediaSearchState } from "./media-page.tsx";

// `findBy*`와 `waitFor`가 기다리는 최대 시간. 기본값 1초는 느린 CI에서 팝오버가 다 닫히기 전에 끝난다(편집 화면은 `story-harness.tsx`).
configure({ asyncUtilTimeout: 5000 });

const BASE_TIME = Date.UTC(2026, 11, 10, 9, 0);
const TINY_PNG_DATA_URL =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='90'%3E%3Crect width='160' height='90' fill='%23d8cbb5'/%3E%3C/svg%3E";

/** 실제 1×1 PNG 바이트: 브라우저 `Image` 디코딩으로 자연 해상도(`width: 1, height: 1`)가 검증된다. */
function makeRealPngFile(name: string): File {
	const raw = atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");
	const bytes = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
	return new File([bytes], name, { type: "image/png" });
}

function makeMediaFolder(id: string, name: string, parentId: string | null = null): Folder {
	return {
		id,
		scope: "media",
		name,
		parent_id: parentId,
		created_at: new Date(BASE_TIME),
	};
}

function makeMedia(
	id: string,
	filename: string,
	options: {
		folderId?: string | null;
		mime?: string;
		size?: number;
		width?: number | null;
		height?: number | null;
		hoursAgo?: number;
		uses?: MediaDetail["uses"];
	} = {},
): MediaDetail {
	const mime = options.mime ?? "image/png";
	const isImage = mime.startsWith("image/");
	const created = new Date(BASE_TIME - (options.hoursAgo ?? 1) * 3_600_000);
	return {
		id,
		folder_id: options.folderId ?? null,
		key: id,
		filename,
		mime_type: mime,
		size: options.size ?? 27_648,
		width: options.width !== undefined ? options.width : isImage ? 1600 : null,
		height: options.height !== undefined ? options.height : isImage ? 900 : null,
		created_at: created,
		updated_at: created,
		url: TINY_PNG_DATA_URL,
		uses: options.uses ?? [],
	};
}

function makePostEntry(id: string, title: string): Entry {
	return {
		id,
		collection: "posts",
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		slug: `post-${id}`,
		published_at: new Date(BASE_TIME),
		published_updated_at: new Date(BASE_TIME),
		created_at: new Date(BASE_TIME),
		updated_at: new Date(BASE_TIME),
		...fixtureVersions(true),
		locales: { ko: "published" },
		fields: { title },
		body: shortDoc(title),
	};
}

function createStoryClient(patch: (base: Fixtures) => Partial<Fixtures>, options?: MemoryClientOptions): MemoryClient {
	const client = createMemoryClient({ scenario: "empty", ...options });
	client.updateSnapshot((prev) => ({ ...prev, ...patch(prev) }));
	return client;
}

async function waitForMenuClosed() {
	await waitFor(() => {
		if (within(document.body).queryByRole("menu")) throw new Error("menu closing");
	});
}

/** 폴더 `name`의 더보기 메뉴에서 `폴더로 옮기기` 창을 연다. */
async function openMoveDialog(canvasElement: HTMLElement, name: string) {
	const canvas = within(canvasElement);
	await canvas.findByRole("link", { name });
	await userEvent.click(canvas.getByRole("button", { name: `${name} 더보기` }));
	await userEvent.click(await within(document.body).findByRole("menuitem", { name: "폴더로 옮기기" }));
	return within(document.body).findByRole("dialog");
}

/** 열린 상세 패널의 파일 이름을 `name`으로 바꿔 저장한다. */
async function renameOpenFile(canvasElement: HTMLElement, name: string) {
	const input = await within(canvasElement).findByRole("textbox", { name: "이름" });
	await userEvent.clear(input);
	await userEvent.type(input, `${name}{Enter}`);
}

async function openNewFolderDialog(canvasElement: HTMLElement) {
	const area = canvasElement.querySelector<HTMLElement>('[data-slot="media-grid-canvas"]');
	if (!area) throw new Error("grid canvas missing");
	fireEvent.contextMenu(area);
	await userEvent.click(await within(document.body).findByRole("menuitem", { name: "새 폴더" }));
	return within(document.body).findByLabelText("폴더 이름");
}

function spyMediaUpdate(client: MemoryClient, spy: ReturnType<typeof fn>) {
	const orig = client.media.update;
	client.media.update = async (input) => {
		spy(input);
		return orig(input);
	};
}

function spyFolderCreate(client: MemoryClient, spy: ReturnType<typeof fn>, delayMs = 0) {
	const orig = client.folders.create;
	client.folders.create = async (input) => {
		spy(input);
		if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
		return orig(input);
	};
}

function spyFolderUpdate(client: MemoryClient, spy: ReturnType<typeof fn>) {
	const orig = client.folders.update;
	client.folders.update = async (input) => {
		spy(input);
		return orig(input);
	};
}

interface MediaStoryHarnessProps {
	language?: Language;
	onQueryClient?: (queryClient: QueryClient) => void;
	client?: MemoryClient;
	initialFolder?: string;
	initialFile?: string;
	uploadTransport?: UploadTransport;
	onSearchChangeSpy?: (next: MediaSearchState) => void;
	onOpenEntry?: (target: OpenEntryTarget) => void;
}

function MediaStoryHarness({
	language = "ko",
	client,
	initialFolder,
	initialFile,
	uploadTransport,
	onSearchChangeSpy,
	onOpenEntry,
	onQueryClient,
}: MediaStoryHarnessProps) {
	const [search, setSearch] = useState<MediaSearchState>({ folder: initialFolder, file: initialFile });
	const [resolvedClient] = useState(() => client ?? createStoryClient(() => ({})));
	const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } }));
	onQueryClient?.(qc);

	return (
		<I18nProvider language={language}>
			<QueryClientProvider client={qc}>
				<AdminClientProvider client={client ?? resolvedClient} transport={uploadTransport ?? memoryTransport}>
					<div className="flex h-screen flex-col">
						<MediaPage
							folder={search.folder}
							file={search.file}
							onSearchChange={(next) => {
								setSearch(next);
								onSearchChangeSpy?.(next);
							}}
							onOpenEntry={onOpenEntry}
						/>
					</div>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

const meta = {
	title: "Tests/Media",
	component: MediaStoryHarness,
	parameters: { layout: "fullscreen" },
} satisfies Meta<typeof MediaStoryHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

function resetMediaPrefs() {
	localStorage.removeItem("monti.admin.mediaView");
}

export const DefaultGrid: Story = {
	name: "ADM-MED-1 기본 미디어 화면에서 직속 폴더와 파일 그리드를 보여 준다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지"), makeMediaFolder("f-docs", "문서")],
			media: [
				makeMedia("m-1", "hero.png", { mime: "image/png", size: 27_648, width: 1600, height: 900 }),
				makeMedia("m-2", "banner.png"),
				makeMedia("m-3", "thumb.png"),
				makeMedia("m-4", "photo.png"),
				makeMedia("m-5", "icon.png"),
				makeMedia("m-6", "report.csv", { mime: "text/csv", size: 8, width: null, height: null }),
			],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-MED-1.1
			expect(canvas.getByRole("heading", { name: /미디어/ })).toHaveTextContent("6개");
			// ADM-MED-1.1
			expect(canvas.getByRole("searchbox")).toBeInTheDocument();
			// ADM-MED-1.1
			expect(canvas.getByRole("button", { name: "올리기" })).toBeInTheDocument();
		});
		// ADM-MED-1.2
		expect(canvas.getByRole("link", { name: "표지" })).toBeInTheDocument();
		// ADM-MED-1.2
		expect(canvas.getByRole("link", { name: "문서" })).toBeInTheDocument();
		// ADM-MED-1.3
		expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
		// ADM-MED-1.3
		expect(canvas.getAllByText("1600×900 · 27 KB").length).toBeGreaterThan(0);
		// ADM-MED-1.3
		expect(canvas.getByText("CSV · 8 B")).toBeInTheDocument();
		// ADM-MED-1.4
		expect(canvas.queryByRole("button", { name: /페이지당 파일 수|개씩/ })).toBeNull();
		// ADM-MED-1.5
		expect(canvas.queryByRole("button", { name: /이전 쪽|다음 쪽/ })).toBeNull();
	},
};

export const FolderNavigation: Story = {
	name: "ADM-MED-2 폴더를 클릭해 안으로 들어가고 브레드크럼과 폴더 선택기로 오간다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지"), makeMediaFolder("f-docs", "문서")],
			media: [
				makeMedia("m-root", "root.png", { folderId: null }),
				makeMedia("m-cover", "cover-1.png", { folderId: "f-cover" }),
				makeMedia("m-doc", "manual.pdf", { folderId: "f-docs", mime: "application/pdf", width: null, height: null }),
			],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("link", { name: "표지" }));
		await waitFor(() => {
			// ADM-MED-2.1
			expect(canvas.getByRole("button", { name: "미디어" })).toBeInTheDocument();
			// ADM-MED-2.1
			expect(canvas.getByRole("link", { name: "cover-1.png" })).toBeInTheDocument();
			// ADM-MED-2.1
			expect(canvas.queryByRole("link", { name: "root.png" })).not.toBeInTheDocument();
		});
		await userEvent.click(canvas.getByRole("button", { name: "표지" }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "문서" }));
		await waitForMenuClosed();
		await waitFor(() => {
			// ADM-MED-2.2
			expect(canvas.getByRole("button", { name: "문서" })).toBeInTheDocument();
			// ADM-MED-2.2
			expect(canvas.getByRole("link", { name: "manual.pdf" })).toBeInTheDocument();
		});
		await userEvent.click(canvas.getByRole("button", { name: "미디어" }));
		await waitFor(() => {
			// ADM-MED-2.3
			expect(canvas.getByRole("link", { name: "표지" })).toBeInTheDocument();
			// ADM-MED-2.3
			expect(canvas.getByRole("link", { name: "root.png" })).toBeInTheDocument();
		});
	},
};

const createFolderSpy = fn();
export const CreateFolderContextMenu: Story = {
	name: "ADM-MED-3 빈 영역 우클릭 메뉴에서 새 미디어 폴더를 만든다",
	render: () => {
		resetMediaPrefs();
		createFolderSpy.mockReset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }));
		spyFolderCreate(client, createFolderSpy);
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "hero.png" });
		const input = await openNewFolderDialog(canvasElement);
		await userEvent.type(input, "배너");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		await waitFor(() => {
			// ADM-MED-3.1
			expect(createFolderSpy).toHaveBeenCalledWith({ scope: "media", name: "배너", parent_id: null });
		});
		await waitFor(() => {
			// ADM-MED-3.2
			expect(canvas.getByRole("link", { name: "배너" })).toBeInTheDocument();
		});
	},
};

const renameFolderSpy = fn();
const trashFolderSpy = fn();
export const RenameAndTrashFolder: Story = {
	name: "ADM-MED-4 폴더 메뉴에서 폴더 이름을 바꾸고 휴지통으로 옮긴다",
	render: () => {
		resetMediaPrefs();
		renameFolderSpy.mockReset();
		trashFolderSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-1", "hero.png")],
		}));
		spyFolderUpdate(client, renameFolderSpy);
		const origTrash = client.trash.move;
		client.trash.move = async (input) => {
			trashFolderSpy(input);
			return origTrash(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "표지" });
		await userEvent.click(canvas.getByRole("button", { name: "표지 더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "이름 바꾸기" }));
		const input = await within(document.body).findByLabelText("폴더 이름");
		await userEvent.clear(input);
		await userEvent.type(input, "대표 이미지");
		const renameDialog = await within(document.body).findByRole("dialog", { name: "폴더 이름 바꾸기" });
		const renameExit = await observeDialogExit(renameDialog, () =>
			userEvent.click(within(renameDialog).getByRole("button", { name: "저장" })),
		);
		await waitFor(() => {
			// ADM-MED-4.1
			expect(renameFolderSpy).toHaveBeenCalledWith({ id: "f-cover", name: "대표 이미지" });
			// ADM-MED-4.1
			expect(canvas.getByRole("link", { name: "대표 이미지" })).toBeInTheDocument();
		});
		// 닫히는 중인 첫 메뉴의 항목을 잡지 않게, 사라진 뒤에 다시 연다.
		await waitFor(() => {
			if (within(document.body).queryByRole("menu")) throw new Error("첫 메뉴가 아직 닫히는 중이다");
		});
		await userEvent.click(canvas.getByRole("button", { name: "대표 이미지 더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		const dialog = await within(document.body).findByRole("alertdialog");
		const trashExit = await observeDialogExit(dialog, () =>
			userEvent.click(within(dialog).getByRole("button", { name: "휴지통으로" })),
		);
		// ADM-MED-4.3
		expect([renameExit, trashExit]).toEqual([stableDialogExit, stableDialogExit]);
		await waitFor(() => {
			// ADM-MED-4.2
			expect(trashFolderSpy).toHaveBeenCalledWith({ id: "f-cover" });
			// ADM-MED-4.2
			expect(canvas.queryByRole("link", { name: "대표 이미지" })).not.toBeInTheDocument();
		});
	},
};

const moveFolderSpy = fn();
export const MoveFolderBlocksCycle: Story = {
	name: "ADM-MED-5 폴더를 다른 폴더 안으로 옮길 때 자기 자신과 하위 폴더는 고를 수 없다",
	render: () => {
		resetMediaPrefs();
		moveFolderSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [
				makeMediaFolder("f-cover", "표지"),
				makeMediaFolder("f-wide", "가로형", "f-cover"),
				makeMediaFolder("f-docs", "문서"),
			],
			media: [makeMedia("m-1", "hero.png")],
		}));
		spyFolderUpdate(client, moveFolderSpy);
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const dialog = await openMoveDialog(canvasElement, "표지");
		// ADM-MED-5.1
		expect(within(dialog).getByRole("button", { name: "표지" })).toBeDisabled();
		// ADM-MED-5.1
		expect(within(dialog).getByRole("button", { name: "가로형" })).toBeDisabled();
		await userEvent.click(within(dialog).getByRole("button", { name: "문서" }));
		await waitFor(() => {
			// ADM-MED-5.2
			expect(moveFolderSpy).toHaveBeenCalledWith({ id: "f-cover", parent_id: "f-docs" });
		});
	},
};

const kindListSpy = fn();
export const FilterByKind: Story = {
	name: "ADM-MED-6 종류 필터로 현재 폴더에서 특정 형식의 파일만 걸러 보고 폴더 선반을 숨긴다",
	render: () => {
		resetMediaPrefs();
		kindListSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [
				makeMedia("m-png", "hero.png", { mime: "image/png" }),
				makeMedia("m-csv", "data.csv", { mime: "text/csv", width: null, height: null }),
			],
		}));
		const origList = client.media.list;
		client.media.list = async (input) => {
			kindListSpy(input);
			return origList(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "data.csv" });
		await userEvent.click(canvas.getByRole("button", { name: "종류" }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "이미지" }));
		await waitForMenuClosed();
		await waitFor(() => {
			// ADM-MED-6.1
			expect(kindListSpy).toHaveBeenCalledWith(expect.objectContaining({ folder_id: null, kind: "image" }));
			// ADM-MED-6.1
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
			// ADM-MED-6.1
			expect(canvas.queryByRole("link", { name: "data.csv" })).not.toBeInTheDocument();
		});
		// ADM-MED-6.2
		expect(canvas.queryByRole("link", { name: "표지" })).not.toBeInTheDocument();
	},
};

const searchListSpy = fn();
export const SearchAcrossFolders: Story = {
	name: "ADM-MED-7 검색어로 하위 폴더까지 전체 미디어에서 파일을 찾는다",
	render: () => {
		resetMediaPrefs();
		searchListSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-docs", "문서")],
			media: [
				makeMedia("m-root", "root.png", { folderId: null }),
				makeMedia("m-guide", "guide.pdf", { folderId: "f-docs", mime: "application/pdf", width: null, height: null }),
			],
		}));
		const origList = client.media.list;
		client.media.list = async (input) => {
			searchListSpy(input);
			return origList(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "root.png" });
		const searchbox = canvas.getByRole("searchbox");
		await userEvent.type(searchbox, "guide{Enter}");
		await waitFor(() => {
			const calls = searchListSpy.mock.calls.map(([arg]) => arg as MediaListInput);
			const matched = calls.find((arg) => arg.search === "guide");
			// ADM-MED-7.1
			expect(matched).toBeDefined();
			// ADM-MED-7.1
			expect("folder_id" in (matched ?? {})).toBe(false);
		});
		await waitFor(() => {
			// ADM-MED-7.2
			expect(canvas.getByRole("link", { name: "guide.pdf" })).toBeInTheDocument();
			// ADM-MED-7.2
			expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("1개");
			// ADM-MED-7.2
			expect(canvas.queryByRole("link", { name: "문서" })).not.toBeInTheDocument();
		});
	},
};

const sortListSpy = fn();
export const SortFiles: Story = {
	name: "ADM-MED-8 정렬 기준을 바꾸면 선택한 기준으로 파일 목록을 다시 불러온다",
	render: () => {
		resetMediaPrefs();
		sortListSpy.mockReset();
		const client = createStoryClient(() => ({
			media: [
				makeMedia("m-small", "small.png", { size: 1000, hoursAgo: 1 }),
				makeMedia("m-big", "big.png", { size: 500_000, hoursAgo: 10 }),
				makeMedia("m-mid", "mid.png", { size: 50_000, hoursAgo: 5 }),
			],
		}));
		const origList = client.media.list;
		client.media.list = async (input) => {
			sortListSpy(input);
			return origList(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "big.png" });
		await userEvent.click(canvas.getByRole("button", { name: "정렬 기준" }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "크기 · 큰 순" }));
		await waitForMenuClosed();
		await waitFor(() => {
			// ADM-MED-8.1
			expect(sortListSpy).toHaveBeenCalledWith(expect.objectContaining({ sort: "size", order: "desc" }));
		});
		// ADM-MED-8.2
		expect(canvas.getByRole("button", { name: "정렬 기준" })).toHaveTextContent("크기 · 큰 순");
	},
};

export const ViewPrefs: Story = {
	name: "ADM-MED-9 그리드와 목록 보기 전환을 브라우저에 기억한다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-1", "file-1.png", { hoursAgo: 1 }), makeMedia("m-2", "file-2.png", { hoursAgo: 2 })],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "file-1.png" });
		await userEvent.click(canvas.getByRole("radio", { name: "목록으로 보기" }));
		const table = await canvas.findByRole("table");
		// ADM-MED-9.1
		expect(within(table).getByRole("link", { name: "file-1.png" })).toBeVisible();
		// ADM-MED-9.2
		expect(within(table).getAllByRole("row")[1]).toHaveTextContent("표지");
		// ADM-MED-9.3
		expect(JSON.parse(localStorage.getItem("monti.admin.mediaView") ?? "{}")).toMatchObject({ view: "list" });
	},
};

const uploadStartSpy = fn();
const uploadTransferSpy = fn();
const uploadCreateSpy = fn();
export const UploadButtonAndDrop: Story = {
	name: "ADM-MED-10 올리기 버튼과 파일 드롭으로 현재 폴더에 새 파일을 업로드한다",
	render: () => {
		resetMediaPrefs();
		uploadStartSpy.mockReset();
		uploadTransferSpy.mockReset();
		uploadCreateSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-existing", "old.png", { folderId: "f-cover" })],
		}));
		const origStart = client.media.startUpload;
		client.media.startUpload = async (input) => {
			uploadStartSpy(input);
			return origStart(input);
		};
		const origCreate = client.media.create;
		client.media.create = async (input) => {
			uploadCreateSpy(input);
			return origCreate(input);
		};
		const transport: UploadTransport = async (ticket, file) => {
			uploadTransferSpy(ticket.key, file.name);
		};
		return <MediaStoryHarness client={client} initialFolder="f-cover" uploadTransport={transport} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "old.png" });
		const fileInput = canvasElement.querySelector<HTMLInputElement>('input[type="file"][aria-label="올리기"]');
		if (!fileInput) throw new Error("upload input missing");
		await userEvent.upload(fileInput, makeRealPngFile("hero.png"));
		await waitFor(() => {
			// ADM-MED-10.1
			expect(uploadStartSpy).toHaveBeenCalledWith(expect.objectContaining({ mime_type: "image/png" }));
			// ADM-MED-10.1
			expect(uploadTransferSpy).toHaveBeenCalledWith(expect.any(String), "hero.png");
			const transferredKey = uploadTransferSpy.mock.calls[0]?.[0];
			// ADM-MED-10.1
			expect(uploadCreateSpy).toHaveBeenCalledWith(
				expect.objectContaining({
					key: transferredKey,
					folder_id: "f-cover",
					filename: "hero.png",
					width: 1,
					height: 1,
				}),
			);
		});
		await canvas.findByRole("link", { name: "hero.png" });
		await waitFor(() => {
			if (canvas.getByRole("button", { name: "올리기" }).hasAttribute("disabled")) throw new Error("still uploading");
		});
		const dropZone = canvasElement.querySelector<HTMLElement>('[data-slot="media-drop-zone"]');
		if (!dropZone) throw new Error("drop zone missing");
		const pdfFile = new File(["pdf-bytes"], "spec.pdf", { type: "application/pdf" });
		const dt = new DataTransfer();
		dt.items.add(pdfFile);
		const dropEvent = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt });
		fireEvent(dropZone, dropEvent);
		await waitFor(() => {
			// ADM-MED-10.2
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
			// ADM-MED-10.2
			expect(canvas.getByRole("link", { name: "spec.pdf" })).toBeInTheDocument();
		});
	},
};

const openEntrySpy = fn();
export const DetailPanelAndUses: Story = {
	name: "ADM-MED-11 파일을 클릭하면 오른쪽 상세 패널에 미리보기·정보·쓰는 곳을 보여 주고 쓰는 글로 이동한다",
	render: () => {
		resetMediaPrefs();
		openEntrySpy.mockReset();
		const client = createStoryClient(() => ({
			entries: [makePostEntry("e-1", "블로그 소개")],
			media: [
				makeMedia("m-hero", "hero.png", {
					mime: "image/png",
					size: 27_648,
					width: 1600,
					height: 900,
					uses: [
						{ source_kind: "entry", source_id: "e-1", field_path: "cover" },
						{ source_kind: "entry", source_id: "e-1", field_path: "body[0]" },
						{ source_kind: "template", source_id: "tpl-1", field_path: "body[0]" },
					],
				}),
			],
		}));
		return <MediaStoryHarness client={client} onOpenEntry={openEntrySpy} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("link", { name: "hero.png" }));
		const panel = await waitFor(() => {
			const el = canvasElement.querySelector<HTMLElement>('[data-slot="floating-panel"]');
			if (!el) throw new Error("panel not open");
			return el;
		});
		const inPanel = within(panel);
		// ADM-MED-11.1
		expect(inPanel.getByRole("img", { name: "hero.png" })).toBeInTheDocument();
		// ADM-MED-11.2
		expect(inPanel.getByText("PNG 이미지")).toBeInTheDocument();
		// ADM-MED-11.2
		expect(inPanel.getByText(/1600×900/)).toBeInTheDocument();
		await waitFor(() => {
			// ADM-MED-11.3
			expect(inPanel.getByText("2")).toBeInTheDocument();
			// ADM-MED-11.3
			expect(inPanel.getByRole("link", { name: "블로그 소개" })).toBeInTheDocument();
			// ADM-MED-11.3
			expect(inPanel.getByText("템플릿")).toBeInTheDocument();
		});
		await userEvent.click(inPanel.getByRole("link", { name: "블로그 소개" }));
		await userEvent.click(inPanel.getByRole("button", { name: "파일 상세 닫기" }));
		await waitFor(() => {
			// ADM-MED-11.4
			expect(openEntrySpy).toHaveBeenCalledWith({ collection: "posts", id: "e-1", locale: "ko" });
			// ADM-MED-11.4
			expect(canvasElement.querySelector('[data-slot="floating-panel"]')).toBeNull();
		});
	},
};

const renameFileSpy = fn();
export const InlineRenamePreservesExt: Story = {
	name: "ADM-MED-12 상세 패널에서 확장자를 유지한 채 파일 이름을 바꾼다",
	render: () => {
		resetMediaPrefs();
		renameFileSpy.mockReset();
		const client = createStoryClient(() => ({
			media: [makeMedia("m-hero", "hero.png")],
		}));
		spyMediaUpdate(client, renameFileSpy);
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await renameOpenFile(canvasElement, "cover");
		await waitFor(() => {
			// ADM-MED-12.1
			expect(canvasElement.querySelector('[data-slot="media-filename-ext"]')).toHaveTextContent(".png");
			// ADM-MED-12.1
			expect(renameFileSpy).toHaveBeenCalledWith({ id: "m-hero", filename: "cover.png" });
		});
		await waitFor(() => {
			// ADM-MED-12.2
			expect(canvas.getByRole("heading", { name: "cover.png" })).toBeInTheDocument();
			// ADM-MED-12.2
			expect(canvas.getByRole("link", { name: "cover.png" })).toBeInTheDocument();
		});
	},
};

const moveFileSpy = fn();
export const MoveFileFromDetailPanel: Story = {
	name: "ADM-MED-13 파일 메뉴에서 파일을 다른 폴더로 옮긴다",
	render: () => {
		resetMediaPrefs();
		moveFileSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-hero", "hero.png", { folderId: null })],
		}));
		const origUpdate = client.media.update;
		client.media.update = async (input) => {
			moveFileSpy(input);
			return origUpdate(input);
		};
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("heading", { name: "hero.png" });
		// ADM-MED-13.1
		expect(canvas.queryByRole("button", { name: "폴더" })).not.toBeInTheDocument();
		await userEvent.click(canvas.getByRole("button", { name: "hero.png 더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "폴더로 옮기기" }));
		await userEvent.click(await within(document.body).findByRole("button", { name: "표지" }));
		await waitFor(() => {
			// ADM-MED-13.1
			expect(moveFileSpy).toHaveBeenCalledWith({ id: "m-hero", folder_id: "f-cover" });
		});
		await waitFor(() => {
			// ADM-MED-13.2
			expect(canvas.queryByRole("link", { name: "hero.png" })).not.toBeInTheDocument();
		});
	},
};

const replaceTransferSpy = fn();
const replaceUpdateSpy = fn();
export const ReplaceFileFromPanelMenu: Story = {
	name: "ADM-MED-14 상세 패널의 더보기 메뉴에서 파일을 새 파일로 교체한다",
	render: () => {
		resetMediaPrefs();
		replaceTransferSpy.mockReset();
		replaceUpdateSpy.mockReset();
		const client = createStoryClient(() => ({
			media: [makeMedia("m-hero", "hero.png")],
		}));
		spyMediaUpdate(client, replaceUpdateSpy);
		const transport: UploadTransport = async (ticket, file) => {
			replaceTransferSpy(ticket.key, file.name);
		};
		return <MediaStoryHarness client={client} initialFile="m-hero" uploadTransport={transport} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("heading", { name: "hero.png" });
		const replaceInput = canvasElement.querySelector<HTMLInputElement>('input[type="file"][aria-label="파일 교체"]');
		if (!replaceInput) throw new Error("replace input missing");
		await userEvent.upload(replaceInput, makeRealPngFile("hero-v2.png"));
		await waitFor(() => {
			// ADM-MED-14.1
			expect(replaceTransferSpy).toHaveBeenCalledWith(expect.any(String), "hero-v2.png");
			const transferredKey = replaceTransferSpy.mock.calls[0]?.[0];
			// ADM-MED-14.1
			expect(replaceUpdateSpy).toHaveBeenCalledWith(
				expect.objectContaining({ id: "m-hero", key: transferredKey, filename: "hero-v2.png", width: 1, height: 1 }),
			);
		});
		await waitFor(() => {
			// ADM-MED-14.2
			expect(canvas.getByRole("status")).toHaveTextContent("파일을 교체했어요");
			// ADM-MED-14.2
			expect(canvas.getByRole("heading", { name: "hero-v2.png" })).toBeInTheDocument();
		});
	},
};

const bulkMoveSpy = fn();
const bulkTrashSpy = fn();
export const BulkMoveAndTrash: Story = {
	name: "ADM-MED-15 여러 파일을 골라 하단 일괄 작업 바로 폴더 이동과 휴지통 이동을 실행한다",
	render: () => {
		resetMediaPrefs();
		bulkMoveSpy.mockReset();
		bulkTrashSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-1", "a.png"), makeMedia("m-2", "b.png")],
		}));
		const origUpdate = client.media.update;
		client.media.update = async (input) => {
			bulkMoveSpy(input);
			return origUpdate(input);
		};
		const origTrash = client.trash.move;
		client.trash.move = async (input) => {
			bulkTrashSpy(input);
			return origTrash(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("checkbox", { name: "a.png 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "b.png 고르기" }));
		// ADM-MED-15.1
		expect(canvas.getByText("2개 선택")).toBeInTheDocument();
		const toolbar = canvas.getByRole("toolbar", { name: "일괄 작업" });
		await userEvent.click(within(toolbar).getByRole("button", { name: "폴더로 옮기기" }));
		const moveDialog = within(await within(document.body).findByRole("dialog"));
		await userEvent.click(moveDialog.getByRole("button", { name: "표지" }));
		await waitFor(() => {
			// ADM-MED-15.2
			expect(bulkMoveSpy).toHaveBeenCalledWith({ ids: ["m-1", "m-2"], folder_id: "f-cover" });
			// ADM-MED-15.2
			expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).not.toBeInTheDocument();
		});
		await userEvent.click(canvas.getByRole("link", { name: "표지" }));
		await userEvent.click(await canvas.findByRole("checkbox", { name: "a.png 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "b.png 고르기" }));
		const toolbar2 = canvas.getByRole("toolbar", { name: "일괄 작업" });
		await userEvent.click(within(toolbar2).getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-MED-15.3
			expect(bulkTrashSpy).toHaveBeenCalledWith({ id: "m-1" });
			// ADM-MED-15.3
			expect(bulkTrashSpy).toHaveBeenCalledWith({ id: "m-2" });
			// ADM-MED-15.3
			expect(canvas.queryByRole("link", { name: "a.png" })).not.toBeInTheDocument();
		});
	},
};

let mixedClient: MemoryClient | null = null;

export const RegressionMixedFoldersAndFiles: Story = {
	name: "회귀: 목록 보기에서 폴더와 파일을 함께 골라 옮기고, 폴더가 있으면 물은 뒤 휴지통으로 보낸다",
	render: () => {
		resetMediaPrefs();
		mixedClient = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지"), makeMediaFolder("f-target", "대상")],
			media: [makeMedia("m-1", "a.png"), makeMedia("m-2", "b.png")],
		}));
		spyOn(mixedClient.folders, "update");
		spyOn(mixedClient.media, "update");
		spyOn(mixedClient.trash, "move");
		return <MediaStoryHarness client={mixedClient} />;
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("radio", { name: "목록으로 보기" }));
		const [first, ...others] = await canvas.findAllByRole("checkbox", { name: /고르기$/ });
		await userEvent.click(first as HTMLElement);
		await shiftClick(userEvent, others.at(-1) as HTMLElement);
		expect(canvas.getByText("4개 선택")).toBeVisible();
		await userEvent.click(canvas.getByRole("checkbox", { name: "대상 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "b.png 고르기" }));

		await userEvent.click(canvas.getByRole("button", { name: "폴더로 옮기기" }));
		const dialog = within(await within(document.body).findByRole("dialog"));
		expect(dialog.getByRole("button", { name: "표지" })).toBeDisabled();
		await userEvent.click(dialog.getByRole("button", { name: "대상" }));
		await waitFor(() => expect(canvas.queryByRole("link", { name: "표지" })).toBeNull());
		expect(mixedClient?.folders.update).toHaveBeenCalledWith({ id: "f-cover", parent_id: "f-target" });
		expect(mixedClient?.media.update).toHaveBeenCalledWith({ id: "m-1", folder_id: "f-target" });

		await userEvent.click(canvas.getByRole("checkbox", { name: "대상 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "b.png 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "휴지통으로" }));
		const confirm = within(await within(document.body).findByRole("alertdialog"));
		expect(mixedClient?.trash.move).not.toHaveBeenCalled();
		await userEvent.click(confirm.getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => expect(canvas.queryByRole("link", { name: "b.png" })).toBeNull());
		expect(mixedClient?.trash.move).toHaveBeenCalledWith({ id: "f-target" });
		expect(mixedClient?.trash.move).toHaveBeenCalledWith({ id: "m-2" });
	},
};

const trashFileSpy = fn();
const restoreFileSpy = fn();
export const TrashUnusedVsUsed: Story = {
	name: "ADM-MED-16 파일 휴지통 이동 시 쓰는 곳 유무에 따라 즉시 이동·되돌리기와 확인 대화창을 구분한다",
	render: () => {
		resetMediaPrefs();
		trashFileSpy.mockReset();
		restoreFileSpy.mockReset();
		const client = createStoryClient(() => ({
			entries: [makePostEntry("e-1", "사용 중인 글")],
			media: [
				makeMedia("m-unused", "미사용 파일.png", { uses: [] }),
				makeMedia("m-used", "사용 중 파일.png", {
					uses: [{ source_kind: "entry", source_id: "e-1", field_path: "cover" }],
				}),
			],
		}));
		const origTrash = client.trash.move;
		client.trash.move = async (input) => {
			trashFileSpy(input);
			return origTrash(input);
		};
		const origRestore = client.trash.restore;
		client.trash.restore = async (input) => {
			restoreFileSpy(input);
			return origRestore(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "미사용 파일.png" });
		await userEvent.click(canvas.getByRole("button", { name: "미사용 파일.png 더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-MED-16.1
			expect(trashFileSpy).toHaveBeenCalledWith({ id: "m-unused" });
			// ADM-MED-16.1
			expect(canvas.queryByRole("link", { name: "미사용 파일.png" })).not.toBeInTheDocument();
		});
		await userEvent.click(await canvas.findByRole("button", { name: "되돌리기" }));
		await waitFor(() => {
			// ADM-MED-16.2
			expect(restoreFileSpy).toHaveBeenCalledWith({ id: "m-unused" });
			// ADM-MED-16.2
			expect(canvas.getByRole("link", { name: "미사용 파일.png" })).toBeInTheDocument();
		});
		await userEvent.click(canvas.getByRole("link", { name: "사용 중 파일.png" }));
		const panel = await waitFor(() => {
			const el = canvasElement.querySelector<HTMLElement>('[data-slot="floating-panel"]');
			if (!el) throw new Error("panel missing");
			return el;
		});
		await userEvent.click(within(panel).getByRole("button", { name: "더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		const dialog = await within(document.body).findByRole("alertdialog");
		const exit = await observeDialogExit(dialog, () =>
			userEvent.click(within(dialog).getByRole("button", { name: "휴지통으로" })),
		);
		// ADM-MED-16.4
		expect(exit).toEqual(stableDialogExit);
		await waitFor(() => {
			// ADM-MED-16.3
			expect(trashFileSpy).toHaveBeenCalledWith({ id: "m-used" });
			// ADM-MED-16.3
			expect(canvas.queryByRole("link", { name: "사용 중 파일.png" })).not.toBeInTheDocument();
			// ADM-MED-16.3
			expect(canvasElement.querySelector('[data-slot="floating-panel"]')).toBeNull();
		});
	},
};

export const EmptyMediaFolder: Story = {
	name: "ADM-MED-35 빈 미디어 폴더에서도 상위 폴더로 돌아갈 수 있고 파일이 없다고 알려 준다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-empty", "빈 폴더")],
			media: [makeMedia("m-root", "root.png")],
		}));
		return <MediaStoryHarness client={client} initialFolder="f-empty" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		for (const view of ["격자로 보기", "목록으로 보기"]) {
			await userEvent.click(await canvas.findByRole("radio", { name: view }));
			// ADM-MED-35.1
			expect(await canvas.findByText("아직 파일이 없어요")).toBeVisible();
			// ADM-MED-35.1
			expect(canvas.getByRole("link", { name: "상위 폴더로" })).toBeVisible();
			await userEvent.click(canvas.getByRole("link", { name: "상위 폴더로" }));
			// ADM-MED-35.2
			expect(await canvas.findByRole("link", { name: "root.png" })).toBeVisible();
			await userEvent.click(canvas.getByRole("link", { name: "빈 폴더" }));
		}
	},
};

let gridRangeClient: MemoryClient | null = null;

export const GridFolderAndFileRange: Story = {
	name: "ADM-MED-39 미디어 그리드 보기에서도 폴더 타일과 파일을 Shift 구간 선택으로 함께 골라 일괄 이동한다",
	render: () => {
		resetMediaPrefs();
		gridRangeClient = createStoryClient(() => ({
			folders: [makeMediaFolder("f-docs", "문서"), makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-1", "hero.png")],
		}));
		spyOn(gridRangeClient.folders, "update");
		spyOn(gridRangeClient.media, "update");
		return <MediaStoryHarness client={gridRangeClient} />;
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("checkbox", { name: "표지 고르기" }));
		await shiftClick(userEvent, canvas.getByRole("checkbox", { name: "hero.png 고르기" }));
		const bar = within(await canvas.findByRole("toolbar", { name: "일괄 작업" }));
		// ADM-MED-39.1
		expect(bar.getByText("2개 선택")).toBeVisible();

		await userEvent.click(bar.getByRole("button", { name: "폴더로 옮기기" }));
		const dialog = within(await within(document.body).findByRole("dialog"));
		// ADM-MED-39.2
		expect(dialog.getByRole("button", { name: "표지" })).toBeDisabled();

		await userEvent.click(dialog.getByRole("button", { name: "문서" }));
		await waitFor(() => {
			// ADM-MED-39.3
			expect(canvas.queryByText(/개 선택$/)).toBeNull();
		});
		// ADM-MED-39.3
		expect(gridRangeClient?.folders.update).toHaveBeenCalledWith({ id: "f-cover", parent_id: "f-docs" });
		// ADM-MED-39.3
		expect(gridRangeClient?.media.update).toHaveBeenCalledWith({ id: "m-1", folder_id: "f-docs" });
	},
};

/** 첫 묶음(60개)보다 많은 파일 75개와 폴더 `표지`. */
const manyMedia = () => ({
	folders: [makeMediaFolder("f-cover", "표지")],
	media: Array.from({ length: 75 }, (_, i) => makeMedia(`m-${i + 1}`, `file-${i + 1}.png`, { hoursAgo: i + 1 })),
});
/** 격자에 있는 파일의 수. 화면 밖의 타일은 그려지지 않아, 처음부터 끝까지 내려 보며 센다. */
const fileTileCount = async (root: HTMLElement) =>
	(await collectByScrolling(root, '[data-slot="media-file-tile"] a')).length;

let batchClient: MemoryClient | null = null;

export const LoadMoreOnScroll: Story = {
	name: "ADM-MED-37 남은 미디어 파일이 있으면 목록 하단으로 스크롤할 때 다음 묶음을 자동으로 이어 불러온다",
	render: () => {
		resetMediaPrefs();
		batchClient = createStoryClient(manyMedia);
		spyOn(batchClient.media, "list");
		return <MediaStoryHarness client={batchClient} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await scrollToEnd();
		await waitFor(() => {
			// ADM-MED-37.1
			expect(batchClient?.media.list).toHaveBeenCalledWith(expect.objectContaining({ limit: 60, offset: 60 }));
		});
		await allLoaded();
		// ADM-MED-37.2
		expect(await fileTileCount(canvasElement)).toBe(75);
		// ADM-MED-37.3
		expect(canvas.getByRole("link", { name: "표지" }).closest('[data-slot="folder-tile"]')).toBeInTheDocument();
		// ADM-MED-37.4
		expect(loadMoreArea()).toBeNull();
	},
};

export const LoadMoreFailureWaitsForClick: Story = {
	name: "ADM-MED-38 미디어 다음 묶음 불러오기가 실패하면 자동 재요청을 멈춰 기존 파일을 유지하고 다시 시도로 이어 불러온다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(manyMedia, { failOn: { "media.list": failBatchOnce(60) } });
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const alert = await waitForFailedBatch();
		// ADM-MED-38.1
		expect(await fileTileCount(canvasElement)).toBe(60);
		// ADM-MED-38.2
		expect(alert).toBeVisible();
		const retry = canvas.getByRole("button", { name: "다시 시도" });
		// ADM-MED-38.3
		expect(retry).toBeVisible();

		await userEvent.click(retry);
		await allLoaded();
		// ADM-MED-38.4
		expect(await fileTileCount(canvasElement)).toBe(75);
	},
};

export const RegressionSortClearsSelection: Story = {
	name: "회귀: 파일을 고른 뒤 정렬을 바꾸면 고른 것이 풀리고, 그 파일이 다시 보여도 저절로 골라지지 않는다",
	render: () => {
		resetMediaPrefs();
		return <MediaStoryHarness client={createStoryClient(manyMedia)} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const tile = (await canvas.findByRole("link", { name: "file-1.png" })).closest("article") as HTMLElement;
		await userEvent.click(within(tile).getByRole("checkbox"));
		// 화면 밖의 타일은 그려지지 않으므로, 불러온 파일 전체를 세는 일괄 작업 막대로 본다.
		await canvas.findByText("1개 선택");
		await userEvent.click(canvas.getByRole("button", { name: "정렬 기준" }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "크기 · 큰 순" }));
		// 타일이 많아 소프트웨어로 그리는 시험용 브라우저에서는 메뉴가 닫히는 움직임이 1초를 넘긴다.
		await waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull(), { timeout: 5000 });
		await scrollToEnd();
		await allLoaded();
		expect(await fileTileCount(canvasElement)).toBe(75);
		expect(canvas.queryByText(/개 선택$/)).toBeNull();
	},
};

export const EmptyLibrary: Story = {
	name: "ADM-MED-17 파일과 폴더가 모두 없으면 빈 화면 안내와 올리기 버튼을 보여 준다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ folders: [], media: [] }));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-MED-17.1
			expect(canvas.getByText("아직 파일이 없어요")).toBeInTheDocument();
			// ADM-MED-17.1
			expect(canvas.getAllByRole("button", { name: "올리기" }).length).toBeGreaterThanOrEqual(2);
		});
	},
};

let noStorageClient: MemoryClient;
let answerConfig: () => void;

export const NoStorageGuidance: Story = {
	name: "ADM-MED-40 파일 저장소가 설정되지 않은 사이트에서는 미디어 화면이 장애 오류 대신 저장소 미설정 안내를 보여 주고 업로드·폴더 생성을 비활성화한다",
	render: () => {
		resetMediaPrefs();
		noStorageClient = createStoryClient(() => ({}), { storage: false });
		const { get } = noStorageClient.config;
		const answered = new Promise<void>((resolve) => {
			answerConfig = resolve;
		});
		noStorageClient.config.get = async (input) => {
			await answered;
			return get(input);
		};
		spyOn(noStorageClient.media, "list");
		spyOn(noStorageClient.media, "startUpload");
		return <MediaStoryHarness client={noStorageClient} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("불러오는 중…");
		// ADM-MED-40.1
		expect(canvas.queryByText("파일 저장소가 설정되지 않았어요")).toBeNull();
		// ADM-MED-40.1
		expect(canvas.getByText("불러오는 중…")).toBeInTheDocument();

		answerConfig();
		const notice = await canvas.findByText("파일 저장소가 설정되지 않았어요");
		// ADM-MED-40.2
		expect(notice).toBeVisible();
		// ADM-MED-40.2
		expect([
			canvas.queryByText("미디어를 불러오지 못했어요"),
			canvas.queryByRole("button", { name: "다시 시도" }),
		]).toEqual([null, null]);
		// ADM-MED-40.4
		expect(canvas.queryByRole("button", { name: "올리기" })).toBeNull();

		fireEvent.contextMenu(notice);
		const zone = canvasElement.querySelector('[data-slot="media-drop-zone"]') as HTMLElement;
		const dataTransfer = new DataTransfer();
		dataTransfer.items.add(new File(["png"], "drop.png", { type: "image/png" }));
		fireEvent.dragEnter(zone, { dataTransfer });
		fireEvent.drop(zone, { dataTransfer });
		// 메뉴가 열리거나 요청이 나간다면 드러날 만큼 기다린다.
		await new Promise((resolve) => setTimeout(resolve, 150));
		// ADM-MED-40.5
		expect(within(document.body).queryByRole("menuitem", { name: "새 폴더" })).toBeNull();
		// ADM-MED-40.6
		expect(noStorageClient.media.startUpload).not.toHaveBeenCalled();
		// ADM-MED-40.3
		expect(noStorageClient.media.list).not.toHaveBeenCalled();
	},
};

let answerSlowConfig: () => void;

export const RegressionFolderErrorBeforeConfig: Story = {
	name: "회귀: 설정을 기다리는 동안 폴더 목록이 먼저 실패해도 저장소가 있는지 알기 전에는 불러오는 중으로 둔다",
	render: () => {
		resetMediaPrefs();
		noStorageClient = createStoryClient(() => ({}), { storage: false, failOn: { "folders.list": "INTERNAL_ERROR" } });
		const { get } = noStorageClient.config;
		const answered = new Promise<void>((resolve) => {
			answerSlowConfig = resolve;
		});
		noStorageClient.config.get = async (input) => {
			await answered;
			return get(input);
		};
		spyOn(noStorageClient.folders, "list");
		return <MediaStoryHarness client={noStorageClient} />;
	},
	play: async ({ canvas }) => {
		await waitFor(() => expect(noStorageClient.folders.list).toHaveBeenCalled());
		// 폴더 오류가 화면에 닿는다면 드러날 만큼 기다린다.
		await new Promise((resolve) => setTimeout(resolve, 150));
		expect([canvas.queryByText("미디어를 불러오지 못했어요"), canvas.queryByText("불러오는 중…")?.isConnected]).toEqual(
			[null, true],
		);
		answerSlowConfig();
		expect(await canvas.findByText("파일 저장소가 설정되지 않았어요")).toBeVisible();
		expect(canvas.queryByText("미디어를 불러오지 못했어요")).toBeNull();
	},
};

let configErrorClient: MemoryClient;

export const ConfigErrorAndRetry: Story = {
	name: "ADM-MED-41 config.get 조회가 실패하면 저장소 미설정 안내 대신 기존 오류 안내와 다시 시도 버튼을 유지한다",
	render: () => {
		resetMediaPrefs();
		let calls = 0;
		configErrorClient = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }), {
			failOn: { "config.get": () => (calls++ === 0 ? "INTERNAL_ERROR" : undefined) },
		});
		spyOn(configErrorClient.config, "get");
		spyOn(configErrorClient.media, "list");
		return <MediaStoryHarness client={configErrorClient} />;
	},
	play: async ({ canvas }) => {
		const retry = await canvas.findByRole("button", { name: "다시 시도" });
		// ADM-MED-41.1
		expect(canvas.queryByText("파일 저장소가 설정되지 않았어요")).toBeNull();
		// ADM-MED-41.2
		expect(canvas.getByText("미디어를 불러오지 못했어요")).toBeVisible();
		// ADM-MED-41.2
		expect(retry).toBeVisible();

		await userEvent.click(retry);
		// ADM-MED-41.3
		expect(await canvas.findByRole("link", { name: "hero.png" })).toBeVisible();
		// ADM-MED-41.3
		expect(configErrorClient.config.get).toHaveBeenCalledTimes(2);
		// ADM-MED-41.3
		expect(configErrorClient.media.list).toHaveBeenCalled();
	},
};

export const NoSearchMatchAndReset: Story = {
	name: "ADM-MED-18 검색이나 필터 결과가 없으면 결과 없음 안내를 보여 주고 필터 지우기로 복구한다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			media: [makeMedia("m-1", "hero.png"), makeMedia("m-2", "banner.png")],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "hero.png" });
		await userEvent.type(canvas.getByRole("searchbox"), "없는파일명{Enter}");
		await waitFor(() => {
			// ADM-MED-18.1
			expect(canvas.getByText("맞는 파일이 없어요")).toBeInTheDocument();
			// ADM-MED-18.1
			expect(canvas.getByRole("button", { name: "필터 지우기" })).toBeInTheDocument();
		});
		await userEvent.click(canvas.getByRole("button", { name: "필터 지우기" }));
		await waitFor(() => {
			// ADM-MED-18.2
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
		});
	},
};

export const LoadingState: Story = {
	name: "ADM-MED-19 목록을 불러오는 동안 로딩 표시를 보여 준다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }), { delayMs: 400 });
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		// ADM-MED-19.1
		expect(canvas.getByText("불러오는 중…")).toBeInTheDocument();
		// ADM-MED-19.1
		expect(canvas.queryByText("아직 파일이 없어요")).not.toBeInTheDocument();
	},
};

export const LoadErrorAndRetry: Story = {
	name: "ADM-MED-20 목록 조회가 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }));
		let failedOnce = false;
		const origList = client.media.list;
		client.media.list = async (input) => {
			if (!failedOnce) {
				failedOnce = true;
				throw new AdminClientError("INTERNAL_ERROR", "목록 조회 실패");
			}
			return origList(input);
		};
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-MED-20.1
			expect(canvas.getByText("미디어를 불러오지 못했어요")).toBeInTheDocument();
			// ADM-MED-20.1
			expect(canvas.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
		});
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		await waitFor(() => {
			// ADM-MED-20.2
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
		});
	},
};

const missingFolderSpy = fn();
export const MissingFolderFallback: Story = {
	name: "ADM-MED-21 존재하지 않는 폴더 주소로 열면 최상위로 돌아간다",
	render: () => {
		resetMediaPrefs();
		missingFolderSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-1", "hero.png")],
		}));
		return <MediaStoryHarness client={client} initialFolder="gone-folder" onSearchChangeSpy={missingFolderSpy} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-MED-21.1
			expect(missingFolderSpy).toHaveBeenCalledWith({ folder: undefined, file: undefined });
			// ADM-MED-21.1
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
		});
	},
};

const missingFileSpy = fn();
export const MissingFileFallback: Story = {
	name: "ADM-MED-22 존재하지 않는 파일 주소로 열면 상세 패널이 깨지지 않고 닫힌다",
	render: () => {
		resetMediaPrefs();
		missingFileSpy.mockReset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }));
		return <MediaStoryHarness client={client} initialFile="gone-file" onSearchChangeSpy={missingFileSpy} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-MED-22.1
			expect(missingFileSpy).toHaveBeenCalledWith({ folder: undefined, file: undefined });
			// ADM-MED-22.1
			expect(canvasElement.querySelector('[data-slot="floating-panel"]')).toBeNull();
			// ADM-MED-22.1
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
		});
	},
};

export const PartialUploadFailure: Story = {
	name: "ADM-MED-23 다건 업로드 중 전송이나 등록이 일부 실패해도 실패 파일명을 알리고 성공한 파일은 남긴다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ media: [makeMedia("m-old", "old.png")] }));
		const partialTransport: UploadTransport = async (_ticket, file) => {
			if (file.name === "bad.png") throw new Error("transfer failed");
		};
		return <MediaStoryHarness client={client} uploadTransport={partialTransport} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "old.png" });
		const fileInput = canvasElement.querySelector<HTMLInputElement>('input[type="file"][aria-label="올리기"]');
		if (!fileInput) throw new Error("upload input missing");
		await userEvent.upload(fileInput, [
			new File(["ok"], "ok.png", { type: "image/png" }),
			new File(["bad"], "bad.png", { type: "image/png" }),
		]);
		await waitFor(() => {
			// ADM-MED-23.1
			expect(canvas.getByRole("alert")).toHaveTextContent("bad.png");
		});
		await waitFor(() => {
			// ADM-MED-23.2
			expect(canvas.getByRole("link", { name: "ok.png" })).toBeInTheDocument();
		});
	},
};

const uploadRejections = uploadRejectionWitness();

export const UploadRejectionReasons: Story = {
	name: "ADM-MED-48 파일 업로드의 안전한 거절 이유를 파일별로 확인한다",
	render: () => {
		resetMediaPrefs();
		uploadRejections.reset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-old", "old.png")] }), {
			failOn: uploadRejections.failOn,
		});
		return <MediaStoryHarness client={client} uploadTransport={uploadRejections.uploadTransport} language="en" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "old.png" });
		const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"][name="files"]');
		if (!input) throw new Error("upload input missing");
		await userEvent.upload(input, uploadRejections.files());
		const alert = await canvas.findByRole("alert");
		await canvas.findByRole("link", { name: "ok.png" });
		// ADM-MED-48.1
		expect([uploadRejections.calls(), canvas.getAllByRole("link", { name: "ok.png" }).length]).toEqual([
			{ requests: 6, transferred: ["ok.png"], registered: ["ok.png"] },
			1,
		]);
		// ADM-MED-48.2
		expect([
			canvas.getAllByRole("alert").length,
			...[
				"photo.heic: File type is not allowed.",
				"large.png: Allowed size is 1–1,024 bytes.",
				"Failed to upload malformed.svg",
				"Failed to upload unknown.bin",
				"Failed to upload internal.pdf",
			].map((message) => within(alert).getByText(message).textContent),
		]).toEqual([
			1,
			"photo.heic: File type is not allowed.",
			"large.png: Allowed size is 1–1,024 bytes.",
			"Failed to upload malformed.svg",
			"Failed to upload unknown.bin",
			"Failed to upload internal.pdf",
		]);
		const shown = alert.textContent;
		await userEvent.click(within(alert).getByRole("button", { name: "Dismiss upload errors" }));
		await waitFor(() => {
			if (canvas.queryByRole("alert")) throw new Error("upload errors remain");
		});
		// ADM-MED-48.3
		expect([shown?.includes(uploadRejections.secret), uploadRejections.calls()]).toEqual([
			false,
			{ requests: 6, transferred: ["ok.png"], registered: ["ok.png"] },
		]);
	},
};

export const DeepScrollUploadErrors: Story = {
	name: "회귀: 깊게 내린 미디어 목록에서 여러 파일의 오류 안내를 모두 읽을 수 있다",
	render: () => {
		resetMediaPrefs();
		uploadRejections.reset();
		const client = createStoryClient(
			() => ({
				media: Array.from({ length: 58 }, (_, i) => makeMedia(`m-scroll-${i}`, `scroll-${i}.png`)),
			}),
			{ failOn: uploadRejections.failOn },
		);
		return <MediaStoryHarness client={client} uploadTransport={uploadRejections.uploadTransport} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "scroll-0.png" });
		const main = canvasElement.querySelector<HTMLElement>('[data-slot="page-shell-main"]');
		const viewport = main?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]');
		const zone = canvasElement.querySelector<HTMLElement>('[data-slot="media-drop-zone"]');
		if (!main || !viewport || !zone) throw new Error("media scroll viewport missing");
		viewport.scrollTop = viewport.scrollHeight;
		await waitFor(() => {
			if (viewport.scrollTop < 100) throw new Error("media deep scroll pending");
		});
		const position = viewport.scrollTop;
		const dataTransfer = new DataTransfer();
		for (const file of longRejectedFiles()) dataTransfer.items.add(file);
		fireEvent(zone, new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
		await waitFor(() => {
			if (uploadRejections.calls().requests !== 20) throw new Error("drop uploads pending");
		});
		const alert = await canvas.findByRole("alert");
		const geometry = await uploadNoticeGeometry(alert, main.parentElement ?? main);
		expect([geometry, viewport.scrollTop === position, uploadRejections.calls()]).toEqual([
			{ visible: true, withinWidth: true, bounded: true, horizontal: true, reachable: true, count: 20 },
			true,
			{ requests: 20, transferred: [], registered: [] },
		]);
	},
};

const blankRenameSpy = fn();
export const BlankFilenameReverts: Story = {
	name: "ADM-MED-24 상세 패널에서 공백 파일명은 서버에 보내지 않고 원래 이름으로 되돌린다",
	render: () => {
		resetMediaPrefs();
		blankRenameSpy.mockReset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-hero", "hero.png")] }));
		spyMediaUpdate(client, blankRenameSpy);
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const input = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.clear(input);
		await userEvent.type(input, "   {Enter}");
		await waitFor(() => {
			// ADM-MED-24.1
			expect(blankRenameSpy).not.toHaveBeenCalled();
			// ADM-MED-24.1
			expect(input).toHaveValue("hero");
		});
	},
};

const invalidFolderCreateSpy = fn();
export const FolderValidationAndConflict: Story = {
	name: "ADM-MED-25 공백 폴더명은 거절하고 중복 폴더명 충돌 시 오류를 알리며 입력을 유지한다",
	render: () => {
		resetMediaPrefs();
		invalidFolderCreateSpy.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [makeMedia("m-1", "hero.png")],
		}));
		spyFolderCreate(client, invalidFolderCreateSpy);
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "hero.png" });
		const input = await openNewFolderDialog(canvasElement);
		await userEvent.type(input, "   ");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		// ADM-MED-25.1
		expect(invalidFolderCreateSpy).not.toHaveBeenCalled();
		// ADM-MED-25.1
		expect(within(document.body).getByText("폴더 이름을 입력해 주세요.")).toBeInTheDocument();
		await userEvent.clear(input);
		await userEvent.type(input, "표지");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		await waitFor(() => {
			// ADM-MED-25.2
			expect(within(document.body).getByText("같은 이름의 폴더가 이미 있어요.")).toBeInTheDocument();
			// ADM-MED-25.2
			expect(input).toHaveValue("표지");
		});
	},
};

const slowCreateSpy = fn();
export const PreventDuplicateWriteClicks: Story = {
	name: "ADM-MED-26 쓰기 요청 진행 중에는 중복 클릭을 차단한다",
	render: () => {
		resetMediaPrefs();
		slowCreateSpy.mockReset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }));
		spyFolderCreate(client, slowCreateSpy, 180);
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "hero.png" });
		const input = await openNewFolderDialog(canvasElement);
		await userEvent.type(input, "새앨범");
		const submit = within(document.body).getByRole("button", { name: "만들기" });
		fireEvent.click(submit);
		fireEvent.click(submit);
		await waitFor(() => {
			// ADM-MED-26.1
			expect(canvas.getByRole("link", { name: "새앨범" })).toBeInTheDocument();
			// ADM-MED-26.1
			expect(slowCreateSpy).toHaveBeenCalledTimes(1);
		});
	},
};

export const FolderChangeClearsSelection: Story = {
	name: "ADM-MED-27 다른 폴더로 이동하면 이전 폴더의 다중 선택이 초기화된다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-cover", "표지")],
			media: [
				makeMedia("m-root", "root.png", { folderId: null }),
				makeMedia("m-cover", "cover.png", { folderId: "f-cover" }),
			],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("checkbox", { name: "root.png 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await userEvent.click(canvas.getByRole("link", { name: "표지" }));
		await waitFor(() => {
			// ADM-MED-27.1
			expect(canvas.getByRole("link", { name: "cover.png" })).toBeInTheDocument();
			// ADM-MED-27.1
			expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).not.toBeInTheDocument();
		});
	},
};

export const EscapeOrderSelectionThenPanel: Story = {
	name: "ADM-MED-28 Escape를 누르면 다중 선택 해제 뒤 상세 패널을 순서대로 닫는다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			media: [makeMedia("m-hero", "hero.png")],
		}));
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("checkbox", { name: "hero.png 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			// ADM-MED-28.1
			expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).not.toBeInTheDocument();
			// ADM-MED-28.1
			expect(canvasElement.querySelector('[data-slot="floating-panel"]')).not.toBeNull();
		});
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			// ADM-MED-28.2
			expect(canvasElement.querySelector('[data-slot="floating-panel"]')).toBeNull();
		});
	},
};

const escapeCancelRenameSpy = fn();
export const RegressionEscapeCancelsRename: Story = {
	name: "회귀: 상세 패널 파일명 입력에서 Escape를 누르면 저장하지 않고 원래 이름으로 되돌린다",
	render: () => {
		resetMediaPrefs();
		escapeCancelRenameSpy.mockReset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-hero", "hero.png")] }));
		spyMediaUpdate(client, escapeCancelRenameSpy);
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const input = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.type(input, "-edited{Escape}");
		await waitFor(() => {
			expect(input).toHaveValue("hero");
			expect(escapeCancelRenameSpy).not.toHaveBeenCalled();
			expect(canvas.getByRole("link", { name: "hero.png" })).toBeInTheDocument();
		});
	},
};

let releaseSlowUpload: () => void = () => {};
export const RegressionFolderCreateDuringUpload: Story = {
	name: "회귀: 업로드가 진행되는 동안에도 새 폴더를 만들 수 있다",
	render: () => {
		resetMediaPrefs();
		const gate = new Promise<void>((resolve) => {
			releaseSlowUpload = resolve;
		});
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "hero.png")] }));
		const transport: UploadTransport = async () => {
			await gate;
		};
		return <MediaStoryHarness client={client} uploadTransport={transport} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("link", { name: "hero.png" });
		const fileInput = canvasElement.querySelector<HTMLInputElement>('input[type="file"][aria-label="올리기"]');
		if (!fileInput) throw new Error("upload input missing");
		await userEvent.upload(fileInput, makeRealPngFile("slow.png"));
		await waitFor(() => expect(canvas.getByRole("button", { name: "올리기" })).toBeDisabled());

		const input = await openNewFolderDialog(canvasElement);
		await userEvent.type(input, "업로드중폴더");
		const submit = within(document.body).getByRole("button", { name: "만들기" });
		expect(submit).toBeEnabled();
		await userEvent.click(submit);
		await waitFor(() => expect(canvas.queryByRole("link", { name: "업로드중폴더" })).not.toBeNull());
		expect(canvas.getByRole("button", { name: "올리기" })).toBeDisabled();

		releaseSlowUpload();
		await waitFor(() => expect(canvas.getByRole("link", { name: "slow.png" })).toBeInTheDocument());
	},
};

export const RegressionRenameShowsServerReason: Story = {
	name: "회귀: 파일 이름 저장이 서버에서 거절되면 그 이유를 보인다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ media: [makeMedia("m-hero", "hero.png")] }), {
			failOn: { "media.update": "BAD_REQUEST" },
		});
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await renameOpenFile(canvasElement, "cover");
		await waitFor(() => expect(canvas.queryByText("보낸 값이 맞지 않아요.")).not.toBeNull());
	},
};

export const RegressionFolderMoveConflictReason: Story = {
	name: "회귀: 폴더를 같은 이름의 폴더가 있는 곳으로 옮기면 같은 이름의 폴더가 있다고 알린다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [
				makeMediaFolder("f-cover", "표지"),
				makeMediaFolder("f-docs", "문서"),
				makeMediaFolder("f-docs-cover", "표지", "f-docs"),
			],
			media: [makeMedia("m-1", "hero.png")],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const dialog = await openMoveDialog(canvasElement, "표지");
		await userEvent.click(within(dialog).getByRole("button", { name: "문서" }));
		await waitFor(() => expect(canvas.queryByText("같은 이름의 폴더가 이미 있어요.")).not.toBeNull());
	},
};

export const RegressionRestoredFileOpensOnFirstClick: Story = {
	name: "회귀: 상세를 연 파일을 휴지통으로 보내고 되돌리면, 첫 클릭에 상세가 열린다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			media: [makeMedia("m-hero", "hero.png"), makeMedia("m-other", "other.png", { hoursAgo: 2 })],
		}));
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const panel = () => canvasElement.querySelector<HTMLElement>('[data-slot="floating-panel"]');
		await canvas.findByRole("heading", { name: "hero.png" });
		await userEvent.click(within(panel() as HTMLElement).getByRole("button", { name: "더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await waitFor(() => expect(panel()).toBeNull());
		await userEvent.click(await canvas.findByRole("button", { name: "되돌리기" }));
		await canvas.findByText("되돌렸어요");

		await userEvent.click(await canvas.findByRole("link", { name: "hero.png" }));
		await waitFor(() => expect(canvas.queryByRole("heading", { name: "hero.png" })).not.toBeNull());
	},
};

export const RegressionFileRestoredWithFolderOpens: Story = {
	name: "회귀: 폴더를 휴지통으로 보내 사라진 파일을 열어 본 뒤 폴더를 되돌리면, 그 파일의 첫 클릭에 상세가 열린다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-docs", "문서")],
			media: [makeMedia("m-inside", "inside.png", { folderId: "f-docs" })],
		}));
		return <MediaStoryHarness client={client} initialFile="m-inside" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		// 최상위에서 폴더 안 파일의 상세를 연 채로 그 폴더를 보낸다.
		await canvas.findByRole("heading", { name: "inside.png" });
		await userEvent.click(canvas.getByRole("button", { name: "문서 더보기" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await userEvent.click(
			within(await within(document.body).findByRole("alertdialog")).getByRole("button", { name: "휴지통으로" }),
		);
		const undo = await canvas.findByRole("button", { name: "되돌리기" });
		await waitFor(() => expect(canvas.queryByRole("heading", { name: "inside.png" })).toBeNull());
		await userEvent.click(undo);
		await canvas.findByText("되돌렸어요");

		await userEvent.click(await canvas.findByRole("link", { name: "문서" }));
		await userEvent.click(await canvas.findByRole("link", { name: "inside.png" }));
		await waitFor(() => expect(canvas.queryByRole("heading", { name: "inside.png" })).not.toBeNull());
	},
};

let finishUpload: () => void = () => {};
/** 시험이 `finishUpload`를 부를 때까지 올리기가 끝나지 않는 화면. */
function renderHeldUpload() {
	resetMediaPrefs();
	const gate = new Promise<void>((resolve) => {
		finishUpload = resolve;
	});
	const client = createStoryClient(() => ({ media: [makeMedia("m-hero", "hero.png")] }));
	return <MediaStoryHarness client={client} uploadTransport={() => gate} />;
}

/** 올리기를 시작하고 `hero.png`를 휴지통으로 보낸 뒤, 되돌리기가 떠 있을 때 올리기를 끝낸다. */
async function finishUploadUnderUndo(canvasElement: HTMLElement) {
	const canvas = within(canvasElement);
	await canvas.findByRole("link", { name: "hero.png" });
	const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"][aria-label="올리기"]');
	if (!input) throw new Error("upload input missing");
	await userEvent.upload(input, makeRealPngFile("slow.png"));
	await userEvent.click(canvas.getByRole("button", { name: "hero.png 더보기" }));
	await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
	await canvas.findByRole("button", { name: "되돌리기" });
	finishUpload();
	await canvas.findByRole("link", { name: "slow.png" });
	await waitFor(() => {
		if (canvas.getByRole("button", { name: "올리기" }).matches(":disabled")) throw new Error("아직 올리는 중이다");
	});
	return canvas;
}

export const RegressionUploadResultWaitsForUndo: Story = {
	name: "회귀: 되돌리기가 떠 있을 때 올리기가 끝나면, 되돌린 결과까지 보인 뒤에 올린 결과를 알린다",
	render: renderHeldUpload,
	play: async ({ canvasElement }) => {
		const canvas = await finishUploadUnderUndo(canvasElement);
		expect([canvas.queryByRole("button", { name: "되돌리기" }) !== null, canvas.queryByText(/올렸어요/)]).toEqual([
			true,
			null,
		]);
		await userEvent.click(canvas.getByRole("button", { name: "되돌리기" }));
		await canvas.findByText("되돌렸어요");
		await canvas.findByRole("link", { name: "hero.png" });
		await canvas.findByText(/올렸어요/, undefined, { timeout: 6000 });
		expect(canvas.queryByRole("button", { name: "되돌리기" })).toBeNull();
	},
};

export const RegressionUploadResultAfterUndoTimeout: Story = {
	name: "회귀: 되돌리기를 누르지 않으면 그 알림이 시간이 지나 닫힌 뒤에 올린 결과를 알린다",
	render: renderHeldUpload,
	play: async ({ canvasElement }) => {
		const canvas = await finishUploadUnderUndo(canvasElement);
		expect(canvas.queryByRole("button", { name: "되돌리기" })).not.toBeNull();
		await canvas.findByText(/올렸어요/, undefined, { timeout: 6000 });
		expect(canvas.queryByRole("button", { name: "되돌리기" })).toBeNull();
	},
};

const missingFolderRedirectSpy = fn();
function RefetchFolderHarness({ client }: { client: MemoryClient }) {
	const [search, setSearch] = useState<MediaSearchState>({});
	const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } }));
	return (
		<I18nProvider language="ko">
			<QueryClientProvider client={qc}>
				<AdminClientProvider client={client} transport={memoryTransport}>
					<div className="flex h-screen flex-col">
						<button type="button" onClick={() => setSearch({ folder: "f-new" })}>
							새 폴더 주소로 열기
						</button>
						<MediaPage
							key={search.folder ?? "root"}
							folder={search.folder}
							file={search.file}
							onSearchChange={(next) => {
								if (next.folder === undefined) missingFolderRedirectSpy(next);
								setSearch(next);
							}}
						/>
					</div>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

/** 다른 탭이 그사이 만든 폴더 `f-new`: 두 번째 읽기부터 보이고, `delayMs` 늦게 온다. */
function folderAppearsOnRefetch(client: MemoryClient, delayMs: number, onArrived?: () => void) {
	const origList = client.folders.list;
	let calls = 0;
	client.folders.list = async (input) => {
		calls += 1;
		if (calls === 1) return origList(input);
		client.updateSnapshot((prev) =>
			prev.folders.some((item) => item.id === "f-new")
				? prev
				: { ...prev, folders: [...prev.folders, makeMediaFolder("f-new", "새 폴더")] },
		);
		await new Promise((resolve) => setTimeout(resolve, delayMs));
		const result = await origList(input);
		onArrived?.();
		return result;
	};
}

/** 최상위가 그려진 뒤 `f-new` 폴더 주소로 간다. */
async function openNewFolderAddress(canvasElement: HTMLElement) {
	const canvas = within(canvasElement);
	await canvas.findByRole("link", { name: "root.png" });
	await userEvent.click(canvas.getByRole("button", { name: "새 폴더 주소로 열기" }));
}

const unknownFolderProgress = { mediaArrived: false, foldersArrived: false };

export const RegressionUnknownFolderShowsLoading: Story = {
	name: "회귀: 캐시에 없는 빈 폴더 주소로 열면, 폴더 목록을 다시 읽는 동안 빈 폴더 안내 대신 불러오는 중을 보인다",
	render: () => {
		resetMediaPrefs();
		missingFolderRedirectSpy.mockReset();
		unknownFolderProgress.mediaArrived = false;
		unknownFolderProgress.foldersArrived = false;
		const client = createStoryClient(() => ({ media: [makeMedia("m-root", "root.png")] }));
		folderAppearsOnRefetch(client, 600, () => {
			unknownFolderProgress.foldersArrived = true;
		});
		const origMedia = client.media.list;
		client.media.list = async (input) => {
			const result = await origMedia(input);
			if (input?.folder_id === "f-new") unknownFolderProgress.mediaArrived = true;
			return result;
		};
		return <RefetchFolderHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await openNewFolderAddress(canvasElement);
		// 폴더의 파일 목록은 왔고, 폴더 목록은 아직 다시 읽는 중이다.
		await waitFor(() => expect(unknownFolderProgress.mediaArrived).toBe(true));
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(unknownFolderProgress.foldersArrived).toBe(false);
		expect(canvas.queryByText("불러오는 중…")).toBeInTheDocument();
		expect(canvas.queryByText("아직 파일이 없어요")).not.toBeInTheDocument();
		await canvas.findByText("아직 파일이 없어요");
		expect(missingFolderRedirectSpy).not.toHaveBeenCalled();
	},
};

export const RegressionNoMissingFolderWhileRefetching: Story = {
	name: "회귀: 캐시된 폴더 목록에 없는 폴더 주소로 열어도, 다시 읽은 목록에 그 폴더가 있으면 최상위로 옮기지 않는다",
	render: () => {
		resetMediaPrefs();
		missingFolderRedirectSpy.mockReset();
		const client = createStoryClient(() => ({
			media: [makeMedia("m-root", "root.png"), makeMedia("m-inside", "inside.png", { folderId: "f-new" })],
		}));
		folderAppearsOnRefetch(client, 300);
		return <RefetchFolderHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await openNewFolderAddress(canvasElement);
		await waitFor(() => expect(canvas.queryByRole("link", { name: "inside.png" })).not.toBeNull());
		expect(missingFolderRedirectSpy).not.toHaveBeenCalled();
	},
};

export const RegressionFocusOutlineOnLinks: Story = {
	name: "회귀: 목록 보기의 파일 이름과 쓰는 곳 링크에 키보드 초점 선이 선다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			entries: [makePostEntry("e-1", "블로그 소개")],
			media: [
				makeMedia("m-hero", "hero.png", { uses: [{ source_kind: "entry", source_id: "e-1", field_path: "cover" }] }),
			],
		}));
		return <MediaStoryHarness client={client} onOpenEntry={fn()} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("radio", { name: "목록으로 보기" }));
		await waitFor(() => expect(canvas.getByRole("table")).toBeInTheDocument());
		const name = canvas.getByRole("link", { name: "hero.png" });
		expect(await keyboardFocus(name)).toEqual(OUTLINED);
		await userEvent.click(name);
		const panel = await waitFor(() => {
			const el = canvasElement.querySelector<HTMLElement>('[data-slot="floating-panel"]');
			if (!el) throw new Error("panel not open");
			return el;
		});
		expect(await keyboardFocus(await within(panel).findByRole("link", { name: "블로그 소개" }))).toEqual(OUTLINED);
	},
};

export const RegressionCanvasMenuOnFullPage: Story = {
	name: "회귀: 파일이 화면을 꽉 채워도 그리드와 목록의 왼쪽 여백을 우클릭하면 새 폴더 메뉴가 열린다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			media: Array.from({ length: 24 }, (_, index) => makeMedia(`m-${index}`, `file-${index}.png`)),
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		const openAtEdge = async () => {
			const link = await canvas.findByRole("link", { name: "file-0.png" });
			const box = link.closest('[data-slot="scroll-area-viewport"]')?.getBoundingClientRect();
			if (!box) throw new Error("스크롤 칸이 없다");
			const at = { clientX: box.left + 8, clientY: (box.top + box.bottom) / 2 };
			fireEvent.contextMenu(document.elementFromPoint(at.clientX, at.clientY) ?? document.body, at);
			const item = await within(document.body).findByRole("menuitem", { name: "새 폴더" });
			await waitFor(() => expect(item).toBeVisible());
			// 메뉴는 초점을 받은 뒤부터 Escape를 듣는다.
			await waitFor(() => {
				if (!item.closest('[role="menu"]')?.contains(document.activeElement))
					throw new Error("메뉴가 열리지 않았습니다");
			});
			await userEvent.keyboard("{Escape}");
			await waitForMenuClosed();
		};
		await openAtEdge();
		await userEvent.click(canvas.getByRole("radio", { name: "목록으로 보기" }));
		await canvas.findByRole("table");
		await openAtEdge();
	},
};

/** `휴지통으로`와 `되돌리기`가 이 파일에서만 실패하는 서버. */
const failsFor = (id: string) => (input: unknown) =>
	(input as { id: string }).id === id ? ("INTERNAL_ERROR" as const) : undefined;

/** `names`를 골라 일괄 작업 바의 `휴지통으로`를 누른다. */
async function trashPicked(canvasElement: HTMLElement, ...names: string[]) {
	const canvas = within(canvasElement);
	for (const name of names) await userEvent.click(await canvas.findByRole("checkbox", { name: `${name} 고르기` }));
	const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
	await userEvent.click(within(bar).getByRole("button", { name: "휴지통으로" }));
}

export const RegressionPartialTrashKeepsFailed: Story = {
	name: "회귀: 여러 파일 가운데 일부만 휴지통으로 가면 결과를 알리고, 남은 파일은 골라진 채 둔다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "ok.png"), makeMedia("m-2", "stuck.png")] }), {
			failOn: { "trash.move": failsFor("m-2") },
		});
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await trashPicked(canvasElement, "ok.png", "stuck.png");
		expect(await canvas.findByText("1건 완료, 1건 실패")).toBeVisible();
		await waitFor(() => expect(canvas.queryByRole("link", { name: "ok.png" })).toBeNull());
		expect(canvas.getByRole("checkbox", { name: "stuck.png 고르기" })).toBeChecked();
		await userEvent.click(canvas.getByRole("button", { name: "되돌리기" }));
		await canvas.findByRole("link", { name: "ok.png" });
	},
};

export const RegressionFailedTrashAndUndo: Story = {
	name: "회귀: 휴지통으로 보내기나 되돌리기가 모두 실패하면 그 이유를 알리고 된 것처럼 보이지 않는다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({ media: [makeMedia("m-1", "ok.png"), makeMedia("m-2", "stuck.png")] }), {
			failOn: { "trash.move": failsFor("m-2"), "trash.restore": "NOT_FOUND" },
		});
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await trashPicked(canvasElement, "stuck.png");
		expect(await canvas.findByText("서버에 닿지 못했어요. 다시 시도해 주세요.")).toBeVisible();
		expect(canvas.queryByRole("button", { name: "되돌리기" })).toBeNull();
		expect(canvas.getByRole("checkbox", { name: "stuck.png 고르기" })).toBeChecked();
		await userEvent.click(canvas.getByRole("checkbox", { name: "stuck.png 고르기" }));
		await trashPicked(canvasElement, "ok.png");
		await userEvent.click(await canvas.findByRole("button", { name: "되돌리기" }));
		expect(await canvas.findByText("찾을 수 없어요.")).toBeVisible();
		expect(canvas.queryByRole("link", { name: "ok.png" })).toBeNull();
	},
};

const composingSpy = fn();
export const RegressionComposingEnterDoesNotSubmit: Story = {
	name: "회귀: 한글을 조합하는 중에 누른 Enter는 파일 이름을 저장하지도, 검색하지도, 폴더를 만들지도 않는다",
	render: () => {
		resetMediaPrefs();
		composingSpy.mockReset();
		const client = createStoryClient(() => ({ media: [makeMedia("m-hero", "hero.png")] }));
		spyMediaUpdate(client, composingSpy);
		spyFolderCreate(client, composingSpy);
		return <MediaStoryHarness client={client} initialFile="m-hero" />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const composingEnter = { key: "Enter", keyCode: 229, isComposing: true };
		const name = await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.type(name, "표");
		expect(fireEvent.keyDown(name, composingEnter)).toBe(true);
		expect(name).toHaveFocus();
		expect(composingSpy).not.toHaveBeenCalled();
		const search = canvas.getByRole("searchbox");
		await userEvent.type(search, "없는 파");
		// 기본 동작(폼 제출)을 막았으면 `false`다.
		expect(fireEvent.keyDown(search, composingEnter)).toBe(false);
		const folder = await openNewFolderDialog(canvasElement);
		await userEvent.type(folder, "표");
		expect(fireEvent.keyDown(folder, composingEnter)).toBe(false);
		// 이름 칸을 떠나면 저장되는 것은 원래 동작이다. 검색은 걸리지 않아 파일이 그대로 보인다.
		expect(canvas.queryByRole("link", { name: "hero표.png", hidden: true })).not.toBeNull();
		expect(composingSpy.mock.calls.filter(([input]) => "name" in input)).toEqual([]);
	},
};

export const RegressionMediaBulkContextMenu: Story = {
	name: "회귀: 미디어 표에서 행 Shift+클릭으로 상세를 열지 않고 다중 선택해 우클릭으로 휴지통에 보낸다",
	render: () => {
		resetMediaPrefs();
		localStorage.setItem("monti.admin.mediaView", JSON.stringify({ view: "list" }));
		const client = createStoryClient(() => ({
			media: [
				makeMedia("m-1", "one.png", { hoursAgo: 1 }),
				makeMedia("m-2", "two.png", { hoursAgo: 2 }),
				makeMedia("m-3", "three.png", { hoursAgo: 3 }),
			],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvasElement, userEvent: user }) => {
		const canvas = within(canvasElement);
		const firstLink = await canvas.findByRole("link", { name: "one.png" });
		await user.click(canvas.getByRole("checkbox", { name: "one.png 고르기" }));
		await shiftClick(user, canvas.getByRole("link", { name: "two.png" }));
		expect(canvas.queryByRole("button", { name: "상세 닫기" })).toBeNull();
		fireEvent.contextMenu(firstLink.closest("tr") as HTMLElement);
		await user.click(await within(document.body).findByRole("menuitem", { name: "2개 휴지통으로" }));
		await waitFor(() => expect(canvas.queryByRole("link", { name: "two.png" })).toBeNull());
		expect(canvas.getByRole("link", { name: "three.png" })).toBeVisible();
	},
};

const pluginNavigate = fn<AdminAddress["navigate"]>();
/** `/cms`에 놓인 관리자의 주소. 이동은 기록만 한다. */
const pluginAddress: AdminAddress = { hrefOf: (path) => `/cms${path}`, navigate: pluginNavigate };

/** 플러그인 출처들이 쓰는 파일 하나를 연 미디어 화면. */
function renderPluginUses(plugins: readonly AdminPlugin[], uses: Omit<MediaDetail["uses"][number], "field_path">[]) {
	resetMediaPrefs();
	pluginNavigate.mockReset();
	const client = createStoryClient(() => ({
		media: [makeMedia("m-hero", "hero.png", { uses: uses.map((use) => ({ ...use, field_path: "body" })) })],
	}));
	return (
		<PluginsProvider plugins={plugins}>
			<AdminAddressContext value={pluginAddress}>
				<MediaStoryHarness client={client} initialFile="m-hero" />
			</AdminAddressContext>
		</PluginsProvider>
	);
}

/** 상세 패널의 `쓰는 곳` 구역. */
async function findUses(canvasElement: HTMLElement) {
	const heading = await within(canvasElement).findByRole("heading", { name: "쓰는 곳" });
	const section = heading.closest("section") as HTMLElement;
	await within(section).findByRole("list");
	return within(section);
}

const memoPlugin = defineAdminPlugin({
	name: "inbox",
	mediaUses: [
		{
			kind: "inbox",
			fallbackLabel: "인박스 조각",
			useResolve: (id) => (id === "i1" ? { label: "영감 메모", to: "/p/inbox/inbox?item=i1" } : null),
		},
	],
});

export const PluginUses: Story = {
	name: "ADM-MED-42 미디어 상세 패널의 쓰는 곳은 등록된 플러그인 출처를 제목과 안전한 링크로 표시하고 항목을 찾지 못하면 대체 이름을 보여 준다",
	render: () =>
		renderPluginUses(
			[memoPlugin],
			[
				{ source_kind: "inbox", source_id: "i1" },
				{ source_kind: "inbox", source_id: "i2" },
			],
		),
	play: async ({ canvasElement }) => {
		const uses = await findUses(canvasElement);
		const link = await uses.findByRole("link", { name: "영감 메모" });
		// ADM-MED-42.1
		expect([
			uses.queryByText("2") !== null,
			link.getAttribute("href"),
			uses.getAllByRole("listitem").map((row) => row.textContent),
			uses.getAllByRole("link").length,
		]).toEqual([true, "/cms/p/inbox/inbox?item=i1", ["영감 메모", "인박스 조각"], 1]);
		await userEvent.click(link);
		// ADM-MED-42.2
		expect(pluginNavigate.mock.calls.map(([to]) => to)).toEqual(["/p/inbox/inbox?item=i1"]);
	},
};

const riskyPlugins = [
	defineAdminPlugin({
		name: "inbox",
		mediaUses: [
			{
				kind: "inbox",
				fallbackLabel: "인박스 조각",
				useResolve: () => ({ label: "외부 링크", to: "https://evil.example" }),
			},
		],
	}),
	defineAdminPlugin({
		name: "broken",
		mediaUses: [
			{
				kind: "broken",
				fallbackLabel: "깨진 출처",
				useResolve: () => {
					throw new Error("EXPECTED_MEDIA_USE_ERROR");
				},
			},
		],
	}),
];

export const RiskyPluginUses: Story = {
	name: "ADM-MED-43 미디어 상세 패널의 쓰는 곳은 위험 주소·훅 예외·미등록 출처 종류가 섞여 있어도 패널을 깨뜨리지 않고 건수와 일치하게 격리 표시한다",
	parameters: ignoreCaughtError("EXPECTED_MEDIA_USE_ERROR"),
	render: () =>
		renderPluginUses(riskyPlugins, [
			{ source_kind: "inbox", source_id: "bad-url" },
			{ source_kind: "broken", source_id: "b1" },
			{ source_kind: "legacy", source_id: "l1" },
		]),
	play: async ({ canvasElement }) => {
		const uses = await findUses(canvasElement);
		const external = await uses.findByText("외부 링크");
		// ADM-MED-43.1
		expect([uses.queryByText("3") !== null, uses.getAllByRole("listitem").length]).toEqual([true, 3]);
		// ADM-MED-43.2
		expect([external.closest("a"), uses.queryByRole("link")]).toEqual([null, null]);
		// ADM-MED-43.3
		expect(uses.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["외부 링크", "깨진 출처", "legacy"]);
	},
};

const mediaRefresh = createBackgroundRefreshWitness({
	createClient: createStoryClient,
	cases: [
		{
			operation: "media.list",
			key: ["media", "batches"],
			rowName: "updated.png",
			recover: () => ({ media: [makeMedia("m-refetch", "updated.png", { folderId: "f-refetch" })] }),
		},
		{
			operation: "folders.list",
			key: ["folders", "list", "media"],
			folderName: "새 이름 폴더",
			recover: () => ({ folders: [makeMediaFolder("f-refetch", "새 이름 폴더")] }),
		},
		{ operation: "config.get", key: ["config", "get"] },
	],
	rowName: "old.png",
	folderName: "갱신 폴더",
	errorMessage: "미디어를 불러오지 못했어요",
	sceneRows: (title) => ({
		media: [makeMedia("m-refetch", title, { folderId: "f-refetch" })],
		folders: [makeMediaFolder("f-refetch", "갱신 폴더")],
	}),
	pagination: {
		firstName: "batch-1.png",
		seed: () => ({
			media: Array.from({ length: 180 }, (_, i) =>
				makeMedia(`page-${i + 1}`, `batch-${i + 1}.png`, { folderId: "f-refetch", hoursAgo: i + 1 }),
			),
		}),
	},
});

export const BackgroundRefetchFailure: Story = {
	name: "ADM-MED-44 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다",
	render: () => {
		resetMediaPrefs();
		return (
			<MediaStoryHarness
				client={mediaRefresh.setup()}
				initialFolder="f-refetch"
				onQueryClient={mediaRefresh.onQueryClient}
			/>
		);
	},
	play: async ({ canvas }) => {
		const { failures, recoveries, pagination } = await mediaRefresh.observe(canvas);
		// ADM-MED-44.1
		expect(failures).toEqual(mediaRefresh.expectedFailures);
		// ADM-MED-44.2
		expect(recoveries).toEqual(mediaRefresh.expectedRecoveries);
		// ADM-MED-44.3
		expect(pagination).toEqual({
			kept: true,
			paused: true,
			stale: true,
			bottomVisible: true,
			refetchedFirst: true,
			resumed: true,
		});
	},
};

const mediaMutationRefresh = createMutationRefreshWitness({
	createClient: (options) =>
		createStoryClient(
			() => ({
				media: [makeMedia("m-mutated", "옮길 파일.png"), makeMedia("m-kept", "남은 파일.png")],
			}),
			options,
		),
	method: "move",
	operation: "media.list",
	otherReads: ["config.get", "folders.list"],
	key: ["media", "batches"],
	id: "m-mutated",
	name: "옮길 파일.png",
	keepName: "남은 파일.png",
	feedback: (canvas) => canvas.queryByRole("button", { name: "되돌리기" }) !== null,
});

export const MutationRefetchFailure: Story = {
	name: "ADM-MED-46 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다",
	render: () => {
		resetMediaPrefs();
		return (
			<MediaStoryHarness client={mediaMutationRefresh.setup()} onQueryClient={mediaMutationRefresh.onQueryClient} />
		);
	},
	play: async ({ canvas }) => {
		const { failure, recovery } = await mediaMutationRefresh.observe(canvas);
		// ADM-MED-46.1
		expect(failure).toEqual(mediaMutationRefresh.expectedFailure);
		// ADM-MED-46.2
		expect(recovery).toEqual(mediaMutationRefresh.expectedRecovery);
	},
};

export const TouchGridActions: Story = {
	name: "ADM-MED-45 터치 화면에서도 미디어 그리드의 폴더·파일을 고르고 메뉴를 열 수 있다",
	render: () => {
		resetMediaPrefs();
		const client = createStoryClient(() => ({
			folders: [makeMediaFolder("f-docs", "문서")],
			media: [makeMedia("m-1", "hero.png")],
		}));
		return <MediaStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await withTouchOnly(async () => {
			const tiles = await touchTileActions(canvas, "문서", "hero.png");
			// ADM-MED-45.1
			expect(tiles.shown()).toEqual([true, true, true, true]);
			await tiles.select();
			// ADM-MED-45.2
			await waitFor(() =>
				expect({
					...tiles.selection(),
					detail: canvas.queryByRole("button", { name: "파일 상세 닫기" }),
				}).toEqual({ picked: ["true", "true"], count: "2개 선택", folder: true, detail: null }),
			);
			await tiles.openItemMenu();
			// ADM-MED-45.3
			expect(await within(document.body).findByRole("menuitem", { name: "폴더로 옮기기" })).toBeVisible();
		});
	},
};

let detailRefreshClient: MemoryClient;
let detailRefreshQueryClient: QueryClient;
let detailRefreshFails = false;
const detailRefreshCalls = fn();
const detailOtherReads = fn();

export const DetailRefetchFailure: Story = {
	name: "ADM-MED-47 파일 상세를 다시 읽지 못해도 이전에 읽은 정보를 볼 수 있다",
	render: () => {
		resetMediaPrefs();
		detailRefreshFails = false;
		detailRefreshCalls.mockClear();
		detailOtherReads.mockClear();
		detailRefreshClient = createStoryClient(() => ({ media: [makeMedia("m-detail", "hero.png")] }), {
			failOn: {
				"media.get": (input) => {
					detailRefreshCalls(input);
					return detailRefreshFails ? "INTERNAL_ERROR" : undefined;
				},
				"media.list": (input) => {
					detailOtherReads(input);
					return undefined;
				},
				"folders.list": (input) => {
					detailOtherReads(input);
					return undefined;
				},
				"config.get": (input) => {
					detailOtherReads(input);
					return undefined;
				},
			},
		});
		return (
			<MediaStoryHarness
				client={detailRefreshClient}
				initialFile="m-detail"
				onQueryClient={(qc) => {
					detailRefreshQueryClient = qc;
				}}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		const key = ["media", "detail", "m-detail"];
		await canvas.findByRole("textbox", { name: "이름" });
		await waitFor(() => {
			if (!detailRefreshQueryClient.getQueryData(key)) throw new Error("상세 응답이 아직 도착하지 않았다");
		});
		detailRefreshFails = true;
		await detailRefreshQueryClient.invalidateQueries({ queryKey: key, exact: true });
		const notice = "최신 파일 정보를 불러오지 못했어요. 이전 정보를 표시하고 있어요.";
		await canvas.findByText(notice);
		const element = canvasElement.querySelector<HTMLElement>('[data-slot="floating-panel"]');
		if (!element) throw new Error("상세 패널이 열리지 않았다");
		const panel = within(element);
		const name = panel.getByRole("textbox", { name: "이름" }) as HTMLInputElement;
		const retry = panel.getByRole("button", { name: "다시 시도" });
		// ADM-MED-47.1
		expect({
			name: name.value,
			disabled: name.disabled,
			preview: panel.queryByRole("img", { name: "hero.png" }) !== null,
			info: panel.queryByText(/1600×900/) !== null,
			mutationMenu: panel.queryByRole("button", { name: "더보기" }) !== null,
			retry: retry !== null,
		}).toEqual({ name: "hero", disabled: true, preview: true, info: true, mutationMenu: false, retry: true });
		const before = [detailRefreshCalls.mock.calls.length, detailOtherReads.mock.calls.length];
		detailRefreshFails = false;
		detailRefreshClient.updateSnapshot((base) => ({
			...base,
			media: [makeMedia("m-detail", "updated.png", { width: 800, height: 600 })],
		}));
		await userEvent.click(retry);
		await panel.findByRole("img", { name: "updated.png" });
		await waitFor(() => {
			if (name.value !== "updated" || name.disabled || panel.queryByText(notice))
				throw new Error("상세가 아직 갱신되지 않았다");
		});
		// ADM-MED-47.2
		expect({
			detailReads: detailRefreshCalls.mock.calls.length - before[0],
			otherReads: detailOtherReads.mock.calls.length - before[1],
			name: name.value,
			disabled: name.disabled,
			info: panel.queryByText(/800×600/) !== null,
			mutationMenu: panel.queryByRole("button", { name: "더보기" }) !== null,
			notice: panel.queryByText(notice) !== null,
		}).toEqual({
			detailReads: 1,
			otherReads: 0,
			name: "updated",
			disabled: false,
			info: true,
			mutationMenu: true,
			notice: false,
		});
	},
};
