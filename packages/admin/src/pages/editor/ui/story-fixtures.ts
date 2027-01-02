// 편집 화면 스토리가 함께 쓰는 글과 메모리 클라이언트. 화면 코드는 이 파일을 가져오지 않는다.

import type {
	Doc,
	CoreFolder as Folder,
	CoreMediaDetail as MediaDetail,
	Schema,
	CoreTemplate as Template,
} from "../../../data/types.ts";
import { fixtureVersions } from "../../../fixtures/builders.ts";
import { shortDoc } from "../../../fixtures/docs.ts";
import { type Fixtures, fixturesOf } from "../../../fixtures/scenarios.ts";
import type { AdminClient } from "../../../shared/api/client.ts";
import { createMemoryClient, type MemoryClientOptions } from "../../../shared/api/memory-client.ts";

export const BASE_TIME = Date.UTC(2026, 11, 10, 9, 0);
export const COVER_ID = "00000003-0000-4000-8000-000000000001";
export const TAG_ID = "00000001-0000-4000-8000-000000000101";
const TAG2_ID = "00000001-0000-4000-8000-000000000102";
export const FOLDER_GUIDE_ID = "00000002-0000-4000-8000-000000000001";
const FOLDER_NEWS_ID = "00000002-0000-4000-8000-000000000002";
export const TEMPLATE_ID = "00000005-0000-4000-8000-000000000001";
export const ENTRY_ID = "00000001-0000-4000-8000-000000000001";
export const DRAFT_ID = "00000001-0000-4000-8000-000000000002";
export const PUBLISHED_ID = "00000001-0000-4000-8000-000000000003";
export const NO_SLUG_ID = "00000001-0000-4000-8000-000000000004";

export function makeDoc(text: string): Doc {
	return { blocks: [{ id: "p-1", type: "paragraph", content: [{ type: "text", text }] }] };
}

function makeFolder(id: string, scope: string, name: string): Folder {
	return { id, scope, name, parent_id: null, created_at: new Date(BASE_TIME) };
}

export function makeCoverMedia(): MediaDetail {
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
		url: "/fixture-media/picture-1.svg",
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

export function makeBaseSchema(extraFields?: Schema["collections"][string]["fields"]): Schema {
	const base = structuredClone(fixturesOf("default").schema);
	base.locales = ["ko", "en"];
	if (extraFields && base.collections.posts) {
		base.collections.posts.fields = { ...base.collections.posts.fields, ...extraFields };
	}
	return base;
}

export function spyUpdates(mutate?: (fixtures: Fixtures) => void) {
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

export function seedFixtures(mutate?: (fixtures: Fixtures) => void, clientOptions?: MemoryClientOptions) {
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
					published_updated_at: new Date(BASE_TIME - 60_000),
					created_at: t,
					updated_at: t,
					...fixtureVersions(true),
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
					published_updated_at: null,
					created_at: t,
					updated_at: t,
					...fixtureVersions(false),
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
					published_updated_at: t,
					created_at: t,
					updated_at: t,
					...fixtureVersions(true),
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
					published_updated_at: null,
					created_at: t,
					updated_at: t,
					...fixtureVersions(false),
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
					published_updated_at: null,
					created_at: t,
					updated_at: t,
					...fixtureVersions(false),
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
					published_updated_at: null,
					created_at: t,
					updated_at: t,
					...fixtureVersions(false),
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
					updated_at: new Date(BASE_TIME - 60_000),
				},
				[PUBLISHED_ID]: {
					slug: "live-post",
					fields: { title: "발행된 글", summary: "" },
					body: shortDoc("발행된 글"),
					published_at: t,
					updated_at: t,
				},
			},
		};
		mutate?.(next);
		return next;
	});
	return client;
}

/** 파일 픽스처 하나. 이미지는 실제로 열리는 주소를, 나머지는 파일 그림을 쓴다. */
export function mediaFile(id: string, filename: string, mime: string, folderId: string | null = null): MediaDetail {
	return {
		...makeCoverMedia(),
		id,
		key: id,
		folder_id: folderId,
		filename,
		mime_type: mime,
		size: 2_400_000,
		url: mime.startsWith("image/") ? "/fixture-media/picture-2.svg" : "/fixture-media/file.svg",
	};
}

/** 부른 글 작업 하나. `result`는 성공한 응답이 온 뒤에 채워진다. */
interface RecordedCall {
	op: string;
	input: unknown;
	result?: unknown;
}

/** 부른 작업의 입력을 작업마다(`calls`) 적고, 글 작업은 부른 차례대로(`writes`)도 적는 메모리 클라이언트. */
export function recordCalls(client: AdminClient) {
	const calls: Record<string, unknown[]> = {};
	const writes: RecordedCall[] = [];
	const recorded = (group: "entries" | "media" | "folders", name: string) => {
		const run = (client[group] as Record<string, (input: never) => Promise<unknown>>)[name];
		const op = `${group}.${name}`;
		const inputs: unknown[] = [];
		calls[op] = inputs;
		return async (input: unknown) => {
			const call: RecordedCall = { op, input };
			inputs.push(input);
			if (group === "entries") writes.push(call);
			call.result = await run?.(input as never);
			return call.result;
		};
	};
	const spied = {
		...client,
		entries: {
			...client.entries,
			create: recorded("entries", "create"),
			update: recorded("entries", "update"),
			publish: recorded("entries", "publish"),
			unpublish: recorded("entries", "unpublish"),
			duplicate: recorded("entries", "duplicate"),
		},
		folders: { ...client.folders, list: recorded("folders", "list") },
		media: {
			...client.media,
			list: recorded("media", "list"),
			create: recorded("media", "create"),
			startUpload: recorded("media", "startUpload"),
		},
	} as AdminClient;
	return { client: spied, calls, writes };
}

/** `trash.move`로 보낸 글 id를 차례대로 적는 클라이언트. */
export function spyTrash(base: AdminClient) {
	const trashIds: string[] = [];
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
	return { client, trashIds };
}
