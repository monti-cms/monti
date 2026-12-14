import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import type { Doc, Entry, Folder, MediaDetail, Schema, Template } from "../../../data/types.ts";
import { shortDoc } from "../../../fixtures/docs.ts";
import { type Fixtures, fixturesOf } from "../../../fixtures/scenarios.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { createMemoryClient, type MemoryClientOptions } from "../../../shared/api/memory-client.ts";
import { AdminClientProvider } from "../../../shared/api/provider.tsx";
import { I18nProvider } from "../../../shared/i18n/i18n.tsx";
import { EditorPage, type EditorPageProps } from "./editor-page.tsx";
import { EntrySideEditor, type EntrySideEditorProps } from "./entry-side-editor.tsx";

const BASE_TIME = Date.UTC(2026, 11, 10, 9, 0);
const COVER_ID = "00000003-0000-4000-8000-000000000001";
const TAG_ID = "00000001-0000-4000-8000-000000000101";
const TAG2_ID = "00000001-0000-4000-8000-000000000102";
const FOLDER_GUIDE_ID = "00000002-0000-4000-8000-000000000001";
const FOLDER_NEWS_ID = "00000002-0000-4000-8000-000000000002";
const TEMPLATE_ID = "00000005-0000-4000-8000-000000000001";
const ENTRY_ID = "00000001-0000-4000-8000-000000000001";
const DRAFT_ID = "00000001-0000-4000-8000-000000000002";
const PUBLISHED_ID = "00000001-0000-4000-8000-000000000003";
const NO_SLUG_ID = "00000001-0000-4000-8000-000000000004";

const TINY_IMAGE_URL =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='90'%3E%3Crect width='160' height='90' fill='%23d8cbb5'/%3E%3C/svg%3E";

function makeDoc(text: string): Doc {
	return { blocks: [{ id: "p-1", type: "paragraph", content: [{ type: "text", text }] }] };
}

function makeFolder(id: string, scope: string, name: string): Folder {
	return { id, scope, name, parent_id: null, created_at: new Date(BASE_TIME) };
}

function makeCoverMedia(): MediaDetail {
	return {
		id: COVER_ID,
		folder_id: null,
		key: COVER_ID,
		filename: "cover-hero.png",
		mime_type: "image/png",
		size: 24_000,
		width: 1600,
		height: 900,
		created_at: new Date(BASE_TIME),
		updated_at: new Date(BASE_TIME),
		url: TINY_IMAGE_URL,
		uses: [],
	};
}

function makeTemplate(): Template {
	return {
		id: TEMPLATE_ID,
		collection: "posts",
		name: "공지 틀",
		content: makeDoc("공지 템플릿 본문입니다."),
		created_at: new Date(BASE_TIME),
		updated_at: new Date(BASE_TIME),
	};
}

function makeBaseSchema(extraFields?: Schema["collections"][string]["fields"]): Schema {
	const base = structuredClone(fixturesOf("default").schema);
	base.locales = ["ko", "en"];
	if (extraFields && base.collections.posts) {
		base.collections.posts.fields = { ...base.collections.posts.fields, ...extraFields };
	}
	return base;
}

function spyUpdates(mutate?: (fixtures: Fixtures) => void) {
	const base = seedFixtures(mutate);
	const updates: Record<string, unknown>[] = [];
	const client: AdminClient = {
		...base,
		entries: {
			...base.entries,
			update: async (input) => {
				updates.push(input as Record<string, unknown>);
				return base.entries.update(input);
			},
		},
	};
	return { client, updates };
}

function seedFixtures(mutate?: (fixtures: Fixtures) => void, clientOptions?: MemoryClientOptions) {
	const client = createMemoryClient(clientOptions);
	const t = new Date(BASE_TIME);
	client.updateSnapshot((prev) => {
		const next: Fixtures = {
			...prev,
			schema: makeBaseSchema(),
			folders: [makeFolder(FOLDER_GUIDE_ID, "posts", "안내"), makeFolder(FOLDER_NEWS_ID, "posts", "소식")],
			media: [makeCoverMedia()],
			templates: [makeTemplate()],
			entries: [
				{
					id: ENTRY_ID,
					collection: "posts",
					locale: "ko",
					source_locale: "ko",
					folder_id: FOLDER_GUIDE_ID,
					slug: "api-key",
					published_at: new Date(BASE_TIME - 60_000),
					created_at: t,
					updated_at: t,
					locales: { ko: "changed" },
					fields: { title: "고친 제목", summary: "짧은 요약", cover: COVER_ID, tags: [TAG_ID] },
					body: {
						blocks: [
							{ id: "b-1", type: "paragraph", content: [{ type: "text", text: "여기는 편집할 본문 문단입니다." }] },
							{
								id: "b-2",
								type: "paragraph",
								content: [
									{
										type: "text",
										text: "복합마크",
										marks: [
											{ type: "highlight", color: "yellow" },
											{ type: "link", href: "https://example.dev", target: "_blank" },
										],
									},
									{ type: "text", text: " " },
									{ type: "text", text: "코드굵게", marks: [{ type: "code" }, { type: "bold" }] },
								],
							},
						],
					},
				},
				{
					id: DRAFT_ID,
					collection: "posts",
					locale: "ko",
					source_locale: "ko",
					folder_id: null,
					slug: "draft-post",
					published_at: null,
					created_at: t,
					updated_at: t,
					locales: { ko: "draft" },
					fields: { title: "초안 글", summary: "" },
					body: makeDoc("초안 본문입니다."),
				},
				{
					id: PUBLISHED_ID,
					collection: "posts",
					locale: "ko",
					source_locale: "ko",
					folder_id: null,
					slug: "live-post",
					published_at: t,
					created_at: t,
					updated_at: t,
					locales: { ko: "published" },
					fields: { title: "발행된 글", summary: "" },
					body: shortDoc("발행된 글"),
				},
				{
					id: NO_SLUG_ID,
					collection: "posts",
					locale: "ko",
					source_locale: "ko",
					folder_id: null,
					slug: null,
					published_at: null,
					created_at: t,
					updated_at: t,
					locales: { ko: "draft" },
					fields: { title: "슬러그 없는 초안" },
					body: makeDoc("본문"),
				},
				{
					id: TAG_ID,
					collection: "tags",
					locale: "ko",
					source_locale: "ko",
					folder_id: null,
					slug: "review",
					published_at: null,
					created_at: t,
					updated_at: t,
					locales: { ko: "draft" },
					fields: { name: "리뷰" },
				},
				{
					id: TAG2_ID,
					collection: "tags",
					locale: "ko",
					source_locale: "ko",
					folder_id: null,
					slug: "design",
					published_at: null,
					created_at: t,
					updated_at: t,
					locales: { ko: "draft" },
					fields: { name: "디자인" },
				},
			],
			publishedSnapshots: {
				[ENTRY_ID]: {
					slug: "api-key-published",
					fields: { title: "옛 제목", summary: "옛 요약", cover: COVER_ID, tags: [TAG_ID] },
					body: makeDoc("옛 발행본 본문입니다."),
					published_at: new Date(BASE_TIME - 60_000),
				},
				[PUBLISHED_ID]: {
					slug: "live-post",
					fields: { title: "발행된 글", summary: "" },
					body: shortDoc("발행된 글"),
					published_at: t,
				},
			},
		};
		mutate?.(next);
		return next;
	});
	return client;
}

function EditorHarness({
	client,
	...props
}: Omit<EditorPageProps, "onBack" | "onOpenEntry"> & {
	client: AdminClient;
	onBack?: () => void;
	onOpenEntry?: (next: { id: string; locale?: string; replace?: boolean }) => void;
}) {
	const [queryClient] = useState(
		() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } }),
	);
	const [currentId, setCurrentId] = useState(props.id);
	const [currentLocale, setCurrentLocale] = useState(props.locale);

	return (
		<I18nProvider language="ko">
			<AdminClientProvider client={client}>
				<QueryClientProvider client={queryClient}>
					<div className="h-screen w-full overflow-hidden">
						<EditorPage
							{...props}
							id={currentId}
							locale={currentLocale}
							onBack={props.onBack ?? fn()}
							onOpenEntry={(next) => {
								props.onOpenEntry?.(next);
								setCurrentId(next.id);
								if (next.locale) setCurrentLocale(next.locale);
							}}
						/>
					</div>
				</QueryClientProvider>
			</AdminClientProvider>
		</I18nProvider>
	);
}

/** TipTap 본문 첫 문단의 부분 텍스트를 선택해 서식 막대를 띄운다. */
function selectTextInEditor(canvasElement: HTMLElement, word: string) {
	const textbox = canvasElement.querySelector(".ProseMirror");
	if (!textbox) throw new Error("ProseMirror not found");
	const walker = document.createTreeWalker(textbox, NodeFilter.SHOW_TEXT);
	let node: Text | null = null;
	while (walker.nextNode()) {
		const cur = walker.currentNode as Text;
		if (cur.data.includes(word)) {
			node = cur;
			break;
		}
	}
	if (!node) throw new Error(`Word not found: ${word}`);
	const start = node.data.indexOf(word);
	const range = document.createRange();
	range.setStart(node, start);
	range.setEnd(node, start + word.length);
	const sel = window.getSelection();
	sel?.removeAllRanges();
	sel?.addRange(range);
	document.dispatchEvent(new Event("selectionchange"));
}

async function pressSave() {
	window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true }));
}

function SideEditorHarness({
	client,
	...props
}: Omit<EntrySideEditorProps, "onClose" | "onOpenEntry"> & {
	client: AdminClient;
	onClose?: EntrySideEditorProps["onClose"];
	onOpenEntry?: EntrySideEditorProps["onOpenEntry"];
}) {
	const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
	return (
		<I18nProvider language="ko">
			<QueryClientProvider client={queryClient}>
				<AdminClientProvider client={client}>
					<div className="flex h-screen justify-end bg-surface-0 p-2">
						<EntrySideEditor {...props} onClose={props.onClose ?? fn()} onOpenEntry={props.onOpenEntry ?? fn()} />
					</div>
				</AdminClientProvider>
			</QueryClientProvider>
		</I18nProvider>
	);
}

const meta: Meta<typeof EditorHarness> = {
	title: "Pages/Editor",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof EditorHarness>;

export const OpenExistingEntry: Story = {
	name: "ADM-EDT-1 기존 글을 열면 상단바, 본문, 글 설정 패널이 현재 글 값으로 표시된다",
	render: () => {
		const client = seedFixtures();
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-EDT-1.1
			expect(
				Boolean(canvas.getByRole("button", { name: "글 목록" })) &&
					Boolean(canvas.getByText("안내 /")) &&
					Boolean(canvas.getByText("바뀜")) &&
					Boolean(canvas.getByText("저장됨")) &&
					Boolean(canvas.getByRole("button", { name: "변경 발행" })),
			).toBe(true);
		});
		// ADM-EDT-1.2
		expect(
			(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value === "고친 제목" &&
				Boolean(canvas.getByText("여기는 편집할 본문 문단입니다.")) &&
				Boolean(canvas.getByText("복합마크")) &&
				Boolean(canvasElement.querySelector("code strong, strong code")),
		).toBe(true);

		await userEvent.click(canvas.getByRole("button", { name: "글 설정" }));
		await waitFor(() => {
			// ADM-EDT-1.3
			expect(
				(canvas.getByRole("textbox", { name: "주소" }) as HTMLInputElement).value === "api-key" &&
					(canvas.getByRole("textbox", { name: "요약" }) as HTMLInputElement).value === "짧은 요약" &&
					Boolean(canvas.getByText("리뷰")),
			).toBe(true);
		});
	},
};

export const CreateNewFromTemplateAndFolder: Story = {
	name: "ADM-EDT-2 새 글 화면에서 템플릿과 폴더를 이어받아 첫 저장으로 글을 만든다",
	render: () => {
		function StatefulNewEntry() {
			const [{ client, openCalls }] = useState(() => {
				const base = seedFixtures();
				const cCalls: unknown[] = [];
				const oCalls: { id: string; locale?: string; replace?: boolean }[] = [];
				const wrapped: AdminClient = {
					...base,
					entries: {
						...base.entries,
						create: async (input) => {
							cCalls.push(input);
							return base.entries.create(input);
						},
						get: async (input) => {
							await new Promise((r) => setTimeout(r, 80));
							return base.entries.get(input);
						},
					},
				};
				(globalThis as Record<string, unknown>).__edt2 = { createCalls: cCalls, openCalls: oCalls };
				return { client: wrapped, openCalls: oCalls };
			});
			const [route, setRoute] = useState<{ id: string; locale?: string; template?: string; folder?: string }>({
				id: "new",
				template: TEMPLATE_ID,
				folder: FOLDER_GUIDE_ID,
			});
			return (
				<EditorHarness
					client={client}
					collection="posts"
					id={route.id}
					locale={route.locale}
					template={route.template}
					folder={route.folder}
					autosaveDelayMs={60_000}
					onOpenEntry={(next) => {
						openCalls.push(next);
						setRoute({ id: next.id, locale: next.locale });
					}}
				/>
			);
		}
		return <StatefulNewEntry />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const bag = (globalThis as Record<string, unknown>).__edt2 as {
			createCalls: Record<string, unknown>[];
			openCalls: { id: string; replace?: boolean }[];
		};
		await waitFor(() => {
			// ADM-EDT-2.1
			expect(canvas.getByText("공지 템플릿 본문입니다.")).toBeTruthy();
		});
		const titleInput = canvas.getByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, "새 공지");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-2.2
			expect(bag.createCalls[0]).toMatchObject({
				collection: "posts",
				locale: "ko",
				folder_id: FOLDER_GUIDE_ID,
				fields: { title: "새 공지" },
			});
		});
		await waitFor(() => {
			// ADM-EDT-2.3
			expect(
				bag.openCalls[0]?.replace === true &&
					Boolean(canvas.getByText("저장됨")) &&
					canvas.getByRole("textbox", { name: "제목" }) === titleInput,
			).toBe(true);
		});
	},
};

export const DebouncedAutosave: Story = {
	name: "ADM-EDT-3 내용을 고치면 잠시 뒤 자동으로 저장된다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt3 = updates;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={120} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const updates = (globalThis as Record<string, unknown>).__edt3 as Record<string, unknown>[];
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(titleInput);
		await userEvent.type(titleInput, "자동 저장 제목");
		// ADM-EDT-3.1
		expect(canvas.getByText("저장 안 됨")).toBeTruthy();
		await waitFor(() => {
			// ADM-EDT-3.2
			expect(
				updates.length === 1 &&
					(updates[0]?.fields as Record<string, unknown>)?.title === "자동 저장 제목" &&
					updates[0]?.expected_updated_at === new Date(BASE_TIME).toISOString() &&
					Boolean(canvas.getByText("저장됨")),
			).toBe(true);
		});
	},
};

export const ImmediateShortcutSave: Story = {
	name: "ADM-EDT-4 단축키로 변경된 내용을 기다리지 않고 즉시 저장한다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt4 = updates;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const updates = (globalThis as Record<string, unknown>).__edt4 as Record<string, unknown>[];
		const bodyBox = await canvas.findByRole("textbox", { name: "본문" });
		await userEvent.click(bodyBox);
		await userEvent.type(bodyBox, " 추가");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-4.1
			expect(
				updates.length === 1 && typeof updates[0]?.expected_updated_at === "string" && Boolean(updates[0]?.body),
			).toBe(true);
		});
		await waitFor(() => {
			// ADM-EDT-4.2
			expect(canvas.getByText("저장됨")).toBeTruthy();
		});
	},
};

export const SlashMenuHeading: Story = {
	name: "ADM-EDT-5 슬래시 메뉴로 본문 블록 종류를 바꾼다",
	render: () => {
		const { client, updates } = spyUpdates((f) => {
			const draft = f.entries.find((e) => e.id === DRAFT_ID);
			if (draft) draft.body = { blocks: [{ id: "empty-p", type: "paragraph", content: [] }] };
		});
		(globalThis as Record<string, unknown>).__edt5 = updates;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const updates = (globalThis as Record<string, unknown>).__edt5 as Record<string, unknown>[];
		const bodyBox = await canvas.findByRole("textbox", { name: "본문" });
		await userEvent.click(bodyBox);
		await userEvent.type(bodyBox, "/");
		await waitFor(() => {
			// ADM-EDT-5.1
			expect(canvas.getByRole("menu", { name: "블록 넣기" })).toBeTruthy();
		});
		await userEvent.click(canvas.getByRole("menuitem", { name: "제목 2" }));
		await userEvent.keyboard("둘째 장");
		await pressSave();
		await waitFor(() => {
			const body = updates[0]?.body as Doc | undefined;
			const h2 = body?.blocks.find((b) => b.type === "heading");
			// ADM-EDT-5.2
			expect(
				h2?.attrs?.level === 2 && h2.content?.some((item) => item.type === "text" && item.text.includes("둘째 장")),
			).toBe(true);
		});
	},
};

export const SelectionFormattingBoldAndLink: Story = {
	name: "ADM-EDT-6 글자를 선택해 서식 막대로 굵게와 링크를 적용한다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt6 = updates;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const updates = (globalThis as Record<string, unknown>).__edt6 as Record<string, unknown>[];
		await canvas.findByText("초안 본문입니다.");
		selectTextInEditor(canvasElement, "본문");
		await waitFor(() => {
			// ADM-EDT-6.1
			expect(canvas.getByRole("toolbar", { name: "글자 서식" })).toBeTruthy();
		});
		await userEvent.click(canvas.getByRole("button", { name: "굵게" }));
		await userEvent.click(canvas.getByRole("button", { name: "링크" }));
		const linkInput = canvas.getByRole("textbox", { name: "링크" });
		await userEvent.type(linkInput, "https://example.dev");
		await userEvent.click(canvas.getByRole("button", { name: "넣기" }));
		await pressSave();
		await waitFor(() => {
			const body = updates[0]?.body as Doc | undefined;
			const node = body?.blocks[0]?.content?.find((c) => c.type === "text" && c.text === "본문");
			const marks = node?.type === "text" ? (node.marks ?? []) : [];
			// ADM-EDT-6.2
			expect(
				marks.some((mk) => mk.type === "bold") &&
					marks.some((mk) => mk.type === "link" && mk.href === "https://example.dev"),
			).toBe(true);
		});
	},
};

export const EditAllSchemaFieldTypes: Story = {
	name: "ADM-EDT-7 글 설정 패널에서 슬러그와 스키마 필드를 수정해 저장한다",
	render: () => {
		const { client, updates } = spyUpdates((f) => {
			f.schema = makeBaseSchema({
				views: { type: "number", label: "조회수" },
				pinned: { type: "boolean", label: "상단 고정" },
				eventAt: { type: "date", label: "행사 일시" },
				category: { type: "select", label: "분류", options: ["공지", "가이드"] },
				source: {
					type: "conditional",
					label: "출처",
					options: {
						external: { fields: { url: { type: "text", label: "외부 링크" } } },
					},
				},
			});
		});
		const created: { input: Record<string, unknown>; id: string }[] = [];
		const origCreate = client.entries.create.bind(client.entries);
		client.entries.create = async (input) => {
			const result = await origCreate(input);
			created.push({ input: input as unknown as Record<string, unknown>, id: result.id });
			return result;
		};
		(globalThis as Record<string, unknown>).__edt7 = updates;
		(globalThis as Record<string, unknown>).__edt7Created = created;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const updates = (globalThis as Record<string, unknown>).__edt7 as Record<string, unknown>[];
		const created = (globalThis as Record<string, unknown>).__edt7Created as {
			input: Record<string, unknown>;
			id: string;
		}[];
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));

		const slugInput = canvas.getByRole("textbox", { name: "주소" });
		await userEvent.clear(slugInput);
		await userEvent.type(slugInput, "updated-slug");

		await userEvent.type(canvas.getByRole("textbox", { name: "요약" }), "새 요약");
		await userEvent.type(canvas.getByRole("spinbutton", { name: "조회수" }), "42");
		await userEvent.click(canvas.getByRole("switch", { name: "상단 고정" }));

		const dateInput = canvasElement.querySelector('input[type="datetime-local"]') as HTMLInputElement;
		await userEvent.type(dateInput, "2026-12-14T10:30");

		await userEvent.click(canvas.getByRole("combobox", { name: "분류" }));
		await userEvent.click(await body.findByRole("option", { name: "가이드" }));

		const tagCombo = canvas.getByRole("combobox", { name: "태그" });
		await userEvent.click(tagCombo);
		await userEvent.click(await body.findByRole("option", { name: "리뷰" }));
		await userEvent.type(tagCombo, "새태그");
		await userEvent.click(await body.findByRole("option", { name: '"새태그" 새로 만들기' }));
		await canvas.findByText("새태그");
		await userEvent.keyboard("{Escape}");

		await userEvent.click(canvas.getByRole("combobox", { name: "출처" }));
		await userEvent.click(await body.findByRole("option", { name: "external" }));
		await userEvent.type(await canvas.findByRole("textbox", { name: "외부 링크" }), "https://monti.dev");

		await pressSave();
		await waitFor(() => {
			// ADM-EDT-7.1
			expect(updates[0]).toMatchObject({ slug: "updated-slug" });
		});
		const fields = updates[0]?.fields as Record<string, unknown>;
		const savedTags = Array.isArray(fields.tags) ? (fields.tags as string[]) : [];
		// ADM-EDT-7.2
		expect(
			fields.summary === "새 요약" &&
				fields.views === 42 &&
				fields.pinned === true &&
				typeof fields.eventAt === "string" &&
				/[+-]\d{2}:\d{2}$/.test(fields.eventAt) &&
				fields.category === "가이드" &&
				JSON.stringify(fields.source) === JSON.stringify({ option: "external", fields: { url: "https://monti.dev" } }),
		).toBe(true);
		// ADM-EDT-7.3
		expect(
			created[0]?.input.collection === "tags" &&
				(created[0]?.input.fields as Record<string, unknown> | undefined)?.name === "새태그" &&
				savedTags.length === 2 &&
				savedTags[0] === TAG_ID &&
				savedTags[1] === created[0]?.id,
		).toBe(true);
	},
};

export const MediaFieldPreviewAndRemove: Story = {
	name: "ADM-EDT-8 글 설정 패널에서 연결된 미디어 필드를 미리 보고 제거한다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt8 = updates;
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const updates = (globalThis as Record<string, unknown>).__edt8 as Record<string, unknown>[];
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		await waitFor(() => {
			// ADM-EDT-8.1
			expect(Boolean(canvas.getByText("cover-hero.png")) && Boolean(canvas.getByAltText("cover-hero.png"))).toBe(true);
		});
		await userEvent.click(canvas.getByRole("button", { name: "cover-hero.png 빼기" }));
		await pressSave();
		await waitFor(() => {
			const fields = updates[0]?.fields as Record<string, unknown> | undefined;
			// ADM-EDT-8.2
			expect(updates.length === 1 && fields?.cover === undefined).toBe(true);
		});
	},
};

export const BodylessCollectionEditor: Story = {
	name: "ADM-EDT-9 본문이 없는 컬렉션은 목록 오른쪽 상세 패널의 필드 폼으로 편집한다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt9 = updates;
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const updates = (globalThis as Record<string, unknown>).__edt9 as Record<string, unknown>[];
		const nameInput = await canvas.findByRole("textbox", { name: "이름" });
		// ADM-EDT-9.1
		expect(
			canvas.queryByRole("textbox", { name: "본문" }) === null &&
				Boolean(canvas.getByRole("textbox", { name: "주소" })) &&
				(nameInput as HTMLInputElement).value === "리뷰",
		).toBe(true);
		await userEvent.clear(nameInput);
		await userEvent.type(nameInput, "업데이트");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-9.2
			expect(
				updates.length === 1 &&
					updates[0]?.body === undefined &&
					(updates[0]?.fields as Record<string, unknown>)?.name === "업데이트",
			).toBe(true);
		});
	},
};

export const HostBlogPreviewSavesFirst: Story = {
	name: "ADM-EDT-10 미리보기가 연결된 경우 변경을 저장한 뒤 실제 블로그 미리보기를 연다",
	render: () => {
		const base = seedFixtures();
		const order: string[] = [];
		const previewEntries: Entry[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					order.push("update");
					return base.entries.update(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt10 = { order, previewEntries };
		return (
			<EditorHarness
				client={client}
				collection="posts"
				id={DRAFT_ID}
				autosaveDelayMs={60_000}
				onPreview={(entry) => {
					order.push("preview");
					previewEntries.push(entry);
				}}
			/>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const bag = (globalThis as Record<string, unknown>).__edt10 as { order: string[]; previewEntries: Entry[] };
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(titleInput);
		await userEvent.type(titleInput, "미리보기 제목");
		await userEvent.click(canvas.getByRole("button", { name: "미리보기" }));
		await waitFor(() => {
			// ADM-EDT-10.1
			expect(bag.order).toEqual(["update", "preview"]);
		});
		// ADM-EDT-10.2
		expect(bag.previewEntries[0]?.fields.title).toBe("미리보기 제목");
	},
};

export const ViewPublishedCopyReadOnly: Story = {
	name: "ADM-EDT-11 발행 이력이 있는 글에서 발행본을 읽기 전용으로 확인한다",
	render: () => {
		const base = seedFixtures();
		const getCalls: unknown[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				get: async (input) => {
					getCalls.push(input);
					return base.entries.get(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt11 = getCalls;
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const getCalls = (globalThis as Record<string, unknown>).__edt11 as Record<string, unknown>[];
		await userEvent.click(await canvas.findByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "발행본 보기" }));
		await waitFor(() => {
			// ADM-EDT-11.1
			expect(getCalls.some((c) => c.id === ENTRY_ID && c.draft === false)).toBe(true);
		});
		await waitFor(() => {
			// ADM-EDT-11.2
			expect(
				Boolean(canvas.getByText("옛 제목")) &&
					Boolean(canvas.getByText("옛 발행본 본문입니다.")) &&
					Boolean(canvas.getByRole("button", { name: "이 버전으로 되돌리기" })) &&
					canvas.getAllByRole("button", { name: "초안으로 돌아가기" }).length >= 1 &&
					canvas.queryByRole("textbox", { name: "본문" }) === null,
			).toBe(true);
		});
	},
};

export const RevertDraftToPublished: Story = {
	name: "ADM-EDT-12 바뀐 초안을 발행본 내용으로 되돌린다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt12 = updates;
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const updates = (globalThis as Record<string, unknown>).__edt12 as Record<string, unknown>[];
		await userEvent.click(await canvas.findByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "발행본으로 되돌리기" }));
		await userEvent.click(await body.findByRole("button", { name: "발행본으로 되돌리기" }));
		await waitFor(() => {
			// ADM-EDT-12.1
			expect(updates[0]).toMatchObject({ slug: "api-key-published", fields: { title: "옛 제목" } });
		});
		await waitFor(() => {
			// ADM-EDT-12.2
			expect(
				(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value === "옛 제목" &&
					Boolean(canvas.getByText("저장됨")),
			).toBe(true);
		});
	},
};

export const PublishSavesUnsavedDraftFirst: Story = {
	name: "ADM-EDT-13 미저장 변경이 있는 초안을 발행하면 저장 후 발행한다",
	render: () => {
		const base = seedFixtures();
		const order: string[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					order.push("update");
					return base.entries.update(input);
				},
				publish: async (input) => {
					order.push("publish");
					return base.entries.publish(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt13 = order;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const order = (globalThis as Record<string, unknown>).__edt13 as string[];
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 수정");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-13.1
			expect(order).toEqual(["update", "publish"]);
		});
		await waitFor(() => {
			// ADM-EDT-13.2
			expect(canvas.getByText("발행됨")).toBeTruthy();
		});
	},
};

export const PublishUnsavedNewEntry: Story = {
	name: "ADM-EDT-14 저장하지 않은 새 글에서 바로 발행하면 생성 후 발행한다",
	render: () => {
		const base = seedFixtures();
		const order: string[] = [];
		const openCalls: { id: string; replace?: boolean }[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				create: async (input) => {
					order.push("create");
					return base.entries.create(input);
				},
				publish: async (input) => {
					order.push("publish");
					return base.entries.publish(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt14 = { order, openCalls };
		return (
			<EditorHarness
				client={client}
				collection="posts"
				id="new"
				autosaveDelayMs={60_000}
				onOpenEntry={(next) => openCalls.push(next)}
			/>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const bag = (globalThis as Record<string, unknown>).__edt14 as {
			order: string[];
			openCalls: { id: string; replace?: boolean }[];
		};
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), "바로 발행 글");
		await userEvent.click(canvas.getByRole("button", { name: "글 설정" }));
		await userEvent.type(canvas.getByRole("textbox", { name: "주소" }), "direct-publish");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-14.1
			expect(bag.order).toEqual(["create", "publish"]);
		});
		await waitFor(() => {
			// ADM-EDT-14.2
			expect(bag.openCalls[0]?.replace === true && Boolean(canvas.getByText("발행됨"))).toBe(true);
		});
	},
};

export const UnpublishEntry: Story = {
	name: "ADM-EDT-15 발행된 글의 발행을 확인 후 취소한다",
	render: () => {
		const base = seedFixtures();
		const unpublishCalls: unknown[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				unpublish: async (input) => {
					unpublishCalls.push(input);
					return base.entries.unpublish(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt15 = unpublishCalls;
		return <EditorHarness client={client} collection="posts" id={PUBLISHED_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const unpublishCalls = (globalThis as Record<string, unknown>).__edt15 as Record<string, unknown>[];
		await userEvent.click(await canvas.findByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "발행 취소" }));
		const confirmBtn = await body.findByRole("button", { name: "발행 취소" });
		const beforeConfirmCount = unpublishCalls.length;
		await userEvent.click(confirmBtn);
		await waitFor(() => {
			// ADM-EDT-15.1
			expect({ beforeConfirmCount, firstCall: unpublishCalls[0] }).toMatchObject({
				beforeConfirmCount: 0,
				firstCall: { id: PUBLISHED_ID, locale: "ko" },
			});
		});
		await waitFor(() => {
			// ADM-EDT-15.2
			expect(canvas.getByText("초안")).toBeTruthy();
		});
	},
};

export const DuplicateSavesFirstThenNavigates: Story = {
	name: "ADM-EDT-16 미저장 변경이 있는 글을 복제하면 저장 후 복제본으로 이동한다",
	render: () => {
		const base = seedFixtures();
		const order: string[] = [];
		const openCalls: { id: string }[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					order.push("update");
					return base.entries.update(input);
				},
				duplicate: async (input) => {
					order.push("duplicate");
					return base.entries.duplicate(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt16 = { order, openCalls };
		return (
			<EditorHarness
				client={client}
				collection="posts"
				id={DRAFT_ID}
				autosaveDelayMs={60_000}
				onOpenEntry={(next) => openCalls.push(next)}
			/>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const bag = (globalThis as Record<string, unknown>).__edt16 as { order: string[]; openCalls: { id: string }[] };
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), " 원본 수정");
		await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "글 복제" }));
		await waitFor(() => {
			// ADM-EDT-16.1
			expect(bag.order).toEqual(["update", "duplicate"]);
		});
		await waitFor(() => {
			// ADM-EDT-16.2
			expect(Boolean(bag.openCalls[0]?.id) && bag.openCalls[0]?.id !== DRAFT_ID).toBe(true);
		});
	},
};

export const TrashBehaviorByPublishHistory: Story = {
	name: "ADM-EDT-17 발행 이력 여부에 따라 휴지통 이동을 즉시 실행하거나 확인 후 실행한다",
	render: () => {
		const base = seedFixtures();
		const trashIds: string[] = [];
		const backCalls: string[] = [];
		const client: AdminClient = {
			...base,
			trash: {
				...base.trash,
				move: async (input) => {
					trashIds.push(input.id);
					return base.trash.move(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt17 = { trashIds, backCalls };
		return (
			<div className="grid h-screen grid-cols-2 gap-2">
				<div data-testid="draft-pane" className="h-full overflow-hidden">
					<EditorHarness
						client={client}
						collection="posts"
						id={DRAFT_ID}
						autosaveDelayMs={60_000}
						onBack={() => backCalls.push("draft")}
					/>
				</div>
				<div data-testid="pub-pane" className="h-full overflow-hidden">
					<EditorHarness
						client={client}
						collection="posts"
						id={PUBLISHED_ID}
						autosaveDelayMs={60_000}
						onBack={() => backCalls.push("published")}
					/>
				</div>
			</div>
		);
	},
	play: async ({ canvasElement }) => {
		const root = within(canvasElement);
		const body = within(document.body);
		const bag = (globalThis as Record<string, unknown>).__edt17 as { trashIds: string[]; backCalls: string[] };

		const draftPane = within(root.getByTestId("draft-pane"));
		await userEvent.click(await draftPane.findByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "휴지통으로" }));
		await waitFor(() => {
			// ADM-EDT-17.1
			expect(bag.trashIds.includes(DRAFT_ID) && bag.backCalls.includes("draft")).toBe(true);
		});

		await waitFor(() => {
			if (body.queryByRole("menuitem", { name: "휴지통으로" })) throw new Error("closing");
		});
		const pubPane = within(root.getByTestId("pub-pane"));
		await userEvent.click(await pubPane.findByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "휴지통으로" }));
		const confirmBtn = await body.findByRole("button", { name: "휴지통으로" });
		await userEvent.click(confirmBtn);
		await waitFor(() => {
			// ADM-EDT-17.2
			expect(bag.trashIds.includes(PUBLISHED_ID) && bag.backCalls.includes("published")).toBe(true);
		});
	},
};

export const LoadingAndNotFoundStates: Story = {
	name: "ADM-EDT-18 글을 불러오는 동안 로딩을 표시하고 없는 글이면 안내한다",
	render: () => {
		const slowClient = seedFixtures(undefined, { delayMs: { "entries.get": 30_000 } });
		const notFoundClient = seedFixtures();
		return (
			<div className="grid h-screen grid-cols-2 gap-2">
				<div data-testid="loading-pane" className="h-full overflow-hidden">
					<EditorHarness client={slowClient} collection="posts" id={DRAFT_ID} />
				</div>
				<div data-testid="notfound-pane" className="h-full overflow-hidden">
					<EditorHarness client={notFoundClient} collection="posts" id="missing-id" />
				</div>
			</div>
		);
	},
	play: async ({ canvasElement }) => {
		const root = within(canvasElement);
		const loadingPane = within(root.getByTestId("loading-pane"));
		await waitFor(() => {
			// ADM-EDT-18.1
			expect(
				Boolean(loadingPane.getByRole("status")) && loadingPane.queryByRole("textbox", { name: "본문" }) === null,
			).toBe(true);
		});
		const notFoundPane = within(root.getByTestId("notfound-pane"));
		await waitFor(() => {
			// ADM-EDT-18.2
			expect(
				Boolean(notFoundPane.getByText("글을 찾을 수 없습니다")) &&
					notFoundPane.getAllByRole("button", { name: "글 목록" }).length >= 1,
			).toBe(true);
		});
	},
};

export const LoadErrorAndRetry: Story = {
	name: "ADM-EDT-19 글 조회에 실패하면 오류 안내를 띄우고 다시 시도로 복구한다",
	render: () => {
		let attempts = 0;
		const client = seedFixtures(undefined, {
			failOn: {
				"entries.get": () => {
					attempts += 1;
					return attempts === 1 ? "INTERNAL_ERROR" : undefined;
				},
			},
		});
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// ADM-EDT-19.1
			expect(
				Boolean(canvas.getByText("글을 불러오지 못했어요")) &&
					Boolean(canvas.getByRole("button", { name: "다시 시도" })),
			).toBe(true);
		});
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		await waitFor(() => {
			// ADM-EDT-19.2
			expect((canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value).toBe("초안 글");
		});
	},
};

export const PublishBlocksWhenRequiredMissing: Story = {
	name: "ADM-EDT-20 슬러그나 필수 필드가 비어 있으면 발행을 막고 글 설정 패널을 연다",
	render: () => {
		const base = seedFixtures();
		const publishCalls: unknown[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				publish: async (input) => {
					publishCalls.push(input);
					return base.entries.publish(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt20 = publishCalls;
		return <EditorHarness client={client} collection="posts" id={NO_SLUG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const publishCalls = (globalThis as Record<string, unknown>).__edt20 as unknown[];
		await userEvent.click(await canvas.findByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-20.1
			expect(publishCalls.length).toBe(0);
		});
		await waitFor(() => {
			// ADM-EDT-20.2
			expect(
				Boolean(canvas.getByText(/발행하려면 먼저 채워야 할 항목/)) &&
					Boolean(canvas.getByRole("region", { name: "글 설정" })),
			).toBe(true);
		});
	},
};

export const ServerPublishRejectionKeepsDraft: Story = {
	name: "ADM-EDT-21 서버가 발행을 거절하면 사유를 알리고 초안 상태를 유지한다",
	render: () => {
		const client = seedFixtures(undefined, {
			failOn: { "entries.publish": "BAD_REQUEST" },
		});
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-21.1
			expect(canvas.getByText("보낸 값이 맞지 않습니다.")).toBeTruthy();
		});
		// ADM-EDT-21.2
		expect(canvas.getByText("초안")).toBeTruthy();
	},
};

export const ConflictLoadLatest: Story = {
	name: "ADM-EDT-22 저장 중 동시 수정 충돌이 나면 나란히 비교해 최신본을 불러온다",
	render: () => {
		const base = seedFixtures();
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async () => {
					base.updateSnapshot((prev) => ({
						...prev,
						entries: prev.entries.map((e) =>
							e.id === DRAFT_ID
								? {
										...e,
										fields: { ...e.fields, title: "서버 최신 제목" },
										body: makeDoc("서버 최신 본문"),
										updated_at: new Date(BASE_TIME + 5_000),
									}
								: e,
						),
					}));
					throw new AdminClientError("CONFLICT", "충돌");
				},
			},
		};
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(titleInput);
		await userEvent.type(titleInput, "내가 고친 제목");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-22.1
			expect(
				Boolean(body.getByText("내 수정본")) &&
					Boolean(body.getByText("최신본")) &&
					Boolean(body.getByText("서버 최신 제목")),
			).toBe(true);
		});
		await userEvent.click(body.getByRole("button", { name: "최신본 불러오기" }));
		await waitFor(() => {
			// ADM-EDT-22.2
			expect(
				(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value === "서버 최신 제목" &&
					Boolean(canvas.getByText("저장됨")),
			).toBe(true);
		});
	},
};

export const ConflictKeepMine: Story = {
	name: "ADM-EDT-23 저장 중 동시 수정 충돌에서 내 수정본 유지를 고르면 최신 기준으로 다시 저장한다",
	render: () => {
		const base = seedFixtures();
		const latestAt = new Date(BASE_TIME + 9_000);
		const updateCalls: Record<string, unknown>[] = [];
		let first = true;
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					updateCalls.push(input as Record<string, unknown>);
					if (first) {
						first = false;
						base.updateSnapshot((prev) => ({
							...prev,
							entries: prev.entries.map((e) =>
								e.id === DRAFT_ID ? { ...e, fields: { ...e.fields, title: "다른 수정" }, updated_at: latestAt } : e,
							),
						}));
						throw new AdminClientError("CONFLICT", "충돌");
					}
					return base.entries.update(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt23 = { updateCalls, latestIso: latestAt.toISOString() };
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const bag = (globalThis as Record<string, unknown>).__edt23 as {
			updateCalls: Record<string, unknown>[];
			latestIso: string;
		};
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(titleInput);
		await userEvent.type(titleInput, "내 제목 유지");
		await pressSave();
		await userEvent.click(await body.findByRole("button", { name: "내 수정본 유지" }));
		await waitFor(() => {
			// ADM-EDT-23.1
			expect(bag.updateCalls[1]?.expected_updated_at).toBe(bag.latestIso);
		});
		await waitFor(() => {
			// ADM-EDT-23.2
			expect(
				(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value === "내 제목 유지" &&
					Boolean(canvas.getByText("저장됨")),
			).toBe(true);
		});
	},
};

export const DuplicateSlugConflictSkipsDiffDialog: Story = {
	name: "ADM-EDT-24 저장 중 슬러그가 다른 글과 겹치면 비교창 없이 슬러그 중복을 알린다",
	render: () => {
		const client = seedFixtures();
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const slugInput = canvas.getByRole("textbox", { name: "주소" });
		await userEvent.clear(slugInput);
		await userEvent.type(slugInput, "api-key");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-24.2
			expect(
				canvas.getAllByText("같은 주소(slug)를 쓰는 글이 이미 있습니다.").length >= 1 &&
					Boolean(canvas.getByText("저장 안 됨")),
			).toBe(true);
		});
		// ADM-EDT-24.1
		expect(body.queryByText("동시 수정 충돌 비교")).toBeNull();
	},
};

export const SaveFailureOrDeletedPreservesInput: Story = {
	name: "ADM-EDT-25 저장에 실패하거나 편집 중 글이 사라지면 안내하고 입력 내용을 보존한다",
	render: () => {
		const client = seedFixtures(undefined, { failOn: { "entries.update": "NOT_FOUND" } });
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(titleInput);
		await userEvent.type(titleInput, "보존되어야 할 제목");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-25.1
			expect(canvas.getByText(/찾을 수 없|사라졌/)).toBeTruthy();
		});
		// ADM-EDT-25.2
		expect(
			(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value === "보존되어야 할 제목" &&
				Boolean(canvas.getByText("저장 안 됨")),
		).toBe(true);
	},
};

export const UnsavedLeaveConfirmDialog: Story = {
	name: "ADM-EDT-26 저장하지 않은 변경이 있을 때 나가려 하면 확인 대화창으로 막는다",
	render: () => {
		const client = seedFixtures();
		const onBack = fn();
		(globalThis as Record<string, unknown>).__edt26 = onBack;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} onBack={onBack} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const onBack = (globalThis as Record<string, unknown>).__edt26 as ReturnType<typeof fn>;
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), " 수정");
		await userEvent.click(canvas.getByRole("button", { name: "글 목록" }));
		await userEvent.click(await body.findByRole("button", { name: "취소" }));
		// ADM-EDT-26.1
		expect(onBack).not.toHaveBeenCalled();

		await userEvent.click(canvas.getByRole("button", { name: "글 목록" }));
		await userEvent.click(await body.findByRole("button", { name: "나가기" }));
		// ADM-EDT-26.2
		expect(onBack).toHaveBeenCalledTimes(1);
	},
};

export const RejectUnsafeLinkHref: Story = {
	name: "ADM-EDT-27 서식 막대에 위험한 링크 주소를 입력하면 거절한다",
	render: () => {
		const client = seedFixtures();
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("초안 본문입니다.");
		selectTextInEditor(canvasElement, "본문");
		await userEvent.click(await canvas.findByRole("button", { name: "링크" }));
		const linkInput = canvas.getByRole("textbox", { name: "링크" });
		await userEvent.type(linkInput, "javascript:alert(1)");
		await userEvent.click(canvas.getByRole("button", { name: "넣기" }));
		await waitFor(() => {
			// ADM-EDT-27.1
			expect(
				Boolean(canvas.getByText("허용되지 않는 링크 주소입니다.")) &&
					canvasElement.querySelector('.ProseMirror a[href^="javascript"]') === null,
			).toBe(true);
		});
		await userEvent.clear(linkInput);
		await userEvent.type(linkInput, "/docs/start");
		await userEvent.click(canvas.getByRole("button", { name: "넣기" }));
		await waitFor(() => {
			// ADM-EDT-27.2
			expect(canvasElement.querySelector('.ProseMirror a[href="/docs/start"]')).toBeTruthy();
		});
	},
};

export const DeduplicateInFlightCreate: Story = {
	name: "ADM-EDT-28 새 글 생성이 진행 중일 때 다시 저장해도 중복 생성하지 않는다",
	render: () => {
		const base = seedFixtures(undefined, { delayMs: { "entries.create": 120 } });
		let createCount = 0;
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				create: async (input) => {
					createCount += 1;
					return base.entries.create(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt28 = () => createCount;
		return <EditorHarness client={client} collection="posts" id="new" autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const getCount = (globalThis as Record<string, unknown>).__edt28 as () => number;
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), "중복 생성 테스트");
		await pressSave();
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-28.1
			expect(getCount()).toBe(1);
		});
		await waitFor(() => {
			// ADM-EDT-28.2
			expect(canvas.getByText("저장됨")).toBeTruthy();
		});
	},
};

export const SerializeSequentialSaves: Story = {
	name: "ADM-EDT-29 저장이 진행되는 동안 다시 저장해도 직전 응답 기준으로 차례대로 저장한다",
	render: () => {
		const base = seedFixtures();
		let active = 0;
		let maxOverlap = 0;
		const calls: { expected?: string; returnedIso?: string }[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					active += 1;
					maxOverlap = Math.max(maxOverlap, active);
					const record: { expected?: string; returnedIso?: string } = {
						expected: "expected_updated_at" in input ? String(input.expected_updated_at) : undefined,
					};
					calls.push(record);
					await new Promise((resolve) => setTimeout(resolve, 100));
					const result = await base.entries.update(input);
					if (!Array.isArray(result)) record.returnedIso = result.updated_at.toISOString();
					active -= 1;
					return result;
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt29 = { calls, getMaxOverlap: () => maxOverlap };
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const bag = (globalThis as Record<string, unknown>).__edt29 as {
			calls: { expected?: string; returnedIso?: string }[];
			getMaxOverlap: () => number;
		};
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 1차");
		await pressSave();
		await userEvent.type(titleInput, " 2차");
		await pressSave();
		await waitFor(() => {
			// ADM-EDT-29.1
			expect(bag.calls.length === 2 && bag.getMaxOverlap() === 1).toBe(true);
		});
		// ADM-EDT-29.2
		expect(bag.calls[1]?.expected).toBe(bag.calls[0]?.returnedIso);
	},
};

export const PublishPendingDisablesSplitButton: Story = {
	name: "ADM-EDT-30 발행이 진행 중일 때 발행 버튼과 분할 메뉴를 비활성화한다",
	render: () => {
		const client = seedFixtures(undefined, { delayMs: { "entries.publish": 150 } });
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const publishBtn = await canvas.findByRole("button", { name: "발행하기" });
		const menuBtn = canvas.getByRole("button", { name: "발행 및 글 작업" });
		await userEvent.click(publishBtn);
		await waitFor(() => {
			// ADM-EDT-30.1
			expect(publishBtn.hasAttribute("disabled") && menuBtn.hasAttribute("disabled")).toBe(true);
		});
		await waitFor(() => {
			// ADM-EDT-30.2
			expect(!publishBtn.hasAttribute("disabled") && Boolean(canvas.getByText("발행됨"))).toBe(true);
		});
	},
};
