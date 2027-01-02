import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { configure, expect, fireEvent, fn, mocked, screen, spyOn, userEvent, waitFor, within } from "storybook/test";
import type {
	CoreEntry as Entry,
	CoreFolder as Folder,
	PublicationState,
	Schema,
	CoreTemplate as Template,
} from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import type { AdminPlugin } from "../../../entities/plugin/plugin.ts";
import { PluginsProvider } from "../../../entities/plugin/ui/plugins-provider.tsx";
import {
	allLoaded,
	collectByScrolling,
	failBatchOnce,
	loadEveryBatch,
	loadMoreArea,
	scrollToEnd,
	waitForFailedBatch,
} from "../../../fixtures/batches.ts";
import { fixtureVersions, idOf } from "../../../fixtures/builders.ts";
import { shortDoc } from "../../../fixtures/docs.ts";
import { keyboardFocus, OUTLINED, TILE_RINGED, tileKeyboardFocus } from "../../../fixtures/keyboard-focus.ts";
import { deployPlugin } from "../../../fixtures/plugins.tsx";
import { overlayTextLayout, withTouchOnly } from "../../../fixtures/pointer-gesture.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { mutatedOutside, shiftClick, touchTileActions } from "../../../fixtures/selecting.ts";
import { observeDialogExit, stableDialogExit } from "../../../fixtures/story-actions.ts";
import { createBackgroundRefreshWitness, createMutationRefreshWitness } from "../../../fixtures/story-helpers.ts";
import {
	createMemoryClient,
	type MemoryClient,
	type MemoryClientOptions,
	memoryTransport,
} from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { publicationReview } from "../../../shared/api/publication-review.ts";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import type { ListSearch } from "../model/query.ts";
import { type CreateEntryRequest, ListPage, type OpenEntryRequest } from "./list-page.tsx";

// `findBy*`와 `waitFor`가 기다리는 최대 시간. 기본값 1초는 느린 CI에서 팝오버가 다 닫히기 전에 끝난다(편집 화면은 `story-harness.tsx`).
configure({ asyncUtilTimeout: 5000 });

const BASE_TIME = Date.UTC(2026, 11, 10, 9, 0);
/** 관계 필드와 그 필터가 가리키는 글의 id. 실제처럼 UUID여야 필터로 쓸 수 있다. */
const TAG = { design: idOf(1, 801), dev: idOf(1, 802), note: idOf(1, 803), news: idOf(1, 804) };
const SERIES = { start: idOf(1, 811), deep: idOf(1, 812) };

async function waitForMenuClosed() {
	await waitFor(() => {
		if (within(document.body).queryByRole("menu")) throw new Error("menu closing");
	});
}

/** 끝까지 내린 스크롤 칸에서 왼쪽 · 오른쪽 · 아래 여백의 한 점. */
function edgeSpots(scroller: HTMLElement) {
	scroller.scrollTop = scroller.scrollHeight;
	const { left, right, top, bottom } = scroller.getBoundingClientRect();
	const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
	return [
		{ clientX: left + 8, clientY: middle.y },
		{ clientX: right - 16, clientY: middle.y },
		{ clientX: middle.x, clientY: bottom - 8 },
	];
}

/** 화면의 한 점을 우클릭하면 템플릿 항목이 나오는지. 열린 메뉴는 닫는다. */
async function opensTemplateMenu(at: { clientX: number; clientY: number }): Promise<boolean> {
	fireEvent.contextMenu(document.elementFromPoint(at.clientX, at.clientY) ?? document.body, at);
	const item = await within(document.body)
		.findByRole("menuitem", { name: "공지 틀로 시작하기" })
		.catch(() => null);
	if (!item) return false;
	// 메뉴는 초점을 받은 뒤부터 Escape를 듣는다. 항목이 보이자마자 누르면 닫히지 않는다.
	await waitFor(() => {
		if (!item.closest('[role="menu"]')?.contains(document.activeElement)) throw new Error("메뉴가 열리지 않았습니다");
	});
	await userEvent.keyboard("{Escape}");
	await waitForMenuClosed();
	return true;
}

/** dnd-kit은 놓은 뒤 50ms 동안 클릭을 막는다. 끌어 놓기로 끝나는 스토리는 다음 스토리의 첫 클릭이 먹히지 않게 기다린다. */
const dragSettled = () => new Promise((resolve) => setTimeout(resolve, 60));

function dragRowToFolder(source: HTMLElement, target: HTMLElement) {
	const fromRect = source.getBoundingClientRect();
	const toRect = target.getBoundingClientRect();
	const startX = fromRect.left + fromRect.width / 2;
	const startY = fromRect.top + fromRect.height / 2;
	const endX = toRect.left + toRect.width / 2;
	const endY = toRect.top + toRect.height / 2;
	fireEvent.pointerDown(source, { bubbles: true, isPrimary: true, button: 0, clientX: startX, clientY: startY });
	fireEvent.pointerMove(document, {
		bubbles: true,
		isPrimary: true,
		button: 0,
		clientX: startX,
		clientY: startY - 10,
	});
	fireEvent.pointerMove(document, { bubbles: true, isPrimary: true, button: 0, clientX: endX, clientY: endY });
	fireEvent.pointerUp(document, { bubbles: true, isPrimary: true, button: 0, clientX: endX, clientY: endY });
}

/** 표에서 이름이 `name`인 줄의 칸을 열 이름으로 찾는다. */
function cellsOf(canvas: Pick<typeof screen, "getByRole" | "getAllByRole">, name: string): Record<string, HTMLElement> {
	const row = canvas.getByRole("link", { name }).closest("tr") as HTMLElement;
	const heads = canvas.getAllByRole("columnheader").map((head) => head.textContent?.trim() ?? "");
	return Object.fromEntries(
		within(row)
			.getAllByRole("cell")
			.flatMap((cell, index) => (heads[index] ? [[heads[index], cell]] : [])),
	);
}

const cellTexts = (canvas: Pick<typeof screen, "getByRole" | "getAllByRole">, name: string) =>
	Object.fromEntries(Object.entries(cellsOf(canvas, name)).map(([head, cell]) => [head, cell.textContent]));

function makeBlogSchema(locales: string[]): Schema {
	return {
		locales,
		collections: {
			posts: {
				label: "글",
				body: true,
				fields: {
					title: { type: "text", label: "제목", required: true },
					summary: { type: "text", label: "요약" },
					cover: { type: "media", label: "대표 이미지" },
					tags: { type: "relation", to: "tags", many: true, label: "태그" },
					series: { type: "relation", to: "series", label: "시리즈" },
				},
			},
			tags: {
				label: "태그",
				fields: { name: { type: "text", label: "이름", required: true } },
			},
			series: {
				label: "시리즈",
				fields: { name: { type: "text", label: "이름", required: true } },
			},
		},
	};
}

function makeFolder(id: string, name: string, parentId: string | null = null): Folder {
	return {
		id,
		scope: "posts",
		name,
		parent_id: parentId,
		created_at: new Date(BASE_TIME),
	};
}

function makeEntry(
	id: string,
	title: string,
	options: {
		collection?: string;
		folderId?: string | null;
		locales?: Record<string, PublicationState>;
		sourceLocale?: string;
		tags?: string[];
		series?: string;
		hoursAgo?: number;
		slug?: string;
	} = {},
): Entry {
	const collection = options.collection ?? "posts";
	const sourceLocale = options.sourceLocale ?? "ko";
	const locales = options.locales ?? { ko: "published" };
	const at = new Date(BASE_TIME - (options.hoursAgo ?? 1) * 3_600_000);
	const fields: Record<string, unknown> =
		collection === "posts"
			? {
					title,
					summary: title ? `${title} 요약 문장입니다.` : "",
					tags: options.tags ?? [],
					series: options.series ?? "",
				}
			: { name: title };
	return {
		id,
		collection,
		locale: sourceLocale,
		source_locale: sourceLocale,
		folder_id: options.folderId ?? null,
		slug: options.slug ?? id,
		published_at: Object.values(locales).some((st) => st !== "draft") ? at : null,
		published_updated_at: Object.values(locales).some((st) => st !== "draft") ? at : null,
		created_at: at,
		updated_at: at,
		...fixtureVersions(Object.values(locales).some((st) => st !== "draft")),
		locales,
		fields,
	};
}

function makeTagAndSeries(): Entry[] {
	return [
		makeEntry(TAG.design, "디자인", { collection: "tags", locales: { ko: "published" }, hoursAgo: 1 }),
		makeEntry(TAG.dev, "개발", { collection: "tags", locales: { ko: "published" }, hoursAgo: 2 }),
		makeEntry(TAG.note, "메모", { collection: "tags", locales: { ko: "draft" }, hoursAgo: 3 }),
		makeEntry(SERIES.start, "입문", { collection: "series", locales: { ko: "published" }, hoursAgo: 1 }),
		makeEntry(SERIES.deep, "심화", { collection: "series", locales: { ko: "published" }, hoursAgo: 2 }),
	];
}

function createStoryClient(
	setup: (base: Fixtures) => Partial<Fixtures>,
	options: MemoryClientOptions = {},
): MemoryClient {
	const client = createMemoryClient({ scenario: "empty", ...options });
	client.updateSnapshot((prev) => ({
		...prev,
		schema: makeBlogSchema(["ko", "en", "ja", "de"]),
		entries: [],
		folders: [],
		templates: [],
		...setup(prev),
	}));
	return client;
}

interface StoryHarnessProps {
	client?: MemoryClient;
	collection?: string;
	/** 목록을 여는 주소 조건. */
	initialSearch?: ListSearch;
	onSearchChange?: (next: ListSearch) => void;
	onQueryClient?: (queryClient: QueryClient) => void;
	allowSwitchCollection?: boolean;
	onOpenEntry?: (req: OpenEntryRequest) => void;
	onCreateEntry?: (req: CreateEntryRequest) => void;
	plugins?: readonly AdminPlugin[];
	/** 창 크기와 상관없이 800×720에 띄운다. 화면에 드는 줄 수가 달라지지 않게 한다. */
	fixedFrame?: boolean;
}

function ListStoryHarness({
	client,
	collection = "posts",
	initialSearch = {},
	onSearchChange,
	onQueryClient,
	allowSwitchCollection = false,
	onOpenEntry,
	onCreateEntry,
	plugins = [],
	fixedFrame = false,
}: StoryHarnessProps) {
	const [activeCollection, setActiveCollection] = useState(collection);
	// 주소 역할: 컬렉션을 바꾸면 검색값을 비운다.
	const [search, setSearch] = useState<ListSearch>(initialSearch);
	const switchCollection = (next: string) => {
		setActiveCollection(next);
		setSearch({});
	};
	const [fallbackClient] = useState(() => client ?? createStoryClient(() => ({})));
	const [queryClient] = useState(
		() =>
			new QueryClient({
				defaultOptions: { queries: { retry: false, staleTime: 0 } },
			}),
	);

	onQueryClient?.(queryClient);
	return (
		<QueryClientProvider client={queryClient}>
			<I18nProvider language="ko">
				<AdminClientProvider client={client ?? fallbackClient} transport={memoryTransport}>
					<div className={fixedFrame ? "flex h-180 w-200 flex-col" : "flex h-screen flex-col"}>
						{allowSwitchCollection ? (
							<div className="flex items-center gap-2 border-line-soft border-b bg-block px-4 py-2">
								<button
									type="button"
									onClick={() => switchCollection("posts")}
									className="state-layer rounded-control px-2 py-1 text-ink text-type-caption"
								>
									컬렉션:글
								</button>
								<button
									type="button"
									onClick={() => switchCollection("tags")}
									className="state-layer rounded-control px-2 py-1 text-ink text-type-caption"
								>
									컬렉션:태그
								</button>
							</div>
						) : null}
						<div className="min-h-0 flex-1">
							<PluginsProvider plugins={plugins}>
								<ListPage
									collection={activeCollection}
									{...search}
									onSearchChange={(next) => {
										onSearchChange?.(next);
										setSearch(next);
									}}
									onOpenEntry={onOpenEntry}
									onCreateEntry={onCreateEntry}
								/>
							</PluginsProvider>
						</div>
					</div>
				</AdminClientProvider>
			</I18nProvider>
		</QueryClientProvider>
	);
}

const meta = {
	title: "Tests/List",
	component: ListStoryHarness,
	parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ListStoryHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MultilingualDefault: Story = {
	name: "ADM-LST-1 다국어 사이트 기본 목록에서 스키마 열과 폴더 행, 상태 줄의 언어 메뉴를 표시한다",
	render: () => {
		localStorage.clear();
		const entries: Entry[] = [
			...makeTagAndSeries(),
			...Array.from({ length: 9 }, (_, i) =>
				makeEntry(`p-${i + 1}`, `블로그 글 ${i + 1}`, {
					locales: { ko: i % 2 === 0 ? "published" : "draft", en: "draft" },
					tags: [TAG.design],
					series: SERIES.start,
					hoursAgo: i + 1,
				}),
			),
			makeEntry("p-10", "", { locales: { ko: "draft" }, hoursAgo: 10 }),
		];
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내"), makeFolder("f-news", "소식")],
			entries,
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		const heading = await canvas.findByRole("heading", { name: /^글/ });
		// ADM-LST-1.1
		expect(heading).toBeVisible();
		// ADM-LST-1.1
		await waitFor(() => expect(heading).toHaveTextContent("10편"));
		const header = heading.closest('[data-slot="page-header"]') as HTMLElement;
		// ADM-LST-1.2
		expect(within(header).queryByRole("button", { name: /^언어: / })).toBeNull();

		const guideRow = canvas.getByRole("link", { name: "안내" }).closest("tr");
		const newsRow = canvas.getByRole("link", { name: "소식" }).closest("tr");
		// ADM-LST-1.3
		expect(within(guideRow as HTMLElement).getByRole("checkbox", { name: "안내 고르기" })).toBeVisible();
		// ADM-LST-1.3
		expect(within(newsRow as HTMLElement).getByRole("checkbox", { name: "소식 고르기" })).toBeVisible();
		// ADM-LST-1.3
		expect(cellTexts(canvas, "안내")).toEqual({ 제목: "안내", 상태: "", 태그: "", 시리즈: "", 생성일: "" });

		const headers = canvas.getAllByRole("columnheader").map((el) => el.textContent?.trim() ?? "");
		// ADM-LST-1.4
		expect(headers.filter(Boolean)).toEqual(["제목", "상태", "태그", "시리즈", "생성일"]);
		// ADM-LST-1.4
		expect(headers.some((h) => h.includes("언어"))).toBe(false);
		// ADM-LST-1.4
		expect(canvas.getByRole("link", { name: "제목 없음" })).toBeVisible();

		const start = canvas.getByRole("button", { name: /^언어: / }).closest('[data-slot="status-bar-start"]');
		const localeMenu = within(start as HTMLElement).getByRole("button", { name: /^언어: / });
		// ADM-LST-1.5
		expect(localeMenu).toHaveTextContent("한국어");

		// ADM-LST-1.6
		expect(canvas.queryByRole("button", { name: /쪽에 보일 수|개씩/ })).toBeNull();
		// ADM-LST-1.7
		expect(canvas.queryByRole("button", { name: /이전 쪽|다음 쪽/ })).toBeNull();
	},
};

export const SingleLocaleTags: Story = {
	name: "ADM-LST-2 단일 언어 사이트의 짧은 컬렉션에서는 스키마에 맞는 열을 세우고 언어 메뉴와 미번역 필터를 숨긴다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			schema: makeBlogSchema(["ko"]),
			entries: Array.from({ length: 8 }, (_, i) =>
				makeEntry(`tag-${i + 1}`, `태그 ${i + 1}`, {
					collection: "tags",
					locales: { ko: "published" },
					hoursAgo: i + 1,
				}),
			),
		}));
		return <ListStoryHarness client={client} collection="tags" />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "태그 1" });
		const headers = canvas.getAllByRole("columnheader").map((el) => el.textContent?.trim() ?? "");
		// ADM-LST-2.1
		expect(headers.filter(Boolean)).toEqual(["이름", "상태", "주소", "생성일"]);

		// ADM-LST-2.2
		expect(canvas.queryByRole("button", { name: /^언어: / })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await waitFor(() => {
			// ADM-LST-2.2
			expect(within(document.body).getByRole("checkbox", { name: "초안" })).toBeVisible();
		});
		// ADM-LST-2.2
		expect(within(document.body).queryByRole("checkbox", { name: "미번역" })).toBeNull();
		await userEvent.keyboard("{Escape}");
	},
};

export const LocaleSwitchAndUntranslated: Story = {
	name: "ADM-LST-3 상태 줄의 언어 메뉴를 바꾸면 해당 언어 기준 목록으로 전환하고 번역이 없는 글은 미번역으로 구분한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			schema: makeBlogSchema(["ko", "en"]),
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-pub", "영문 발행 글", { locales: { ko: "published", en: "published" }, hoursAgo: 1 }),
				makeEntry("p-draft", "영문 초안 글", { locales: { ko: "published", en: "draft" }, hoursAgo: 2 }),
				makeEntry("p-untr", "한국어 전용 글", { locales: { ko: "published" }, hoursAgo: 3 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "한국어 전용 글" });
		await userEvent.click(canvas.getByRole("button", { name: /^언어: / }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "English" }));

		const untrRow = (await canvas.findByRole("link", { name: "한국어 전용 글" })).closest("tr") as HTMLElement;
		await waitFor(() => {
			// ADM-LST-3.1
			expect(within(untrRow).getByText("미번역")).toBeVisible();
		});
		// ADM-LST-3.1
		expect(within(untrRow).getByText("ko")).toBeVisible();
		const pubRow = canvas.getByRole("link", { name: "영문 발행 글" }).closest("tr") as HTMLElement;
		const draftRow = canvas.getByRole("link", { name: "영문 초안 글" }).closest("tr") as HTMLElement;
		// ADM-LST-3.1
		expect(within(pubRow).getByText("발행됨")).toBeVisible();
		// ADM-LST-3.1
		expect(within(draftRow).getByText("초안")).toBeVisible();

		await userEvent.click(within(untrRow).getByRole("button", { name: /더보기/ }));
		await within(document.body).findByRole("menuitem", { name: "복제" });
		// ADM-LST-3.2
		expect(within(document.body).queryByRole("menuitem", { name: "발행" })).toBeNull();
		// ADM-LST-3.2
		expect(within(document.body).queryByRole("menuitem", { name: "발행 취소" })).toBeNull();
		await userEvent.keyboard("{Escape}");

		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "미번역" }));
		await waitFor(() => {
			// ADM-LST-3.3
			expect(canvas.queryByRole("link", { name: "영문 발행 글" })).toBeNull();
		});
		// ADM-LST-3.3
		expect(canvas.getByRole("link", { name: "한국어 전용 글" })).toBeVisible();
	},
};

export const FolderNavigationAndJump: Story = {
	name: "ADM-LST-4 폴더 행과 헤더 브레드크럼·폴더 선택기로 폴더 안팎을 오간다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [
				makeFolder("f-guide", "안내", null),
				makeFolder("f-news", "소식", null),
				makeFolder("f-domestic", "국내", "f-guide"),
			],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-root", "루트 글", { folderId: null, hoursAgo: 1 }),
				makeEntry("p-guide", "안내 글", { folderId: "f-guide", hoursAgo: 2 }),
				makeEntry("p-news", "소식 글", { folderId: "f-news", hoursAgo: 3 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("link", { name: "안내" }));
		// ADM-LST-4.1
		expect(await canvas.findByRole("link", { name: "국내" })).toBeVisible();
		// ADM-LST-4.1
		expect(canvas.getByRole("link", { name: "안내 글" })).toBeVisible();
		// ADM-LST-4.1
		expect(canvas.queryByRole("link", { name: "루트 글" })).toBeNull();
		// ADM-LST-4.1
		expect(canvas.getByRole("button", { name: "안내" })).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "안내" }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "소식" }));
		// ADM-LST-4.2
		expect(await canvas.findByRole("link", { name: "소식 글" })).toBeVisible();
		// ADM-LST-4.2
		expect(canvas.getByRole("button", { name: "소식" })).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "글" }));
		// ADM-LST-4.3
		expect(await canvas.findByRole("link", { name: "루트 글" })).toBeVisible();
		// ADM-LST-4.3
		expect(canvas.getByRole("link", { name: "안내" })).toBeVisible();
		// ADM-LST-4.3
		expect(canvas.getByRole("button", { name: "글" })).toBeVisible();
	},
};

export const SearchAndColumnFilters: Story = {
	name: "ADM-LST-5 검색어와 열 헤더 필터로 컬렉션 전체에서 글을 거르고 개별 해제와 모두 지우기로 되돌린다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-match", "API 핵심 안내", {
					folderId: "f-guide",
					locales: { ko: "draft" },
					tags: [TAG.dev],
					series: SERIES.start,
					hoursAgo: 1,
				}),
				makeEntry("p-changed", "API 바뀐 안내", {
					locales: { ko: "changed" },
					tags: [TAG.dev],
					series: SERIES.start,
					hoursAgo: 2,
				}),
				makeEntry("p-pub-api", "API 발행 안내", {
					folderId: null,
					locales: { ko: "published" },
					tags: [TAG.dev],
					series: SERIES.start,
					hoursAgo: 2,
				}),
				makeEntry("p-other", "일상 메모", {
					folderId: null,
					locales: { ko: "draft" },
					tags: [TAG.note],
					series: SERIES.deep,
					hoursAgo: 3,
				}),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "안내" });
		const input = await canvas.findByPlaceholderText("검색");
		await userEvent.type(input, "API{Enter}");

		await waitFor(() => {
			// ADM-LST-5.1
			expect(canvas.queryByRole("link", { name: "안내" })).toBeNull();
			// ADM-LST-5.1
			expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("3편");
		});
		// ADM-LST-5.1
		expect(canvas.getByRole("link", { name: "API 핵심 안내" })).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "바뀜" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "초안" }));
		await userEvent.keyboard("{Escape}");
		await userEvent.click(canvas.getByRole("button", { name: "태그" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "개발" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "디자인" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "메모" }));
		await userEvent.keyboard("{Escape}");
		await userEvent.click(canvas.getByRole("button", { name: "시리즈" }));
		await userEvent.click(await within(document.body).findByRole("button", { name: "입문" }));

		// ADM-LST-5.2
		expect(await canvas.findByRole("button", { name: "상태 필터 지우기" })).toBeVisible();
		// ADM-LST-5.2
		expect(canvas.getByText("초안, 바뀜")).toBeVisible();
		// ADM-LST-5.2
		expect(canvas.getByText("개발, 디자인, 메모")).toBeVisible();
		// ADM-LST-5.2
		expect(canvas.getByRole("button", { name: "모두 지우기" })).toBeVisible();
		// ADM-LST-5.2
		expect(canvas.getByRole("link", { name: "API 핵심 안내" })).toBeVisible();
		// ADM-LST-5.2
		expect(canvas.getByRole("link", { name: "API 바뀐 안내" })).toBeVisible();
		// ADM-LST-5.2
		expect(canvas.queryByRole("link", { name: "API 발행 안내" })).toBeNull();
		// ADM-LST-5.2
		expect(canvas.queryByRole("link", { name: "일상 메모" })).toBeNull();

		await userEvent.click(canvas.getByRole("button", { name: "상태 필터 지우기" }));
		// ADM-LST-5.3
		await waitFor(() => expect(canvas.queryByRole("button", { name: "상태 필터 지우기" })).toBeNull());
		// ADM-LST-5.3
		expect(await canvas.findByRole("link", { name: "API 발행 안내" })).toBeVisible();
		// ADM-LST-5.3
		expect(canvas.getByText("개발, 디자인, 메모")).toBeVisible();
		// ADM-LST-5.3
		expect(canvas.getByRole("button", { name: "시리즈 필터 지우기" })).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "모두 지우기" }));
		// ADM-LST-5.4
		expect(await canvas.findByRole("link", { name: "안내" })).toBeVisible();
		// ADM-LST-5.4
		expect(canvas.getByRole("link", { name: "일상 메모" })).toBeVisible();
	},
};

export const SortAndSheetView: Story = {
	name: "ADM-LST-6 정렬 기준 전환과 목록·시트 보기 전환으로 목록을 탐색하고 보기 방식을 브라우저에 기억한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-1", "나무", { hoursAgo: 1 }),
				makeEntry("p-2", "가을", { hoursAgo: 2 }),
				makeEntry("p-3", "다리", { hoursAgo: 3 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const titles = () =>
			Array.from(canvasElement.querySelectorAll('tbody a[href^="#/c/posts/"]')).map((link) => link.textContent);
		const sorted = (name: string) => canvas.getByRole("columnheader", { name: new RegExp(name) }).ariaSort;
		await canvas.findByRole("link", { name: "나무" });

		await userEvent.click(canvas.getByRole("button", { name: "생성일" }));
		// ADM-LST-6.1
		await waitFor(() => expect([sorted("생성일"), titles()]).toEqual(["ascending", ["다리", "가을", "나무"]]));

		await userEvent.click(canvas.getByRole("button", { name: "제목" }));
		// ADM-LST-6.2
		await waitFor(() => expect([sorted("제목"), titles()]).toEqual(["ascending", ["가을", "나무", "다리"]]));

		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		const folderTile = (await canvas.findByRole("link", { name: "안내" })).closest('[data-slot="folder-tile"]');
		// ADM-LST-6.3
		expect(folderTile).not.toBeNull();
		// ADM-LST-6.4
		expect(canvasElement.querySelectorAll('[data-slot="sheet-entry-tile"]')).toHaveLength(3);
		// ADM-LST-6.5
		expect(JSON.parse(localStorage.getItem("monti.admin.listView") ?? "{}")).toMatchObject({ view: "sheet" });
	},
};

export const ColumnSettingsPersistence: Story = {
	name: "ADM-LST-7 열 설정 팝오버로 열의 표시·숨김·순서·초기화를 바꾸고 브라우저에 기억한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-1", "열 설정 테스트 글", { tags: [TAG.design], series: SERIES.start }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "열 설정 테스트 글" });
		await userEvent.click(canvas.getByRole("button", { name: "열 설정" }));
		const titleToggle = await within(document.body).findByRole("checkbox", { name: "제목" });
		// ADM-LST-7.1
		expect(titleToggle).toHaveAttribute("aria-disabled", "true");

		await userEvent.click(within(document.body).getByRole("checkbox", { name: "태그" }));
		await userEvent.click(within(document.body).getByRole("button", { name: "시리즈 열 앞으로" }));
		await waitFor(() => {
			const headers = canvas.getAllByRole("columnheader").map((el) => el.textContent?.trim() ?? "");
			// ADM-LST-7.2
			expect(headers.filter(Boolean)).toEqual(["제목", "상태", "시리즈", "생성일"]);
		});
		// ADM-LST-7.2
		expect(JSON.parse(localStorage.getItem("monti.admin.listColumns") ?? "{}").posts.hidden).toContain("tags");

		await userEvent.click(within(document.body).getByRole("button", { name: "초기화" }));
		await waitFor(() => {
			const headers = canvas.getAllByRole("columnheader").map((el) => el.textContent?.trim() ?? "");
			// ADM-LST-7.3
			expect(headers.filter(Boolean)).toEqual(["제목", "상태", "태그", "시리즈", "생성일"]);
		});
		await userEvent.keyboard("{Escape}");
	},
};

let lifecycleClient: MemoryClient;

export const CreateEntryAndFolderLifecycle: Story = {
	name: "ADM-LST-8 헤더 새 글 분할 버튼과 우클릭 ContextMenu로 새 글·템플릿 시작과 폴더 생성·이름 변경·휴지통 이동을 실행한다",
	args: {
		client: createStoryClient(() => ({})),
		onCreateEntry: fn(),
	},
	render: (args) => {
		localStorage.clear();
		const templates: Template[] = [
			{
				id: "tpl-notice",
				collection: "posts",
				name: "공지 틀",
				content: shortDoc("공지"),
				created_at: new Date(BASE_TIME),
				updated_at: new Date(BASE_TIME),
			},
		];
		lifecycleClient = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-1", "기존 글"),
				makeEntry("p-2", "안내 글", { folderId: "f-guide", locales: { ko: "published", en: "published" } }),
			],
			templates,
		}));
		spyOn(lifecycleClient.folders, "create");
		return <ListStoryHarness client={lifecycleClient} onCreateEntry={args.onCreateEntry} allowSwitchCollection />;
	},
	play: async ({ args, canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "기존 글" });
		await userEvent.click(canvas.getByRole("button", { name: "새 글" }));
		// ADM-LST-8.1
		expect(args.onCreateEntry).toHaveBeenLastCalledWith({
			collection: "posts",
			locale: "ko",
			folderId: null,
			templateId: undefined,
		});

		const canvasEl = canvasElement.querySelector('[data-slot="list-table-canvas"]') as HTMLElement;
		fireEvent.contextMenu(canvasEl);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "공지 틀로 시작하기" }));
		// ADM-LST-8.1
		expect(args.onCreateEntry).toHaveBeenLastCalledWith({
			collection: "posts",
			locale: "ko",
			folderId: null,
			templateId: "tpl-notice",
		});

		fireEvent.contextMenu(canvasEl);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "새 폴더" }));
		const nameInput = await within(document.body).findByLabelText("폴더 이름");
		await userEvent.type(nameInput, "  임시 폴더  ");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		// ADM-LST-8.2
		expect(await canvas.findByRole("link", { name: "임시 폴더" })).toBeVisible();

		const tempRow = canvas.getByRole("link", { name: "임시 폴더" }).closest("tr") as HTMLElement;
		fireEvent.contextMenu(tempRow);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "이름 바꾸기" }));
		const renameInput = await within(document.body).findByLabelText("폴더 이름");
		await userEvent.clear(renameInput);
		await userEvent.type(renameInput, "보관함");
		const renameDialog = await within(document.body).findByRole("dialog", { name: "폴더 이름 바꾸기" });
		const renameExit = await observeDialogExit(renameDialog, () =>
			userEvent.click(within(renameDialog).getByRole("button", { name: "저장" })),
		);
		// ADM-LST-8.3
		expect(await canvas.findByRole("link", { name: "보관함" })).toBeVisible();

		const archiveRow = canvas.getByRole("link", { name: "보관함" }).closest("tr") as HTMLElement;
		fireEvent.contextMenu(archiveRow);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		const trashDialog = await within(document.body).findByRole("alertdialog");
		const trashExit = await observeDialogExit(trashDialog, () =>
			userEvent.click(within(trashDialog).getByRole("button", { name: "휴지통으로" })),
		);
		await waitFor(() => {
			// ADM-LST-8.4
			expect(canvas.queryByRole("link", { name: "보관함" })).toBeNull();
		});

		const keyboard = import.meta.env.MODE === "test" ? (await import("vitest/browser")).userEvent : userEvent;
		const body = within(document.body);
		const openCreateMenu = async (primaryName: string) => {
			const primary = canvas.getByRole("button", { name: primaryName });
			const arrow = canvas.getByRole("button", { name: "더 많은 만들기 방법" });
			primary.focus();
			await keyboard.keyboard("{Tab}");
			// ADM-LST-8.5
			expect(arrow).toHaveFocus();
			await keyboard.keyboard("{Enter}");
			const menu = await body.findByRole("menu");
			await waitFor(() => {
				// ADM-LST-8.5
				expect(menu).toContainElement(document.activeElement as HTMLElement);
			});
			return { menu, arrow };
		};
		const dismiss = async (arrow: HTMLElement) => {
			await keyboard.keyboard("{Escape}");
			await waitForMenuClosed();
			await waitFor(() => {
				// ADM-LST-8.6
				expect(arrow).toHaveFocus();
			});
			// ADM-LST-8.6
			expect(args.onCreateEntry).toHaveBeenCalledTimes(2);
			// ADM-LST-8.6
			expect(lifecycleClient.folders.create).toHaveBeenCalledTimes(1);
		};

		const root = await openCreateMenu("새 글");
		// ADM-LST-8.5
		expect(
			within(root.menu)
				.getAllByRole("menuitem")
				.map((item) => item.textContent),
		).toEqual(["공지 틀로 시작하기", "새 폴더"]);
		await dismiss(root.arrow);

		await userEvent.click(canvas.getByRole("link", { name: "안내" }));
		const guide = await canvas.findByRole("link", { name: "안내 글" });
		fireEvent.contextMenu(guide.closest("tr") as HTMLElement);
		await userEvent.click(await body.findByRole("menuitem", { name: "휴지통으로" }));
		const nextConfirm = await body.findByRole("alertdialog");
		const confirmTitle = nextConfirm.querySelector('[data-slot="alert-dialog-title"]')?.textContent;
		const confirmNote = nextConfirm.querySelector('[data-slot="alert-dialog-description"]')?.textContent;
		await userEvent.click(within(nextConfirm).getByRole("button", { name: "취소" }));
		await waitFor(() => {
			if (nextConfirm.isConnected) throw new Error("확인 창이 아직 닫히지 않았다");
		});
		await userEvent.click(canvas.getByRole("button", { name: /^언어: / }));
		await userEvent.click(await body.findByRole("menuitemradio", { name: "English" }));
		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		await canvas.findByRole("link", { name: "안내 글" });
		const sheet = await openCreateMenu("새 글");
		const template = within(sheet.menu).getByRole("menuitem", { name: "공지 틀로 시작하기" });
		const folder = within(sheet.menu).getByRole("menuitem", { name: "새 폴더" });
		// ADM-LST-8.5
		expect(template).toBeVisible();
		// ADM-LST-8.5
		expect(folder).toBeVisible();
		await keyboard.keyboard("{Home}");
		await waitFor(() => {
			// ADM-LST-8.6
			expect(template).toHaveFocus();
		});
		await keyboard.keyboard("{Enter}");
		await waitFor(() => {
			// ADM-LST-8.6
			expect(args.onCreateEntry).toHaveBeenLastCalledWith({
				collection: "posts",
				locale: "en",
				folderId: "f-guide",
				templateId: "tpl-notice",
			});
		});
		await waitForMenuClosed();

		const again = await openCreateMenu("새 글");
		await keyboard.keyboard("{Home}");
		await keyboard.keyboard("{ArrowDown}");
		await waitFor(() => {
			// ADM-LST-8.6
			expect(within(again.menu).getByRole("menuitem", { name: "새 폴더" })).toHaveFocus();
		});
		await keyboard.keyboard("{Enter}");
		const createDialog = await body.findByRole("dialog", { name: "새 폴더 만들기" });
		const createLabel = within(createDialog).getByRole("button", { name: "만들기" }).textContent;
		// ADM-LST-8.7
		expect({ renameExit, trashExit, confirmTitle, confirmNote, createLabel }).toEqual({
			renameExit: stableDialogExit,
			trashExit: stableDialogExit,
			confirmTitle: "발행된 글을 휴지통으로 옮길까요?",
			confirmNote: "공개된 글이 사이트에서 내려가고 휴지통으로 옮겨져요.",
			createLabel: "만들기",
		});
		const folderName = await body.findByLabelText("폴더 이름");
		await userEvent.type(folderName, "  하위 폴더  ");
		await userEvent.click(body.getByRole("button", { name: "만들기" }));
		await canvas.findByRole("link", { name: "하위 폴더" });
		// ADM-LST-8.6
		expect(lifecycleClient.folders.create).toHaveBeenLastCalledWith({
			scope: "posts",
			name: "하위 폴더",
			parent_id: "f-guide",
		});

		await userEvent.click(canvas.getByRole("button", { name: "컬렉션:태그" }));
		await canvas.findByRole("link", { name: "디자인" });
		const tagMenu = await openCreateMenu("새 태그");
		// ADM-LST-8.5
		expect(
			within(tagMenu.menu)
				.getAllByRole("menuitem")
				.map((item) => item.textContent),
		).toEqual(["새 폴더"]);
		await keyboard.keyboard("{Home}");
		await keyboard.keyboard("{Enter}");
		const tagFolderName = await body.findByLabelText("폴더 이름");
		await waitFor(() => {
			// ADM-LST-8.5
			expect(tagFolderName).toBeVisible();
		});
		await userEvent.click(body.getByRole("button", { name: "취소" }));
	},
};

let rowPublicationClient: MemoryClient;

export const RowOpenAndPublicationActions: Story = {
	name: "ADM-LST-9 행 클릭으로 일반·미번역 글을 열고 우클릭·더보기 메뉴로 상태별 발행과 발행 취소를 실행한다",
	args: {
		client: createStoryClient(() => ({})),
		onOpenEntry: fn(),
	},
	render: (args) => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			schema: makeBlogSchema(["ko", "en"]),
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-draft", "초안 글", { locales: { ko: "draft", en: "draft" }, hoursAgo: 1 }),
				makeEntry("p-pub", "발행 글", { locales: { ko: "published", en: "published" }, hoursAgo: 2 }),
				makeEntry("p-chg", "바뀜 글", { locales: { ko: "changed", en: "changed" }, hoursAgo: 3 }),
				makeEntry("p-untr", "미번역 글", { locales: { ko: "published" }, hoursAgo: 4 }),
			],
		}));
		rowPublicationClient = client;
		spyOn(client.entries, "publish");
		spyOn(client.entries, "unpublish");
		return <ListStoryHarness client={client} onOpenEntry={args.onOpenEntry} />;
	},
	play: async ({ args, canvas }) => {
		await canvas.findByRole("link", { name: "초안 글" });
		await userEvent.click(canvas.getByRole("button", { name: /^언어: / }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "English" }));
		await waitFor(() => {
			const untrRow = canvas.getByRole("link", { name: "미번역 글" }).closest("tr") as HTMLElement;
			// ADM-LST-9.1
			expect(within(untrRow).getByText("미번역")).toBeVisible();
		});

		await userEvent.click(canvas.getByRole("link", { name: "초안 글" }));
		// ADM-LST-9.1
		expect(args.onOpenEntry).toHaveBeenLastCalledWith({ id: "p-draft", locale: "en", untranslated: false });
		await userEvent.click(canvas.getByRole("link", { name: "미번역 글" }));
		// ADM-LST-9.1
		expect(args.onOpenEntry).toHaveBeenLastCalledWith({ id: "p-untr", locale: "en", untranslated: true });

		const draftReview = publicationReview(
			await rowPublicationClient.entries.get({ id: "p-draft", locale: "en", draft: true }),
		);
		const draftRow = canvas.getByRole("link", { name: "초안 글" }).closest("tr") as HTMLElement;
		fireEvent.contextMenu(draftRow);
		await within(document.body).findByRole("menuitem", { name: "발행" });
		// ADM-LST-9.2
		expect(within(document.body).queryByRole("menuitem", { name: "발행 취소" })).toBeNull();
		await userEvent.click(within(document.body).getByRole("menuitem", { name: "발행" }));
		await waitFor(() => {
			// ADM-LST-9.3
			expect(within(draftRow).getByText("발행됨")).toBeVisible();
		});
		// ADM-LST-9.3
		expect(rowPublicationClient.entries.publish).toHaveBeenCalledWith(draftReview);
		await waitForMenuClosed();

		const pubReview = publicationReview(
			await rowPublicationClient.entries.get({ id: "p-pub", locale: "en", draft: true }),
		);
		const pubRow = canvas.getByRole("link", { name: "발행 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(pubRow).getByRole("button", { name: /더보기/ }));
		await within(document.body).findByRole("menuitem", { name: "발행 취소" });
		// ADM-LST-9.2
		expect(within(document.body).queryByRole("menuitem", { name: "발행" })).toBeNull();
		await userEvent.click(within(document.body).getByRole("menuitem", { name: "발행 취소" }));
		await waitFor(() => {
			// ADM-LST-9.3
			expect(within(document.body).getByText("발행을 취소할까요?")).toBeVisible();
		});
		await userEvent.click(within(document.body).getByRole("button", { name: "발행 취소" }));
		await waitFor(() => {
			// ADM-LST-9.3
			expect(within(pubRow).getByText("초안")).toBeVisible();
		});
		// ADM-LST-9.3
		expect(rowPublicationClient.entries.unpublish).toHaveBeenCalledWith(pubReview);
		await waitForMenuClosed();

		const chgRow = canvas.getByRole("link", { name: "바뀜 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(chgRow).getByRole("button", { name: /더보기/ }));
		await waitFor(() => {
			// ADM-LST-9.2
			expect(within(document.body).getByRole("menuitem", { name: "발행" })).toBeVisible();
			// ADM-LST-9.2
			expect(within(document.body).getByRole("menuitem", { name: "발행 취소" })).toBeVisible();
		});
		await userEvent.keyboard("{Escape}");
	},
};

export const DuplicateMoveAndDragDrop: Story = {
	name: "ADM-LST-10 더보기 메뉴와 드래그 앤 드롭으로 글 복제 및 글·폴더 이동을 실행한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내"), makeFolder("f-news", "소식"), makeFolder("f-memo", "메모")],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-a", "글 A", { hoursAgo: 1 }),
				makeEntry("p-b", "글 B", { hoursAgo: 2 }),
				makeEntry("p-c", "글 C", { hoursAgo: 3 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		const rowA = (await canvas.findByRole("link", { name: "글 A" })).closest("tr") as HTMLElement;
		await userEvent.click(within(rowA).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "복제" }));
		await waitFor(() => {
			// ADM-LST-10.1
			expect(canvas.getAllByRole("link", { name: "글 A" }).length).toBe(2);
		});
		await waitForMenuClosed();

		const rowB = canvas.getByRole("link", { name: "글 B" }).closest("tr") as HTMLElement;
		await userEvent.click(within(rowB).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "폴더로 옮기기" }));
		await userEvent.click(await within(document.body).findByRole("button", { name: "안내" }));
		await waitFor(() => {
			// ADM-LST-10.2
			expect(canvas.queryByRole("link", { name: "글 B" })).toBeNull();
			// ADM-LST-10.2
			expect(within(document.body).queryByRole("dialog")).toBeNull();
		});

		const newsRow = canvas.getByRole("link", { name: "소식" }).closest("tr") as HTMLElement;
		await userEvent.click(within(newsRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "폴더로 옮기기" }));
		await waitForMenuClosed();
		const moveDialog = await within(document.body).findByRole("dialog");
		await waitFor(() => {
			// ADM-LST-10.4
			expect(within(moveDialog).getByRole("button", { name: "소식" })).toBeDisabled();
		});
		await userEvent.click(within(moveDialog).getByRole("button", { name: "안내" }));
		await waitFor(() => {
			// ADM-LST-10.4
			expect(canvas.queryByRole("link", { name: "소식" })).toBeNull();
			// ADM-LST-10.4
			expect(within(document.body).queryByRole("dialog")).toBeNull();
		});

		const rowC = canvas.getByRole("link", { name: "글 C" }).closest("tr") as HTMLElement;
		const guideRow = canvas.getByRole("link", { name: "안내" }).closest("tr") as HTMLElement;
		dragRowToFolder(rowC, guideRow);
		await waitFor(() => {
			// ADM-LST-10.3
			expect(canvas.queryByRole("link", { name: "글 C" })).toBeNull();
		});

		const memoRow = canvas.getByRole("link", { name: "메모" }).closest("tr") as HTMLElement;
		dragRowToFolder(memoRow, canvas.getByRole("link", { name: "안내" }).closest("tr") as HTMLElement);
		await waitFor(() => {
			// ADM-LST-10.4
			expect(canvas.queryByRole("link", { name: "메모" })).toBeNull();
		});
	},
};

export const TrashUndoAndPublishedConfirm: Story = {
	name: "ADM-LST-11 글 휴지통 이동 시 발행본 유무에 따라 즉시 이동·되돌리기와 확인 다이얼로그를 구분한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			schema: makeBlogSchema(["ko", "en"]),
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-draft", "순수 초안", { locales: { ko: "draft", en: "draft" }, hoursAgo: 1 }),
				makeEntry("p-other-pub", "타언어 발행 글", { locales: { ko: "published", en: "draft" }, hoursAgo: 2 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "순수 초안" });
		await userEvent.click(canvas.getByRole("button", { name: /^언어: / }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "English" }));

		const draftRow = (await canvas.findByRole("link", { name: "순수 초안" })).closest("tr") as HTMLElement;
		await userEvent.click(within(draftRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-LST-11.1
			expect(canvas.queryByRole("link", { name: "순수 초안" })).toBeNull();
		});
		const undoBtn = await canvas.findByRole("button", { name: "되돌리기" });
		// ADM-LST-11.1
		expect(undoBtn).toBeVisible();

		await userEvent.click(undoBtn);
		// ADM-LST-11.2
		expect(await canvas.findByRole("link", { name: "순수 초안" })).toBeVisible();

		const pubRow = canvas.getByRole("link", { name: "타언어 발행 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(pubRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-LST-11.3
			expect(within(document.body).getByText("발행된 글을 휴지통으로 옮길까요?")).toBeVisible();
		});
		await userEvent.click(within(document.body).getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-LST-11.3
			expect(canvas.queryByRole("link", { name: "타언어 발행 글" })).toBeNull();
		});
	},
};

let bulkClient: MemoryClient | null = null;

const bulkReviews = (client: MemoryClient) =>
	Promise.all(
		["p-d1", "p-d2"].map(async (id) => publicationReview(await client.entries.get({ id, locale: "ko", draft: true }))),
	);

export const BulkActionsAndSelectAll: Story = {
	name: "ADM-LST-12 여러 글을 골라 일괄 폴더 이동·발행·발행 취소·휴지통 이동과 Shift 구간 선택·선택 해제를 수행한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-d1", "초안 1", { locales: { ko: "draft" }, hoursAgo: 1 }),
				makeEntry("p-d2", "초안 2", { locales: { ko: "draft" }, hoursAgo: 2 }),
				makeEntry("p-d3", "초안 3", { locales: { ko: "draft" }, hoursAgo: 3 }),
				makeEntry("p-p1", "발행 1", { locales: { ko: "published" }, hoursAgo: 4 }),
				makeEntry("p-p2", "발행 2", { locales: { ko: "published" }, hoursAgo: 5 }),
			],
		}));
		spyOn(client.entries, "publish");
		spyOn(client.entries, "unpublish");
		spyOn(client.entries, "update");
		spyOn(client.trash, "move");
		bulkClient = client;
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("link", { name: "초안 1" });
		if (!bulkClient) throw new Error("missing bulk client");
		const publicationReviews = await bulkReviews(bulkClient);
		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 1 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 2 고르기" }));
		// ADM-LST-12.1
		expect(canvas.getAllByRole("columnheader").flatMap((head) => within(head).queryAllByRole("checkbox"))).toEqual([]);
		// ADM-LST-12.1
		expect(canvas.getByText("2개 선택")).toBeVisible();
		// ADM-LST-12.1
		expect(canvas.getByRole("button", { name: "발행 취소" })).toBeDisabled();

		await userEvent.click(canvas.getByRole("button", { name: "발행" }));
		await waitFor(() => {
			// ADM-LST-12.2
			expect(canvas.queryByText("2개 선택")).toBeNull();
		});
		const row1 = canvas.getByRole("link", { name: "초안 1" }).closest("tr") as HTMLElement;
		const row2 = canvas.getByRole("link", { name: "초안 2" }).closest("tr") as HTMLElement;
		// ADM-LST-12.2
		expect(within(row1).getByText("발행됨")).toBeVisible();
		// ADM-LST-12.2
		expect(within(row2).getByText("발행됨")).toBeVisible();
		// ADM-LST-12.2
		expect(bulkClient?.entries.publish).toHaveBeenCalledWith(publicationReviews[0]);
		// ADM-LST-12.2
		expect(bulkClient?.entries.publish).toHaveBeenCalledWith(publicationReviews[1]);
		const unpublicationReviews = await bulkReviews(bulkClient);

		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 1 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 2 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "발행 취소" }));
		await waitFor(() => {
			// ADM-LST-12.2
			expect(within(document.body).getByText("발행을 취소할까요?")).toBeVisible();
		});
		await userEvent.click(within(document.body).getAllByRole("button", { name: "발행 취소" }).at(-1) as HTMLElement);
		await waitFor(() => {
			// ADM-LST-12.2
			expect(within(row1).getByText("초안")).toBeVisible();
			// ADM-LST-12.2
			expect(within(row2).getByText("초안")).toBeVisible();
		});
		// ADM-LST-12.2
		expect(bulkClient?.entries.unpublish).toHaveBeenCalledWith(unpublicationReviews[0]);
		// ADM-LST-12.2
		expect(bulkClient?.entries.unpublish).toHaveBeenCalledWith(unpublicationReviews[1]);

		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 1 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 2 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "폴더로 옮기기" }));
		const moveDialog = within(await within(document.body).findByRole("dialog"));
		await userEvent.click(moveDialog.getByRole("button", { name: "안내" }));
		await waitFor(() => {
			// ADM-LST-12.3
			expect(canvas.queryByRole("link", { name: "초안 1" })).toBeNull();
		});
		// ADM-LST-12.3
		expect(bulkClient?.entries.update).toHaveBeenCalledWith({ ids: ["p-d1", "p-d2"], folder_id: "f-guide" });
		// ADM-LST-12.3
		expect(canvas.queryByText("2개 선택")).toBeNull();

		await userEvent.click(canvas.getByRole("checkbox", { name: "초안 3 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "발행 1 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-LST-12.4
			expect(within(document.body).getByText("발행된 글을 휴지통으로 옮길까요?")).toBeVisible();
		});
		await userEvent.click(within(document.body).getAllByRole("button", { name: "휴지통으로" }).at(-1) as HTMLElement);
		await waitFor(() => {
			// ADM-LST-12.4
			expect(canvas.queryByRole("link", { name: "발행 1" })).toBeNull();
		});
		// ADM-LST-12.4
		expect(bulkClient?.trash.move).toHaveBeenCalledWith({ id: "p-d3" });
		// ADM-LST-12.4
		expect(bulkClient?.trash.move).toHaveBeenCalledWith({ id: "p-p1" });

		// 두 행 사이에 다른 행이 서도록 휴지통으로 보낸 두 편을 되돌린다.
		await userEvent.click(canvas.getByRole("button", { name: "되돌리기" }));
		await canvas.findByRole("link", { name: "발행 1" });
		await userEvent.click(canvas.getByRole("checkbox", { name: "안내 고르기" }));
		await shiftClick(userEvent, canvas.getByRole("checkbox", { name: "발행 2 고르기" }));
		// ADM-LST-12.5
		expect(
			["안내", "초안 3", "발행 1", "발행 2"].map((name) =>
				canvas.getByRole("checkbox", { name: `${name} 고르기` }).getAttribute("aria-checked"),
			),
		).toEqual(["true", "true", "true", "true"]);
		// ADM-LST-12.5
		expect(canvas.getByText("4개 선택")).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "고르기 풀기" }));
		// ADM-LST-12.5
		expect(canvas.queryByText(/개 선택$/)).toBeNull();
	},
};

export const LoadingStateTransition: Story = {
	name: "ADM-LST-13 조회 응답 지연 중 로딩 상태를 보여 주고 응답 도착 후 목록으로 전환한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(
			() => ({
				entries: [...makeTagAndSeries(), makeEntry("p-1", "지연 로드 글")],
			}),
			{ delayMs: { "entries.list": 180 } },
		);
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitFor(() => {
			// ADM-LST-13.1
			expect(canvasElement.querySelector('[data-slot="read-loading"]')).not.toBeNull();
		});
		// ADM-LST-13.2
		expect(await canvas.findByRole("link", { name: "지연 로드 글" })).toBeVisible();
	},
};

export const LoadErrorAndRetry: Story = {
	name: "ADM-LST-14 목록 조회가 실패하면 오류를 안내하고 다시 시도로 복구한다",
	render: () => {
		localStorage.clear();
		let failedOnce = false;
		const client = createStoryClient(
			() => ({
				entries: [...makeTagAndSeries(), makeEntry("p-1", "복구된 글")],
			}),
			{
				failOn: {
					"entries.list": (input) => {
						const req = input as { collection?: string } | undefined;
						if (req?.collection === "posts" && !failedOnce) {
							failedOnce = true;
							return "INTERNAL_ERROR";
						}
						return undefined;
					},
				},
			},
		);
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		// ADM-LST-14.1
		expect(await canvas.findByText("목록을 불러오지 못했어요")).toBeVisible();
		const retryBtn = canvas.getByRole("button", { name: "다시 시도" });
		// ADM-LST-14.1
		expect(retryBtn).toBeVisible();
		await userEvent.click(retryBtn);
		// ADM-LST-14.2
		expect(await canvas.findByRole("link", { name: "복구된 글" })).toBeVisible();
	},
};

export const EmptyCollectionState: Story = {
	name: "ADM-LST-15 비어 있는 컬렉션에서는 빈 상태 안내와 새 글 작성 행동을 보여 준다",
	args: {
		client: createStoryClient(() => ({})),
		onCreateEntry: fn(),
	},
	render: (args) => {
		localStorage.clear();
		const client = createStoryClient(() => ({ entries: makeTagAndSeries() }));
		return <ListStoryHarness client={client} onCreateEntry={args.onCreateEntry} />;
	},
	play: async ({ args, canvas }) => {
		// ADM-LST-15.1
		expect(await canvas.findByText("아직 글이 없어요")).toBeVisible();
		const createButtons = canvas.getAllByRole("button", { name: "새 글" });
		const emptyAction = createButtons.at(-1) as HTMLElement;
		// ADM-LST-15.1
		expect(emptyAction).toBeVisible();
		await userEvent.click(emptyAction);
		// ADM-LST-15.2
		expect(args.onCreateEntry).toHaveBeenCalledWith({
			collection: "posts",
			locale: "ko",
			folderId: null,
			templateId: undefined,
		});
	},
};

export const NoSearchMatchState: Story = {
	name: "ADM-LST-16 검색·필터 결과가 없으면 결과 없음 안내를 보여 주고 필터 지우기로 복구한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [...makeTagAndSeries(), makeEntry("p-1", "원래 있는 글")],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "원래 있는 글" });
		await userEvent.type(await canvas.findByPlaceholderText("검색"), "존재하지않는단어{Enter}");
		// ADM-LST-16.1
		expect(await canvas.findByText("맞는 글이 없어요")).toBeVisible();
		const clearBtn = canvas.getByRole("button", { name: "필터 지우기" });
		// ADM-LST-16.1
		expect(clearBtn).toBeVisible();
		await userEvent.click(clearBtn);
		// ADM-LST-16.2
		expect(await canvas.findByRole("link", { name: "원래 있는 글" })).toBeVisible();
	},
};

export const PublishRejectionHandling: Story = {
	name: "ADM-LST-17 서버가 단건·일괄 발행을 거절하면 오류와 성공·실패 건수를 안내하고 상태를 보존한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(
			() => ({
				entries: [
					...makeTagAndSeries(),
					makeEntry("p-ok", "정상 초안 글", { locales: { ko: "draft" }, hoursAgo: 1 }),
					makeEntry("p-bad", "필수값 누락 글", { locales: { ko: "draft" }, hoursAgo: 2 }),
				],
			}),
			{
				failOn: {
					"entries.publish": (input) =>
						(input as { id?: string } | undefined)?.id === "p-bad" ? "BAD_REQUEST" : undefined,
				},
			},
		);
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		const badRow = (await canvas.findByRole("link", { name: "필수값 누락 글" })).closest("tr") as HTMLElement;
		await userEvent.click(within(badRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "발행" }));
		// ADM-LST-17.1
		expect(await canvas.findByText("보낸 값이 맞지 않아요.")).toBeVisible();
		// ADM-LST-17.1
		expect(within(badRow).getByText("초안")).toBeVisible();

		await userEvent.click(canvas.getByRole("checkbox", { name: "정상 초안 글 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "필수값 누락 글 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "발행" }));
		// ADM-LST-17.2
		expect(await canvas.findByText("1건 완료, 1건 실패")).toBeVisible();
		const okRow = canvas.getByRole("link", { name: "정상 초안 글" }).closest("tr") as HTMLElement;
		// ADM-LST-17.2
		expect(within(okRow).getByText("발행됨")).toBeVisible();
		// ADM-LST-17.2
		expect(within(badRow).getByText("초안")).toBeVisible();
	},
};

export const FolderValidationAndConflict: Story = {
	name: "ADM-LST-18 폴더 생성·이름 변경에서 공백 입력을 거절하고 이름 중복 충돌 시 다이얼로그를 유지한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [...makeTagAndSeries(), makeEntry("p-1", "글 1")],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "안내" });
		const canvasEl = canvasElement.querySelector('[data-slot="list-table-canvas"]') as HTMLElement;
		fireEvent.contextMenu(canvasEl);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "새 폴더" }));
		const nameInput = await within(document.body).findByLabelText("폴더 이름");
		await userEvent.type(nameInput, "   ");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		// 창은 투명한 채로 떠서 서서히 나타나므로, 문구가 붙은 뒤 보일 때까지 기다린다.
		await waitFor(
			() => {
				// ADM-LST-18.1
				expect(within(document.body).getByText("폴더 이름을 입력해 주세요.")).toBeVisible();
			},
			{ timeout: 5000 },
		);

		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "안내");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		await waitFor(
			() => {
				// ADM-LST-18.2
				expect(within(document.body).getByText("같은 이름의 폴더가 이미 있어요.")).toBeVisible();
			},
			{ timeout: 5000 },
		);
		await waitFor(
			() => {
				// ADM-LST-18.2
				expect(within(document.body).getByRole("dialog")).toBeVisible();
			},
			{ timeout: 5000 },
		);
		await userEvent.click(within(document.body).getByRole("button", { name: "취소" }));

		const guideRow = canvas.getByRole("link", { name: "안내" }).closest("tr") as HTMLElement;
		await userEvent.click(within(guideRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "이름 바꾸기" }));
		const renameInput = await within(document.body).findByLabelText("폴더 이름");
		await userEvent.clear(renameInput);
		await userEvent.type(renameInput, "   ");
		await userEvent.click(within(document.body).getByRole("button", { name: "저장" }));
		await waitFor(
			() => {
				// ADM-LST-18.3
				expect(within(document.body).getByText("폴더 이름을 입력해 주세요.")).toBeVisible();
			},
			{ timeout: 5000 },
		);
		await userEvent.click(within(document.body).getByRole("button", { name: "취소" }));
	},
};

let slowFolderClient: MemoryClient | null = null;

export const DoubleSubmitGuard: Story = {
	name: "ADM-LST-19 쓰기 요청 진행 중 중복 클릭을 차단한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(
			() => ({
				entries: [...makeTagAndSeries(), makeEntry("p-1", "글 1")],
			}),
			{ delayMs: { "folders.create": 180 } },
		);
		spyOn(client.folders, "create");
		slowFolderClient = client;
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "글 1" });
		const canvasEl = canvasElement.querySelector('[data-slot="list-table-canvas"]') as HTMLElement;
		fireEvent.contextMenu(canvasEl);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "새 폴더" }));
		await userEvent.type(await within(document.body).findByLabelText("폴더 이름"), "단건 폴더");
		const submitBtn = within(document.body).getByRole("button", { name: "만들기" });
		fireEvent.click(submitBtn);
		fireEvent.click(submitBtn);
		// ADM-LST-19.1
		await waitFor(() => expect(submitBtn).toBeDisabled());
		await waitFor(() => {
			// ADM-LST-19.1
			expect(canvas.getAllByRole("link", { name: "단건 폴더" }).length).toBe(1);
		});
		// ADM-LST-19.1
		expect(slowFolderClient?.folders.create).toHaveBeenCalledTimes(1);
	},
};

let scopeUnpublish: { started: PromiseWithResolvers<void>; release: PromiseWithResolvers<void> };

export const ResetOnScopeChange: Story = {
	name: "ADM-LST-20 목록에서 보는 범위를 바꾸면 전에 골라 둔 글 선택이 남지 않는다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			schema: makeBlogSchema(["ko", "en"]),
			folders: [makeFolder("f-guide", "안내")],
			entries: [
				...makeTagAndSeries(),
				...["글 1", "글 2"].map((title, i) =>
					makeEntry(`p-${i + 1}`, title, { locales: { ko: "published", en: "published" }, hoursAgo: i + 1 }),
				),
				makeEntry("p-guide", "안내 안 글", { folderId: "f-guide", locales: { ko: "published", en: "published" } }),
			],
		}));
		scopeUnpublish = { started: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
		const unpublish = client.entries.unpublish;
		spyOn(client.entries, "unpublish").mockImplementation(async (input) => {
			scopeUnpublish.started.resolve();
			await scopeUnpublish.release.promise;
			return unpublish(input);
		});
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		const select = async (title: string) => {
			await userEvent.click(await canvas.findByRole("checkbox", { name: `${title} 고르기` }));
			await canvas.findByText("1개 선택");
		};
		/** 남은 선택: 골라진 체크박스 수와 일괄 작업 바. */
		const leftSelection = () => [
			canvas.queryAllByRole("checkbox", { checked: true }).length,
			canvas.queryByRole("toolbar", { name: "일괄 작업" }),
		];

		await select("글 1");
		await userEvent.click(canvas.getByRole("link", { name: "안내" }));
		await canvas.findByRole("link", { name: "안내 안 글" });
		// ADM-LST-20.1
		expect(leftSelection()).toEqual([0, null]);

		await userEvent.click(canvas.getByRole("button", { name: "글" }));
		await select("글 1");
		const row = canvas.getByRole("link", { name: "글 1" }).closest("tr") as HTMLElement;
		await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행 취소" }));
		await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "발행 취소" }));
		await scopeUnpublish.started.promise;
		try {
			await userEvent.click(canvas.getByRole("button", { name: /^언어: / }));
			await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "English" }));
			await waitFor(() => {
				if (!canvas.getByRole("button", { name: /^언어: / }).textContent?.includes("English"))
					throw new Error("아직 언어가 바뀌지 않았다");
				canvas.getByRole("link", { name: "글 1" });
			});
			// ADM-LST-20.1
			expect(leftSelection()).toEqual([0, null]);

			await select("글 1");
		} finally {
			scopeUnpublish.release.resolve();
		}
		await canvas.findByText("발행을 취소했어요");
		// 검색으로 선택 초기화를 검증하려면 새 언어에서 고른 글이 이전 응답 이후에도 남아 있어야 한다.
		await canvas.findByRole("checkbox", { name: "글 1 고르기", checked: true });
		await canvas.findByText("1개 선택");
		await userEvent.type(canvas.getByPlaceholderText("검색"), "글{Enter}");
		// 폴더 안의 글까지 3편이 맞는다.
		await waitFor(() => {
			if (!canvas.getByRole("heading", { level: 1 }).textContent?.includes("3편"))
				throw new Error("아직 검색되지 않았다");
		});
		// ADM-LST-20.1
		expect(leftSelection()).toEqual([0, null]);
	},
};

let switchClient: MemoryClient | null = null;

export const ResetOnCollectionSwitch: Story = {
	name: "ADM-LST-30 다른 컬렉션으로 옮기면 이전 컬렉션의 필터·정렬·선택이 따라오지 않는다",
	render: () => {
		localStorage.clear();
		switchClient = createStoryClient(() => ({
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-a", "발행한 글", { hoursAgo: 1 }),
				makeEntry("p-b", "쓰던 글", { locales: { ko: "draft" }, hoursAgo: 2 }),
			],
		}));
		spyOn(switchClient.entries, "list");
		return <ListStoryHarness client={switchClient} allowSwitchCollection />;
	},
	play: async ({ canvas, canvasElement }) => {
		const { entries } = switchClient as MemoryClient;
		const inputs = () => mocked(entries.list).mock.calls.flatMap(([input]) => input ?? []);
		await canvas.findByRole("link", { name: "쓰던 글" });
		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await userEvent.click(await within(document.body).findByRole("checkbox", { name: "발행됨" }));
		await userEvent.keyboard("{Escape}");
		await canvas.findByRole("button", { name: "상태 필터 지우기" });
		await userEvent.click(canvas.getByRole("button", { name: "제목" }));
		await waitFor(() => {
			const last = inputs().at(-1);
			if (last?.collection !== "posts" || last.sort !== "title" || last.publication?.[0] !== "published")
				throw new Error("필터와 정렬이 아직 조회에 걸리지 않았다");
			if (canvas.queryByRole("link", { name: "쓰던 글" })) throw new Error("아직 걸러지지 않았다");
		});
		await userEvent.click(canvas.getByRole("checkbox", { name: "발행한 글 고르기" }));
		await canvas.findByRole("toolbar", { name: "일괄 작업" });

		// 글 목록도 태그 열의 이름을 보이려고 `tags`를 조회하므로, 옮긴 뒤의 조회만 본다.
		const before = inputs().length;
		await userEvent.click(canvas.getByRole("button", { name: "컬렉션:태그" }));
		await canvas.findByRole("link", { name: "디자인" });
		const asked = inputs()
			.slice(before)
			.filter((input) => input.collection === "tags")
			.map(({ publication, sort, order }) => ({ publication, sort, order }));
		// ADM-LST-30.1
		expect(asked).toEqual([{ publication: undefined, sort: "created_at", order: "desc" }]);
		// ADM-LST-30.2
		expect(canvasElement.querySelector('[data-slot="data-table-active-filters"]')).toBeNull();
		// ADM-LST-30.3
		expect(canvas.queryByRole("toolbar", { name: "일괄 작업" })).toBeNull();
	},
};

export const EscapeClosesOverlaysAndSelection: Story = {
	name: "ADM-LST-21 팝오버·확인 다이얼로그·선택 상태를 Escape 키로 닫고 해제한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [...makeTagAndSeries(), makeEntry("p-pub", "발행된 글", { locales: { ko: "published" } })],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "발행된 글" });
		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await within(document.body).findByRole("checkbox", { name: "초안" });
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			// ADM-LST-21.1
			expect(within(document.body).queryByRole("checkbox", { name: "초안" })).toBeNull();
		});

		const pubRow = canvas.getByRole("link", { name: "발행된 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(pubRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await within(document.body).findByText("발행된 글을 휴지통으로 옮길까요?");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			// ADM-LST-21.2
			expect(within(document.body).queryByText("발행된 글을 휴지통으로 옮길까요?")).toBeNull();
		});
		// ADM-LST-21.2
		expect(canvas.getByRole("link", { name: "발행된 글" })).toBeVisible();

		await userEvent.click(canvas.getByRole("checkbox", { name: "발행된 글 고르기" }));
		await canvas.findByText("1개 선택");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => {
			// ADM-LST-21.3
			expect(canvas.queryByText("1개 선택")).toBeNull();
		});
	},
};

let singleMoveClient: MemoryClient | null = null;

export const EmptyFolderKeepsParentRow: Story = {
	name: "ADM-LST-28 빈 폴더에 들어가도 표와 상위 폴더 행이 남아 위로 돌아갈 수 있다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-empty", "빈 폴더")],
			entries: [...makeTagAndSeries(), makeEntry("p-root", "루트 글", { hoursAgo: 1 })],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(await canvas.findByRole("link", { name: "빈 폴더" }));
		// ADM-LST-28.1
		expect(await canvas.findByText("아직 글이 없어요")).toBeVisible();
		// ADM-LST-28.1
		expect(canvas.getByRole("columnheader", { name: /제목/ })).toBeVisible();
		// ADM-LST-28.1
		expect(canvas.getByRole("link", { name: "상위 폴더로" }).closest("tr")).toBeVisible();

		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		const parentTile = await waitFor(() => {
			const tile = canvasElement.querySelector<HTMLElement>('[data-slot="folder-parent-tile"]');
			if (!tile) throw new Error("상위 폴더 타일을 기다린다");
			return tile;
		});
		// ADM-LST-28.2
		expect(parentTile).toBeVisible();
		// ADM-LST-28.2
		expect(canvas.getByText("아직 글이 없어요")).toBeVisible();
		await userEvent.click(within(parentTile).getByRole("link", { name: "상위 폴더로" }));
		// ADM-LST-28.2
		expect(await canvas.findByRole("link", { name: "루트 글" })).toBeVisible();
	},
};

/** 글 여러 편(기본은 첫 묶음 50편보다 많은 65편)과 폴더들(기본은 `안내`). */
const manyPosts = (folders = [makeFolder("f-guide", "안내")], count = 65) => ({
	folders,
	entries: [
		...makeTagAndSeries(),
		...Array.from({ length: count }, (_, i) => makeEntry(`p-${i + 1}`, `글 ${i + 1}`, { hoursAgo: i + 1 })),
	],
});
/** 목록에 있는 글의 수. 화면 밖의 줄은 그려지지 않아, 처음부터 끝까지 내려 보며 센다. */
const entryLinkCount = async (root: HTMLElement) =>
	(await collectByScrolling(root, 'tbody a[href^="#/c/posts/"]')).length;

let batchClient: MemoryClient | null = null;

export const LoadMoreOnScroll: Story = {
	name: "ADM-LST-36 남은 글이 있으면 목록 하단으로 스크롤할 때 다음 묶음을 자동으로 이어 불러온다",
	render: () => {
		localStorage.clear();
		batchClient = createStoryClient(() => manyPosts());
		spyOn(batchClient.entries, "list");
		return <ListStoryHarness client={batchClient} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const scroller = await scrollToEnd();
		await waitFor(() => {
			// ADM-LST-36.1
			expect(batchClient?.entries.list).toHaveBeenCalledWith(
				expect.objectContaining({ collection: "posts", limit: 50, offset: 50 }),
			);
		});
		await allLoaded();
		// ADM-LST-36.2
		expect(await entryLinkCount(canvasElement)).toBe(65);
		scroller.scrollTop = 0;
		// ADM-LST-36.3
		expect((await canvas.findByRole("link", { name: "안내" })).closest("tr")).toBeInTheDocument();
		// ADM-LST-36.4
		expect(loadMoreArea()).toBeNull();
	},
};

export const LoadMoreKeepsSelection: Story = {
	name: "ADM-LST-37 항목을 선택한 상태에서 다음 묶음을 이어 불러와도 새로 추가된 글은 자동 선택되지 않는다",
	render: () => {
		localStorage.clear();
		return <ListStoryHarness client={createStoryClient(() => manyPosts([]))} />;
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole("checkbox", { name: "글 1 고르기" }));
		await shiftClick(userEvent, canvas.getByRole("checkbox", { name: "글 3 고르기" }));
		await canvas.findByText("3개 선택");
		const scroller = await scrollToEnd();
		const last = await waitFor(() => {
			scroller.scrollTop = scroller.scrollHeight;
			return canvas.getByRole("checkbox", { name: "글 65 고르기" });
		});
		// ADM-LST-37.1
		expect(canvas.getByText("3개 선택")).toBeVisible();
		// ADM-LST-37.2
		expect(last).not.toBeChecked();
	},
};

export const RegressionOnlyVisibleRowsMount: Story = {
	name: "회귀: 수백 개의 항목이 불려와도 표와 시트 그리드는 화면 구간 안의 행과 타일만 DOM에 그린다",
	render: () => {
		localStorage.clear();
		// 응답이 한 프레임도 안 되어 오면 불러오는 중이 그려지지 않아 다음 묶음을 잇지 못한다. 실제 요청처럼 잠깐 걸리게 한다.
		const client = createStoryClient(() => manyPosts([], 220), { delayMs: { "entries.list": 30 } });
		return <ListStoryHarness client={client} fixedFrame />;
	},
	play: async ({ canvas, canvasElement, userEvent }) => {
		const rows = () => canvasElement.querySelectorAll('tbody tr:not([data-slot="table-spacer"])').length;
		const tiles = () => canvasElement.querySelectorAll('[data-slot="sheet-entry-tile"]').length;
		// 다섯 묶음을 끝까지 불러온다.
		const scroller = await loadEveryBatch();
		await expect(await canvas.findByRole("link", { name: "글 220" })).toBeVisible();
		expect(rows()).toBeLessThanOrEqual(45);
		expect(await entryLinkCount(canvasElement)).toBe(220);

		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		scroller.scrollTop = 0;
		await expect(await canvas.findByRole("link", { name: "글 1" })).toBeVisible();
		expect(tiles()).toBeLessThanOrEqual(45);
		scroller.scrollTop = scroller.scrollHeight;
		await expect(await canvas.findByRole("link", { name: "글 220" })).toBeVisible();
		expect(tiles()).toBeLessThanOrEqual(45);
	},
};

export const RegressionSiblingTilesStayUntouched: Story = {
	name: "회귀: 그리드에서 두 번째 카드를 체크할 때 선택이 바뀌지 않은 형제 카드의 DOM은 다시 쓰이지 않는다",
	render: () => {
		localStorage.clear();
		localStorage.setItem("monti.admin.listView", JSON.stringify({ view: "sheet" }));
		return <ListStoryHarness client={createStoryClient(() => manyPosts([], 30))} />;
	},
	play: async ({ canvas, canvasElement, userEvent }) => {
		await userEvent.click(await canvas.findByRole("checkbox", { name: "글 1 고르기" }));
		await canvas.findByText("1개 선택");
		const second = canvas.getByRole("checkbox", { name: "글 2 고르기" });
		const touched = await mutatedOutside(
			canvasElement.querySelector('[data-slot="tile-grid"]') as HTMLElement,
			second.closest('[data-slot="sheet-entry-tile"]') as HTMLElement,
			async () => {
				await userEvent.click(second);
				await canvas.findByText("2개 선택");
			},
		);
		expect(second).toBeChecked();
		expect(touched).toEqual({ inside: true, outside: [] });
	},
};

let batchFailureClient: MemoryClient | null = null;

export const LoadMoreFailureWaitsForClick: Story = {
	name: "ADM-LST-38 다음 묶음 불러오기가 실패하면 자동 재요청을 멈춰 기존 목록을 유지하고 다시 시도로 이어 불러온다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => manyPosts(), { failOn: { "entries.list": failBatchOnce(50) } });
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const alert = await waitForFailedBatch();
		// ADM-LST-38.1
		expect(await entryLinkCount(canvasElement)).toBe(50);
		// ADM-LST-38.2
		expect(alert).toBeVisible();
		const retry = canvas.getByRole("button", { name: "다시 시도" });
		// ADM-LST-38.3
		expect(retry).toBeVisible();

		await userEvent.click(retry);
		await allLoaded();
		// ADM-LST-38.4
		expect(await entryLinkCount(canvasElement)).toBe(65);
	},
};

export const RegressionBatchFailureOutlivesRefetch: Story = {
	name: "회귀: 다음 묶음을 못 불러온 뒤 앞 묶음만 다시 읽어도, 오류 안내가 남고 저절로 다시 부르지 않는다",
	render: () => {
		localStorage.clear();
		batchFailureClient = createStoryClient(() => manyPosts(), { failOn: { "entries.list": failBatchOnce(50) } });
		spyOn(batchFailureClient.entries, "list");
		return <ListStoryHarness client={batchFailureClient} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await waitForFailedBatch();
		const list = mocked((batchFailureClient as MemoryClient).entries.list);
		list.mockClear();
		// 창으로 돌아온 것처럼 해 목록을 뒤에서 다시 읽게 한다.
		window.dispatchEvent(new Event("visibilitychange"));
		const batches = () => list.mock.calls.filter(([input]) => input?.limit === 50).map(([input]) => input?.offset);
		await waitFor(() => expect(batches()).toEqual([0]));
		await Promise.all(list.mock.results.map(({ value }) => value));
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect([batches(), await entryLinkCount(canvasElement)]).toEqual([[0], 50]);
		expect(canvas.getByRole("alert")).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		await allLoaded();
		expect(await entryLinkCount(canvasElement)).toBe(65);
		expect(canvas.queryByRole("alert")).toBeNull();
	},
};

/** `ko` 원문과 발행된 `en` 번역이 있는 글들. `outdated`는 `en` 번역마다 원문이 바뀐 항목 수다. */
function createTranslatedClient(outdated: Record<string, { title: string; count: number }>): MemoryClient {
	const client = createStoryClient(() => ({
		schema: makeBlogSchema(["ko", "en"]),
		entries: Object.entries(outdated).map(([id, { title }], i) =>
			makeEntry(id, title, { locales: { ko: "published", en: "published" }, hoursAgo: i + 1 }),
		),
	}));
	client.translationStatus.list = async (input) =>
		Object.entries(outdated)
			.filter(() => input?.collection === "posts" && input.locale === "en")
			.map(([id, { count }]) => ({
				id,
				collection: "posts",
				locale: "en",
				source_locale: "ko",
				outdated_count: count,
				unseen_count: 0,
			}));
	return client;
}

export const OutdatedInStatusColumn: Story = {
	name: "ADM-LST-39 원문이 바뀐 번역 글은 제목이 아닌 상태 열에 발행 상태와 원문 바뀜을 함께 표시한다",
	render: () => {
		localStorage.clear();
		const client = createTranslatedClient({
			"p-old": { title: "원문 바뀐 발행 글", count: 2 },
			"p-new": { title: "최신 발행 글", count: 0 },
		});
		return <ListStoryHarness client={client} initialSearch={{ locale: "en" }} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "원문 바뀐 발행 글" });
		const cells = cellsOf(canvas, "원문 바뀐 발행 글");
		// ADM-LST-39.1
		expect(await within(cells.상태 as HTMLElement).findByText("원문 바뀜")).toBeVisible();
		// ADM-LST-39.1
		expect(within(cells.상태 as HTMLElement).getByText("발행됨")).toBeVisible();
		// ADM-LST-39.1
		expect(within(cells.제목 as HTMLElement).queryByText("원문 바뀜")).toBeNull();
		const latest = canvas.getByRole("link", { name: "최신 발행 글" }).closest("tr") as HTMLElement;
		// ADM-LST-39.2
		expect(within(latest).queryByText("원문 바뀜")).toBeNull();

		await userEvent.click(canvas.getByRole("button", { name: /^원문 바뀐 발행 글.*더보기/ }));
		const unpublish = await within(document.body).findByRole("menuitem", { name: "발행 취소" });
		// ADM-LST-39.3
		await waitFor(() => expect(unpublish).toBeVisible());
		// ADM-LST-39.4
		expect(within(document.body).queryByRole("menuitem", { name: "발행" })).toBeNull();
		await userEvent.keyboard("{Escape}");
	},
};

export const OutdatedInSheetStatusLine: Story = {
	name: "ADM-LST-40 시트 보기에서도 원문이 바뀐 번역 글 타일의 상태 줄에 원문 바뀜을 함께 표시한다",
	render: () => {
		localStorage.clear();
		localStorage.setItem("monti.admin.listView", JSON.stringify({ view: "sheet" }));
		const client = createTranslatedClient({
			"p-old": { title: "원문 바뀐 글", count: 1 },
			"p-new": { title: "최신 글", count: 0 },
		});
		return <ListStoryHarness client={client} initialSearch={{ locale: "en" }} />;
	},
	play: async ({ canvas }) => {
		const statusLine = (tile: HTMLElement) => tile.querySelector('[data-slot="status-line"]')?.textContent;
		const tileOf = async (name: string) =>
			(await canvas.findByRole("link", { name })).closest('[data-slot="sheet-entry-tile"]') as HTMLElement;
		// ADM-LST-40.1
		await waitFor(async () => expect(statusLine(await tileOf("원문 바뀐 글"))).toMatch(/발행됨.*원문 바뀜/));
		// ADM-LST-40.2
		expect(within(await tileOf("최신 글")).queryByText("원문 바뀜")).toBeNull();
	},
};

let badgeFailureClient: MemoryClient | null = null;

export const OutdatedCountFailureKeepsList: Story = {
	name: "ADM-LST-41 번역 상태 집계 조회가 실패해도 글 목록은 정상 표시된다",
	render: () => {
		localStorage.clear();
		badgeFailureClient = createStoryClient(
			() => ({
				schema: makeBlogSchema(["ko", "en"]),
				entries: [
					makeEntry("p-1", "첫 글", { locales: { ko: "published", en: "published" }, hoursAgo: 1 }),
					makeEntry("p-2", "둘째 글", { locales: { ko: "published", en: "draft" }, hoursAgo: 2 }),
				],
			}),
			{ failOn: { "translationStatus.list": "INTERNAL_ERROR" } },
		);
		spyOn(badgeFailureClient.translationStatus, "list");
		return <ListStoryHarness client={badgeFailureClient} initialSearch={{ locale: "en" }} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "첫 글" });
		await waitFor(() => {
			if (
				mocked((badgeFailureClient as MemoryClient).translationStatus.list).mock.settledResults[0]?.type !== "rejected"
			)
				throw new Error("집계 조회가 아직 실패하지 않았다");
		});
		// ADM-LST-41.1
		expect(await entryLinkCount(canvasElement)).toBe(2);
		// ADM-LST-41.2
		expect(canvas.queryByText("원문 바뀜")).toBeNull();
	},
};

export const SheetFolderSelectionSurvivesViewSwitch: Story = {
	name: "ADM-LST-46 시트 보기에서도 폴더 타일을 체크박스로 선택하고 목록 보기로 전환해도 선택이 유지된다",
	render: () => {
		localStorage.clear();
		localStorage.setItem("monti.admin.listView", JSON.stringify({ view: "sheet" }));
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [...makeTagAndSeries(), makeEntry("p-1", "첫 글", { locales: { ko: "draft" } })],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("checkbox", { name: "안내 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "첫 글 고르기" }));
		// ADM-LST-46.1
		expect(canvas.getByText("2개 선택")).toBeVisible();

		await userEvent.click(canvas.getByRole("radio", { name: "목록 보기" }));
		await canvas.findByRole("columnheader", { name: /제목/ });
		// ADM-LST-46.2
		expect(
			["안내", "첫 글"].map((name) => canvas.getByRole("link", { name }).closest("tr")?.getAttribute("data-state")),
		).toEqual(["selected", "selected"]);
		// ADM-LST-46.2
		expect(canvas.getByText("2개 선택")).toBeVisible();
	},
};

let addressClient: MemoryClient | null = null;
const onAddressChange = fn();

export const FiltersAndSortInAddress: Story = {
	name: "ADM-LST-42 주소로 주어진 필터와 정렬을 복원하고 필터나 정렬을 바꾸면 주소에 함께 반영한다",
	render: () => {
		localStorage.clear();
		onAddressChange.mockReset();
		addressClient = createStoryClient(() => ({
			entries: [
				makeEntry(TAG.news, "소식", { collection: "tags" }),
				makeEntry("p-1", "소식 초안", { locales: { ko: "draft" }, tags: [TAG.news], hoursAgo: 1 }),
				makeEntry("p-2", "소식 발행 글", { tags: [TAG.news], hoursAgo: 2 }),
				makeEntry("p-3", "다른 초안", { locales: { ko: "draft" }, hoursAgo: 3 }),
			],
		}));
		spyOn(addressClient.entries, "list");
		return (
			<ListStoryHarness
				client={addressClient}
				initialSearch={{ status: ["draft"], where: { tags: [TAG.news] }, sort: "title", order: "asc" }}
				onSearchChange={onAddressChange}
			/>
		);
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "소식 초안" });
		const asked = mocked((addressClient as MemoryClient).entries.list)
			.mock.calls.map(([input]) => input)
			.find((input) => input?.collection === "posts");
		// ADM-LST-42.1
		expect(asked).toMatchObject({
			publication: ["draft"],
			where: { tags: { in: [TAG.news] } },
			sort: "title",
			order: "asc",
		});
		const chips = () =>
			within(canvasElement.querySelector<HTMLElement>('[data-slot="data-table-active-filters"]') as HTMLElement);
		// ADM-LST-42.2
		expect(await chips().findByText("초안")).toBeVisible();
		// ADM-LST-42.3
		expect(await chips().findByText("소식")).toBeVisible();

		await userEvent.click(canvas.getByRole("button", { name: "생성일" }));
		// ADM-LST-42.4
		expect(onAddressChange).toHaveBeenLastCalledWith({
			status: ["draft"],
			where: { tags: [TAG.news] },
			sort: "created_at",
			order: "asc",
		});

		await userEvent.click(canvas.getByRole("button", { name: "상태 필터 지우기" }));
		// ADM-LST-42.5
		expect(onAddressChange).toHaveBeenLastCalledWith({
			where: { tags: [TAG.news] },
			sort: "created_at",
			order: "asc",
		});
	},
};

let mixedClient: MemoryClient | null = null;

/** 루트에 폴더 `안내` · `대상`과 초안 글 `첫 글`이 있는 목록. */
function mixedList() {
	mixedClient = createStoryClient(() => ({
		folders: [makeFolder("f-guide", "안내"), makeFolder("f-target", "대상")],
		entries: [...makeTagAndSeries(), makeEntry("p-first", "첫 글", { locales: { ko: "draft" } })],
	}));
	spyOn(mixedClient.folders, "update");
	spyOn(mixedClient.entries, "update");
	spyOn(mixedClient.trash, "move");
	return <ListStoryHarness client={mixedClient} />;
}

export const MixedFoldersAndEntries: Story = {
	name: "ADM-LST-45 열 순서를 바꿔도 폴더 이름은 제목 열에만 서고 폴더와 글을 함께 골라 일괄 이동·휴지통 이동을 실행한다",
	render: () => {
		localStorage.clear();
		localStorage.setItem(
			"monti.admin.listColumns",
			JSON.stringify({
				posts: {
					order: ["status", "title", "created_at", "tags", "series"],
					hidden: ["tags", "series", "slug", "summary", "cover", "updated_at"],
					widths: {},
				},
			}),
		);
		return mixedList();
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "첫 글" });
		const guide = Object.entries(cellTexts(canvas, "안내"));
		// ADM-LST-45.1
		expect(guide).toEqual([
			["상태", ""],
			["제목", "안내"],
			["생성일", ""],
		]);

		await userEvent.click(canvas.getByRole("checkbox", { name: "안내 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "첫 글 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "폴더로 옮기기" }));
		const moveDialog = within(await screen.findByRole("dialog"));
		// ADM-LST-45.2
		expect(moveDialog.getByRole("button", { name: "안내" })).toBeDisabled();
		await userEvent.click(moveDialog.getByRole("button", { name: "대상" }));
		await waitFor(() => {
			// ADM-LST-45.2
			expect(mixedClient?.folders.update).toHaveBeenCalledWith({ id: "f-guide", parent_id: "f-target" });
			// ADM-LST-45.2
			expect(mixedClient?.entries.update).toHaveBeenCalledWith({ id: "p-first", folder_id: "f-target" });
		});
		await waitFor(() => {
			if (canvas.queryByRole("link", { name: "안내" })) throw new Error("옮긴 폴더가 아직 보인다");
			if (screen.queryByRole("dialog")) throw new Error("이동 창이 아직 열려 있다");
		});

		await userEvent.click(canvas.getByRole("checkbox", { name: "대상 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "휴지통으로" }));
		const confirm = within(await screen.findByRole("alertdialog"));
		// ADM-LST-45.3
		expect(mixedClient?.trash.move).not.toHaveBeenCalled();
		await userEvent.click(confirm.getByRole("button", { name: "휴지통으로" }));
		// ADM-LST-45.3
		await waitFor(() => expect(mixedClient?.trash.move).toHaveBeenCalledWith({ id: "f-target" }));
	},
};

export const RegressionDragFolderTile: Story = {
	name: "회귀: 시트 보기에서 폴더 타일을 다른 폴더 타일에 끌어 놓으면 그 폴더가 옮겨진다",
	render: () => {
		localStorage.clear();
		localStorage.setItem("monti.admin.listView", JSON.stringify({ view: "sheet" }));
		return mixedList();
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "첫 글" });
		const tileOf = (name: string) =>
			canvas.getByRole("link", { name }).closest('[data-slot="folder-tile"]') as HTMLElement;
		dragRowToFolder(tileOf("안내"), tileOf("대상"));
		await waitFor(() =>
			expect(mixedClient?.folders.update).toHaveBeenCalledWith({ id: "f-guide", parent_id: "f-target" }),
		);
		await dragSettled();
	},
};

export const RegressionDragMixedSelection: Story = {
	name: "회귀: 고른 폴더와 글 가운데 하나를 끌면 함께 옮기고, 고른 폴더 자신에는 놓이지 않는다",
	render: () => {
		localStorage.clear();
		return mixedList();
	},
	play: async ({ canvas }) => {
		const rowOf = (name: string) => canvas.getByRole("link", { name }).closest("tr") as HTMLElement;
		await canvas.findByRole("link", { name: "첫 글" });
		await userEvent.click(canvas.getByRole("checkbox", { name: "안내 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "첫 글 고르기" }));
		expect(canvas.getByText("2개 선택")).toBeVisible();
		dragRowToFolder(rowOf("첫 글"), rowOf("안내"));
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(mixedClient?.entries.update).not.toHaveBeenCalled();
		expect(mixedClient?.folders.update).not.toHaveBeenCalled();

		dragRowToFolder(rowOf("첫 글"), rowOf("대상"));
		await waitFor(() => {
			expect(mixedClient?.folders.update).toHaveBeenCalledWith({ id: "f-guide", parent_id: "f-target" });
			expect(mixedClient?.entries.update).toHaveBeenCalledWith({ id: "p-first", folder_id: "f-target" });
		});
		await dragSettled();
	},
};

export const RegressionSingleMovePrunesSelection: Story = {
	name: "회귀: 단건 이동 후 남은 선택 항목을 드래그해도 이미 옮긴 글은 따라가지 않는다",
	render: () => {
		localStorage.clear();
		singleMoveClient = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내"), makeFolder("f-news", "소식")],
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-a", "글 A", { hoursAgo: 1 }),
				makeEntry("p-b", "글 B", { hoursAgo: 2 }),
			],
		}));
		return <ListStoryHarness client={singleMoveClient} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "글 A" });
		await userEvent.click(canvas.getByRole("checkbox", { name: "글 A 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "글 B 고르기" }));
		expect(canvas.getByText("2개 선택")).toBeVisible();

		const rowA = canvas.getByRole("link", { name: "글 A" }).closest("tr") as HTMLElement;
		await userEvent.click(within(rowA).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "폴더로 옮기기" }));
		await waitForMenuClosed();
		const moveDialog = await within(document.body).findByRole("dialog");
		await userEvent.click(within(moveDialog).getByRole("button", { name: "안내" }));
		await waitFor(() => {
			expect(canvas.queryByRole("link", { name: "글 A" })).toBeNull();
			expect(within(document.body).queryByRole("dialog")).toBeNull();
			expect(canvas.getByText("1개 선택")).toBeVisible();
		});

		dragRowToFolder(
			canvas.getByRole("link", { name: "글 B" }).closest("tr") as HTMLElement,
			canvas.getByRole("link", { name: "소식" }).closest("tr") as HTMLElement,
		);
		await waitFor(() => {
			expect(canvas.queryByRole("link", { name: "글 B" })).toBeNull();
		});

		const inGuide = await singleMoveClient?.entries.list({ collection: "posts", folder_id: "f-guide", draft: true });
		const inNews = await singleMoveClient?.entries.list({ collection: "posts", folder_id: "f-news", draft: true });
		expect(inGuide?.items.map((entry) => entry.id)).toEqual(["p-a"]);
		expect(inNews?.items.map((entry) => entry.id)).toEqual(["p-b"]);
	},
};

export const RegressionDelayedFolderTransitionBlocksStale: Story = {
	name: "회귀: 지연된 폴더 전환 중 이전 루트 목록이 노출·선택되지 않는다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(
			() => ({
				folders: [makeFolder("f-guide", "안내")],
				entries: [
					...makeTagAndSeries(),
					makeEntry("p-root", "루트 전용 글", { hoursAgo: 1 }),
					makeEntry("p-sub", "안내 전용 글", { folderId: "f-guide", hoursAgo: 2 }),
				],
			}),
			{ delayMs: { "entries.list": 150 } },
		);
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "루트 전용 글" });
		await userEvent.click(canvas.getByRole("link", { name: "안내" }));
		expect(await canvas.findByText("불러오는 중…")).toBeInTheDocument();
		expect(canvas.queryByRole("link", { name: "루트 전용 글" })).toBeNull();
		expect(await canvas.findByRole("link", { name: "안내 전용 글" })).toBeVisible();
	},
};

export const RegressionSortableFilterableColumnSorts: Story = {
	name: "회귀: 정렬과 필터를 모두 지원하는 단건 select 열에서 팝오버로 정렬할 수 있다",
	render: () => {
		localStorage.clear();
		const schema = makeBlogSchema(["ko"]);
		schema.collections.posts.fields.category = {
			type: "select",
			label: "분류",
			options: ["가이드", "소식"],
		};
		const client = createStoryClient(() => ({
			schema,
			entries: [
				...makeTagAndSeries(),
				{
					...makeEntry("p-s1", "소식 글", { hoursAgo: 1 }),
					fields: { title: "소식 글", summary: "", tags: [], series: "", category: "소식" },
				},
				{
					...makeEntry("p-s2", "가이드 글", { hoursAgo: 2 }),
					fields: { title: "가이드 글", summary: "", tags: [], series: "", category: "가이드" },
				},
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "소식 글" });
		await userEvent.click(canvas.getByRole("button", { name: "분류" }));
		await userEvent.click(await within(document.body).findByRole("button", { name: "오름차순 정렬" }));
		await waitFor(() => {
			const links = Array.from(canvasElement.querySelectorAll('tbody a[href^="#/c/posts/"]')).map(
				(el) => el.textContent,
			);
			expect(links).toEqual(["가이드 글", "소식 글"]);
		});
	},
};

export const RegressionSearchableTagFilter: Story = {
	name: "회귀: 선택지가 많은 태그 필터는 팝오버에서 검색해 좁히고 여러 개를 고른다",
	render: () => {
		localStorage.clear();
		const tags = Array.from({ length: 60 }, (_, i) =>
			makeEntry(idOf(1, 901 + i), `태그 ${String(i + 1).padStart(2, "0")}`, { collection: "tags", hoursAgo: i + 1 }),
		);
		const client = createStoryClient(() => ({
			entries: [
				...tags,
				makeEntry("p-a", "마흔둘 글", { tags: [idOf(1, 942)], hoursAgo: 1 }),
				makeEntry("p-b", "일곱 글", { tags: [idOf(1, 907)], hoursAgo: 2 }),
				makeEntry("p-c", "다른 글", { tags: [idOf(1, 901)], hoursAgo: 3 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "마흔둘 글" });
		const body = within(document.body);
		// 선택지가 적은 열에는 검색칸이 없다.
		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		await body.findByRole("checkbox", { name: "초안" });
		expect(body.queryByRole("searchbox", { name: "상태 검색" })).toBeNull();
		await userEvent.keyboard("{Escape}");

		await userEvent.click(canvas.getByRole("button", { name: "태그" }));
		const search = await body.findByRole("searchbox", { name: "태그 검색" });
		const list = body.getByRole("checkbox", { name: "태그 01" }).closest<HTMLElement>(".overflow-y-auto");
		expect(list?.clientHeight).toBeLessThanOrEqual(240);
		expect(list?.scrollHeight).toBeGreaterThan(240);

		await userEvent.type(search, "42");
		await waitFor(() => expect(body.queryByRole("checkbox", { name: "태그 01" })).toBeNull());
		await userEvent.click(body.getByRole("checkbox", { name: "태그 42" }));
		await userEvent.clear(search);
		await userEvent.type(search, "07");
		await userEvent.click(await body.findByRole("checkbox", { name: "태그 07" }));
		await userEvent.clear(search);
		await userEvent.type(search, "없는 태그");
		expect(await body.findByText("맞는 항목이 없어요")).toBeVisible();
		await userEvent.keyboard("{Escape}");

		expect(await canvas.findByText("태그 42, 태그 07")).toBeVisible();
		await waitFor(() => expect(canvas.queryByRole("link", { name: "다른 글" })).toBeNull());
		expect(canvas.getByRole("link", { name: "마흔둘 글" })).toBeVisible();
		expect(canvas.getByRole("link", { name: "일곱 글" })).toBeVisible();
	},
};

const onOpenAfterDrag = fn();

export const RegressionTitleDragCancelDoesNotOpen: Story = {
	name: "회귀: 글을 제목으로 끌다가 제자리에 놓거나 Escape로 취소하면 글을 열지 않는다",
	render: () => {
		localStorage.clear();
		onOpenAfterDrag.mockClear();
		const client = createStoryClient(() => ({
			entries: [...makeTagAndSeries(), makeEntry("p-a", "끌어 볼 글", { hoursAgo: 1 })],
		}));
		return <ListStoryHarness client={client} onOpenEntry={onOpenAfterDrag} />;
	},
	play: async ({ canvas }) => {
		const title = await canvas.findByRole("link", { name: "끌어 볼 글" });
		const row = title.closest("tr") as HTMLElement;
		const hashBefore = window.location.hash;
		dragRowToFolder(title, row);
		// 브라우저는 누른 곳과 놓은 곳이 같은 제목이면 이어서 마우스 클릭(`detail: 1`)을 보낸다.
		expect(fireEvent.click(title, { detail: 1 })).toBe(false);
		expect(window.location.hash).toBe(hashBefore);
		expect(onOpenAfterDrag).not.toHaveBeenCalled();

		// 끄는 중에 Escape로 취소하고, 한참 뒤에 손을 떼도 따라오는 클릭은 글을 열지 않는다.
		const { left, top, width, height } = title.getBoundingClientRect();
		const at = { bubbles: true, isPrimary: true, button: 0, clientX: left + width / 2, clientY: top + height / 2 };
		fireEvent.pointerDown(title, at);
		fireEvent.pointerMove(document, { ...at, clientY: at.clientY + 20 });
		await waitFor(() => expect(document.querySelector('[data-slot="list-drag-overlay"]')).not.toBeNull());
		fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
		await waitFor(() => expect(document.querySelector('[data-slot="list-drag-overlay"]')).toBeNull());
		// 취소한 뒤에도 잠시 누른 채로 있다가 뗀다.
		await new Promise((resolve) => setTimeout(resolve, 300));
		fireEvent.pointerUp(document, at);
		expect(fireEvent.click(title, { detail: 1 })).toBe(false);
		expect(onOpenAfterDrag).not.toHaveBeenCalled();

		// 다음 클릭은 바로 연다(dnd-kit이 끌기 뒤 50ms 동안 클릭 전파를 멈추므로 기다리며 누른다).
		const cell = row.querySelectorAll("td")[1] as HTMLElement;
		await waitFor(() => {
			if (onOpenAfterDrag.mock.calls.length === 0) fireEvent.click(cell, { detail: 1 });
			expect(onOpenAfterDrag).toHaveBeenCalledTimes(1);
		});
	},
};

export const RegressionSchemaFailureShowsError: Story = {
	name: "회귀: schema 조회 실패 시 무한 로딩에 빠지지 않고 오류 배너와 다시 시도를 표시한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({}), { failOn: { "schema.get": "BAD_REQUEST" } });
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		expect(await canvas.findByText("목록을 불러오지 못했어요")).toBeVisible();
		expect(canvas.getByRole("button", { name: "다시 시도" })).toBeVisible();
	},
};

export const RegressionUndoPartialFailureReportsSummary: Story = {
	name: "회귀: 휴지통 되돌리기 중 일부가 실패해도 성공 항목을 복원하고 결과 요약을 안내한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(
			() => ({
				entries: [
					...makeTagAndSeries(),
					makeEntry("p-u1", "복원 성공 글", { locales: { ko: "draft" }, hoursAgo: 1 }),
					makeEntry("p-u2", "복원 실패 글", { locales: { ko: "draft" }, hoursAgo: 2 }),
				],
			}),
			{
				failOn: {
					"trash.restore": (input) => ((input as { id?: string } | undefined)?.id === "p-u2" ? "NOT_FOUND" : undefined),
				},
			},
		);
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "복원 성공 글" });
		await userEvent.click(canvas.getByRole("checkbox", { name: "복원 성공 글 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "복원 실패 글 고르기" }));
		await userEvent.click(canvas.getByRole("button", { name: "휴지통으로" }));
		const undoBtn = await canvas.findByRole("button", { name: "되돌리기" });
		await userEvent.click(undoBtn);
		expect(await canvas.findByText("1건 완료, 1건 실패")).toBeVisible();
		expect(await canvas.findByRole("link", { name: "복원 성공 글" })).toBeVisible();
	},
};

export const RegressionEmptyStateAllowsContextMenu: Story = {
	name: "회귀: 빈 컬렉션에서도 우클릭 생성 메뉴로 첫 폴더를 만들 수 있다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({ entries: makeTagAndSeries(), folders: [] }));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByText("아직 글이 없어요");
		const emptyCanvas = canvasElement.querySelector('[data-slot="list-empty-canvas"]') as HTMLElement;
		fireEvent.contextMenu(emptyCanvas);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "새 폴더" }));
		await userEvent.type(await within(document.body).findByLabelText("폴더 이름"), "첫 폴더");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		expect(await canvas.findByRole("link", { name: "첫 폴더" })).toBeVisible();
	},
};

export const RegressionDeletedFolderFallsBackToRoot: Story = {
	name: "회귀: 사라진 폴더 ID로 진입하면 루트로 자동 복귀한다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [...makeTagAndSeries(), makeEntry("p-root", "루트 복귀 글", { hoursAgo: 1 })],
		}));
		return <ListStoryHarness client={client} initialSearch={{ folder: "deleted-folder-id" }} />;
	},
	play: async ({ canvas }) => {
		expect(await canvas.findByRole("link", { name: "루트 복귀 글" })).toBeVisible();
	},
};

export const RegressionNarrowResizeKeepsOtherColumns: Story = {
	name: "회귀: 좁은 폭에서 제목 열을 좁힌 뒤 넓은 폭으로 돌아오면, 끈 두 열 밖의 태그 열 폭은 기본과 같다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [...makeTagAndSeries(), makeEntry("p-1", "열 너비 테스트 글", { tags: [TAG.design] })],
		}));
		return (
			<div data-testid="width-frame">
				<ListStoryHarness client={client} />
			</div>
		);
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "열 너비 테스트 글" });
		const frame = canvas.getByTestId("width-frame");
		const tagsWidth = () => canvas.getByRole("columnheader", { name: "태그" }).getBoundingClientRect().width;
		const wideTags = tagsWidth();

		// 날짜 열 최소 폭이 12px 넓어져 같은 조건의 표 폭도 12px 늘렸다. 태그 열은 80px, 제목 열은 아직 줄일 수 있다.
		frame.style.width = "702px";
		await waitFor(() => expect(Math.round(tagsWidth())).toBe(80));
		expect(canvas.getByRole("columnheader", { name: "제목" }).getBoundingClientRect().width).toBeGreaterThan(120);
		canvas.getByRole("button", { name: "제목 열 너비 조절" }).focus();
		await userEvent.keyboard("{ArrowLeft}");
		await waitFor(() => expect(localStorage.getItem("monti.admin.listColumns")).not.toBeNull());

		frame.style.width = "";
		await waitFor(() => expect(Math.abs(tagsWidth() - wideTags)).toBeLessThan(1));
	},
};

export const RegressionNarrowResizeFollowsPointer: Story = {
	name: "회귀: 좁은 표에서 최소 폭에 걸린 상태 열을 제목 쪽으로 끌어 넓히면 선이 포인터를 바로 따라오고, 넓은 폭에서도 넓어져 있다",
	render: RegressionNarrowResizeKeepsOtherColumns.render,
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "열 너비 테스트 글" });
		const frame = canvas.getByTestId("width-frame");
		const widthOf = (name: string) => canvas.getByRole("columnheader", { name }).getBoundingClientRect().width;
		const wideStatus = widthOf("상태");

		// 날짜 열의 늘어난 최소 폭(12px)만큼 더해 이전과 같은 경계 조건을 만든다.
		frame.style.width = "712px";
		await waitFor(() => expect(Math.round(widthOf("상태"))).toBe(168));
		const [title, tags] = [widthOf("제목"), widthOf("태그")];
		const handle = canvas.getByRole("button", { name: "제목 열 너비 조절" });
		const { x, y } = handle.getBoundingClientRect();
		const at = { bubbles: true, isPrimary: true, button: 0, clientY: y + 4 };
		fireEvent.pointerDown(handle, { ...at, clientX: x });
		for (const delta of [4, 16]) {
			fireEvent.pointerMove(document, { ...at, clientX: x - delta });
			await waitFor(() => expect(Math.abs(handle.getBoundingClientRect().x - x + delta)).toBeLessThan(1));
			expect(Math.abs(widthOf("제목") - title + delta)).toBeLessThan(1);
			expect(Math.abs(widthOf("태그") - tags)).toBeLessThan(1);
		}
		fireEvent.pointerUp(document, { ...at, clientX: x - 16 });

		frame.style.width = "";
		await waitFor(() => expect(widthOf("상태")).toBeGreaterThan(wideStatus + 16));
	},
};

export const RegressionPointerResizeSavesOnce: Story = {
	name: "회귀: 열 경계를 마우스로 끌면 손을 뗄 때 한 번만 저장하고, 폭이 그대로면 저장하지 않는다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [...makeTagAndSeries(), makeEntry("p-1", "끌기 저장 글")],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "끌기 저장 글" });
		const saves: string[] = [];
		const original = Storage.prototype.setItem;
		const record = spyOn(Storage.prototype, "setItem").mockImplementation(function (
			this: Storage,
			key: string,
			value: string,
		) {
			if (key === "monti.admin.listColumns") saves.push(value);
			original.call(this, key, value);
		});
		try {
			const handle = canvas.getByRole("button", { name: "제목 열 너비 조절" });
			const { x, y } = handle.getBoundingClientRect();
			const at = { bubbles: true, isPrimary: true, button: 0, clientY: y + 4 };
			fireEvent.pointerDown(handle, { ...at, clientX: x + 4 });
			fireEvent.pointerMove(document, { ...at, clientX: x - 20 });
			fireEvent.pointerMove(document, { ...at, clientX: x - 40 });
			expect(saves).toHaveLength(0);
			fireEvent.pointerUp(document, { ...at, clientX: x - 40 });
			await waitFor(() => expect(saves).toHaveLength(1));

			const moved = handle.getBoundingClientRect().x;
			// 끌었다가 제자리로 돌아오면 그려진 폭은 처음과 같다.
			fireEvent.pointerDown(handle, { ...at, clientX: moved + 4 });
			fireEvent.pointerMove(document, { ...at, clientX: moved - 30 });
			fireEvent.pointerMove(document, { ...at, clientX: moved + 4 });
			fireEvent.pointerUp(document, { ...at, clientX: moved + 4 });
			await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			expect(saves).toHaveLength(1);
		} finally {
			record.mockRestore();
		}
	},
};

export const RegressionUndoSurvivesCollectionSwitch: Story = {
	name: "회귀: 컬렉션을 바꿔도 되돌리기가 남고, 누르면 원래 컬렉션의 글이 복원된다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [...makeTagAndSeries(), makeEntry("p-draft", "지울 초안", { locales: { ko: "draft" } })],
		}));
		return <ListStoryHarness client={client} allowSwitchCollection />;
	},
	play: async ({ canvas }) => {
		const row = (await canvas.findByRole("link", { name: "지울 초안" })).closest("tr") as HTMLElement;
		await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await canvas.findByRole("button", { name: "되돌리기" });

		await userEvent.click(canvas.getByRole("button", { name: "컬렉션:태그" }));
		await canvas.findByRole("link", { name: "디자인" });
		const undo = canvas.queryByRole("button", { name: "되돌리기" });
		expect(undo).not.toBeNull();
		await userEvent.click(undo as HTMLElement);
		await canvas.findByText("되돌렸어요");

		await userEvent.click(canvas.getByRole("button", { name: "컬렉션:글" }));
		expect(await canvas.findByRole("link", { name: "지울 초안" })).toBeVisible();
	},
};

/** 초안 하나와 발행된 글 하나가 있고, 발행이 `publishMs` 걸리는 목록. */
function renderSlowPublish(publishMs: number) {
	localStorage.clear();
	const client = createStoryClient(
		() => ({
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-draft", "발행할 초안", { locales: { ko: "draft" }, hoursAgo: 1 }),
				makeEntry("p-pub", "발행된 글", { locales: { ko: "published" }, hoursAgo: 2 }),
			],
		}),
		{ delayMs: { "entries.publish": publishMs } },
	);
	return <ListStoryHarness client={client} />;
}

export const RegressionLockedTrashConfirmStaysOpen: Story = {
	name: "회귀: 다른 쓰기가 진행되는 동안 휴지통 확인을 누르면 확인창이 열린 채 남는다",
	render: () => renderSlowPublish(800),
	play: async ({ canvas }) => {
		const draftRow = (await canvas.findByRole("link", { name: "발행할 초안" })).closest("tr") as HTMLElement;
		await userEvent.click(within(draftRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "발행" }));
		await waitForMenuClosed();

		const pubRow = canvas.getByRole("link", { name: "발행된 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(pubRow).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "휴지통으로" }));
		await within(document.body).findByText("발행된 글을 휴지통으로 옮길까요?");
		// 발행이 아직 끝나지 않아 잠긴 동안 확인을 누른다.
		expect(canvas.queryByText("발행했어요")).toBeNull();
		await userEvent.click(within(document.body).getByRole("button", { name: "휴지통으로" }));

		await canvas.findByText("발행했어요", undefined, { timeout: 3000 });
		expect(within(document.body).queryByText("발행된 글을 휴지통으로 옮길까요?")).not.toBeNull();
		await userEvent.click(within(document.body).getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => expect(canvas.queryByRole("link", { name: "발행된 글" })).toBeNull());
	},
};

export const RegressionLockedUnpublishConfirmCloses: Story = {
	name: "회귀: 다른 쓰기가 진행되는 동안 발행 취소 확인창을 닫을 수 있고, 확인을 누르면 열린 채 남는다",
	render: () => renderSlowPublish(1500),
	play: async ({ canvas }) => {
		const body = within(document.body);
		const pick = async (title: string, item: string) => {
			const row = canvas.getByRole("link", { name: title }).closest("tr") as HTMLElement;
			await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
			await userEvent.click(await body.findByRole("menuitem", { name: item }));
			await waitForMenuClosed();
		};
		const dialog = () => body.queryByRole("alertdialog");
		await canvas.findByRole("link", { name: "발행할 초안" });
		await pick("발행할 초안", "발행");

		await pick("발행된 글", "발행 취소");
		await userEvent.click(within(await body.findByRole("alertdialog")).getByRole("button", { name: "발행 취소" }));
		const afterConfirm = dialog() !== null;
		await userEvent.click(within(await body.findByRole("alertdialog")).getByRole("button", { name: "취소" }));
		await waitFor(() => expect(dialog()).toBeNull(), { timeout: 500 });
		// 발행이 아직 끝나지 않아 잠긴 동안의 일이다.
		expect([afterConfirm, canvas.queryByText("발행했어요")]).toEqual([true, null]);
	},
};

export const RegressionFolderDialogOldErrorStaysGone: Story = {
	name: "회귀: 폴더 창에서 서버 오류가 난 뒤 이름을 고치면 그 오류가 다시 나타나지 않는다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(
			() => ({ folders: [makeFolder("f-guide", "안내")], entries: [...makeTagAndSeries(), makeEntry("p-1", "글 1")] }),
			{ failOn: { "folders.create": "BAD_REQUEST" } },
		);
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("link", { name: "안내" });
		fireEvent.contextMenu(canvasElement.querySelector('[data-slot="list-table-canvas"]') as HTMLElement);
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "새 폴더" }));
		const input = await within(document.body).findByLabelText("폴더 이름");
		await userEvent.type(input, "새 폴더");
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		await within(document.body).findByText("보낸 값이 맞지 않아요.");

		await userEvent.clear(input);
		await userEvent.click(within(document.body).getByRole("button", { name: "만들기" }));
		await within(document.body).findByText("폴더 이름을 입력해 주세요.");
		await userEvent.type(input, "다른 이름");
		expect(within(document.body).queryByText("보낸 값이 맞지 않아요.")).toBeNull();
	},
};

export const RegressionImeEscapeKeepsSelection: Story = {
	name: "회귀: 한글을 조합하는 중에 누른 Escape는 글 선택을 풀지 않는다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({ entries: [...makeTagAndSeries(), makeEntry("p-1", "글 1")] }));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "글 1" });
		await userEvent.click(canvas.getByRole("checkbox", { name: "글 1 고르기" }));
		await canvas.findByText("1개 선택");
		fireEvent.keyDown(window, { key: "Escape", isComposing: true, keyCode: 229 });
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(canvas.queryByText("1개 선택")).not.toBeNull();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(canvas.queryByText("1개 선택")).toBeNull());
	},
};

const missingListFolderRedirectSpy = fn();
/** 최상위 목록을 연 뒤 `f-new` 주소로 목록 화면을 새로 연다. 폴더 목록은 캐시에 남은 채 다시 읽는다. */
function RefetchFolderListHarness({ client }: { client: MemoryClient }) {
	const [search, setSearch] = useState<ListSearch>({});
	const [queryClient] = useState(
		() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } }),
	);
	return (
		<QueryClientProvider client={queryClient}>
			<I18nProvider language="ko">
				<AdminClientProvider client={client} transport={memoryTransport}>
					<div className="flex h-screen flex-col">
						<button type="button" onClick={() => setSearch({ folder: "f-new" })}>
							새 폴더 주소로 열기
						</button>
						<div className="min-h-0 flex-1">
							<ListPage
								key={search.folder ?? "root"}
								collection="posts"
								{...search}
								onSearchChange={(next) => {
									if (next.folder === undefined) missingListFolderRedirectSpy(next);
									setSearch(next);
								}}
							/>
						</div>
					</div>
				</AdminClientProvider>
			</I18nProvider>
		</QueryClientProvider>
	);
}

const unknownListFolderProgress = { entriesArrived: false, foldersArrived: false };

export const RegressionUnknownFolderShowsLoading: Story = {
	name: "회귀: 캐시에 없는 빈 폴더 주소로 열면, 폴더 목록을 다시 읽는 동안 빈 폴더 안내 대신 불러오는 중을 보인다",
	render: () => {
		localStorage.clear();
		missingListFolderRedirectSpy.mockReset();
		unknownListFolderProgress.entriesArrived = false;
		unknownListFolderProgress.foldersArrived = false;
		const client = createStoryClient(() => ({ entries: [makeEntry("p-root", "최상위 글")] }));
		const origFolders = client.folders.list;
		let calls = 0;
		client.folders.list = async (input) => {
			calls += 1;
			if (calls === 1) return origFolders(input);
			// 다른 탭이 그사이 만든 빈 폴더: 두 번째 읽기부터 보이고, 늦게 온다.
			client.updateSnapshot((prev) =>
				prev.folders.some((item) => item.id === "f-new")
					? prev
					: { ...prev, folders: [...prev.folders, makeFolder("f-new", "새 폴더")] },
			);
			await new Promise((resolve) => setTimeout(resolve, 600));
			const result = await origFolders(input);
			unknownListFolderProgress.foldersArrived = true;
			return result;
		};
		const origEntries = client.entries.list;
		client.entries.list = async (input) => {
			const result = await origEntries(input);
			if (input?.folder_id === "f-new") unknownListFolderProgress.entriesArrived = true;
			return result;
		};
		return <RefetchFolderListHarness client={client} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("최상위 글");
		await userEvent.click(canvas.getByRole("button", { name: "새 폴더 주소로 열기" }));
		// 폴더의 글 목록은 왔고, 폴더 목록은 아직 다시 읽는 중이다.
		await waitFor(() => expect(unknownListFolderProgress.entriesArrived).toBe(true));
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(unknownListFolderProgress.foldersArrived).toBe(false);
		expect(canvas.queryByText("불러오는 중…")).toBeInTheDocument();
		expect(canvas.queryByText("아직 글이 없어요")).not.toBeInTheDocument();
		await canvas.findByText("아직 글이 없어요");
		expect(missingListFolderRedirectSpy).not.toHaveBeenCalled();
	},
};

export const RegressionFocusOutlineOnLinks: Story = {
	name: "회귀: 표와 시트의 폴더 · 글 제목 링크에 키보드 초점 선이 선다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내"), makeFolder("f-domestic", "국내", "f-guide")],
			entries: [
				makeEntry("p-guide", "안내 글", { folderId: "f-guide" }),
				makeEntry("p-untitled", "", { folderId: "f-guide", hoursAgo: 2 }),
			],
		}));
		return <ListStoryHarness client={client} initialSearch={{ folder: "f-guide" }} />;
	},
	play: async ({ canvas }) => {
		expect(await keyboardFocus(await canvas.findByRole("link", { name: "상위 폴더로" }))).toEqual(OUTLINED);
		expect(await keyboardFocus(canvas.getByRole("link", { name: "국내" }))).toEqual(OUTLINED);
		expect(await keyboardFocus(canvas.getByRole("link", { name: "안내 글" }))).toEqual(OUTLINED);
		expect(await keyboardFocus(canvas.getByRole("link", { name: "제목 없음" }))).toEqual(OUTLINED);

		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		await waitFor(() => expect(canvas.queryByRole("table")).toBeNull());
		expect(await tileKeyboardFocus(await canvas.findByRole("link", { name: "상위 폴더로" }))).toEqual(TILE_RINGED);
		expect(await tileKeyboardFocus(canvas.getByRole("link", { name: "국내" }))).toEqual(TILE_RINGED);
		expect(await tileKeyboardFocus(canvas.getByRole("link", { name: "안내 글" }))).toEqual(TILE_RINGED);
	},
};

export const RegressionCanvasMenuOnFullPage: Story = {
	name: "회귀: 글이 화면을 꽉 채워도 표와 시트의 좌우 · 아래 여백을 우클릭하면 템플릿 메뉴가 열린다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: Array.from({ length: 25 }, (_, index) => makeEntry(`p-${index}`, `글 ${index}`, { hoursAgo: index })),
			templates: [
				{
					id: "tpl-notice",
					collection: "posts",
					name: "공지 틀",
					content: shortDoc("공지"),
					created_at: new Date(BASE_TIME),
					updated_at: new Date(BASE_TIME),
				},
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas }) => {
		const scroller = (await canvas.findByRole("link", { name: "글 0" })).closest<HTMLElement>(
			'[data-slot="scroll-area-viewport"]',
		);
		if (!scroller) throw new Error("스크롤 칸이 없다");
		const opened: boolean[] = [];
		const openAtEdges = async () => {
			for (const spot of edgeSpots(scroller)) opened.push(await opensTemplateMenu(spot));
		};
		await openAtEdges();
		await userEvent.click(canvas.getByRole("radio", { name: "시트 보기" }));
		await waitFor(() => expect(canvas.queryByRole("table")).toBeNull());
		await openAtEdges();
		expect(opened).toEqual([true, true, true, true, true, true]);
	},
};

export const PluginFollowsLocale: Story = {
	name: "ADM-LST-31 목록 화면에서 언어를 바꾸면 열려 있는 상태 줄 플러그인 팝업의 맥락도 함께 바뀐다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			schema: makeBlogSchema(["ko", "en"]),
			entries: [makeEntry("p-1", "첫 글", { locales: { ko: "published", en: "draft" }, hoursAgo: 1 })],
		}));
		return <ListStoryHarness client={client} plugins={[deployPlugin]} />;
	},
	play: async ({ canvas }) => {
		await canvas.findByRole("link", { name: "첫 글" });
		const bar = canvas.getByRole("button", { name: /^언어: / }).closest('[data-slot="status-bar"]') as HTMLElement;
		await userEvent.click(within(bar).getByRole("button", { name: /^배포/ }));
		const popup = await within(document.body).findByRole("region", { name: "배포" });
		await userEvent.click(canvas.getByRole("button", { name: /^언어: / }));
		await userEvent.click(await within(document.body).findByRole("menuitemradio", { name: "English" }));
		await waitFor(() => {
			if (!canvas.getByRole("button", { name: /^언어: / }).textContent?.includes("English"))
				throw new Error("아직 언어가 바뀌지 않았다");
		});
		// ADM-LST-31.1
		expect(within(document.body).queryByRole("region", { name: "배포" })).toBe(popup);
		// ADM-LST-31.2
		expect(within(popup).getByText("컬렉션: posts")).toBeVisible();
		// ADM-LST-31.3
		await waitFor(() => expect(within(popup).getByText("언어: en")).toBeVisible());
	},
};

let tagsClient: MemoryClient | null = null;

/** 본문이 없는 `tags` 목록: 공개된 `디자인` · `개발`과 초안 `메모`. */
function renderTags() {
	localStorage.clear();
	tagsClient = createStoryClient(() => ({ schema: makeBlogSchema(["ko"]), entries: makeTagAndSeries() }));
	spyOn(tagsClient.entries, "publish");
	spyOn(tagsClient.entries, "unpublish");
	return <ListStoryHarness client={tagsClient} collection="tags" />;
}

/** 태그 한 줄을 찾는다. */
const findTagRow = async (name: string) => (await screen.findByRole("link", { name })).closest("tr") as HTMLElement;

/** 태그 한 줄의 `더보기` 메뉴에서 `item`을 누른다. */
async function pickInTagMenu(row: HTMLElement, item: string) {
	await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
	await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

export const TagStatusUsesPublicWords: Story = {
	name: "ADM-LST-32 본문이 없는 컬렉션 목록은 상태 표시와 상태 필터에 공개됨을 쓴다",
	render: renderTags,
	play: async ({ canvas }) => {
		const row = await findTagRow("디자인");
		await userEvent.click(canvas.getByRole("button", { name: "상태" }));
		// ADM-LST-32.1
		expect(within(row).getByText("공개됨")).toBeVisible();
		// ADM-LST-32.2
		await waitFor(() => expect(screen.getByRole("checkbox", { name: "공개됨" })).toBeVisible());
	},
};

export const TagPublishFromMenu: Story = {
	name: "ADM-LST-33 본문이 없는 컬렉션 목록의 더보기 메뉴에서 공개를 누르면 항목을 공개한다",
	render: renderTags,
	play: async () => {
		const row = await findTagRow("메모");
		if (!tagsClient) throw new Error("missing tags client");
		const review = publicationReview(await tagsClient.entries.get({ id: TAG.note, locale: "ko", draft: true }));
		await pickInTagMenu(row, "공개");
		// ADM-LST-33.1
		await waitFor(() => expect(tagsClient?.entries.publish).toHaveBeenCalledWith(review));
		// ADM-LST-33.2
		await waitFor(() => expect(within(row).getByText("공개됨")).toBeVisible());
	},
};

export const TagBulkBarUsesPublicWords: Story = {
	name: "ADM-LST-34 본문이 없는 컬렉션 목록에서 항목을 고르면 일괄 작업 막대에 공개와 공개 취소를 보여 준다",
	render: renderTags,
	play: async ({ canvas }) => {
		await findTagRow("디자인");
		await userEvent.click(canvas.getByRole("checkbox", { name: "메모 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "디자인 고르기" }));
		const bar = await canvas.findByRole("toolbar", { name: "일괄 작업" });
		// ADM-LST-34.1
		expect(within(bar).getByRole("button", { name: "공개" })).toBeVisible();
		// ADM-LST-34.2
		expect(within(bar).getByRole("button", { name: "공개 취소" })).toBeVisible();
	},
};

export const TagUnpublishAsksFirst: Story = {
	name: "ADM-LST-35 본문이 없는 컬렉션 목록에서 공개된 항목의 공개 취소는 확인 창을 거쳐 실행한다",
	render: renderTags,
	play: async () => {
		const row = await findTagRow("디자인");
		if (!tagsClient) throw new Error("missing tags client");
		const review = publicationReview(await tagsClient.entries.get({ id: TAG.design, locale: "ko", draft: true }));
		await pickInTagMenu(row, "공개 취소");
		const dialog = await screen.findByRole("alertdialog");
		// ADM-LST-35.1
		await waitFor(() => expect(within(dialog).getByRole("heading", { name: "공개를 취소할까요?" })).toBeVisible());
		// ADM-LST-35.2
		expect(tagsClient?.entries.unpublish).not.toHaveBeenCalled();
		await userEvent.click(within(dialog).getByRole("button", { name: "공개 취소" }));
		// ADM-LST-35.3
		await waitFor(() => expect(tagsClient?.entries.unpublish).toHaveBeenCalledWith(review));
		// ADM-LST-35.4
		await waitFor(() => expect(within(row).getByText("초안")).toBeVisible());
	},
};

export const RegressionBulkContextMenuAndDraftUndo: Story = {
	name: "회귀: 행 Shift+클릭으로 열지 않고 다중 선택해 우클릭으로 휴지통에 보내고 발행 글 되돌리기 시 초안 복귀를 알린다",
	render: () => {
		localStorage.clear();
		const client = createStoryClient(() => ({
			entries: [
				...makeTagAndSeries(),
				makeEntry("p-pub", "발행 글", { locales: { ko: "published" }, hoursAgo: 1 }),
				makeEntry("p-draft", "초안 글", { locales: { ko: "draft" }, hoursAgo: 2 }),
				makeEntry("p-keep", "남길 글", { locales: { ko: "draft" }, hoursAgo: 3 }),
			],
		}));
		return <ListStoryHarness client={client} />;
	},
	play: async ({ canvas, userEvent: user }) => {
		const pubLink = await canvas.findByRole("link", { name: "발행 글" });
		await user.click(canvas.getByRole("checkbox", { name: "발행 글 고르기" }));
		await shiftClick(user, canvas.getByRole("link", { name: "초안 글" }));
		fireEvent.contextMenu(pubLink.closest("tr") as HTMLElement);
		await user.click(await screen.findByRole("menuitem", { name: "2개 휴지통으로" }));
		const dialog = await screen.findByRole("alertdialog");
		await user.click(within(dialog).getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => expect(canvas.queryByRole("link", { name: "초안 글" })).toBeNull());
		expect(canvas.getByRole("link", { name: "남길 글" })).toBeVisible();

		await user.click(await canvas.findByRole("button", { name: "되돌리기" }));
		await waitFor(() => expect(canvas.getByText("되돌렸어요 (발행된 글은 초안으로 돌아가요)")).toBeVisible());
	},
};

let guardClient: MemoryClient;
let guardQueries: QueryClient;

function guardHarness(entries: Entry[], locale = "ko") {
	localStorage.clear();
	guardClient = createStoryClient(() => ({ schema: makeBlogSchema(["ko", "en"]), entries }));
	spyOn(guardClient.entries, "publish");
	spyOn(guardClient.entries, "unpublish");
	return (
		<ListStoryHarness
			client={guardClient}
			initialSearch={{ locale }}
			onQueryClient={(client) => {
				guardQueries = client;
			}}
		/>
	);
}

async function readGuard(id: string, locale = "ko") {
	return publicationReview(await guardClient.entries.get({ id, locale, draft: true }));
}

async function remoteDraftChange(id: string, locale = "ko") {
	const row = await guardClient.entries.get({ id, locale, draft: true });
	await guardClient.entries.update({
		id,
		locale,
		fields: { ...row.fields, title: "최신 작업본" },
		expected_version: row.version,
	});
	await guardQueries.invalidateQueries({ queryKey: entryQueries.all });
}

async function remoteRepublish(id: string) {
	await guardClient.entries.publish({ ...(await readGuard(id)), published_at: "2026-12-11T09:00:00.000Z" });
	await guardQueries.invalidateQueries({ queryKey: entryQueries.all });
}

export const GuardOpenPublicationMenu: Story = {
	name: "ADM-LST-47 열린 발행 메뉴의 검토 버전을 보존한다",
	render: () => guardHarness([makeEntry("p-stale", "검토한 글", { locales: { ko: "draft" } })]),
	play: async ({ canvas, userEvent }) => {
		const row = (await canvas.findByRole("link", { name: "검토한 글" })).closest("tr") as HTMLElement;
		const review = await readGuard("p-stale");
		await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
		const menu = await screen.findByRole("menuitem", { name: "발행" });
		await remoteDraftChange("p-stale");
		await canvas.findByRole("link", { name: "최신 작업본" });
		await userEvent.click(menu);
		// ADM-LST-47.1
		await waitFor(() => expect(mocked(guardClient.entries.publish).mock.calls).toEqual([[review]]));
		// ADM-LST-47.2
		expect(await canvas.findByText("다른 곳에서 글이 바뀌어 발행하지 못했어요.")).toBeVisible();
		const latest = canvas.getByRole("link", { name: "최신 작업본" }).closest("tr") as HTMLElement;
		// ADM-LST-47.3
		expect(within(latest).getByText("초안")).toBeVisible();
	},
};

export const GuardOpenUnpublicationDialog: Story = {
	name: "ADM-LST-48 열린 발행 취소 확인 창의 검토 버전을 보존한다",
	render: () => guardHarness([makeEntry("p-stale", "공개 글", { locales: { ko: "published" } })]),
	play: async ({ canvas, userEvent }) => {
		const row = (await canvas.findByRole("link", { name: "공개 글" })).closest("tr") as HTMLElement;
		const review = await readGuard("p-stale");
		await userEvent.click(within(row).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행 취소" }));
		const dialog = await screen.findByRole("alertdialog");
		await remoteRepublish("p-stale");
		await userEvent.click(within(dialog).getByRole("button", { name: "발행 취소" }));
		// ADM-LST-48.1
		await waitFor(() => expect(mocked(guardClient.entries.unpublish).mock.calls).toEqual([[review]]));
		// ADM-LST-48.2
		expect(await canvas.findByText("다른 곳에서 글이 바뀌어 발행을 취소하지 못했어요.")).toBeVisible();
		// ADM-LST-48.3
		expect(within(row).getByText("발행됨")).toBeVisible();
	},
};

export const GuardBulkPublication: Story = {
	name: "ADM-LST-49 일괄 발행은 선택할 때의 검토 버전을 보존한다",
	render: () =>
		guardHarness(
			[
				makeEntry("p-ok", "정상 초안", { locales: { ko: "draft", en: "draft" }, hoursAgo: 1 }),
				makeEntry("p-stale", "검토한 초안", { locales: { ko: "draft", en: "draft" }, hoursAgo: 2 }),
				makeEntry("p-fallback", "원문 대체 글", { locales: { ko: "draft" }, hoursAgo: 3 }),
				makeEntry("p-own", "직접 발행할 글", { locales: { ko: "draft", en: "draft" }, hoursAgo: 4 }),
			],
			"en",
		),
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("link", { name: "원문 대체 글" });
		const okReview = await readGuard("p-ok", "en");
		const staleReview = await readGuard("p-stale", "en");
		for (const title of ["정상 초안", "검토한 초안", "원문 대체 글", "직접 발행할 글"]) {
			await userEvent.click(canvas.getByRole("checkbox", { name: `${title} 고르기` }));
		}
		const own = canvas.getByRole("link", { name: "직접 발행할 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(own).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행" }));
		await within(own).findByText("발행됨");
		mocked(guardClient.entries.publish).mockClear();
		await remoteDraftChange("p-stale", "en");
		await canvas.findByRole("link", { name: "최신 작업본" });
		await userEvent.click(canvas.getByRole("button", { name: "발행" }));
		// ADM-LST-49.1
		await waitFor(() =>
			expect(mocked(guardClient.entries.publish).mock.calls).toEqual(
				expect.arrayContaining([[okReview], [staleReview]]),
			),
		);
		// ADM-LST-49.2
		expect(mocked(guardClient.entries.publish).mock.calls.some(([input]) => input.id === "p-fallback")).toBe(false);
		// ADM-LST-49.3
		expect(await canvas.findByText("1건 완료, 1건 실패")).toBeVisible();
		const ok = canvas.getByRole("link", { name: "정상 초안" }).closest("tr") as HTMLElement;
		const stale = canvas.getByRole("link", { name: "최신 작업본" }).closest("tr") as HTMLElement;
		// ADM-LST-49.4
		expect(within(ok).getByText("발행됨")).toBeVisible();
		// ADM-LST-49.4
		expect(within(stale).getByText("초안")).toBeVisible();
		// ADM-LST-49.5
		expect(guardClient.entries.publish).toHaveBeenCalledTimes(2);
	},
};

export const GuardBulkUnpublication: Story = {
	name: "ADM-LST-50 일괄 취소는 확인 중 바뀐 공개 글만 건너뛴다",
	render: () =>
		guardHarness([
			makeEntry("p-ok", "정상 공개 글", { locales: { ko: "published" }, hoursAgo: 1 }),
			makeEntry("p-stale", "바뀔 공개 글", { locales: { ko: "published" }, hoursAgo: 2 }),
			makeEntry("p-own", "직접 취소할 글", { locales: { ko: "published" }, hoursAgo: 3 }),
		]),
	play: async ({ canvas, userEvent }) => {
		await canvas.findByRole("link", { name: "정상 공개 글" });
		const okReview = await readGuard("p-ok");
		const staleReview = await readGuard("p-stale");
		await userEvent.click(canvas.getByRole("checkbox", { name: "정상 공개 글 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "바뀔 공개 글 고르기" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "직접 취소할 글 고르기" }));
		const own = canvas.getByRole("link", { name: "직접 취소할 글" }).closest("tr") as HTMLElement;
		await userEvent.click(within(own).getByRole("button", { name: /더보기/ }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "발행 취소" }));
		await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "발행 취소" }));
		await within(own).findByText("초안");
		mocked(guardClient.entries.unpublish).mockClear();
		await userEvent.click(canvas.getByRole("button", { name: "발행 취소" }));
		const dialog = await screen.findByRole("alertdialog");
		await remoteRepublish("p-stale");
		await userEvent.click(within(dialog).getByRole("button", { name: "발행 취소" }));
		// ADM-LST-50.1
		await waitFor(() =>
			expect(mocked(guardClient.entries.unpublish).mock.calls).toEqual(
				expect.arrayContaining([[okReview], [staleReview]]),
			),
		);
		// ADM-LST-50.2
		expect(await canvas.findByText("1건 완료, 1건 실패")).toBeVisible();
		const ok = canvas.getByRole("link", { name: "정상 공개 글" }).closest("tr") as HTMLElement;
		const stale = canvas.getByRole("link", { name: "바뀔 공개 글" }).closest("tr") as HTMLElement;
		// ADM-LST-50.3
		expect(within(ok).getByText("초안")).toBeVisible();
		// ADM-LST-50.3
		expect(within(stale).getByText("발행됨")).toBeVisible();
		// ADM-LST-50.4
		expect(guardClient.entries.unpublish).toHaveBeenCalledTimes(2);
	},
};

const listRefresh = createBackgroundRefreshWitness({
	createClient: createStoryClient,
	cases: [
		{
			operation: "entries.list",
			key: ["entries", "batches"],
			rowName: "갱신 글",
			recover: () => ({ entries: [makeEntry("p-refetch", "갱신 글", { folderId: "f-refetch" })] }),
		},
		{
			operation: "schema.get",
			key: ["schema", "get"],
			label: "갱신 글 컬렉션",
			recover: (prev) => ({
				schema: {
					...prev.schema,
					collections: {
						...prev.schema.collections,
						posts: { ...prev.schema.collections.posts, label: "갱신 글 컬렉션" },
					},
				},
			}),
		},
		{
			operation: "folders.list",
			key: ["folders", "list", "posts"],
			folderName: "새 이름 폴더",
			recover: () => ({ folders: [makeFolder("f-refetch", "새 이름 폴더")] }),
		},
	],
	rowName: "기존 글",
	folderName: "갱신 폴더",
	errorMessage: "목록을 불러오지 못했어요",
	sceneRows: (title) => ({
		entries: [makeEntry("p-refetch", title, { folderId: "f-refetch" })],
		folders: [makeFolder("f-refetch", "갱신 폴더")],
	}),
	pagination: {
		firstName: "묶음 글 1",
		seed: () => ({
			entries: Array.from({ length: 180 }, (_, i) =>
				makeEntry(`page-${i + 1}`, `묶음 글 ${i + 1}`, { folderId: "f-refetch", hoursAgo: i + 1 }),
			),
		}),
	},
});

export const BackgroundRefetchFailure: Story = {
	name: "ADM-LST-51 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다",
	render: () => {
		localStorage.clear();
		return (
			<ListStoryHarness
				client={listRefresh.setup()}
				initialSearch={{ folder: "f-refetch" }}
				onQueryClient={listRefresh.onQueryClient}
			/>
		);
	},
	play: async ({ canvas }) => {
		const { failures, recoveries, pagination } = await listRefresh.observe(canvas);
		// ADM-LST-51.1
		expect(failures).toEqual(listRefresh.expectedFailures);
		// ADM-LST-51.2
		expect(recoveries).toEqual(listRefresh.expectedRecoveries);
		// ADM-LST-51.3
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

const listMutationRefresh = createMutationRefreshWitness({
	createClient: (options) =>
		createStoryClient(
			() => ({
				entries: [
					makeEntry("p-mutated", "옮길 글", { locales: { ko: "draft" } }),
					makeEntry("p-kept", "남은 글", { locales: { ko: "draft" } }),
				],
			}),
			options,
		),
	method: "move",
	operation: "entries.list",
	otherReads: ["schema.get", "folders.list"],
	key: ["entries", "batches"],
	id: "p-mutated",
	name: "옮길 글",
	keepName: "남은 글",
	feedback: (canvas) => canvas.queryByRole("button", { name: "되돌리기" }) !== null,
});

export const MutationRefetchFailure: Story = {
	name: "ADM-LST-53 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다",
	render: () => {
		localStorage.clear();
		return <ListStoryHarness client={listMutationRefresh.setup()} onQueryClient={listMutationRefresh.onQueryClient} />;
	},
	play: async ({ canvas }) => {
		const { failure, recovery } = await listMutationRefresh.observe(canvas);
		// ADM-LST-53.1
		expect(failure).toEqual(listMutationRefresh.expectedFailure);
		// ADM-LST-53.2
		expect(recovery).toEqual(listMutationRefresh.expectedRecovery);
	},
};

const openFromTouch = fn();

export const TouchSheetActions: Story = {
	name: "ADM-LST-52 터치 화면에서도 글 시트의 폴더·글을 고르고 메뉴를 열 수 있다",
	render: () => {
		localStorage.clear();
		localStorage.setItem("monti.admin.listView", JSON.stringify({ view: "sheet" }));
		openFromTouch.mockReset();
		const client = createStoryClient(() => ({
			folders: [makeFolder("f-guide", "안내")],
			entries: [...makeTagAndSeries(), makeEntry("p-1", "첫 글", { locales: { ko: "draft" } })],
		}));
		return <ListStoryHarness client={client} onOpenEntry={openFromTouch} />;
	},
	play: async ({ canvas }) => {
		await withTouchOnly(async () => {
			const tiles = await touchTileActions(canvas, "안내", "첫 글");
			// ADM-LST-52.1
			expect(tiles.shown()).toEqual([true, true, true, true]);
			const preview = await canvas.findByText("첫 글 요약 문장입니다.");
			const tile = preview.closest("article") as HTMLElement;
			const textLayout = () =>
				overlayTextLayout(preview, tile, [...tile.querySelectorAll('[role="checkbox"], button[aria-label$="더보기"]')]);
			const before = textLayout();
			await tiles.select();
			// ADM-LST-52.2
			await waitFor(() =>
				expect({
					...tiles.selection(),
					opened: openFromTouch.mock.calls,
				}).toEqual({ picked: ["true", "true"], count: "2개 선택", folder: true, opened: [] }),
			);
			const after = textLayout();
			// ADM-LST-52.4
			expect([before.clear, after.clear, after.positions]).toEqual([true, true, before.positions]);
			await tiles.openItemMenu();
			// ADM-LST-52.3
			expect(await within(document.body).findByRole("menuitem", { name: "복제" })).toBeVisible();
		});
	},
};
