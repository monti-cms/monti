import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { Entry, In } from "../../../data/types.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { type PublicationReview, publicationReview } from "../../../shared/api/publication-review.ts";
import { ko } from "../../../shared/i18n/ko.ts";
import { type SiteBlocks, SiteBlocksContext } from "../../../shared/lib/site-blocks.ts";
import { DRAFT_ID, PUBLISHED_ID, seedFixtures } from "./story-fixtures.ts";
import { EditorHarness, pressSave } from "./story-harness.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Own Save Publication",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const FIRST_TITLE = "첫 번째 저장 제목";
const LAST_TITLE = "두 번째 저장 제목";
const warningSite: SiteBlocks = {
	marks: [{ type: "reviewWarning" }],
	editorMarks: {
		reviewWarning: {
			diagnose: ({ doc }) =>
				doc.blocks.slice(0, 1).map(({ id }) => ({
					id,
					label: "발행 전 살펴볼 내용",
					tone: "warning",
					blockId: id,
					warnOnPublish: true,
				})),
		},
	},
};

function scene(id: string, { auto = false, warning = false } = {}) {
	let base: ReturnType<typeof seedFixtures>;
	let started: PromiseWithResolvers<void>;
	let release: PromiseWithResolvers<void>;
	const saves: { input: In<"entries", "update">; entry: Entry }[] = [];
	const publishes: PublicationReview[] = [];
	const unpublishes: PublicationReview[] = [];
	const read = (draft: boolean) => base.entries.get({ id, locale: "ko", draft });
	function Scene() {
		const [client] = useState<AdminClient>(() => {
			base = seedFixtures();
			started = Promise.withResolvers<void>();
			release = Promise.withResolvers<void>();
			saves.length = 0;
			publishes.length = 0;
			unpublishes.length = 0;
			let first = true;
			return {
				...base,
				entries: {
					...base.entries,
					update: async (input) => {
						if (first) {
							first = false;
							started.resolve();
							await release.promise;
						}
						const entry = await base.entries.update(input);
						if (!Array.isArray(entry)) saves.push({ input, entry });
						return entry;
					},
					publish: (input) => {
						publishes.push(input);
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
			<SiteBlocksContext value={warning ? warningSite : {}}>
				<EditorHarness client={client} collection="posts" id={id} autosaveDelayMs={auto ? undefined : 60_000} />
			</SiteBlocksContext>
		);
	}
	return {
		render: () => <Scene />,
		read,
		started: () => started.promise,
		release: () => release.resolve(),
		saves: () => [...saves],
		publishes: () => [...publishes],
		unpublishes: () => [...unpublishes],
	};
}

async function writeTitle(title: HTMLElement, text: string) {
	await userEvent.clear(title);
	await userEvent.type(title, text);
}

async function queueTwoSaves(canvasElement: HTMLElement, sc: ReturnType<typeof scene>) {
	const title = await within(canvasElement).findByRole("textbox", { name: "제목" });
	await writeTitle(title, FIRST_TITLE);
	await pressSave(canvasElement);
	await sc.started();
	await writeTitle(title, LAST_TITLE);
	await pressSave(canvasElement);
}

/** 저장 요청이 다 끝나 화면이 저장됨을 표시할 때까지 기다린다. */
async function waitSaved(canvas: ReturnType<typeof within>, sc: ReturnType<typeof scene>, count: number) {
	await waitFor(() => {
		if (sc.saves().length !== count || !canvas.queryByText("저장됨")) throw new Error("자기 저장 완료를 기다린다");
	});
}

const ownCancel = scene(PUBLISHED_ID, { auto: true });
export const UnpublishAfterAutosave: Story = {
	name: "ADM-EDT-64 발행 취소 확인을 기다리는 동안 내 자동 저장이 끝나도 다시 묻지 않고 취소한다",
	render: ownCancel.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		const title = await canvas.findByRole("textbox", { name: "제목" });
		const original = publicationReview(await ownCancel.read(true));
		await writeTitle(title, FIRST_TITLE);
		await userEvent.click(canvas.getByRole("button", { name: "발행 및 글 작업" }));
		await userEvent.click(await body.findByRole("menuitem", { name: "발행 취소" }));
		const confirm = await body.findByRole("button", { name: "발행 취소" });
		try {
			await ownCancel.started();
		} finally {
			ownCancel.release();
		}
		await waitSaved(canvas, ownCancel, 1);
		await userEvent.click(confirm);
		// ADM-EDT-64.1
		await waitFor(() =>
			expect(ownCancel.unpublishes()).toEqual([
				{ ...original, expected_updated_at: ownCancel.saves()[0]?.entry.updated_at },
			]),
		);
		// ADM-EDT-64.2
		expect((canvas.getByRole("textbox", { name: "제목" }) as HTMLTextAreaElement).value).toBe(FIRST_TITLE);
		// ADM-EDT-64.3
		expect(await canvas.findByText("초안")).toBeVisible();
		// ADM-EDT-64.4
		expect(body.queryByText(ko.publishCopy.post.unpublishStale)).toBeNull();
	},
};

const queuedPublish = scene(DRAFT_ID);
export const PublishAfterQueuedSaves: Story = {
	name: "ADM-EDT-65 내 저장이 두 번 기다리고 있어도 마지막 변경까지 저장한 뒤 발행한다",
	render: queuedPublish.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		const original = publicationReview(await queuedPublish.read(true));
		try {
			await queueTwoSaves(canvasElement, queuedPublish);
			await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
		} finally {
			queuedPublish.release();
		}
		// ADM-EDT-65.1
		await waitFor(() =>
			expect({
				titles: queuedPublish.saves().map(({ entry }) => entry.fields.title),
				publishes: queuedPublish.publishes(),
			}).toEqual({
				titles: [FIRST_TITLE, LAST_TITLE],
				publishes: [{ ...original, expected_updated_at: queuedPublish.saves()[1]?.entry.updated_at }],
			}),
		);
		// ADM-EDT-65.3
		expect(await canvas.findByText("발행됨")).toBeVisible();
		// ADM-EDT-65.2
		expect((await queuedPublish.read(false)).fields.title).toBe(LAST_TITLE);
		// ADM-EDT-65.4
		expect(body.queryByText(ko.publishCopy.post.publishStale)).toBeNull();
	},
};

const confirmPublish = scene(DRAFT_ID, { warning: true });
export const ConfirmAfterQueuedSaves: Story = {
	name: "ADM-EDT-66 발행 전 경고를 확인할 때 내 저장 두 번이 끝났다면 그대로 발행한다",
	render: confirmPublish.render,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const body = within(document.body);
		await canvas.findByRole("textbox", { name: "제목" });
		const original = publicationReview(await confirmPublish.read(true));
		let confirm: HTMLElement;
		try {
			await queueTwoSaves(canvasElement, confirmPublish);
			await userEvent.click(canvas.getByRole("button", { name: "발행하기" }));
			confirm = await body.findByRole("button", { name: "그대로 발행" });
		} finally {
			confirmPublish.release();
		}
		await waitSaved(canvas, confirmPublish, 2);
		await userEvent.click(confirm);
		// ADM-EDT-66.1
		await waitFor(() =>
			expect({
				titles: confirmPublish.saves().map(({ entry }) => entry.fields.title),
				publishes: confirmPublish.publishes(),
			}).toEqual({
				titles: [FIRST_TITLE, LAST_TITLE],
				publishes: [{ ...original, expected_updated_at: confirmPublish.saves()[1]?.entry.updated_at }],
			}),
		);
		// ADM-EDT-66.3
		expect(await canvas.findByText("발행됨")).toBeVisible();
		// ADM-EDT-66.2
		expect((await confirmPublish.read(false)).fields.title).toBe(LAST_TITLE);
		// ADM-EDT-66.4
		await waitFor(() => expect(body.queryByRole("button", { name: "그대로 발행" })).toBeNull());
		// ADM-EDT-66.5
		expect(body.queryByText(ko.publishCopy.post.publishStale)).toBeNull();
	},
};
