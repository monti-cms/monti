import { WorkspaceShell } from "@monti-cms/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import type { Entry, In } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { fixtureVersions } from "../../../fixtures/builders.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { type PublicationReview, publicationReview } from "../../../shared/api/publication-review.ts";
import { ko } from "../../../shared/i18n/ko.ts";
import { EditorPage } from "./editor-page.tsx";
import { EntrySideEditor } from "./entry-side-editor.tsx";
import { DRAFT_ID, makeDoc, PUBLISHED_ID, seedFixtures, TAG_ID } from "./story-fixtures.ts";
import { EditorHarness, EditorProviders, isPanelSaved } from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Publication Guard",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const REMOTE_TITLE = "다른 편집기 제목";
const REMOTE_BODY = "다른 편집기 본문";
const REMOTE_DATE = "2027-01-01T00:00:00.000Z";

function scene(id: string, options: { afterSave?: boolean; holdPublish?: boolean } = {}) {
	let base: ReturnType<typeof seedFixtures>;
	let refresh: () => Promise<void>;
	let release: () => void;
	let publishStarted: PromiseWithResolvers<void>;
	const publishes: PublicationReview[] = [];
	const unpublishes: PublicationReview[] = [];
	const saves: { input: In<"entries", "update">; entry: Entry }[] = [];
	const read = () => base.entries.get({ id, locale: "ko", draft: true });
	const readPublic = () => base.entries.get({ id, locale: "ko", draft: false });
	async function remoteEdit() {
		const current = await read();
		return base.entries.update({
			id,
			locale: "ko",
			expected_version: current.version,
			fields: { ...current.fields, title: REMOTE_TITLE },
			body: makeDoc(REMOTE_BODY),
		});
	}
	async function republish() {
		return base.entries.publish({ ...publicationReview(await read()), published_at: REMOTE_DATE });
	}
	function Page() {
		const queryClient = useQueryClient();
		refresh = () => queryClient.invalidateQueries({ queryKey: entryQueries.all });
		if (id === TAG_ID)
			return (
				<WorkspaceShell>
					<div className="flex h-full justify-end p-2">
						<EntrySideEditor collection="tags" id={id} onClose={fn()} onOpenEntry={fn()} autosaveDelayMs={60_000} />
					</div>
				</WorkspaceShell>
			);
		return <EditorPage collection="posts" id={id} onBack={fn()} onOpenEntry={fn()} autosaveDelayMs={60_000} />;
	}
	function Scene() {
		const [client] = useState<AdminClient>(() => {
			publishes.length = 0;
			unpublishes.length = 0;
			saves.length = 0;
			base = seedFixtures();
			if (id === TAG_ID)
				base.updateSnapshot((fixtures) => ({
					...fixtures,
					entries: fixtures.entries.map((entry) =>
						entry.id === id
							? {
									...entry,
									published_at: entry.updated_at,
									published_updated_at: entry.updated_at,
									published_version: fixtureVersions(true).published_version,
									locales: { ko: "published" },
								}
							: entry,
					),
				}));
			publishStarted = Promise.withResolvers<void>();
			const gate = new Promise<void>((resolve) => {
				release = resolve;
			});
			return {
				...base,
				entries: {
					...base.entries,
					update: async (input) => {
						const result = await base.entries.update(input);
						if (!Array.isArray(result)) {
							saves.push({ input, entry: result });
							if (options.afterSave && saves.length === 1) await remoteEdit();
						}
						return result;
					},
					publish: async (input) => {
						publishes.push(input);
						publishStarted.resolve();
						if (options.holdPublish) await gate;
						return base.entries.publish(input);
					},
					unpublish: (input) => {
						unpublishes.push(input);
						return base.entries.unpublish(input);
					},
				},
			};
		});
		return (
			<EditorProviders client={client}>
				<Page />
			</EditorProviders>
		);
	}
	return {
		render: () => <Scene />,
		read,
		readPublic,
		remoteEdit,
		republish,
		refresh: () => refresh(),
		release: () => release(),
		waitForPublish: () => publishStarted.promise,
		publishes: () => [...publishes],
		unpublishes: () => [...unpublishes],
		saves: () => [...saves],
	};
}

async function editText(input: HTMLElement, value: string) {
	await userEvent.clear(input);
	await userEvent.type(input, value);
}

async function requestUnpublish(canvas: ReturnType<typeof within>, side = false) {
	const body = within(document.body);
	const copy = side ? ko.publishCopy.item : ko.publishCopy.post;
	await userEvent.click(canvas.getByRole("button", { name: copy.menu }));
	await userEvent.click(await body.findByRole("menuitem", { name: copy.unpublish }));
	return body.findByRole("button", { name: copy.unpublish });
}

const saveRace = scene(PUBLISHED_ID, { afterSave: true });
export const PublishAfterSaveStale: Story = {
	name: "ADM-EDT-60 내 변경을 저장한 뒤 발행하려는 사이 다른 편집기가 고치면 최신 글을 보여 주고 발행하지 않는다",
	render: saveRace.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const title = await canvas.findByRole("textbox", { name: "제목" });
		const original = publicationReview(await saveRace.read());
		await editText(title, "내가 저장할 제목");
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		// ADM-EDT-60.1
		await waitFor(() =>
			expect(saveRace.publishes()[0]).toEqual({
				...original,
				expected_version: saveRace.saves()[0]?.entry.version,
			}),
		);
		// ADM-EDT-60.2
		await expect(await body.findByText(ko.publishCopy.post.publishStale)).toBeVisible();
		// ADM-EDT-60.3
		await waitFor(() =>
			expect({
				title: (canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value,
				body: canvas.getByText(REMOTE_BODY).textContent,
			}).toEqual({ title: REMOTE_TITLE, body: REMOTE_BODY }),
		);
		const latest = await saveRace.read();
		// ADM-EDT-60.4
		expect([
			canvas.getByText("바뀜").textContent,
			canvas.getByText(ko.publishCopy.post.publishedAt(ko.format.date(latest.published_at ?? ""))).textContent,
		]).toEqual(["바뀜", ko.publishCopy.post.publishedAt(ko.format.date(latest.published_at ?? ""))]);
		// ADM-EDT-60.5
		expect(saveRace.publishes()).toHaveLength(1);
		// ADM-EDT-60.6
		expect(body.queryByRole("dialog")).toBeNull();
	},
};

const cancelRace = scene(PUBLISHED_ID);
export const UnpublishConfirmedStale: Story = {
	name: "ADM-EDT-61 취소 확인 창을 열어 둔 사이 공개 글이 바뀌면 취소하지 않고 최신 공개 상태를 알려 준다",
	render: cancelRace.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		const original = publicationReview(await cancelRace.read());
		const confirm = await requestUnpublish(canvas);
		await cancelRace.republish();
		await cancelRace.refresh();
		await userEvent.click(confirm);
		// ADM-EDT-61.1
		await waitFor(() => expect(cancelRace.unpublishes()[0]).toEqual(original));
		// ADM-EDT-61.2
		await expect(await body.findByText(ko.publishCopy.post.unpublishStale)).toBeVisible();
		const latest = await cancelRace.read();
		// ADM-EDT-61.3
		await waitFor(() =>
			expect([
				(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value,
				canvas.getByText("발행됨").textContent,
				canvas.getByText(ko.format.date(latest.published_at ?? "")).textContent,
			]).toEqual([latest.fields.title, "발행됨", ko.format.date(REMOTE_DATE)]),
		);
		// ADM-EDT-61.4
		expect(cancelRace.unpublishes()).toHaveLength(1);
		// ADM-EDT-61.5
		await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
	},
};

const dirtyPublish = scene(DRAFT_ID, { holdPublish: true });
export const PublishDirtyStale: Story = {
	name: "ADM-EDT-62 발행 요청 중 이어서 고친 글이 있다면 다른 편집기의 변경과 비교할 수 있다",
	render: dirtyPublish.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const title = await canvas.findByRole("textbox", { name: "제목" });
		await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		try {
			await dirtyPublish.waitForPublish();
			await dirtyPublish.remoteEdit();
			await editText(title, "내 미저장 제목");
		} finally {
			dirtyPublish.release();
		}
		const dialog = within(await body.findByRole("dialog"));
		// ADM-EDT-62.1
		await waitFor(() =>
			expect([
				dialog.getByText("내 미저장 제목").textContent,
				dialog.getByText(REMOTE_TITLE).textContent,
				dialog.getByText("초안 본문입니다.").textContent,
				dialog.getByText(REMOTE_BODY).textContent,
			]).toEqual(["내 미저장 제목", REMOTE_TITLE, "초안 본문입니다.", REMOTE_BODY]),
		);
		await userEvent.click(dialog.getByRole("button", { name: "최신본 불러오기" }));
		// ADM-EDT-62.2
		await waitFor(() =>
			expect([
				(canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value,
				canvas.getByText(REMOTE_BODY).textContent,
				canvas.getByText("초안").textContent,
			]).toEqual([REMOTE_TITLE, REMOTE_BODY, "초안"]),
		);
		// ADM-EDT-62.3
		expect(dirtyPublish.publishes()).toHaveLength(1);
	},
};

const dirtyCancel = scene(TAG_ID);
export const SideUnpublishDirtyStale: Story = {
	name: "ADM-EDT-63 공개 취소 중 다른 편집기가 공개본을 바꾸어도 내 미저장 항목을 비교해 저장할 수 있다",
	render: dirtyCancel.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const original = await dirtyCancel.read();
		const name = await canvas.findByRole("textbox", { name: "이름" });
		await editText(name, "내 미저장 이름");
		const confirm = await requestUnpublish(canvas, true);
		await dirtyCancel.republish();
		await dirtyCancel.refresh();
		await userEvent.click(confirm);
		const dialog = within(await body.findByRole("dialog"));
		// ADM-EDT-63.1
		await waitFor(() =>
			expect([
				dialog.getByText("내 미저장 이름").textContent,
				dialog.getByText(String(original.fields.name)).textContent,
			]).toEqual(["내 미저장 이름", original.fields.name]),
		);
		const latest = await dirtyCancel.read();
		await userEvent.click(dialog.getByRole("button", { name: "내 수정본 유지" }));
		// ADM-EDT-63.2
		await waitFor(() => expect(dirtyCancel.saves()[0]?.input).toMatchObject({ expected_version: latest.version }));
		// ADM-EDT-63.3
		await waitFor(() =>
			expect([
				(canvas.getByRole("textbox", { name: "이름" }) as HTMLInputElement).value,
				isPanelSaved(canvasElement),
			]).toEqual(["내 미저장 이름", true]),
		);
		// ADM-EDT-63.4
		expect(dirtyCancel.unpublishes()).toHaveLength(1);
		// ADM-EDT-63.5
		expect({
			live: (await dirtyCancel.readPublic()).published_at,
			badge: canvas.getByText("바뀜").textContent,
		}).toEqual({ live: REMOTE_DATE, badge: "바뀜" });
	},
};
