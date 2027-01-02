import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent } from "storybook/test";
import type { Block, Doc } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { COVER_ID, makeCoverMedia } from "./story-fixtures.ts";
import { EditorHarness, findBody, line } from "./story-harness.tsx";
import { addPost, POST_ID, translationScene } from "./translation-story-scene.tsx";

const meta: Meta<typeof EditorHarness> = {
	title: "Tests/Editor/Translation media",
	component: EditorHarness,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof EditorHarness>;

const FILE = "00000003-0000-4000-8000-000000000002";
const MISSING = "00000003-0000-4000-8000-000000000003";
const TRASHED = "00000003-0000-4000-8000-000000000004";
const goodBlocks: Block[] = [
	line("p", "원문 문단"),
	{ id: "image", type: "image", attrs: { mediaId: COVER_ID, caption: "남길 사진" } },
	{ id: "file", type: "file", attrs: { mediaId: FILE, label: "남길 파일" } },
	{ id: "direct", type: "image", attrs: { src: "/fixture-media/picture-2.svg", caption: "직접 주소 사진" } },
];
const missingImage: Block = { id: "missing", type: "image", attrs: { mediaId: MISSING, caption: "없는 사진" } };
const trashedFile: Block = { id: "trashed", type: "file", attrs: { mediaId: TRASHED, label: "휴지통 파일" } };
const sourceBlocks = [...goodBlocks, missingImage, trashedFile];

const seed = (blocks: Block[]) => (fixtures: Fixtures) => {
	fixtures.media.push({
		...makeCoverMedia(),
		id: FILE,
		key: FILE,
		filename: "keep.pdf",
		mime_type: "application/pdf",
		url: "/fixture-media/file.svg",
	});
	addPost(fixtures, { ko: { slug: "media-ko", fields: { title: "원문" }, blocks } });
};

const refusal = (references: unknown[]) =>
	new AdminClientError("BAD_REQUEST", "참조 검사 오류", { reason: "inactive_references", references });
const mediaRef = (id: string, state: "missing" | "trashed" = "missing") => ({ path: "body", kind: "media", id, state });
const exact = refusal([mediaRef(MISSING), mediaRef(TRASHED, "trashed")]);
const firstFailure = (error: AdminClientError, retryError?: AdminClientError) => () => {
	let count = 0;
	return { "entries.update": () => (count++ === 0 ? error : retryError) };
};

const preserving = translationScene({ locale: "en", seed: seed(sourceBlocks), failOn: firstFailure(exact) });
const omittedMessage = "사용할 수 없는 원문 블록을 제외했어요: 5번 이미지, 6번 파일";

interface Save {
	id: string;
	locale: string;
	expected_version: string;
	body: Doc;
}

const withoutIds = (blocks: Block[]) => blocks.map(({ id: _id, ...block }) => block);

export const PreserveAvailableMedia: Story = {
	name: "ADM-TRN-47 원문에서 쓸 수 없는 미디어만 제외하고 번역을 시작한다",
	render: preserving.render,
	play: async ({ canvas, canvasElement }) => {
		await userEvent.click(await canvas.findByRole("button", { name: "번역 시작하기" }));
		await findBody(canvasElement);
		const [first, retry] = preserving.calls("entries.update") as Save[];
		const stored = await preserving.elsewhere().entries.get({ id: POST_ID, locale: "en", draft: true });
		// ADM-TRN-47.1
		expect({
			count: preserving.calls("entries.update").length,
			reviewedVersion: first.expected_version,
			first: withoutIds(first.body.blocks),
			retry,
			stored: stored.body,
		}).toEqual({
			count: 2,
			reviewedVersion: expect.any(String),
			first: withoutIds([{ ...goodBlocks[0], content: [] }, ...sourceBlocks.slice(1)]),
			retry: {
				id: POST_ID,
				locale: "en",
				expected_version: first.expected_version,
				body: { blocks: first.body.blocks.slice(0, 4) },
			},
			stored: retry.body,
		});
		const status = await preserving.elsewhere().translationStatus.get({ id: POST_ID, locale: "en" });
		// ADM-TRN-47.2
		expect({
			calls: preserving.calls("translationStatus.update"),
			states: status.blocks.map(({ id, status }) => [id, status]),
		}).toEqual({
			calls: [
				{
					id: POST_ID,
					locale: "en",
					blocks: {
						image: { link: retry.body.blocks[1].id },
						file: { link: retry.body.blocks[2].id },
						direct: { link: retry.body.blocks[3].id },
					},
				},
			],
			states: [
				["p", "unseen"],
				["image", "seen"],
				["file", "seen"],
				["direct", "seen"],
				["missing", "unseen"],
				["trashed", "unseen"],
			],
		});
		// ADM-TRN-47.3
		expect(await screen.findByText(omittedMessage)).toBeVisible();
	},
};

const missingOnly = refusal([mediaRef(MISSING)]);
const customMedia: Block = { id: "custom", type: "gallery", attrs: { mediaIds: [COVER_ID, MISSING] } };
const mixedAddress: Block = { ...missingImage, attrs: { mediaId: MISSING, src: "/fixture-media/picture-3.svg" } };
const mixedIds: Block = { ...missingImage, attrs: { mediaId: MISSING, mediaIds: [COVER_ID] } };
const failureCases = [
	{ error: new AdminClientError("BAD_REQUEST", "설명 없는 거절"), blocks: sourceBlocks },
	{
		error: new AdminClientError("BAD_REQUEST", "The body is not a valid document", [
			{ path: "blocks[4].attrs.mediaId", message: "Invalid UUID" },
		]),
		blocks: sourceBlocks,
	},
	{
		error: refusal([mediaRef(MISSING), { path: "topic", kind: "entry", id: TRASHED, state: "missing" }]),
		blocks: sourceBlocks,
	},
	{ error: missingOnly, blocks: [...goodBlocks, missingImage, customMedia] },
	{ error: missingOnly, blocks: [...goodBlocks, mixedAddress] },
	{ error: missingOnly, blocks: [...goodBlocks, mixedIds] },
	{ error: refusal([mediaRef(MISSING), mediaRef(TRASHED)]), blocks: [...goodBlocks, missingImage] },
];
const rejected = translationScene(
	...failureCases.map(({ error, blocks }) => ({
		locale: "en",
		seed: seed(blocks),
		siteBlocks: { blocks: [{ type: "gallery", holds: "nothing" as const }] },
		failOn: firstFailure(error),
	})),
	{
		locale: "en",
		seed: seed(sourceBlocks),
		failOn: firstFailure(exact, new AdminClientError("INTERNAL_ERROR", "두 번째 거절")),
	},
);

async function failedStart(canvasElement: HTMLElement, message: string) {
	await userEvent.click(await screen.findByRole("button", { name: "번역 시작하기" }));
	const editorBody = await findBody(canvasElement);
	const notice = await screen.findByText(message);
	const stored = await rejected.elsewhere().entries.get({ id: POST_ID, locale: "en", draft: true });
	return {
		writes: rejected.calls("entries.update").length,
		links: rejected.calls("translationStatus.update"),
		body: stored.body,
		editorText: editorBody.textContent,
		errorVisible: notice.checkVisibility(),
		omittedNotice: screen.queryByText(/사용할 수 없는 원문 블록을 제외했어요/) !== null,
	};
}

export const UnsafeMediaRefusal: Story = {
	name: "ADM-TRN-48 미디어를 안전하게 특정할 수 없는 저장 오류로 원문 블록을 지우지 않는다",
	render: rejected.render,
	play: async ({ canvasElement }) => {
		const outcomes = [];
		for (let index = 0; index < failureCases.length; index++) {
			if (index > 0) rejected.show(index);
			outcomes.push(await failedStart(canvasElement, "보낸 값이 맞지 않아요."));
		}
		// ADM-TRN-48.1
		expect(outcomes).toEqual(
			failureCases.map(() => ({
				writes: 1,
				links: [],
				body: undefined,
				editorText: "",
				errorVisible: true,
				omittedNotice: false,
			})),
		);
		rejected.show(failureCases.length);
		// ADM-TRN-48.2
		expect(await failedStart(canvasElement, "서버에 닿지 못했어요. 다시 시도해 주세요.")).toEqual({
			writes: 2,
			links: [],
			body: undefined,
			editorText: "",
			errorVisible: true,
			omittedNotice: false,
		});
	},
};
