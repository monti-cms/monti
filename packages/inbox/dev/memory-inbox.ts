import type { Block } from "@monti-cms/core";
import type { Fixtures } from "../../admin/src/fixtures/scenarios.ts";
import { AdminClientError } from "../../admin/src/shared/api/client.ts";
import { entries } from "../../admin/src/shared/api/memory/entries.ts";
import { createMemoryClient, type MemoryClient } from "../../admin/src/shared/api/memory-client.ts";
import { captureParagraphs, extractLinkUrl } from "../src/admin/model/capture.ts";
import { hasLinkTo } from "../src/operations/doc.ts";
import type { InboxPromoteInput, PromoteResult, PromoteWarning, StoredItem } from "../src/types.ts";
import { createInboxStore, doc, stored } from "./memory-store.ts";

// 서버 없이 도는 `inbox` 작업들과 데모 조각. 미디어 · 글은 관리자 데모의 것을 그대로 가리킨다.

const HOUR = 3_600_000;

type Scenario = "default" | "extreme" | "empty";

/** 데모 조각 하나에 적을 값. */
type Piece = Parameters<typeof stored>[0] & object;

/** 캡처 카드로 남긴 링크 조각. 본문은 주소 한 줄이고(안전하지 않은 주소는 글로만 남는다), `memo`를 적었으면 그 아래에 이어진다. */
const link = (
	url: string,
	title: string,
	description: string,
	site: string,
	{ image = null, memo = [] }: { image?: string | null; memo?: string[] } = {},
) => ({
	link_url: url,
	link_title: title,
	link_description: description,
	link_site_name: site,
	link_image: image,
	body: { blocks: captureParagraphs([url, ...memo].join("\n"), extractLinkUrl(url)) },
});

const media = (type: "image" | "file", mediaId: string | undefined): Block => ({
	id: crypto.randomUUID(),
	type,
	attrs: { mediaId },
});

/** 본문 블록 트리에서 참조하는 미디어 ID를 뽑는다. */
function mediaIdsIn(blocks: readonly Block[] | undefined): string[] {
	if (!blocks) return [];
	return blocks.flatMap(({ attrs = {}, children = [] }) => [
		...[attrs.mediaId, ...(Array.isArray(attrs.mediaIds) ? attrs.mediaIds : [])].filter(
			(id): id is string => typeof id === "string" && id !== "",
		),
		...mediaIdsIn(children),
	]);
}

/** 데모 조각의 본문 미디어 참조를 픽스처의 `media[].uses`에 맞춘다. */
function syncMediaUses(state: Fixtures, rows: readonly StoredItem[]): Fixtures {
	const byMedia = new Map<string, { source_kind: string; source_id: string; field_path: string }[]>();
	for (const row of rows) {
		for (const mediaId of new Set(mediaIdsIn(row.body?.blocks))) {
			const list = byMedia.get(mediaId) ?? [];
			list.push({ source_kind: "inbox", source_id: row.id, field_path: "body" });
			byMedia.set(mediaId, list);
		}
	}
	return {
		...state,
		media: state.media.map((file) => ({
			...file,
			uses: [...file.uses.filter((use) => use.source_kind !== "inbox"), ...(byMedia.get(file.id) ?? [])],
		})),
	};
}

/** 링크 · 메모 · 그림 · 파일이 섞인 조각들. */
function pieces({ media: files, entries: posts }: Fixtures): Piece[] {
	const images = files.filter((file) => file.mime_type.startsWith("image/"));
	/** 링크 그림으로 쓸 데모 이미지의 바깥 주소. */
	const ogImage = (index: number) => (images[index]?.url ? `${location.origin}${images[index].url}` : null);
	const pdf = files.find((file) => !file.mime_type.startsWith("image/"));
	const linked = posts
		.filter((entry) => entry.collection === "posts")
		.slice(0, 2)
		.map((entry) => ({ collection: "posts", entry_id: entry.id }));
	return [
		{
			...link(
				"https://www.inkandswitch.com/essay/local-first/",
				"로컬 퍼스트 소프트웨어",
				"클라우드가 아니라 내 기기에 있는 데이터를 기준으로 삼는 앱 설계 원칙 일곱 가지.",
				"inkandswitch.com",
				{ image: ogImage(0) },
			),
			tags: ["설계", "읽을거리"],
			entries: linked.slice(0, 1),
		},
		{ body: doc("초안은 완성된 생각이 아니라 생각을 시작하는 자리다."), tags: ["글감"] },
		{ body: { blocks: [media("image", images[1]?.id)] }, tags: ["무드보드"] },
		{
			title: "인박스와 초안의 경계",
			body: doc(
				"발행을 전제로 한 칸(슬러그 · 언어)을 빼야 조각이 모인다.",
				"모은 다음에 고르고, 고른 다음에 쓴다. 순서를 거꾸로 하면 아무것도 모이지 않는다.",
			),
			tags: ["설계", "글감"],
			entries: linked,
			pinned_at: new Date(Date.now() - HOUR),
		},
		{
			...link(
				"https://typesafe.ai/jev",
				"타입으로 읽는 이벤트 버스",
				"이벤트 이름과 페이로드를 한 타입에서 끌어내는 방법.",
				"typesafe.ai",
				{ image: ogImage(1), memo: ["세 번째 예제가 지금 코드와 같다."] },
			),
			title: "이벤트 버스 글에 인용하기",
			tags: ["개발"],
		},
		{ body: { blocks: [media("image", images[2]?.id)] }, title: "표지 후보" },
		{
			...link(
				"https://www.nngroup.com/articles/progressive-disclosure/",
				"Progressive Disclosure",
				"처음에는 꼭 필요한 것만 보이고 나머지는 찾을 때 꺼내 보이는 화면 설계.",
				"Nielsen Norman Group",
				{ memo: ["설정 화면을 줄일 때 다시 읽기."] },
			),
			tags: ["설계"],
			pinned_at: new Date(Date.now() - 2 * HOUR),
		},
		{ body: doc("검색창과 메모창이 하나면 무엇을 먼저 할지 정하지 않아도 된다.") },
		{ body: { blocks: [media("file", pdf?.id)] }, tags: ["자료"] },
		{
			...link(
				"https://every-layout.dev",
				"Every Layout",
				"CSS 레이아웃을 작은 부품으로 나눠 다시 쓰는 법.",
				"every-layout.dev",
			),
			tags: ["개발", "읽을거리"],
		},
		{ body: { blocks: [media("image", images[3]?.id), ...doc("벽돌색과 먹색의 대비.").blocks] }, tags: ["무드보드"] },
		{ title: "다음 달에 쓸 것", body: doc("저장소를 바꾸며 배운 것", "혼자 쓰는 CMS의 동시 수정") },
		{ body: doc("좋은 도구는 쓰는 동안 잊힌다."), tags: ["글감"] },
	];
}

/** 이미 글로 옮겼거나 정리해 보관함에 넣어 둔 과거 조각들. 인박스 목록과 한눈에 구분된다. */
function archivedPieces({ entries: posts }: Fixtures): Piece[] {
	const firstPost = posts.find((entry) => entry.collection === "posts");
	return [
		{
			title: "블로그 리뉴얼 초안 메모",
			body: doc("글 목록과 미디어 화면의 선택 표시를 하나로 통일하기로 했다."),
			tags: ["회고", "설계"],
			// 이미 글에 쓴 자료도 `자료` 패널에서 바로 보이게 한다.
			entries: firstPost ? [{ collection: "posts", entry_id: firstPost.id, used_at: new Date(Date.now() - HOUR) }] : [],
		},
		{
			...link(
				"https://web.dev/articles/baseline",
				"Web Platform Baseline",
				"최신 CSS와 브라우저 API의 호환성 기준을 정리한 문서.",
				"web.dev",
			),
			tags: ["참고"],
		},
		{
			title: "가을 전시회 도록 문구",
			body: doc("여백은 비어 있는 공간이 아니라 시선이 쉬는 자리다."),
			tags: ["전시"],
		},
		{
			body: doc("지난 분기 배포 체크리스트와 도메인 이전 기록 정리 완료."),
			tags: ["운영"],
		},
	];
}

const LONG = "끝나지않는긴단어".repeat(12);

function seed(state: Fixtures, scenario: Scenario): StoredItem[] {
	if (scenario === "empty") return [];
	const base = pieces(state);
	const archived = archivedPieces(state);
	const extreme: Piece[] = [
		{
			title: LONG,
			body: doc(`https://example.com/${"path".repeat(60)}`),
			tags: Array.from({ length: 30 }, (_, index) => `태그-${index}-${LONG}`.slice(0, 50)),
		},
		{ ...link(`https://example.com/${"a".repeat(400)}`, LONG, LONG, LONG) },
		{
			...link(
				"https://example.com/broken-image",
				"그림을 불러오지 못하는 링크",
				"그림 자리 없이 보인다.",
				"example.com",
				{
					image: `${location.origin}/missing.png`,
				},
			),
		},
		{
			...link("javascript:alert(1)", "안전하지 않은 주소", "눌러도 열리지 않아야 한다.", "example.com", {
				image: "javascript:alert(2)",
			}),
		},
		...Array.from({ length: 60 }, (_, index) => ({
			body: doc(`메모 ${index + 1}. ${"이어지는 말 ".repeat(index % 9)}`),
		})),
	];
	const now = Date.now();
	const inboxRows = [...(scenario === "extreme" ? extreme : []), ...base].map((piece, index) => {
		const at = new Date(now - index * 7 * HOUR);
		return stored({ ...piece, status: "inbox", created_at: at, updated_at: at });
	});
	const archivedRows = archived.map((piece, index) => {
		const at = new Date(now - (inboxRows.length + index + 2) * 12 * HOUR);
		return stored({ ...piece, status: "archived", created_at: at, updated_at: at });
	});
	return [...inboxRows, ...archivedRows];
}

/** 조각 본문의 모든 블록 ID와 각주 참조(`content` · 표 `attrs.rows`)를 새 ID로 치환한다. */
function rekeyDemoBlocks(blocks: readonly Block[]): Block[] {
	const map = new Map<string, string>();
	const collect = (list: readonly Block[]) => {
		for (const block of list) {
			map.set(block.id, crypto.randomUUID());
			if (block.children) collect(block.children);
		}
	};
	const remap = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(remap);
		const { type, id } = Object(value);
		return type === "footnoteRef" ? { ...Object(value), id: map.get(id) ?? id } : value;
	};
	const apply = (list: readonly Block[]): Block[] =>
		list.map((block) => ({
			...block,
			id: map.get(block.id) ?? block.id,
			...(block.attrs && "rows" in block.attrs ? { attrs: { ...block.attrs, rows: remap(block.attrs.rows) } } : {}),
			...(block.content ? { content: remap(block.content) as Block["content"] } : {}),
			...(block.children ? { children: apply(block.children) } : {}),
		}));
	collect(blocks);
	return apply(blocks);
}

/** 조각 하나를 글의 블록들로 옮긴다: 제목 · 링크 · 본문. 본문에 이미 있는 링크는 더하지 않는다. */
function blocksOf({ title, link_url, link_title, body }: StoredItem): Block[] {
	const id = () => crypto.randomUUID();
	return [
		...(title
			? [{ id: id(), type: "heading", attrs: { level: 2 }, content: [{ type: "text" as const, text: title }] }]
			: []),
		...(link_url && !hasLinkTo(body?.blocks ?? [], link_url)
			? [
					{
						id: id(),
						type: "paragraph",
						content: [
							{ type: "text" as const, text: link_title ?? link_url, marks: [{ type: "link", href: link_url }] },
						],
					},
				]
			: []),
		...(body?.blocks ? rekeyDemoBlocks(body.blocks) : []),
	];
}

export function createDemoClient({
	scenario,
	fail,
	storage,
}: {
	scenario: Scenario;
	/** 일부러 실패시킬 작업(`inbox.get`). 비우면 모두 답한다. */
	fail: string | null;
	storage: boolean;
}): MemoryClient {
	const rows: StoredItem[] = [];
	const store = createInboxStore(rows);
	const promote = (state: Fixtures, { ids, collection, locale, body }: InboxPromoteInput) => {
		const items = ids.map(store.find);
		const hasBody = state.schema.collections[collection]?.body === true;
		if (!hasBody && body !== undefined) {
			throw new AdminClientError("BAD_REQUEST", "본문이 없는 컬렉션에는 본문을 보낼 수 없다");
		}
		// 본문을 직접 넘기지 않았을 때만 `자료` 태그 조각의 휴지통 경고를 보여 준다.
		const warnings: PromoteWarning[] = [
			...(hasBody ? [] : [{ kind: "dropped_body" as const }]),
			...(body !== undefined
				? []
				: items
						.filter((item) => item.tags.includes("자료"))
						.map(({ id }) => ({
							kind: "dropped_reference" as const,
							item_id: id,
							path: "body" as const,
							refId: "gone",
						}))),
		];
		const { out, next } = entries.create(state, {
			collection,
			locale,
			slug: null,
			folder_id: null,
			fields: items[0]?.title ? { title: items[0].title } : {},
			...(hasBody && { body: body ?? { blocks: items.flatMap(blocksOf) } }),
		});
		return {
			out: { entry: out, items: [], warnings } satisfies PromoteResult,
			next,
			commit: () => {
				for (const item of items) {
					store.write(item, {
						status: "archived",
						pinned_at: null,
						entries: [...item.entries, { collection, entry_id: out.id, used_at: null }],
					});
				}
			},
		};
	};
	const on = <I>(kind: "read" | "write" | "effect", run: (input: I) => unknown) => ({
		kind,
		handle: (state: Fixtures, input: unknown) => {
			const out = run(input as I);
			return kind === "write" ? { out, next: syncMediaUses(state, rows) } : { out };
		},
	});
	const client = createMemoryClient({
		scenario,
		storage,
		delayMs: 120,
		failOn: {
			// 미리보기를 읽지 못하는 주소도 볼 수 있게 한다.
			"inbox.fetchLink": (input) =>
				JSON.stringify(input).includes("fail") ? new AdminClientError("BAD_REQUEST", "읽지 못했다") : undefined,
			...(fail && { [fail]: "INTERNAL_ERROR" as const }),
		},
		pluginHandlers: {
			inbox: {
				list: on("read", store.list),
				get: on("read", store.get),
				tags: on("read", store.tags),
				create: on("write", store.create),
				update: on("write", store.update),
				delete: on("write", store.delete),
				fetchLink: on("effect", store.fetchLink),
				promote: { kind: "write", handle: (state, input) => promote(state, input as InboxPromoteInput) },
			},
		},
	});
	rows.push(...seed(client.getSnapshot(), scenario));
	client.updateSnapshot((state) => syncMediaUses(state, rows));
	return client;
}
