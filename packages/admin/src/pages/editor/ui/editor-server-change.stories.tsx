import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { EditorPage } from "./editor-page.tsx";
import { createEditorSession } from "./editor-session.ts";
import { DRAFT_ID, makeBaseSchema, makeDoc, PUBLISHED_ID, seedFixtures, TAG_ID } from "./story-fixtures.ts";
import {
	EditorHarness,
	EditorProviders,
	isPanelSaved,
	isSaved,
	pressSave,
	SideEditorHarness,
} from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Server Change",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 화면의 세션과 다른 쿼리 캐시를 가진 편집 세션 하나가 같은 글을 쓴다. */
function scene(id: string, failure?: "stale" | "unchanged", changeAfter?: "publish" | "unpublish") {
	let client: AdminClient;
	let allowReads = !failure;
	let failedReads = 0;
	const updates: string[] = [];
	let published = false;
	let refresh: () => Promise<void>;
	function Page() {
		const queryClient = useQueryClient();
		refresh = () => queryClient.invalidateQueries({ queryKey: entryQueries.all });
		return (
			<EditorPage
				collection="posts"
				id={id}
				autosaveDelayMs={failure ? undefined : 60_000}
				onBack={fn()}
				onOpenEntry={fn()}
			/>
		);
	}
	function Scene() {
		const [base] = useState(seedFixtures);
		const [viewClient] = useState<AdminClient>(() => {
			allowReads = !failure;
			published = false;
			failedReads = 0;
			updates.length = 0;
			return {
				...base,
				entries: {
					...base.entries,
					publish: async (input) => {
						const result = await base.entries.publish(input);
						published = true;
						if (changeAfter === "publish") await remote("다른 세션");
						return result;
					},
					unpublish: async (input) => {
						const result = await base.entries.unpublish(input);
						if (changeAfter === "unpublish") await remote("다른 세션");
						return result;
					},
					get: (input) => {
						if (published && !allowReads && "id" in input && input.id === id && input.draft !== false) {
							failedReads += 1;
							return Promise.reject(new AdminClientError("INTERNAL_ERROR", "작업본 읽기 실패"));
						}
						return base.entries.get(input);
					},
					update: (input) => {
						if ("id" in input && input.id === id && input.expected_updated_at !== undefined) {
							updates.push(input.expected_updated_at);
							// 동시 수정 거절 후 기존 비교창이 최신본을 읽는 경우에만 읽기를 허용한다.
							if (failure === "stale") allowReads = true;
						}
						return base.entries.update(input);
					},
				},
			};
		});
		client = base;
		return (
			<EditorProviders client={viewClient}>
				<Page />
			</EditorProviders>
		);
	}

	const read = () => client.entries.get({ id, locale: "ko", draft: true });
	const remote = async (label: string) => {
		const other = createEditorSession({
			client,
			queryClient: new QueryClient(),
			collectionKey: "posts",
			collection: makeBaseSchema().collections.posts,
			hasBody: true,
			entry: await read(),
			autosaveDelayMs: 60_000,
			handlers: { current: { created: fn(), openSettings: fn(), notice: fn() } },
		});
		other.attach();
		try {
			other.edit((draft) => ({
				...draft,
				fields: { ...draft.fields, title: `${label} 제목`, summary: `${label} 요약` },
				body: makeDoc(`${label} 본문`),
			}));
			const saved = await other.save();
			if (!saved) throw new Error("다른 세션이 저장되지 않았다");
			return saved;
		} finally {
			other.detach();
		}
	};

	return {
		render: () => <Scene />,
		remote,
		read,
		refresh: () => refresh(),
		failedReads: () => failedReads,
		updates: () => [...updates],
	};
}

const publication = scene(DRAFT_ID, undefined, "publish");
const removal = scene(PUBLISHED_ID, undefined, "unpublish");
const refreshed = scene(DRAFT_ID);
const failedRefresh = scene(DRAFT_ID, "stale", "publish");
const unchangedRefresh = scene(DRAFT_ID, "unchanged");

async function editTitle(canvasElement: HTMLElement, title: string) {
	const input = within(canvasElement).getByRole("textbox", { name: "제목" });
	await userEvent.clear(input);
	await userEvent.type(input, title);
}

export const PublishRetainsOtherContent: Story = {
	name: "회귀: 발행 성공 직후 다른 편집기가 저장한 뒤 이어서 제목을 저장해도 다른 요약과 본문이 보존된다",
	render: publication.render,
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("다른 세션 제목"));
		await expect(canvas.getByText("다른 세션 본문")).toBeVisible();
		await editTitle(canvasElement, "내가 이어 쓴 제목");
		await pressSave(canvasElement);
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
		const saved = await publication.read();
		await expect(saved.fields).toMatchObject({ title: "내가 이어 쓴 제목", summary: "다른 세션 요약" });
		await expect(saved.body).toEqual(makeDoc("다른 세션 본문"));
	},
};

export const UnpublishRetainsOtherContent: Story = {
	name: "회귀: 발행 취소 성공 직후 다른 편집기가 저장하고 제목을 고쳐도 요약과 본문이 보존된다",
	render: removal.render,
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "발행 취소" }));
		await userEvent.click(await body.findByRole("button", { name: "발행 취소" }));
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("다른 세션 제목"));
		await expect(canvas.getByText("다른 세션 본문")).toBeVisible();
		await editTitle(canvasElement, "내가 이어 쓴 제목");
		await pressSave(canvasElement);
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true));
		const saved = await removal.read();
		await expect(saved.fields).toMatchObject({ title: "내가 이어 쓴 제목", summary: "다른 세션 요약" });
		await expect(saved.body).toEqual(makeDoc("다른 세션 본문"));
	},
};

export const RefetchPreservesDirtyDraft: Story = {
	name: "회귀: 작업본 다시 읽기는 깨끗한 화면을 갱신하고 미저장 화면에는 기존 충돌 창을 연다",
	render: refreshed.render,
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		await refreshed.remote("첫 번째");
		await refreshed.refresh();
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("첫 번째 제목"));
		await expect(canvas.getByText("첫 번째 본문")).toBeVisible();
		await editTitle(canvasElement, "내 미저장 제목");
		await refreshed.remote("두 번째");
		await refreshed.refresh();
		const dialog = within(await body.findByRole("dialog"));
		await waitFor(() => expect(dialog.getByText("내 수정본")).toBeVisible());
		await expect(dialog.getByText("두 번째 제목")).toBeVisible();
		await expect(dialog.getByText("내 미저장 제목")).toBeVisible();
		const saved = await refreshed.read();
		await expect(saved.fields.title).toBe("두 번째 제목");
		await userEvent.click(body.getByRole("button", { name: "최신본 불러오기" }));
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("두 번째 제목"));
		await expect(canvas.getByText("두 번째 본문")).toBeVisible();
	},
};

export const PublishedRefreshFailureConflict: Story = {
	name: "회귀: 발행 뒤 읽기 실패와 다른 세션의 저장이 겹치면 자동 저장에서 기존 충돌 창을 보여 준다",
	render: failedRefresh.render,
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		const title = await canvas.findByRole("textbox", { name: "제목" });
		const was = (title as HTMLTextAreaElement).value;
		const original = await failedRefresh.read();
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => expect(body.getByText(/발행했어요/)).toBeVisible());
		await expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue(was);
		await expect(failedRefresh.failedReads()).toBeGreaterThan(0);
		await editTitle(canvasElement, "내 미저장 제목");
		await expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("내 미저장 제목");
		const dialog = within(await body.findByRole("dialog", {}, { timeout: 8_000 }));
		await waitFor(() => expect(dialog.getByText("내 미저장 제목")).toBeVisible());
		await expect(dialog.getByText("다른 세션 제목")).toBeVisible();
		await expect(failedRefresh.updates()).toEqual([original.updated_at]);
		await expect((await failedRefresh.read()).fields).toMatchObject({
			title: "다른 세션 제목",
			summary: "다른 세션 요약",
		});
		await expect((await failedRefresh.read()).body).toEqual(makeDoc("다른 세션 본문"));
		await userEvent.click(dialog.getByRole("button", { name: "최신본 불러오기" }));
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("다른 세션 제목"));
	},
};

export const PublishedRefreshFailureAutosave: Story = {
	name: "회귀: 발행 뒤 읽기가 실패해도 다른 수정이 없다면 평소처럼 자동 저장된다",
	render: unchangedRefresh.render,
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		const original = await unchangedRefresh.read();
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => expect(body.getByText(/발행했어요/)).toBeVisible());
		await expect(unchangedRefresh.failedReads()).toBeGreaterThan(0);
		await editTitle(canvasElement, "자동 저장 제목");
		await expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("자동 저장 제목");
		await waitFor(() => expect(isSaved(canvasElement)).toBe(true), { timeout: 8_000 });
		await expect(unchangedRefresh.updates()).toEqual([original.updated_at]);
		const saved = await unchangedRefresh.read();
		await expect(saved.fields).toEqual({ ...original.fields, title: "자동 저장 제목" });
		await expect(saved.body).toEqual(original.body);
		await expect(body.queryByRole("dialog")).toBeNull();
	},
};

let sideClient: AdminClient;
let sideUpdates: string[] = [];
let sideReadFailures = 0;

export const SidePublishedRefreshFailure: Story = {
	name: "회귀: 본문 없는 항목도 공개 뒤 작업본 읽기가 실패해도 평소처럼 자동 저장된다",
	render: () => {
		sideUpdates = [];
		sideReadFailures = 0;
		sideClient = seedFixtures();
		let published = false;
		const client: AdminClient = {
			...sideClient,
			entries: {
				...sideClient.entries,
				publish: async (input) => {
					const result = await sideClient.entries.publish(input);
					published = true;
					return result;
				},
				get: (input) => {
					if (published && "id" in input && input.id === TAG_ID && input.draft !== false) {
						sideReadFailures += 1;
						return Promise.reject(new AdminClientError("INTERNAL_ERROR", "작업본 읽기 실패"));
					}
					return sideClient.entries.get(input);
				},
				update: async (input) => {
					if ("id" in input && input.id === TAG_ID && input.expected_updated_at !== undefined)
						sideUpdates.push(input.expected_updated_at);
					return sideClient.entries.update(input);
				},
			},
		};
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} />;
	},
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		const name = await canvas.findByRole("textbox", { name: "이름" });
		const original = await sideClient.entries.get({ id: TAG_ID, locale: "ko", draft: true });
		await userEvent.click(canvas.getByRole("button", { name: "공개하기" }));
		await waitFor(() => expect(body.getByText(/공개했어요/)).toBeVisible());
		await expect(sideReadFailures).toBeGreaterThan(0);
		await userEvent.clear(name);
		await userEvent.type(name, "자동 저장 이름");
		await expect(name).toHaveValue("자동 저장 이름");
		await waitFor(() => expect(isPanelSaved(canvasElement)).toBe(true), { timeout: 5_000 });
		await expect(sideUpdates).toEqual([original.updated_at]);
		await expect((await sideClient.entries.get({ id: TAG_ID, locale: "ko", draft: true })).fields).toEqual({
			name: "자동 저장 이름",
		});
		await expect(body.queryByRole("dialog")).toBeNull();
	},
};
