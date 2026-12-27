import type { Block, Doc } from "@monti-cms/core";
import type { Fixtures } from "../../admin/src/fixtures/scenarios.ts";
import { AdminClientError } from "../../admin/src/shared/api/client.ts";
import { entries } from "../../admin/src/shared/api/memory/entries.ts";
import { createMemoryClient, type MemoryClient } from "../../admin/src/shared/api/memory-client.ts";
import type {
	RestoreWarning,
	Revision,
	RevisionIdInput,
	RevisionRestoreInput,
	RevisionsListInput,
} from "../src/types.ts";

// 서버 없이 도는 `revisions` 작업들. 발행된 글마다 지금 글을 조금씩 되돌린 옛 이력을 심고, 새로 발행하면 코어처럼 응답 뒤에 기록한다.

const DAY = 86_400_000;

/** 블록 종류를 거의 다 쓰는 글(`본문 블록 둘러보기`). 발행을 취소한 글이고, 이어 불러올 만큼 이력이 많다. */
const RICH_ENTRY = 12;

/** 발행 응답 뒤에 이력이 기록되기까지 걸리는 시간. */
const RECORD_DELAY = 600;

type Entry = Fixtures["entries"][number];

const paragraph = (id: string, text: string): Block => ({ id, type: "paragraph", content: [{ type: "text", text }] });

/** 글 하나의 `back`번째 앞 이력: 낱말이 바뀌고, 문단이 하나 더 있고, 뒤쪽 블록은 아직 없다. */
function earlier(entry: Entry, back: number): Pick<Revision, "slug" | "fields" | "body"> {
	const { fields, body, slug } = entry;
	const blocks: Block[] = structuredClone(body?.blocks ?? []);
	const first = blocks.find((block) => block.type === "paragraph" && block.content?.[0]?.type === "text");
	const lead = first?.content?.[0];
	if (lead?.type === "text") lead.text = `예전에는 ${lead.text}`;
	return {
		slug: back > 1 ? `${slug}-old` : (slug ?? ""),
		fields: {
			...fields,
			title: `${fields.title} 초고`,
			...(back > 1 ? { summary: "처음 적은 요약", subtitle: "지금은 없는 필드" } : {}),
		},
		body: body && { blocks: [paragraph(`old-${back}`, `${back}번 전에 적었던 문단입니다.`), ...blocks.slice(0, 9)] },
	};
}

function seed({ entries: posts }: Fixtures): Revision[] {
	return posts.flatMap((entry, index) => {
		const rich = index === RICH_ENTRY;
		if (!entry.slug || !(entry.published_at || rich)) return [];
		const count = rich ? 25 : 3;
		return Array.from({ length: count }, (_, back) => {
			const at = new Date((entry.published_at ?? entry.updated_at).getTime() - back * DAY);
			const now = { slug: entry.slug as string, fields: entry.fields, body: entry.body as Doc | undefined };
			return {
				id: crypto.randomUUID(),
				entry_id: entry.id,
				collection: entry.collection,
				locale: entry.locale,
				version: count - back,
				published_at: at,
				created_at: at,
				...(back === 0 ? now : earlier(entry, back)),
			};
		});
	});
}

/** `fail`은 일부러 실패시킬 작업(`revisions.get`). 비우면 모두 답한다. */
export function createDemoClient(scenario: "default" | "extreme" | "empty", fail: string | null): MemoryClient {
	let rows: Revision[] = [];
	const find = (id: string) => {
		const row = rows.find((item) => item.id === id);
		if (!row) throw new AdminClientError("NOT_FOUND", "이력이 없다");
		return row;
	};
	const restore = (state: Fixtures, input: RevisionRestoreInput) => {
		const { entry_id, locale, collection, slug, fields, body } = find(input.id);
		const known = state.schema.collections[collection]?.fields ?? {};
		const dropped = Object.keys(fields).filter((key) => !(key in known));
		const warnings: RestoreWarning[] = dropped.map((path) => ({ kind: "dropped_field", path }));
		const kept = Object.fromEntries(Object.entries(fields).filter(([key]) => key in known));
		const { out, next } = entries.update(state, {
			id: entry_id,
			locale,
			slug,
			fields: kept,
			body,
			expected_updated_at: input.expected_updated_at,
		} as Parameters<typeof entries.update>[1]);
		return { out: { entry: out, revision: find(input.id), warnings }, next };
	};
	const client = createMemoryClient({
		scenario,
		delayMs: 120,
		failOn: fail ? { [fail]: "INTERNAL_ERROR" } : undefined,
		pluginHandlers: {
			revisions: {
				list: {
					kind: "read",
					handle: (_, input) => {
						const { entry_id, locale, limit = 20, offset = 0 } = input as RevisionsListInput;
						const own = rows
							.filter((row) => row.entry_id === entry_id && row.locale === locale)
							.sort((a, b) => b.version - a.version);
						return { out: { items: own.slice(offset, offset + limit), total: own.length } };
					},
				},
				get: { kind: "read", handle: (_, input) => ({ out: find((input as RevisionIdInput).id) }) },
				delete: {
					kind: "write",
					handle: (_, input) => {
						const row = find((input as RevisionIdInput).id);
						return {
							out: undefined,
							commit: () => {
								rows = rows.filter((item) => item !== row);
							},
						};
					},
				},
				restore: { kind: "write", handle: (state, input) => restore(state, input as RevisionRestoreInput) },
			},
		},
	});
	rows = seed(client.getSnapshot());

	const record = ({ id, collection, locale, slug, fields, body, published_at }: Entry) => {
		const last = Math.max(
			0,
			...rows.filter((row) => row.entry_id === id && row.locale === locale).map((row) => row.version),
		);
		const at = new Date(published_at ?? Date.now());
		rows.push({
			id: crypto.randomUUID(),
			entry_id: id,
			collection,
			locale,
			version: last + 1,
			slug: slug ?? "",
			fields,
			body: body as Doc | undefined,
			published_at: at,
			created_at: new Date(),
		});
	};
	const publish: MemoryClient["entries"]["publish"] = async (...args) => {
		const entry = await client.entries.publish(...args);
		setTimeout(record, RECORD_DELAY, entry);
		return entry;
	};
	return { ...client, entries: { ...client.entries, publish } };
}
