import type { AdminPluginContext } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import type { Revision } from "../../types.ts";

// 발행 이력 하나와 지금 초안의 차이. 서버를 거치며 달라지는 것(키 차례 · 빈 칸 · 블록 id)은 차이로 보지 않는다.

type CollectionSchema = NonNullable<AdminPluginContext["collectionSchema"]>;

/** 견주는 한쪽: 지금 초안이나 이력의 스냅샷. */
export type RevisionSide = Pick<Revision, "fields" | "body"> & { slug: string | null };

interface ValueDiff<T> {
	current: T;
	revision: T;
	changed: boolean;
}

export interface FieldDiff extends ValueDiff<unknown> {
	key: string;
	/** 스키마 라벨. 스키마에 없는 필드는 키다. */
	label: string;
}

export interface RevisionDiff {
	slug: ValueDiff<string | null>;
	fields: FieldDiff[];
	body: { changed: boolean; currentLines: string[]; revisionLines: string[] };
	hasChanges: boolean;
}

/** 키 차례에 흔들리지 않는 글. */
function stable(value: unknown): string {
	return JSON.stringify(value, (_, inner: unknown) =>
		inner !== null && typeof inner === "object" && !Array.isArray(inner)
			? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
			: inner,
	);
}

/** 입력칸을 비운 것과 값이 없는 것은 같다. */
const isEmpty = (value: unknown) =>
	value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

const sameValue = (a: unknown, b: unknown) => (isEmpty(a) && isEmpty(b)) || stable(a) === stable(b);

/** 블록이 보이는 내용의 이름. id만 다른 블록은 같은 이름이고, 글 · 서식 · 속성 · 자식이 다르면 다른 이름이다. */
export function blockKey({ type, attrs, content, children }: Block): string {
	const filled = attrs && Object.keys(attrs).length > 0 ? attrs : null;
	return stable([type, filled, content ?? [], (children ?? []).map(blockKey)]);
}

const inlineText = (inlines: unknown): string =>
	(Array.isArray(inlines) ? (inlines as NonNullable<Block["content"]>) : [])
		.map((inline) => (inline.type === "text" ? inline.text : inline.type === "hardBreak" ? "\n" : ""))
		.join("");

/** 속성에 든 글: 그림 설명, 파일 이름, 표의 칸. */
function attrLines({ caption, label, rows }: Record<string, unknown>): string[] {
	const cells = Array.isArray(rows) ? rows.filter((row) => Array.isArray(row)) : [];
	return [
		...[caption, label].filter((value) => typeof value === "string"),
		...cells.map((row) => row.map(inlineText).join(" | ")),
	];
}

/** 본문에서 사람이 읽는 글줄. 빈 줄은 뺀다. */
function bodyLines(blocks: readonly Block[]): string[] {
	return blocks.flatMap(({ content, attrs = {}, children = [] }) =>
		[...inlineText(content).split("\n"), ...attrLines(attrs), ...bodyLines(children)].filter((line) => line.trim()),
	);
}

/** 이력에 본문이 없으면 복원해도 지금 본문이 남으므로 달라진 것으로 보지 않는다. */
function diffBody(current: Doc | undefined, revision: Doc | undefined): RevisionDiff["body"] {
	const [now, past] = [current?.blocks ?? [], revision?.blocks ?? []];
	return {
		changed: revision !== undefined && stable(now.map(blockKey)) !== stable(past.map(blockKey)),
		currentLines: bodyLines(now),
		revisionLines: bodyLines(past),
	};
}

/** 지금 초안과 이력을 스키마 차례로 견준다. 스키마에 없는 필드는 뒤에 키로 선다. */
export function diffRevision({
	draft,
	revision,
	collectionSchema,
}: {
	draft: RevisionSide;
	revision: RevisionSide;
	collectionSchema: CollectionSchema | undefined;
}): RevisionDiff {
	const defs = collectionSchema?.fields ?? {};
	const keys = new Set([defs, revision.fields, draft.fields].flatMap(Object.keys));
	const slug = { current: draft.slug, revision: revision.slug, changed: !sameValue(draft.slug, revision.slug) };
	const fields = [...keys].map((key) => {
		const [now, past] = [draft.fields[key], revision.fields[key]];
		return { key, label: defs[key]?.label ?? key, current: now, revision: past, changed: !sameValue(now, past) };
	});
	const body = diffBody(draft.body, revision.body);
	return { slug, fields, body, hasChanges: slug.changed || body.changed || fields.some(({ changed }) => changed) };
}
