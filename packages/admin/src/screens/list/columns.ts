import type { Collection } from "../../data/types.ts";
import type { Messages } from "../../i18n/ko.ts";

/** 날짜 열이 읽는 글의 때. */
type DateKey = "updated_at" | "published_at" | "created_at";

/** 목록의 열 하나. `id`는 개인 설정(`listColumns`)에 남는 이름이다. */
export type ListColumn =
	| { id: "status"; kind: "status"; label: string; size: number }
	| { id: "title"; kind: "title"; label: string; size?: undefined }
	| { id: `rel:${string}`; kind: "relation"; field: string; many: boolean; label: string; size: number }
	| { id: `text:${string}`; kind: "text"; field: string; label: string; size: number }
	| { id: "locale"; kind: "locale"; label: string; size: number }
	| { id: DateKey; kind: "date"; label: string; size: number };

/** 열 종류의 시작 너비(#564 `list.tsx`의 `LIST_SIZES`): 상태 128, 값 여럿 140, 값 하나 112, 글자 152, 언어 112, 날짜 92. */
const SIZE = { status: 128, many: 140, one: 112, text: 152, locale: 112, date: 92 } as const;

/** 제목으로 쓰는 필드(목록의 제목 칸이 이미 보인다). */
const TITLE_FIELDS = ["title", "name"] as const;

/**
 * 컬렉션의 열 전부와 기본으로 보이는 열(list.md "열 추가와 순서"): 상태 · 제목 · 분류 필드(관계)마다 한 열 · 언어 · 수정한 날.
 * 글자 필드, 발행한 날, 만든 날은 숨겨져 있고 열 추가(+)로 켠다.
 */
export function columnsOf(collection: Collection, t: Messages["list"]): { all: ListColumn[]; defaults: string[] } {
	const relations: ListColumn[] = [];
	const texts: ListColumn[] = [];
	for (const [field, schema] of Object.entries(collection.fields)) {
		const label = schema.label ?? field;
		if (schema.type === "relation")
			relations.push({
				id: `rel:${field}`,
				kind: "relation",
				field,
				many: schema.many === true,
				label,
				size: schema.many === true ? SIZE.many : SIZE.one,
			});
		else if (schema.type === "text" && !(TITLE_FIELDS as readonly string[]).includes(field))
			texts.push({ id: `text:${field}`, kind: "text", field, label, size: SIZE.text });
	}
	const date = (id: DateKey): ListColumn => ({ id, kind: "date", label: t.columns[id], size: SIZE.date });
	const all: ListColumn[] = [
		{ id: "status", kind: "status", label: t.columns.status, size: SIZE.status },
		{ id: "title", kind: "title", label: t.columns.title },
		...relations,
		{ id: "locale", kind: "locale", label: t.columns.locale, size: SIZE.locale },
		date("updated_at"),
		...texts,
		date("published_at"),
		date("created_at"),
	];
	return { all, defaults: ["status", "title", ...relations.map((column) => column.id), "locale", "updated_at"] };
}

/** 보이는 열: 저장한 차례(모르는 이름은 버린다), 없으면 기본. 제목은 늘 보인다. */
export function shownColumns(all: readonly ListColumn[], defaults: readonly string[], saved: readonly string[] | null) {
	const ids = saved ?? defaults;
	const shown = ids.flatMap((id) => all.filter((column) => column.id === id));
	if (!shown.some((column) => column.kind === "title")) shown.splice(1, 0, ...all.filter((c) => c.kind === "title"));
	return shown;
}
