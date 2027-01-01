import type { Doc } from "@monti-cms/core";
import { AdminClientError } from "../../admin/src/shared/api/client.ts";
import { itemOf, summaryOf } from "../src/operations/doc.ts";
import type {
	FetchLinkInput,
	InboxCreateInput,
	InboxDeleteInput,
	InboxEntryLink,
	InboxEntryLinkInput,
	InboxItem,
	InboxItemSummary,
	InboxLink,
	InboxListInput,
	InboxTagCount,
	InboxTagsInput,
	InboxUpdateInput,
	StoredItem,
} from "../src/types.ts";

// 서버 없이 도는 조각 저장소. 데모와 브라우저 시험이 함께 쓴다.

/** 문단들만 담은 본문. */
export const doc = (...texts: string[]): Doc => ({
	blocks: texts.map((text) => ({
		id: crypto.randomUUID(),
		type: "paragraph",
		content: [{ type: "text", text }],
	})),
});

/** 조각 한 행에 적을 값. 글 연결은 `used_at`을 적지 않으면 아직 쓰지 않은 것이다. */
type StoredChange = Omit<Partial<StoredItem>, "entries"> & {
	entries?: (Omit<InboxEntryLink, "used_at"> & Partial<InboxEntryLink>)[];
};

/** 조각 한 행. 적지 않은 값은 비어 있다. */
export const stored = ({ entries = [], ...change }: StoredChange = {}): StoredItem => ({
	id: crypto.randomUUID(),
	title: null,
	link_url: null,
	link_title: null,
	link_description: null,
	link_image: null,
	link_site_name: null,
	body: null,
	tags: [],
	status: "inbox",
	pinned_at: null,
	entries: entries.map((link) => ({ used_at: null, ...link })),
	created_at: new Date(Date.UTC(2027, 0, 1)),
	updated_at: new Date(Date.UTC(2027, 0, 1)),
	...change,
});

/** 저장할 글 연결들. 서버처럼 `used`를 생략한 연결은 저장된 표시를 지키고, 이미 쓴 연결은 처음 표시한 시각을 지킨다. */
const linksOf = (wanted: InboxEntryLinkInput[], current: InboxEntryLink[]): InboxEntryLink[] =>
	wanted.map(({ collection, entry_id, used }) => {
		const was = current.find((link) => link.entry_id === entry_id && link.collection === collection);
		const used_at = used === false ? null : (was?.used_at ?? (used ? new Date() : null));
		return { collection, entry_id, used_at };
	});

function columnsOf(
	{ title, link, body, tags, status, entries }: InboxCreateInput,
	current: StoredItem,
): Partial<StoredItem> {
	const given = {
		title,
		body,
		tags,
		status,
		entries: entries && linksOf(entries, current.entries),
		...(link === undefined
			? {}
			: {
					link_url: link?.url ?? null,
					link_title: link?.title ?? null,
					link_description: link?.description ?? null,
					link_image: link?.image ?? null,
					link_site_name: link?.site_name ?? null,
				}),
	};
	return Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined));
}

/** 저장할 고정 시각. 서버처럼 보관한 조각은 고정을 거절하고, 보관하면 풀고, 이미 고정했으면 처음 시각을 지킨다. */
function pinnedAtOf({ pinned, status }: InboxCreateInput, current: StoredItem): Pick<StoredItem, "pinned_at"> {
	if ((status ?? current.status) === "archived") {
		if (pinned) throw new AdminClientError("BAD_REQUEST", "보관한 조각은 고정할 수 없다");
		return { pinned_at: null };
	}
	if (pinned === undefined) return { pinned_at: current.pinned_at };
	return { pinned_at: pinned ? (current.pinned_at ?? new Date()) : null };
}

/** 고정한 조각이 최근에 고정한 차례로 먼저, 나머지는 최근에 모은 차례로. */
const byPinThenNewest = (a: StoredItem, b: StoredItem) =>
	(b.pinned_at?.getTime() ?? 0) - (a.pinned_at?.getTime() ?? 0) || b.created_at.getTime() - a.created_at.getTime();

/** 실제 서버처럼 조각을 읽고 고치는 저장소. 넘긴 배열을 그대로 고친다. */
export function createInboxStore(rows: StoredItem[]) {
	const find = (id: string) => {
		const row = rows.find((item) => item.id === id);
		if (!row) throw new AdminClientError("NOT_FOUND", "조각이 없다");
		return row;
	};
	const write = (row: StoredItem, change: Partial<StoredItem>) => {
		// 저장된 값과 모두 같으면 고친 것이 아니다.
		if (JSON.stringify({ ...row, ...change }) === JSON.stringify(row)) return row;
		// 같은 밀리초에 두 번 고쳐도 수정 시각은 늘 나아간다.
		const at = new Date(Math.max(Date.now(), row.updated_at.getTime() + 1));
		return Object.assign(row, change, { updated_at: at });
	};
	return {
		find,
		write,
		list(input: InboxListInput = {}): { items: InboxItemSummary[]; total: number } {
			const { status, tag, tags, search, collection, entry_id, limit = 20, offset = 0 } = input;
			if (tags && new Set(tags).size > 100) throw new AdminClientError("BAD_REQUEST", "태그는 100개까지 고를 수 있다");
			const text = search?.toLowerCase();
			const found = rows.filter(
				(row) =>
					(status === undefined || row.status === status) &&
					(tag === undefined || row.tags.includes(tag)) &&
					(tags === undefined || tags.length === 0 || tags.some((each) => row.tags.includes(each))) &&
					(text === undefined ||
						JSON.stringify({ ...row, entries: [] })
							.toLowerCase()
							.includes(text)) &&
					(entry_id === undefined ||
						row.entries.some((link) => link.entry_id === entry_id && link.collection === collection)),
			);
			found.sort(byPinThenNewest);
			return { items: found.slice(offset, offset + limit).map(summaryOf), total: found.length };
		},
		get: ({ id }: { id: string }): InboxItem => itemOf(find(id)),
		tags({ status }: InboxTagsInput = {}): InboxTagCount[] {
			const counts = new Map<string, number>();
			for (const row of rows) {
				if (status !== undefined && row.status !== status) continue;
				for (const tag of row.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
			}
			return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
		},
		create(input: InboxCreateInput): InboxItem {
			const now = new Date();
			const blank = stored();
			const row = stored({ ...columnsOf(input, blank), ...pinnedAtOf(input, blank), created_at: now, updated_at: now });
			rows.push(row);
			return itemOf(row);
		},
		update(input: InboxUpdateInput): InboxItem | InboxItemSummary[] {
			if ("ids" in input) {
				const { ids, status } = input;
				return ids.map(find).map((row) => summaryOf(write(row, { status, ...pinnedAtOf({ status }, row) })));
			}
			const row = find(input.id);
			if (input.expected_updated_at !== undefined && input.expected_updated_at !== row.updated_at.toISOString()) {
				throw new AdminClientError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
			}
			return itemOf(write(row, { ...columnsOf(input, row), ...pinnedAtOf(input, row) }));
		},
		delete(input: InboxDeleteInput): void {
			for (const id of "ids" in input ? input.ids : [input.id]) rows.splice(rows.indexOf(find(id)), 1);
		},
		fetchLink({ url }: FetchLinkInput): InboxLink {
			const { hostname } = new URL(url);
			return {
				url,
				title: `${hostname}에서 가져온 글`,
				description: "미리보기 요약",
				image: null,
				site_name: hostname,
			};
		},
	};
}
