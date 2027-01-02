import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { EditorPage } from "./editor-page.tsx";
import { createEditorSession } from "./editor-session.ts";
import { DRAFT_ID, makeBaseSchema, makeDoc, PUBLISHED_ID, seedFixtures, TAG_ID } from "./story-fixtures.ts";
import { EditorHarness, EditorProviders, isSaved, pressSave, SideEditorHarness } from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Server Change",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

/** 화면의 세션과 다른 쿼리 캐시를 가진 편집 세션 하나가 같은 글을 쓴다. */
function scene(id: string, failRefresh = false) {
	let client: AdminClient;
	let allowReads = !failRefresh;
	let published = false;
	let refresh: () => Promise<void>;
	function Page() {
		const queryClient = useQueryClient();
		refresh = () => queryClient.invalidateQueries({ queryKey: entryQueries.all });
		return <EditorPage collection="posts" id={id} autosaveDelayMs={60_000} onBack={fn()} onOpenEntry={fn()} />;
	}
	function Scene() {
		const [base] = useState(seedFixtures);
		const [viewClient] = useState<AdminClient>(() => ({
			...base,
			entries: {
				...base.entries,
				publish: async (input) => {
					const result = await base.entries.publish(input);
					published = true;
					return result;
				},
				get: (input) => {
					if (published && !allowReads && "id" in input && input.id === id && input.draft !== false) {
						return Promise.reject(new AdminClientError("INTERNAL_ERROR", "작업본 읽기 실패"));
					}
					return base.entries.get(input);
				},
			},
		}));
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
		allowRefresh: () => {
			allowReads = true;
		},
	};
}

const publication = scene(DRAFT_ID);
const removal = scene(PUBLISHED_ID);
const refreshed = scene(DRAFT_ID);
const failedRefresh = scene(DRAFT_ID, true);

async function editTitle(canvasElement: HTMLElement, title: string) {
	const input = within(canvasElement).getByRole("textbox", { name: "제목" });
	await userEvent.clear(input);
	await userEvent.type(input, title);
}

export const PublishRetainsOtherContent: Story = {
	name: "회귀: 다른 편집기가 저장한 뒤 발행하고 이어서 제목을 저장해도 다른 요약과 본문이 보존된다",
	render: publication.render,
	play: async ({ canvas, canvasElement }) => {
		await canvas.findByRole("textbox", { name: "제목" });
		await publication.remote("다른 세션");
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
	name: "회귀: 다른 편집기의 저장 뒤 발행을 취소하고 제목을 고쳐도 요약과 본문이 보존된다",
	render: removal.render,
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		await removal.remote("다른 세션");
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

export const PublishedRefreshFailure: Story = {
	name: "회귀: 발행 성공 뒤 작업본 다시 읽기 실패에는 내 입력을 보존하고 새 읽기 전에는 저장하지 않는다",
	render: failedRefresh.render,
	play: async ({ canvas, canvasElement }) => {
		const body = within(document.body);
		const title = await canvas.findByRole("textbox", { name: "제목" });
		const was = (title as HTMLTextAreaElement).value;
		await failedRefresh.remote("다른 세션");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		await waitFor(() => expect(body.getByText(/발행했어요.*최신 작업본을 다시 불러오지 못했어요/)).toBeVisible());
		await expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue(was);
		const reload = canvas.getByRole("button", { name: "최신 작업본 다시 불러오기" });
		await expect(reload).toBeEnabled();
		await userEvent.click(reload);
		await waitFor(() => expect(body.getByText(/서버에 닿지 못했어요/)).toBeVisible());
		await expect((await failedRefresh.read()).fields.title).toBe("다른 세션 제목");
		await editTitle(canvasElement, "내 미저장 제목");
		// 먼저 읽기가 다시 실패하면 클릭해도 서버의 내용을 바꾸지 않고 쓴 글을 보존한다.
		await userEvent.click(canvas.getByRole("button", { name: "다시 조회 후 저장" }));
		await waitFor(() => expect(body.getByText(/서버에 닿지 못했어요/)).toBeVisible());
		await expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("내 미저장 제목");
		await expect((await failedRefresh.read()).fields.title).toBe("다른 세션 제목");
		failedRefresh.allowRefresh();
		await userEvent.click(canvas.getByRole("button", { name: "다시 조회 후 저장" }));
		const dialog = within(await body.findByRole("dialog"));
		await waitFor(() => expect(dialog.getByText("내 미저장 제목")).toBeVisible());
		await expect(dialog.getByText("다른 세션 제목")).toBeVisible();
		await expect((await failedRefresh.read()).fields.title).toBe("다른 세션 제목");
		await userEvent.click(dialog.getByRole("button", { name: "최신본 불러오기" }));
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "제목" })).toHaveValue("다른 세션 제목"));
	},
};

let sideReadFails = true;
let sideClient: AdminClient;
let sideUpdates = 0;

export const SidePublishedRefreshFailure: Story = {
	name: "회귀: 본문 없는 항목도 공개 뒤 작업본 다시 읽기가 실패하면 저장 없이 다시 조회할 수 있다",
	render: () => {
		sideReadFails = true;
		sideUpdates = 0;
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
					if (published && sideReadFails && "id" in input && input.id === TAG_ID && input.draft !== false)
						return Promise.reject(new AdminClientError("INTERNAL_ERROR", "작업본 읽기 실패"));
					return sideClient.entries.get(input);
				},
				update: async (input) => {
					sideUpdates += 1;
					return sideClient.entries.update(input);
				},
			},
		};
		return <SideEditorHarness client={client} collection="tags" id={TAG_ID} autosaveDelayMs={60_000} />;
	},
	play: async ({ canvas }) => {
		const body = within(document.body);
		const name = await canvas.findByRole("textbox", { name: "이름" });
		await sideClient.entries.update({ id: TAG_ID, locale: "ko", fields: { name: "다른 세션 이름" } });
		await userEvent.click(canvas.getByRole("button", { name: "공개하기" }));
		await waitFor(() => expect(body.getByText(/최신 작업본을 다시 불러오지 못했어요/)).toBeVisible());
		await expect(name).toHaveValue("리뷰");
		await expect(canvas.getByText("재조회", { exact: true })).toBeVisible();
		await expect(canvas.getByText("재조회 필요", { exact: true })).toBeInTheDocument();
		const reload = canvas.getByRole("button", { name: "최신 작업본 다시 불러오기" });
		await expect(reload).toBeEnabled();
		await userEvent.click(reload);
		await waitFor(() => expect(body.getByText(/서버에 닿지 못했어요/)).toBeVisible());
		await expect(name).toHaveValue("리뷰");
		sideReadFails = false;
		await userEvent.click(reload);
		await waitFor(() => expect(canvas.getByRole("textbox", { name: "이름" })).toHaveValue("다른 세션 이름"));
		await expect(canvas.queryByRole("button", { name: "최신 작업본 다시 불러오기" })).toBeNull();
		await expect(sideUpdates).toBe(0);
	},
};
