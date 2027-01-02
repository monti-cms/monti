import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, fn, mocked, screen, userEvent, waitFor, within } from "storybook/test";
import type { Doc, Entry } from "../../../data/types.ts";
import { fixtureVersions } from "../../../fixtures/builders.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { observeDialogExit, stableDialogExit } from "../../../fixtures/story-actions.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { publicationReview } from "../../../shared/api/publication-review.ts";
import { EditorPage } from "./editor-page.tsx";
import { conflictBodyColumns, conflictDoc } from "./story-conflict.ts";
import {
	BASE_TIME,
	COVER_ID,
	DRAFT_ID,
	ENTRY_ID,
	FOLDER_GUIDE_ID,
	makeBaseSchema,
	makeDoc,
	NO_SLUG_ID,
	PUBLISHED_ID,
	recordCalls,
	seedFixtures,
	spyTrash,
	spyUpdates,
	TAG_ID,
	TEMPLATE_ID,
} from "./story-fixtures.ts";
import {
	bodyScene,
	EditorHarness,
	EditorProviders,
	findBody,
	isPanelSaved,
	isSaved,
	pressSave,
	SideEditorHarness,
	selectTextInEditor,
} from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Page",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof EditorHarness>;
type Recorder = ReturnType<typeof recordCalls>;

export const OpenExistingEntry: Story = {
	name: "ADM-EDT-1 기존 글을 열면 상단바, 본문, 글 설정 패널이 현재 글 값으로 표시된다",
	render: () => {
		const client = seedFixtures();
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			// 상단에 글 제목도 폴더 경로(`안내`)도 상태도 없다. 상태는 도화지 제목 바로 위에 선다.
			const bar = canvasElement.querySelector<HTMLElement>('[data-slot="editor-topbar"]') as HTMLElement;
			const meta = canvasElement.querySelector<HTMLElement>('[data-slot="document-canvas-meta"]') as HTMLElement;
			// ADM-EDT-1.1
			expect(
				Boolean(within(bar).getByRole("button", { name: "글 목록" })) &&
					!bar.textContent?.includes("고친 제목") &&
					!bar.textContent?.includes("안내") &&
					!bar.textContent?.includes("바뀜") &&
					Boolean(within(meta).getByText("바뀜")) &&
					Boolean(within(bar).getByText("저장됨")) &&
					Boolean(within(bar).getByRole("button", { name: "변경 발행" })),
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
				const recorder = recordCalls(seedFixtures(undefined, { delayMs: { "entries.get": 80 } }));
				const oCalls: { id: string; locale?: string; replace?: boolean }[] = [];
				(globalThis as Record<string, unknown>).__edt2 = { recorder, openCalls: oCalls };
				return { client: recorder.client, openCalls: oCalls };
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
			recorder: Recorder;
			openCalls: { id: string; replace?: boolean }[];
		};
		await waitFor(() => {
			// ADM-EDT-2.1
			expect(canvas.getByText("공지 템플릿 본문입니다.")).toBeTruthy();
		});
		const titleInput = canvas.getByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, "새 공지");
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-2.2
			expect(bag.recorder.calls["entries.create"]?.[0]).toMatchObject({
				collection: "posts",
				locale: "ko",
				folder_id: FOLDER_GUIDE_ID,
				fields: { title: "새 공지" },
				body: { blocks: [{ type: "paragraph", content: [{ type: "text", text: "공지 템플릿 본문입니다." }] }] },
			});
		});
		await waitFor(() => {
			// ADM-EDT-2.3
			expect(bag.openCalls[0]).toMatchObject({ id: expect.any(String), replace: true });
		});
		const created = bag.recorder.writes.find((call) => call.op === "entries.create")?.result as Entry;
		// ADM-EDT-2.3
		expect(bag.openCalls[0]?.id).toBe(created.id);
		await waitFor(() => {
			// ADM-EDT-2.3
			expect(Boolean(canvas.getByText("저장됨")) && canvas.getByRole("textbox", { name: "제목" }) === titleInput).toBe(
				true,
			);
		});
	},
};

export const DebouncedAutosave: Story = {
	name: "ADM-EDT-3 내용을 고치면 잠시 뒤 자동으로 저장된다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt3 = { client, updates };
		// 느린 CI에서도 글자를 치는 사이나 `저장 안 됨`을 보기 전에 자동 저장이 돌지 않을 만큼 길게 둔다.
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={1000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const { client, updates } = (globalThis as Record<string, unknown>).__edt3 as {
			client: AdminClient;
			updates: Record<string, unknown>[];
		};
		const initial = await client.entries.get({ id: DRAFT_ID, locale: "ko", draft: true });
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
					updates[0]?.expected_version === initial.version &&
					Boolean(canvas.getByText("저장됨")),
			).toBe(true);
		});
	},
};

export const ImmediateShortcutSave: Story = {
	name: "ADM-EDT-4 저장 버튼으로 변경된 내용을 기다리지 않고 즉시 저장한다",
	render: () => {
		const { client, updates } = spyUpdates();
		(globalThis as Record<string, unknown>).__edt4 = { client, updates };
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const { client, updates } = (globalThis as Record<string, unknown>).__edt4 as {
			client: AdminClient;
			updates: Record<string, unknown>[];
		};
		const initial = await client.entries.get({ id: DRAFT_ID, locale: "ko", draft: true });
		const bodyBox = await canvas.findByRole("textbox", { name: "본문" });
		await userEvent.click(bodyBox);
		await userEvent.type(bodyBox, " 추가");
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-4.1
			expect(updates).toHaveLength(1);
		});
		const sent = (updates[0]?.body as Doc).blocks.flatMap((block) => block.content ?? []);
		// ADM-EDT-4.1
		expect(sent.map((node) => (node.type === "text" ? node.text : "")).join("")).toContain(" 추가");
		// ADM-EDT-4.1
		expect(updates[0]?.expected_version).toBe(initial.version);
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
			expect(screen.getByRole("listbox", { name: "블록 넣기" })).toBeTruthy();
		});
		await userEvent.click(screen.getByRole("option", { name: "제목 2" }));
		await userEvent.keyboard("둘째 장");
		await pressSave(canvasElement);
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
			expect(screen.getByRole("toolbar", { name: "글자 서식" })).toBeTruthy();
		});
		await userEvent.click(screen.getByRole("button", { name: "굵게" }));
		await userEvent.click(screen.getByRole("button", { name: "링크" }));
		const linkInput = await screen.findByRole("textbox", { name: "링크" });
		await userEvent.type(linkInput, "https://example.dev");
		await userEvent.click(screen.getByRole("button", { name: "넣기" }));
		await pressSave(canvasElement);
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
		// 고른 태그가 있으면 입력칸은 폭 없는 커서 자리라, 이미 초점이 있는 칸에 이어서 친다.
		await userEvent.keyboard("새태그");
		await userEvent.click(await body.findByRole("option", { name: '"새태그" 새로 만들기' }));
		await canvas.findByText("새태그");
		await userEvent.keyboard("{Escape}");

		await userEvent.click(canvas.getByRole("combobox", { name: "출처" }));
		await userEvent.click(await body.findByRole("option", { name: "external" }));
		await userEvent.type(await canvas.findByRole("textbox", { name: "외부 링크" }), "https://monti.dev");

		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-7.1
			expect(updates[0]).toMatchObject({ slug: "updated-slug" });
		});
		const fields = updates[0]?.fields as Record<string, unknown>;
		const savedTags = Array.isArray(fields.tags) ? (fields.tags as string[]) : [];
		// ADM-EDT-7.2
		expect(fields).toMatchObject({
			summary: "새 요약",
			views: 42,
			pinned: true,
			eventAt: expect.stringMatching(/[+-]\d{2}:\d{2}$/),
			category: "가이드",
			source: { option: "external", fields: { url: "https://monti.dev" } },
		});
		// ADM-EDT-7.2
		expect(Date.parse(String(fields.eventAt))).toBe(new Date(2026, 11, 14, 10, 30).getTime());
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

export const SlugFromTitle: Story = {
	name: "ADM-EDT-40 글 설정의 주소 칸에서 제목으로 만들기를 누르면 제목으로 만든 주소로 바꾸고 입력칸을 전체 선택한다",
	render: () => {
		const { client, updates } = spyUpdates((fixtures) => {
			const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
			if (!draft) return;
			draft.slug = "old-slug";
			draft.fields.title = "제주 여행 2026";
		});
		(globalThis as Record<string, unknown>).__edt40 = updates;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const slug = canvas.getByRole<HTMLInputElement>("textbox", { name: "주소" });
		const make = canvas.getByRole("button", { name: "제목으로 만들기" });
		const title = canvas.getByRole("textbox", { name: "제목" });
		const isOff = () => make.matches(":disabled, [data-disabled]");
		const before = isOff();
		await userEvent.click(make);
		const made = [slug.value, slug.value.slice(slug.selectionStart ?? 0, slug.selectionEnd ?? 0), isOff()];
		const focused = document.activeElement === slug;
		await userEvent.clear(title);
		const withoutTitle = isOff();
		// ADM-EDT-40.1
		expect({ before, made, focused, withoutTitle }).toEqual({
			before: false,
			made: ["jeju-yeohaeng-2026", "jeju-yeohaeng-2026", true],
			focused: true,
			withoutTitle: true,
		});
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-40.2
			expect((globalThis as Record<string, unknown>).__edt40).toEqual([
				expect.objectContaining({ slug: "jeju-yeohaeng-2026" }),
			]);
		});
	},
};

export const TypeDateYear: Story = {
	name: "회귀: 날짜의 연도를 한 자리씩 쳐도 칸이 비지 않고, 네 자리가 되면 저장할 값이 된다",
	render: () => {
		const { client, updates } = spyUpdates((fixtures) => {
			fixtures.schema = makeBaseSchema({ eventAt: { type: "date", label: "행사 일시" } });
			const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
			if (draft) draft.fields.eventAt = new Date(2025, 11, 14, 10, 0).toISOString();
		});
		(globalThis as Record<string, unknown>).__dateUpdates = updates;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정" }));
		const date = await canvas.findByLabelText<HTMLInputElement>("행사 일시");
		date.focus();
		/** 연도를 치는 동안 브라우저는 앞을 0으로 채운 값을 준다. */
		const type = (value: string) => {
			fireEvent.change(date, { target: { value } });
			return date.value;
		};
		const typing = ["0002-12-14T10:00", "0020-12-14T10:00", "0202-12-14T10:00"];
		expect([typing.map(type), canvas.queryByText("저장됨") !== null]).toEqual([typing, true]);
		// 다 치지 않고 나가면 저장된 날짜로 돌아간다.
		date.blur();
		await waitFor(() => expect(date.value).toBe("2025-12-14T10:00"));
		date.focus();
		expect([...typing, "2026-12-14T10:00"].map(type).at(-1)).toBe("2026-12-14T10:00");
		await pressSave(canvasElement);
		const saved = (globalThis as Record<string, unknown>).__dateUpdates as { fields: { eventAt?: string } }[];
		await waitFor(() => expect(saved[0]?.fields.eventAt).toMatch(/^2026-12-14T10:00:00[+-]\d{2}:\d{2}$/));
		await waitFor(() => expect(canvas.queryByText("저장됨")).not.toBeNull());
		// 비우면 값이 없어진다.
		expect(type("")).toBe("");
		await pressSave(canvasElement);
		await waitFor(() => expect(saved[1]?.fields).not.toHaveProperty("eventAt", expect.any(String)));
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
		await pressSave(canvasElement);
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
		await pressSave(canvasElement);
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

let leaving: { tab: { close: () => void }; preview: () => void; leave: () => void; answerSave: () => void };
export const RegressionLeaveWhilePreviewSaves: Story = {
	name: "회귀: 미리보기가 저장을 기다리는 동안 편집 화면이 사라지면 확보한 탭을 바로 닫고, 늦게 저장되어도 열지 않는다",
	render: function Leaving() {
		const [open, setOpen] = useState(true);
		const [client] = useState((): AdminClient => {
			const base = seedFixtures();
			let answerSave = () => {};
			const answered = new Promise<void>((resolve) => {
				answerSave = resolve;
			});
			leaving = { tab: { close: fn() }, preview: fn(), leave: () => setOpen(false), answerSave };
			const update: AdminClient["entries"]["update"] = async (input) => {
				await answered;
				return base.entries.update(input);
			};
			return { ...base, entries: { ...base.entries, update } };
		});
		if (!open) return <p>떠난 화면</p>;
		return (
			<EditorHarness
				client={client}
				collection="posts"
				id={DRAFT_ID}
				autosaveDelayMs={60_000}
				reservePreviewTab={() => leaving.tab as Window}
				onPreview={leaving.preview}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), " 고침");
		await userEvent.click(canvas.getByRole("button", { name: "미리보기" }));
		expect(leaving.tab.close).not.toHaveBeenCalled();
		leaving.leave();
		await canvas.findByText("떠난 화면");
		expect(leaving.tab.close).toHaveBeenCalledTimes(1);
		leaving.answerSave();
		// 늦은 저장이 탭을 연다면 드러날 만큼 기다린다.
		await new Promise((resolve) => setTimeout(resolve, 150));
		expect([mocked(leaving.preview).mock.calls, mocked(leaving.tab.close).mock.calls.length]).toEqual([[], 1]);
	},
};

let thrownTab: { close: () => void };
export const RegressionPreviewCallbackThrows: Story = {
	name: "회귀: 저장한 글을 여는 함수가 오류를 던지면 확보한 탭을 닫고 오류를 알린다",
	render: () => {
		thrownTab = { close: fn() };
		return (
			<EditorHarness
				client={seedFixtures()}
				collection="posts"
				id={DRAFT_ID}
				autosaveDelayMs={60_000}
				reservePreviewTab={() => thrownTab as Window}
				onPreview={() => {
					throw new Error("열지 못했다");
				}}
			/>
		);
	},
	play: async ({ canvas }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "미리보기" }));
		await waitFor(() => expect(thrownTab.close).toHaveBeenCalledTimes(1));
		expect(await screen.findByText("서버에 닿지 못했어요. 다시 시도해 주세요.")).toBeInTheDocument();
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

export const PublishedViewFollowsRepublish: Story = {
	name: "회귀: 발행본을 본 뒤 다시 발행하고 또 보면 새 발행본의 본문이 보인다",
	render: () => {
		const base = seedFixtures();
		let publishedReads = 0;
		// 두 번째 발행본 읽기부터 늦춘다. 그사이 전에 읽어 둔 옛 발행본이 그려지는지 본다.
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				get: async (input) => {
					if (input.draft === false && ++publishedReads > 1) await new Promise((r) => setTimeout(r, 300));
					return base.entries.get(input);
				},
			},
		};
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const viewPublished = async () => {
			await userEvent.click(await canvas.findByRole("button", { name: "발행 및 글 작업" }));
			await userEvent.click(await body.findByRole("menuitem", { name: "발행본 보기" }));
		};
		await viewPublished();
		await canvas.findByText("옛 발행본 본문입니다.");
		await userEvent.click(canvas.getAllByRole("button", { name: "초안으로 돌아가기" })[0] as HTMLElement);
		await userEvent.click(await canvas.findByRole("button", { name: "변경 발행" }));
		await canvas.findByText("발행됨");
		// 발행본과 같은 글에는 `발행본 보기`가 없다. 초안을 한 번 더 고쳐 다시 연다.
		await userEvent.type(canvas.getByRole("textbox", { name: "제목" }), " 또");
		await userEvent.click(canvas.getByRole("button", { name: "저장" }));
		await canvas.findByRole("button", { name: "변경 발행" });
		await viewPublished();
		expect([canvas.queryByText("옛 발행본 본문입니다."), canvas.queryByText("불러오는 중…") !== null]).toEqual([
			null,
			true,
		]);
		await waitFor(() => {
			expect([
				canvas.queryByRole("textbox", { name: "본문" }),
				canvas.queryByText("여기는 편집할 본문 문단입니다.") !== null,
				canvas.queryByText("옛 발행본 본문입니다."),
			]).toEqual([null, true, null]);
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
			expect(updates[0]).toMatchObject({
				slug: "api-key-published",
				fields: { title: "옛 제목", summary: "옛 요약", cover: COVER_ID, tags: [TAG_ID] },
				body: makeDoc("옛 발행본 본문입니다."),
			});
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
		const recorder = recordCalls(seedFixtures());
		(globalThis as Record<string, unknown>).__edt13 = recorder;
		return <EditorHarness client={recorder.client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const { calls, writes } = (globalThis as Record<string, unknown>).__edt13 as Recorder;
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 수정");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-13.1
			expect(writes).toMatchObject([
				{ op: "entries.update", input: { id: DRAFT_ID, fields: { title: "초안 글 수정" } } },
				{ op: "entries.publish" },
			]);
		});
		// ADM-EDT-13.1
		expect(calls["entries.publish"]).toEqual([publicationReview(writes[0]?.result as Entry)]);
		await waitFor(() => {
			// ADM-EDT-13.2
			expect(canvas.getByText("발행됨")).toBeTruthy();
		});
	},
};

export const RepublishWithCurrentTime: Story = {
	name: "ADM-EDT-39 발행 이력이 있는 글에서 현재 시각으로 다시 발행하면 미저장 변경을 저장한 뒤 발행 시각을 갱신한다",
	render: () => {
		const base = seedFixtures();
		const calls: { op: string; title?: unknown; publishedAt?: string }[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					calls.push({ op: "update", title: "fields" in input ? input.fields?.title : undefined });
					return base.entries.update(input);
				},
				publish: async (input) => {
					calls.push({ op: "publish", publishedAt: input.published_at });
					return base.entries.publish(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt39 = calls;
		return <EditorHarness client={client} collection="posts" id={ENTRY_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const calls = (globalThis as Record<string, unknown>).__edt39 as unknown[];
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), " 다시");
		await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await screen.findByRole("menuitem", { name: "현재 시각으로 다시 발행" }));
		await waitFor(() => {
			// ADM-EDT-39.1
			expect(calls).toEqual([
				{ op: "update", title: "고친 제목 다시" },
				{ op: "publish", publishedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) },
			]);
		});
		await waitFor(() => {
			// ADM-EDT-39.2
			expect(canvas.getByText("발행됨")).toBeTruthy();
		});
	},
};

export const PublishUnsavedNewEntry: Story = {
	name: "ADM-EDT-14 저장하지 않은 새 글에서 바로 발행하면 생성 후 발행한다",
	render: () => {
		const recorder = recordCalls(seedFixtures());
		const openCalls: { id: string; replace?: boolean }[] = [];
		(globalThis as Record<string, unknown>).__edt14 = { recorder, openCalls };
		return (
			<EditorHarness
				client={recorder.client}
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
			recorder: Recorder;
			openCalls: { id: string; replace?: boolean }[];
		};
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), "바로 발행 글");
		await userEvent.click(canvas.getByRole("button", { name: "글 설정" }));
		await userEvent.type(canvas.getByRole("textbox", { name: "주소" }), "direct-publish");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-14.1
			expect(bag.recorder.writes.map((call) => call.op)).toEqual(["entries.create", "entries.publish"]);
		});
		const created = bag.recorder.writes[0]?.result as Entry;
		// ADM-EDT-14.1
		expect(bag.recorder.calls["entries.publish"]).toEqual([publicationReview(created)]);
		await waitFor(() => {
			// ADM-EDT-14.2
			expect(bag.openCalls[0]).toMatchObject({ id: created.id, replace: true });
			// ADM-EDT-14.2
			expect(canvas.getByText("발행됨")).toBeTruthy();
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
		(globalThis as Record<string, unknown>).__edt15 = {
			calls: unpublishCalls,
			review: async () => publicationReview(await base.entries.get({ id: PUBLISHED_ID, locale: "ko", draft: true })),
		};
		return <EditorHarness client={client} collection="posts" id={PUBLISHED_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const { calls: unpublishCalls, review } = (globalThis as Record<string, unknown>).__edt15 as {
			calls: unknown[];
			review: () => Promise<ReturnType<typeof publicationReview>>;
		};
		const reviewed = await review();
		await userEvent.click(await canvas.findByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "발행 취소" }));
		const confirmBtn = await body.findByRole("button", { name: "발행 취소" });
		const beforeConfirmCount = unpublishCalls.length;
		await userEvent.click(confirmBtn);
		await waitFor(() => {
			// ADM-EDT-15.1
			expect({ beforeConfirmCount, firstCall: unpublishCalls[0] }).toEqual({
				beforeConfirmCount: 0,
				firstCall: reviewed,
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
		const recorder = recordCalls(seedFixtures());
		const openCalls: { id: string }[] = [];
		(globalThis as Record<string, unknown>).__edt16 = { recorder, openCalls };
		return (
			<EditorHarness
				client={recorder.client}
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
		const bag = (globalThis as Record<string, unknown>).__edt16 as {
			recorder: Recorder;
			openCalls: { id: string }[];
		};
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), " 원본 수정");
		await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "글 복제" }));
		await waitFor(() => {
			// ADM-EDT-16.1
			expect(bag.recorder.writes).toMatchObject([
				{ op: "entries.update", input: { id: DRAFT_ID, fields: { title: "초안 글 원본 수정" } } },
				{ op: "entries.duplicate" },
			]);
		});
		// ADM-EDT-16.1
		expect(bag.recorder.calls["entries.duplicate"]).toEqual([{ id: DRAFT_ID }]);
		await waitFor(() => {
			// ADM-EDT-16.2
			expect(Boolean(bag.openCalls[0]?.id) && bag.openCalls[0]?.id !== DRAFT_ID).toBe(true);
		});
	},
};

export const TrashBehaviorByPublishHistory: Story = {
	name: "ADM-EDT-17 발행 이력 여부에 따라 휴지통 이동을 즉시 실행하거나 확인 후 실행한다",
	render: () => {
		const { client, trashIds } = spyTrash(seedFixtures());
		const backCalls: string[] = [];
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

		await waitFor(
			() => {
				if (body.queryByRole("menuitem", { name: "휴지통으로" })) throw new Error("closing");
			},
			{ timeout: 5000 },
		);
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
				Boolean(notFoundPane.getByText("글을 찾을 수 없어요")) &&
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
		const recorder = recordCalls(seedFixtures());
		(globalThis as Record<string, unknown>).__edt20 = recorder;
		return <EditorHarness client={recorder.client} collection="posts" id={NO_SLUG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const { calls } = (globalThis as Record<string, unknown>).__edt20 as Recorder;
		await userEvent.click(await canvas.findByRole("button", { name: "발행하기" }));
		await waitFor(() => {
			// ADM-EDT-20.2
			expect(
				Boolean(canvas.getByText(/발행하려면 먼저 채워야 할 항목/)) &&
					Boolean(canvas.getByRole("region", { name: "글 설정" })),
			).toBe(true);
		});
		// ADM-EDT-20.1
		expect(calls["entries.publish"]).toEqual([]);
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
			expect(canvas.getByText("보낸 값이 맞지 않아요.")).toBeTruthy();
		});
		// ADM-EDT-21.2
		expect(canvas.getByText("초안")).toBeTruthy();
	},
};

export const ConflictLoadLatest: Story = {
	name: "ADM-EDT-22 저장 중 동시 수정 충돌이 나면 나란히 비교해 최신본을 불러온다",
	render: () => {
		const base = seedFixtures((fixtures) => {
			const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
			if (draft) draft.body = conflictDoc("3개", "내 설명");
		});
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async () => {
					const current = await base.entries.get({ id: DRAFT_ID, locale: "ko", draft: true });
					await base.entries.update({
						id: DRAFT_ID,
						locale: "ko",
						fields: { ...current.fields, title: "서버 최신 제목" },
						body: conflictDoc("9개", "최신 설명"),
						expected_version: current.version,
					});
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
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-22.1
			expect(
				Boolean(body.getByText("내 수정본")) &&
					Boolean(body.getByText("최신본")) &&
					Boolean(body.getByText("서버 최신 제목")),
			).toBe(true);
		});
		const dialog = await body.findByRole("dialog", { name: "동시 수정 충돌 비교" });
		// ADM-EDT-22.3
		expect(conflictBodyColumns(dialog)).toEqual([
			["같은 본문", "이름 | 수량", "상자 | 3개", "내 설명"],
			["같은 본문", "이름 | 수량", "상자 | 9개", "최신 설명"],
		]);
		const exit = await observeDialogExit(
			dialog,
			() => userEvent.click(body.getByRole("button", { name: "최신본 불러오기" })),
			true,
		);
		// ADM-EDT-22.4
		expect(exit).toEqual(stableDialogExit);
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
		let latestVersion: string | undefined;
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
						const current = await base.entries.get({ id: DRAFT_ID, locale: "ko", draft: true });
						const changed = await base.entries.update({
							id: DRAFT_ID,
							locale: "ko",
							fields: { ...current.fields, title: "다른 수정" },
							expected_version: current.version,
						});
						if (Array.isArray(changed)) throw new Error("한 글의 작업본이어야 한다");
						latestVersion = changed.version;
						throw new AdminClientError("CONFLICT", "충돌");
					}
					return base.entries.update(input);
				},
			},
		};
		(globalThis as Record<string, unknown>).__edt23 = { updateCalls, getLatestVersion: () => latestVersion };
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const bag = (globalThis as Record<string, unknown>).__edt23 as {
			updateCalls: Record<string, unknown>[];
			getLatestVersion: () => string | undefined;
		};
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.clear(titleInput);
		await userEvent.type(titleInput, "내 제목 유지");
		await pressSave(canvasElement);
		await userEvent.click(await body.findByRole("button", { name: "내 수정본 유지" }));
		await waitFor(() => {
			// ADM-EDT-23.1
			expect(bag.updateCalls[1]?.expected_version).toBe(bag.getLatestVersion());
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
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-24.2
			expect(
				canvas.getAllByText("같은 주소(slug)를 쓰는 글이 이미 있어요.").length >= 1 &&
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
		await pressSave(canvasElement);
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

export const ServerErrorOnSavePreservesInput: Story = {
	name: "회귀: 저장이 `INTERNAL_ERROR`로 실패해도 입력과 `저장 안 됨`을 지킨다",
	render: () => {
		const client = seedFixtures(undefined, { failOn: { "entries.update": "INTERNAL_ERROR" } });
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(title, " 보존");
		await pressSave(canvasElement);
		expect(await canvas.findByText("서버에 닿지 못했어요. 다시 시도해 주세요.")).toBeVisible();
		expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("초안 글 보존");
		expect(canvas.getByText("저장 안 됨")).toBeVisible();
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
		await userEvent.click(await screen.findByRole("button", { name: "링크" }));
		const linkInput = await screen.findByRole("textbox", { name: "링크" });
		await userEvent.type(linkInput, "javascript:alert(1)");
		await userEvent.click(screen.getByRole("button", { name: "넣기" }));
		await waitFor(() => {
			// ADM-EDT-27.1
			expect(
				Boolean(screen.getByText("쓸 수 없는 주소예요.")) &&
					canvasElement.querySelector('.ProseMirror a[href^="javascript"]') === null,
			).toBe(true);
		});
		await userEvent.clear(linkInput);
		await userEvent.type(linkInput, "/docs/start");
		await userEvent.click(screen.getByRole("button", { name: "넣기" }));
		await waitFor(() => {
			// ADM-EDT-27.2
			expect(canvasElement.querySelector('.ProseMirror a[href="/docs/start"]')).toBeTruthy();
		});
	},
};

export const DeduplicateInFlightCreate: Story = {
	name: "ADM-EDT-28 새 글 생성이 진행 중일 때 다시 저장해도 중복 생성하지 않는다",
	render: () => {
		const base = seedFixtures();
		// 두 번째로 누를 때까지 첫 생성이 끝나지 않게 붙잡아 둔다.
		let finishCreate = () => {};
		const held = new Promise<void>((resolve) => {
			finishCreate = resolve;
		});
		const recorder = recordCalls({
			...base,
			entries: {
				...base.entries,
				create: async (input) => {
					await held;
					return base.entries.create(input);
				},
			},
		});
		(globalThis as Record<string, unknown>).__edt28 = { ...recorder, finishCreate };
		return <EditorHarness client={recorder.client} collection="posts" id="new" autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const { calls, finishCreate } = (globalThis as Record<string, unknown>).__edt28 as Recorder & {
			finishCreate: () => void;
		};
		await userEvent.type(await canvas.findByRole("textbox", { name: "제목" }), "중복 생성 테스트");
		await pressSave(canvasElement);
		await pressSave(canvasElement);
		finishCreate();
		await waitFor(() => {
			// ADM-EDT-28.2
			expect(canvas.getByText("저장됨")).toBeTruthy();
		});
		// ADM-EDT-28.1
		expect(calls["entries.create"]).toHaveLength(1);
	},
};

/** 스크롤할 만큼 긴 본문을 가진 저장된 초안. */
const longPost = bodyScene(
	Array.from({ length: 40 }, (_, index) => ({
		id: `p-${index}`,
		type: "paragraph",
		content: [{ type: "text", text: `문단 ${index}` }],
	})),
);

/** 본문 스크롤 칸을 `top`까지 스크롤한다. */
function scrollCanvas(canvasElement: HTMLElement, top: number) {
	const viewport = canvasElement.querySelector(".ProseMirror")?.closest('[data-slot="scroll-area-viewport"]');
	if (!viewport) throw new Error("본문 스크롤 칸이 없다");
	viewport.scrollTop = top;
}

export const FloatingCornersDismissTools: Story = {
	name: "회귀: 떠 있는 상단 막대를 누르면 평평할 때처럼 글자 서식 막대가 닫힌다",
	render: longPost.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		const bar = canvasElement.querySelector<HTMLElement>('[data-slot="editor-topbar"]') as HTMLElement;
		const toolbar = () => screen.queryByRole("toolbar", { name: "글자 서식" });
		// 본문에 초점을 주면 맨 위로 스크롤되므로, 글을 고른 뒤에 내린다.
		selectTextInEditor(canvasElement, "문단 15");
		await waitFor(() => {
			if (toolbar() === null) throw new Error("서식 막대가 아직 뜨지 않았다");
		});
		scrollCanvas(canvasElement, 400);
		await waitFor(() => {
			if (!bar.hasAttribute("data-floating")) throw new Error("상단 막대가 아직 떠오르지 않았다");
		});
		if (toolbar() === null) throw new Error("누르기 전에 서식 막대가 닫혔다");
		fireEvent.pointerDown(bar.querySelector('[data-slot="editor-topbar-actions"]') as HTMLElement);
		await waitFor(() => expect(toolbar()).toBeNull());
	},
};

export const CornersFloatOverScrolledBody: Story = {
	name: "ADM-EDT-45 본문을 스크롤하면 상단 모서리 막대가 떠 있는 캡슐로 전환되고 맨 위로 올리면 다시 평평해진다",
	render: longPost.render,
	play: async ({ canvasElement }) => {
		await findBody(canvasElement);
		const bar = canvasElement.querySelector<HTMLElement>('[data-slot="editor-topbar"]') as HTMLElement;
		scrollCanvas(canvasElement, 400);
		await waitFor(() => {
			// 본문 제목이 화면 위로 지나가도 막대에 글 제목은 없다.
			// ADM-EDT-45.1
			expect([bar.hasAttribute("data-floating"), within(bar).queryByText("초안 글")]).toEqual([true, null]);
		});
		scrollCanvas(canvasElement, 0);
		await waitFor(() => {
			// ADM-EDT-45.2
			expect(bar.hasAttribute("data-floating")).toBe(false);
		});
	},
};

export const SerializeSequentialSaves: Story = {
	name: "ADM-EDT-29 저장이 진행되는 동안 다시 저장해도 직전 응답 기준으로 차례대로 저장한다",
	render: () => {
		const base = seedFixtures();
		let active = 0;
		let maxOverlap = 0;
		const calls: { expected?: string; returnedVersion?: string }[] = [];
		const client: AdminClient = {
			...base,
			entries: {
				...base.entries,
				update: async (input) => {
					active += 1;
					maxOverlap = Math.max(maxOverlap, active);
					const record: { expected?: string; returnedVersion?: string } = {
						expected: "expected_version" in input ? String(input.expected_version) : undefined,
					};
					calls.push(record);
					await new Promise((resolve) => setTimeout(resolve, 100));
					const result = await base.entries.update(input);
					if (!Array.isArray(result)) record.returnedVersion = result.version;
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
			calls: { expected?: string; returnedVersion?: string }[];
			getMaxOverlap: () => number;
		};
		const titleInput = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.type(titleInput, " 1차");
		await pressSave(canvasElement);
		await userEvent.type(titleInput, " 2차");
		await pressSave(canvasElement);
		await waitFor(() => {
			// ADM-EDT-29.1
			expect(bag.calls.length === 2 && bag.getMaxOverlap() === 1).toBe(true);
		});
		// ADM-EDT-29.2
		expect(bag.calls[1]?.expected).toBe(bag.calls[0]?.returnedVersion);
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
			expect(
				!menuBtn.hasAttribute("disabled") && publishBtn.hasAttribute("disabled") && Boolean(canvas.getByText("발행됨")),
			).toBe(true);
		});
	},
};

const TAG_FOLDER_ID = "00000002-0000-4000-8000-000000000101";

export const SideEditorKeepsMovedFolder: Story = {
	name: "회귀: 옆 패널을 연 채 폴더를 옮긴 뒤 저장해도 옮긴 폴더가 유지되고 저장됨이 된다",
	render: () => {
		const { client, updates } = spyUpdates((fixtures) => {
			fixtures.folders.push({
				id: TAG_FOLDER_ID,
				scope: "tags",
				name: "분류",
				parent_id: null,
				created_at: new Date(BASE_TIME),
			});
		});
		(globalThis as Record<string, unknown>).__movedSide = { client, updates };
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const { client, updates } = (globalThis as Record<string, unknown>).__movedSide as ReturnType<typeof spyUpdates>;
		const nameInput = await canvas.findByRole("textbox", { name: "이름" });
		await client.entries.update({ ids: [TAG_ID], folder_id: TAG_FOLDER_ID });
		await userEvent.type(nameInput, " 고침");
		await pressSave(canvasElement);
		const saves = () => updates.filter((input) => "fields" in input);
		await waitFor(() => {
			expect(saves().length === 1 && isPanelSaved(canvasElement)).toBe(true);
		});
		const stored = await client.entries.get({ id: TAG_ID, locale: "ko", draft: true });
		expect({ sentFolder: "folder_id" in (saves()[0] ?? {}), folder: stored.folder_id }).toEqual({
			sentFolder: false,
			folder: TAG_FOLDER_ID,
		});
	},
};

export const PublishAfterFolderMoveStaysSaved: Story = {
	name: "회귀: 폴더를 옮긴 뒤 고친 것 없이 발행해도 저장 안 됨이 되지 않는다",
	render: () => {
		const client = seedFixtures();
		(globalThis as Record<string, unknown>).__movedPublish = client;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const client = (globalThis as Record<string, unknown>).__movedPublish as AdminClient;
		const publishBtn = await canvas.findByRole("button", { name: "발행하기" });
		await client.entries.update({ ids: [DRAFT_ID], folder_id: FOLDER_GUIDE_ID });
		await userEvent.click(publishBtn);
		await waitFor(() => {
			expect(Boolean(canvas.queryByText("발행됨")) && isSaved(canvasElement)).toBe(true);
		});
		expect(canvas.queryByText("저장 안 됨")).toBeNull();
	},
};

export const TrashConfirmsWhenOtherLocalePublished: Story = {
	name: "회귀: 다른 언어에 발행본이 있으면 초안 언어에서도 확인한 뒤 휴지통으로 보낸다",
	render: () => {
		const base = seedFixtures((fixtures) => {
			const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
			if (draft) draft.locales = { ko: "draft", en: "published" };
		});
		const { client, trashIds } = spyTrash(base);
		(globalThis as Record<string, unknown>).__otherLocaleTrash = trashIds;
		return <EditorHarness client={client} collection="posts" id={DRAFT_ID} locale="ko" autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const trashIds = (globalThis as Record<string, unknown>).__otherLocaleTrash as string[];
		await userEvent.click(await canvas.findByRole("button", { name: "발행 및 글 작업" }));
		await body.findByRole("menuitem", { name: "휴지통으로" });
		expect(body.queryByRole("menuitem", { name: "발행 취소" })).toBeNull();
		await userEvent.click(body.getByRole("menuitem", { name: "휴지통으로" }));
		const dialog = await body.findByRole("alertdialog");
		expect({
			note: within(dialog).queryByText("공개된 글이 사이트에서 내려가고 휴지통으로 옮겨져요.") !== null,
			trashed: trashIds.length,
		}).toEqual({ note: true, trashed: 0 });
		await userEvent.click(within(dialog).getByRole("button", { name: "휴지통으로" }));
		await waitFor(() => {
			expect(trashIds).toEqual([DRAFT_ID]);
		});
	},
};

/** 템플릿 새 글을 여는 편집 화면. `templates.get`의 지연과 실패를 고른다. */
function templateScene(options: Parameters<typeof seedFixtures>[1]) {
	return () => (
		<EditorHarness
			client={seedFixtures(undefined, options)}
			collection="posts"
			id="new"
			template={TEMPLATE_ID}
			autosaveDelayMs={60_000}
		/>
	);
}

const TEMPLATE_BODY = "공지 템플릿 본문입니다.";

export const LateTemplateFillsBody: Story = {
	name: "회귀: 템플릿이 스키마보다 늦게 와도 템플릿 본문으로 열린다",
	render: templateScene({ delayMs: { "templates.get": 300 } }),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			expect(Boolean(canvas.getByRole("status")) && canvas.queryByRole("textbox", { name: "본문" }) === null).toBe(
				true,
			);
		});
		expect(await canvas.findByText(TEMPLATE_BODY, undefined, { timeout: 3000 })).toBeTruthy();
	},
};

export const TemplateLoadErrorRetries: Story = {
	name: "회귀: 템플릿을 불러오지 못하면 오류를 알리고 다시 시도로 연다",
	render: () => {
		let attempts = 0;
		return templateScene({
			failOn: {
				"templates.get": () => {
					attempts += 1;
					return attempts === 1 ? "INTERNAL_ERROR" : undefined;
				},
			},
		})();
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => {
			expect(
				Boolean(canvas.getByText("글을 불러오지 못했어요")) && canvas.queryByRole("textbox", { name: "본문" }) === null,
			).toBe(true);
		});
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		expect(await canvas.findByText(TEMPLATE_BODY)).toBeTruthy();
	},
};

type EditorRoute = { id: string; template?: string };

export const SwitchToTemplateHidesPreviousEntry: Story = {
	name: "회귀: 글을 연 채 템플릿 새 글 주소로 가면 템플릿을 기다리는 동안 앞 글이 보이지 않는다",
	render: () => {
		function RoutedEditor() {
			const [client] = useState(() => seedFixtures(undefined, { delayMs: { "templates.get": 300 } }));
			const [route, setRoute] = useState<EditorRoute>({ id: DRAFT_ID });
			(globalThis as Record<string, unknown>).__routeTo = setRoute;
			return (
				<EditorProviders client={client}>
					<EditorPage
						collection="posts"
						id={route.id}
						template={route.template}
						autosaveDelayMs={60_000}
						onBack={fn()}
						onOpenEntry={(next) => setRoute({ id: next.id })}
					/>
				</EditorProviders>
			);
		}
		return <RoutedEditor />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const routeTo = (globalThis as Record<string, unknown>).__routeTo as (next: EditorRoute) => void;
		await waitFor(() => {
			expect((canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value).toBe("초안 글");
		});
		routeTo({ id: "new", template: TEMPLATE_ID });
		await waitFor(() => {
			expect(Boolean(canvas.getByRole("status")) && canvas.queryByRole("textbox", { name: "제목" }) === null).toBe(
				true,
			);
		});
		expect(await canvas.findByText(TEMPLATE_BODY, undefined, { timeout: 3000 })).toBeTruthy();
		expect((canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value).toBe("");
	},
};

export const TypeIntoEmptyContainers: Story = {
	name: "회귀: 빈 인용으로 저장된 글에서 인용 안에 첫 글자를 쳐도 문단 요소를 다시 만들지 않는다",
	render: () => (
		<EditorHarness
			client={seedFixtures((fixtures) => {
				const draft = fixtures.entries.find((entry) => entry.id === DRAFT_ID);
				if (draft) {
					draft.body = {
						blocks: [
							{ id: "q-1", type: "quote", children: [] },
							{ id: "l-1", type: "bulletList", children: [] },
						],
					};
				}
			})}
			collection="posts"
			id={DRAFT_ID}
			autosaveDelayMs={60_000}
		/>
	),
	play: async ({ canvasElement }) => {
		const body = await within(canvasElement).findByRole("textbox", { name: "본문" });
		// 입력하기 전의 인용 안 문단과 목록 항목 안 문단.
		const [quoted, listed] = await waitFor(() => {
			const found = [body.querySelector("blockquote p"), body.querySelector("ul li p")];
			expect(found.every(Boolean)).toBe(true);
			return found as HTMLElement[];
		});
		await userEvent.click(quoted as HTMLElement);
		await userEvent.keyboard("가");
		// 고치기 전에는 첫 글자에 모든 빈 블록이 id를 받아 목록 문단도 갈린다. 화면에 있는 문단을 눌러 이어 친다.
		await userEvent.click(body.querySelector("ul li p") as HTMLElement);
		await userEvent.keyboard("나");
		await waitFor(() => {
			expect([body.querySelector("blockquote p")?.textContent, body.querySelector("ul li p")?.textContent]).toEqual([
				"가",
				"나",
			]);
		});
		expect([body.querySelector("blockquote p") === quoted, body.querySelector("ul li p") === listed]).toEqual([
			true,
			true,
		]);
	},
};

/** 초안 글을 연 편집 화면. */
const draftEditor = () => (
	<EditorHarness client={seedFixtures()} collection="posts" id={DRAFT_ID} autosaveDelayMs={60_000} />
);

export const RegressionEscapeInSettingsKeepsFocus: Story = {
	name: "회귀: 본문 글자를 고른 채 글 설정 칸에서 Escape를 눌러도 초점이 그 칸에 남는다",
	render: draftEditor,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("초안 본문입니다.");
		await userEvent.click(canvas.getByRole("button", { name: "글 설정" }));
		const summary = await canvas.findByRole("textbox", { name: "요약" });
		selectTextInEditor(canvasElement, "본문");
		await screen.findByRole("toolbar", { name: "글자 서식" });
		// 바깥을 누르지 않고 키보드로 칸을 옮긴 것과 같다.
		summary.focus();
		await userEvent.keyboard("{Escape}");
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(document.activeElement).toBe(summary);
	},
};

export const RegressionClosingSettingsFocusesButton: Story = {
	name: "회귀: 글 설정 패널을 닫기 버튼으로 닫으면 초점이 글 설정 버튼에 있다",
	render: draftEditor,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("초안 본문입니다.");
		const toggle = canvas.getByRole("button", { name: "글 설정" });
		await userEvent.click(toggle);
		await userEvent.click(await canvas.findByRole("button", { name: "글 설정 닫기" }));
		await waitFor(() => expect(canvas.queryByRole("region", { name: "글 설정" })).toBeNull());
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		expect(document.activeElement).toBe(toggle);
	},
};

export const SideEditorPublishedRetry: Story = {
	name: "회귀: 옆 패널에서 공개본을 불러오지 못하면 빈 칸 대신 오류를 보이고, 다시 시도하거나 초안으로 돌아갈 수 있다",
	render: () => {
		let failed = false;
		const publishedTag = (fixtures: Fixtures) => {
			const tag = fixtures.entries.find((entry) => entry.id === TAG_ID);
			if (tag) {
				tag.locales = { ko: "changed" };
				tag.published_version = fixtureVersions(true).published_version;
			}
			const published_at = new Date(BASE_TIME);
			fixtures.publishedSnapshots[TAG_ID] = {
				slug: "review",
				fields: { name: "공개한 이름" },
				body: null,
				published_at,
				updated_at: published_at,
			};
		};
		const client = seedFixtures(publishedTag, {
			failOn: {
				"entries.get": (input) => {
					if (failed || (input as { draft?: boolean }).draft !== false) return undefined;
					failed = true;
					return "INTERNAL_ERROR";
				},
			},
		});
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByRole("textbox", { name: "이름" });
		await userEvent.click(canvas.getByRole("button", { name: "공개 및 항목 작업" }));
		await userEvent.click(await within(document.body).findByRole("menuitem", { name: "공개본 보기" }));
		await canvas.findByText("글을 불러오지 못했어요");
		expect(canvas.queryByRole("textbox", { name: "이름" })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		expect(await canvas.findByRole("textbox", { name: "이름" })).toHaveValue("공개한 이름");
		await userEvent.click(canvas.getByRole("button", { name: "초안으로 돌아가기" }));
		await canvas.findByRole("button", { name: "변경 공개" });
	},
};

let sideSaveFails = true;
export const SideEditorSaveOnlyWhenNeeded: Story = {
	name: "회귀: 상세 패널의 저장은 고친 것이 있을 때만 서고, 저장에 실패하면 남았다가 저장되면 사라진다",
	render: () => {
		sideSaveFails = true;
		const client = seedFixtures(undefined, {
			failOn: { "entries.update": () => (sideSaveFails ? "INTERNAL_ERROR" : undefined) },
		});
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const input = await canvas.findByRole("textbox", { name: "이름" });
		const save = () => canvas.queryByRole("button", { name: "저장" });
		expect([canvas.getByText("저장됨").checkVisibility(), save()]).toEqual([true, null]);
		await userEvent.type(input, "!");
		await pressSave(canvasElement);
		await waitFor(() => expect([canvas.queryByText("저장 중"), save()?.matches(":disabled")]).toEqual([null, false]));
		expect(canvas.queryByText("저장됨")).toBeNull();
		sideSaveFails = false;
		await pressSave(canvasElement);
		await canvas.findByText("저장됨");
		expect(save()).toBeNull();
	},
};

export const SideEditorLoadRetry: Story = {
	name: "회귀: 옆 패널의 글을 불러오지 못하면 오류를 보이고 다시 시도로 복구한다",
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
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("글을 불러오지 못했어요");
		await userEvent.click(canvas.getByRole("button", { name: "다시 시도" }));
		expect(await canvas.findByRole("textbox", { name: "이름" })).toHaveValue("리뷰");
	},
};

/** 단일 언어 사이트에서 `상태`인 태그 하나를 상세 패널로 연 장면과 부른 작업의 기록. */
function sideTagScene(state: "draft" | "published" | "changed") {
	const bag: { calls: Recorder["calls"]; client?: AdminClient } = { calls: {} };
	const render = () => {
		const { client, calls } = recordCalls(
			seedFixtures((fixtures) => {
				fixtures.schema.locales = ["ko"];
				const tag = fixtures.entries.find((entry) => entry.id === TAG_ID);
				if (!tag || state === "draft") return;
				const published_at = new Date(BASE_TIME);
				Object.assign(tag, {
					locales: { ko: state },
					published_at,
					published_updated_at: published_at,
					published_version: fixtureVersions(true).published_version,
				});
				const name = state === "changed" ? "옛 이름" : "리뷰";
				fixtures.publishedSnapshots[TAG_ID] = {
					slug: "review",
					fields: { name },
					body: null,
					published_at,
					updated_at: published_at,
				};
			}),
		);
		bag.calls = calls;
		bag.client = client;
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	};
	return {
		render,
		calls: (op: string) => bag.calls[op] ?? [],
		review: async () => {
			if (!bag.client) throw new Error("태그 장면이 아직 열리지 않았다");
			return publicationReview(await bag.client.entries.get({ id: TAG_ID, locale: "ko", draft: true }));
		},
	};
}

/** 상세 패널 제목 옆의 상태 표시. */
const sidePanelHeader = async () => {
	const heading = await screen.findByRole("heading", { name: "리뷰" });
	return within(heading.closest('[data-slot="floating-panel-header"]') as HTMLElement);
};
const openTagMenu = async () => userEvent.click(await screen.findByRole("button", { name: "공개 및 항목 작업" }));

const draftTag = sideTagScene("draft");
const changedTag = sideTagScene("changed");
const publicTag = sideTagScene("published");

export const SidePanelPublish: Story = {
	name: "ADM-EDT-42 본문이 없는 컬렉션 상세 패널에서 공개하기를 누르면 항목을 공개하고 공개됨으로 표시한다",
	render: draftTag.render,
	play: async ({ canvas }) => {
		const button = await canvas.findByRole("button", { name: "공개하기" });
		const review = await draftTag.review();
		await userEvent.click(button);
		// ADM-EDT-42.1
		await waitFor(() => expect(draftTag.calls("entries.publish")).toEqual([review]));
		const header = await sidePanelHeader();
		// ADM-EDT-42.2
		expect(await header.findByText("공개됨")).toBeVisible();
	},
};

export const SidePanelPublishMenu: Story = {
	name: "ADM-EDT-43 본문이 없는 컬렉션 상세 패널에서 바뀐 항목의 공개 메뉴는 공개 어휘와 복제 항목을 보여 준다",
	render: changedTag.render,
	play: async ({ canvas }) => {
		await openTagMenu();
		const menu = await screen.findByRole("menu");
		// ADM-EDT-43.1
		expect(canvas.getByText("변경 공개").closest("button")).toBeVisible();
		// ADM-EDT-43.2
		expect(
			within(menu)
				.getAllByRole("menuitem")
				.map((item) => item.textContent),
		).toEqual(["현재 시각으로 다시 공개", "공개본 보기", "공개본으로 되돌리기", "공개 취소", "복제", "휴지통으로"]);
	},
};

export const SidePanelUnpublish: Story = {
	name: "ADM-EDT-44 본문이 없는 컬렉션 상세 패널에서 공개된 항목의 공개 취소는 확인 창을 거쳐 실행한다",
	render: publicTag.render,
	play: async () => {
		await openTagMenu();
		await userEvent.click(await screen.findByRole("menuitem", { name: "공개 취소" }));
		const dialog = await screen.findByRole("alertdialog");
		const review = await publicTag.review();
		// ADM-EDT-44.1
		await waitFor(() => expect(within(dialog).getByRole("heading", { name: "공개를 취소할까요?" })).toBeVisible());
		// ADM-EDT-44.2
		expect(publicTag.calls("entries.unpublish")).toEqual([]);
		await userEvent.click(within(dialog).getByRole("button", { name: "공개 취소" }));
		// ADM-EDT-44.3
		await waitFor(() => expect(publicTag.calls("entries.unpublish")).toEqual([review]));
		const header = await sidePanelHeader();
		// ADM-EDT-44.4
		expect(await header.findByText("초안")).toBeVisible();
	},
};
