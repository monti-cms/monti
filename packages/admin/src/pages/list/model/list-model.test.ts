import { describe, expect, it } from "vitest";
import type { Collection, Entry } from "../../../data/types.ts";
import { dedupeById } from "../../../entities/folder/model/listing.ts";
import { selectRange } from "../../../entities/folder/model/mixed-selection.ts";
import { idOf } from "../../../fixtures/builders.ts";
import {
	defaultColumns,
	deriveColumns,
	EMPTY_COLUMN_PREFS,
	mergeColumnPrefs,
	moveColumn,
	toggleColumn,
} from "./columns.ts";
import { buildListQuery, normalizeSearch } from "./query.ts";
import { hasPublishedSelection, publishableIds, resolveRowStatus, summarizeValues, unpublishableIds } from "./rows.ts";

const LABELS = { status: "상태", title: "제목", slug: "주소", created: "생성일", updated: "수정일" };

const POSTS_SCHEMA: Collection = {
	label: "글",
	body: true,
	fields: {
		title: { type: "text", label: "제목", required: true },
		summary: { type: "text", label: "요약" },
		cover: { type: "media", label: "대표 이미지" },
		tags: { type: "relation", to: "tags", many: true, label: "태그" },
		series: { type: "relation", to: "series", label: "시리즈" },
	},
};

const TAGS_SCHEMA: Collection = {
	label: "태그",
	fields: {
		name: { type: "text", label: "이름", required: true },
	},
};

const CUSTOM_SCHEMA: Collection = {
	label: "커스텀",
	body: true,
	fields: {
		title: { type: "text", label: "제목", required: true },
		category: { type: "select", label: "분류", options: ["a", "b"] },
		badges: { type: "select", label: "배지", options: ["new", "hot"], many: true },
		featured: { type: "boolean", label: "고정" },
		views: { type: "number", label: "조회수" },
		published_on: { type: "date", label: "날짜" },
		subtitle: { type: "text", label: "부제" },
		extra: {
			type: "conditional",
			label: "조건부",
			options: { a: { fields: { note: { type: "text" } } } },
		},
	},
};

function makeEntry(id: string, locales: Entry["locales"], sourceLocale = "ko"): Entry {
	const now = "2026-12-11T00:00:00.000Z";
	return {
		id,
		collection: "posts",
		locale: sourceLocale,
		source_locale: sourceLocale,
		folder_id: null,
		slug: id,
		published_at: null,
		published_updated_at: null,
		version: "v1:1:1",
		published_version: null,
		created_at: now,
		updated_at: now,
		locales,
		fields: { title: id },
	};
}

describe("pages/list 순수 계산 규칙", () => {
	it("ADM-LST-22 스키마로 컬렉션의 기본 열 목록과 정렬·필터 가능 여부를 결정한다", () => {
		const postsAll = deriveColumns(POSTS_SCHEMA, LABELS);
		const postsDefault = defaultColumns(postsAll);
		const tagsDefault = defaultColumns(deriveColumns(TAGS_SCHEMA, LABELS));
		const customAll = deriveColumns(CUSTOM_SCHEMA, LABELS);

		// ADM-LST-22.1
		expect(postsDefault.map((col) => col.key)).toEqual(["title", "status", "tags", "series", "created_at"]);
		// ADM-LST-22.1
		expect(postsAll.find((col) => col.key === "locales")).toBeUndefined();
		// ADM-LST-22.1
		expect(postsAll.find((col) => col.key === "status")).toMatchObject({ filterable: true, sortable: false });
		// ADM-LST-22.1
		expect(postsAll.find((col) => col.key === "title")).toMatchObject({ required: true, sortable: true });
		// ADM-LST-22.1
		expect(postsAll.find((col) => col.key === "created_at")).toMatchObject({ sortable: true, defaultVisible: true });
		// ADM-LST-22.1
		expect(postsAll.find((col) => col.key === "updated_at")).toMatchObject({ sortable: true, defaultVisible: false });

		// ADM-LST-22.2
		expect(postsDefault.find((col) => col.key === "cover")).toBeUndefined();
		// ADM-LST-22.2
		expect(postsDefault.find((col) => col.key === "tags")).toMatchObject({ filterable: true, sortable: false });
		// ADM-LST-22.2
		expect(postsDefault.find((col) => col.key === "series")).toMatchObject({ filterable: true, sortable: false });

		// ADM-LST-22.3
		expect(tagsDefault.map((col) => col.key)).toEqual(["name", "status", "slug", "created_at"]);
		// ADM-LST-22.3
		expect(tagsDefault.find((col) => col.key === "slug")).toMatchObject({ sortable: true });

		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "extra")).toBeUndefined();
		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "category")).toMatchObject({ filterable: true, sortable: true });
		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "badges")).toMatchObject({ filterable: true, sortable: false });
		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "featured")).toMatchObject({ filterable: true, sortable: true });
		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "views")).toMatchObject({ filterable: false, sortable: true });
		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "published_on")).toMatchObject({ filterable: false, sortable: true });
		// ADM-LST-22.4
		expect(customAll.find((col) => col.key === "subtitle")).toMatchObject({ filterable: false, sortable: true });
	});

	it("ADM-LST-23 저장된 열 설정을 스키마 변경과 합쳐 보이는 열 순서와 숨김을 계산한다", () => {
		const columns = defaultColumns(deriveColumns(POSTS_SCHEMA, LABELS));
		const saved = {
			order: ["obsolete", "title", "status", "tags", "created_at"],
			hidden: ["title", "tags"],
			widths: {},
		};
		const merged = mergeColumnPrefs(columns, saved);

		// ADM-LST-23.1
		expect(merged.ordered.map((col) => col.key)).toEqual(["title", "status", "tags", "created_at", "series"]);

		// ADM-LST-23.2
		expect(merged.visible.map((col) => col.key)).toEqual(["title", "status", "created_at", "series"]);
		// ADM-LST-23.2
		expect(toggleColumn(columns, saved, "title")).toBe(saved);

		const moved = moveColumn(columns, EMPTY_COLUMN_PREFS, "series", -1);
		// ADM-LST-23.3
		expect(moved.order).toEqual(["title", "status", "series", "tags", "created_at"]);
		// ADM-LST-23.3
		expect(moveColumn(columns, EMPTY_COLUMN_PREFS, "title", -1)).toBe(EMPTY_COLUMN_PREFS);
		// ADM-LST-23.3
		expect(moveColumn(columns, EMPTY_COLUMN_PREFS, "created_at", 1)).toBe(EMPTY_COLUMN_PREFS);
	});

	it("ADM-LST-24 선택 언어 기준으로 행 상태·다건 값 표시를 계산한다", () => {
		const multi = makeEntry("e1", { ko: "published", en: "changed", ja: "draft", de: "published" });
		const koOnly = makeEntry("e2", { ko: "draft" });

		// ADM-LST-24.1
		expect(resolveRowStatus(multi, "ko")).toEqual({ status: "published", isFallback: false, sourceLocale: "ko" });
		// ADM-LST-24.1
		expect(resolveRowStatus(multi, "en")).toEqual({ status: "changed", isFallback: false, sourceLocale: "ko" });
		// ADM-LST-24.1
		expect(resolveRowStatus(multi, "ja")).toEqual({ status: "draft", isFallback: false, sourceLocale: "ko" });

		// ADM-LST-24.2
		expect(resolveRowStatus(koOnly, "en")).toEqual({ status: "untranslated", isFallback: true, sourceLocale: "ko" });

		// ADM-LST-24.3
		expect(summarizeValues(["리뷰", "번역", "기술", "사진", "안내"])).toBe("리뷰, 번역 +3");
		// ADM-LST-24.3
		expect(summarizeValues(["리뷰", "번역"])).toBe("리뷰, 번역");
	});

	it("ADM-LST-25 목록 화면 상태에서 core entries.list 입력 파라미터를 조립한다", () => {
		const columns = deriveColumns(POSTS_SCHEMA, LABELS);
		const base = {
			collection: "posts",
			locale: "ko",
			isMultilingual: true,
			folderId: null,
			status: [],
			fieldFilters: {},
			columns,
			sort: "created_at",
			order: "desc" as const,
		};

		const rootQuery = buildListQuery(base);
		// ADM-LST-25.1
		expect(rootQuery).toMatchObject({ draft: true, limit: 50, offset: 0 });
		// ADM-LST-25.1
		expect(buildListQuery({ ...base, limit: 20, offset: 40 })).toMatchObject({ draft: true, limit: 20, offset: 40 });

		// ADM-LST-25.2
		expect(rootQuery.fallback).toBe(true);
		const singleLocale = buildListQuery({ ...base, isMultilingual: false });
		// ADM-LST-25.2
		expect(singleLocale.fallback).toBeUndefined();

		// ADM-LST-25.3
		expect(rootQuery.folder_id).toBeNull();
		const inFolder = buildListQuery({ ...base, folderId: "f-guide" });
		// ADM-LST-25.3
		expect(inFolder.folder_id).toBe("f-guide");
		const inFolderFiltered = buildListQuery({ ...base, folderId: "f-guide", status: ["published"] });
		// ADM-LST-25.3
		expect(inFolderFiltered.folder_id).toBe("f-guide");
		const searched = buildListQuery({ ...base, folderId: "f-guide", search: "  API  " });
		// ADM-LST-25.3
		expect("folder_id" in searched).toBe(false);

		const filtered = buildListQuery({
			...base,
			folderId: "f-guide",
			search: "  API  ",
			status: ["draft", "changed"],
			fieldFilters: { series: [idOf(1, 1)], tags: [idOf(1, 2), idOf(1, 3)] },
			sort: "title",
			order: "asc",
		});
		// ADM-LST-25.4
		expect(filtered.where).toEqual({ series: { eq: idOf(1, 1) }, tags: { in: [idOf(1, 2), idOf(1, 3)] } });
		// ADM-LST-25.4
		expect(filtered.publication).toEqual(["draft", "changed"]);
		// ADM-LST-25.4
		expect("publication" in rootQuery).toBe(false);
		// ADM-LST-25.4
		expect(filtered.search).toBe("API");
		// ADM-LST-25.4
		expect(filtered.sort).toBe("title");
		// ADM-LST-25.4
		expect(filtered.order).toBe("asc");
	});

	it("ADM-LST-26 Shift 구간 선택과 선택 집합의 일괄 작업 대상을 계산한다", () => {
		const draft = makeEntry("e-draft", { ko: "draft", en: "draft" });
		const published = makeEntry("e-pub", { ko: "published", en: "published" });
		const changed = makeEntry("e-chg", { ko: "changed", en: "changed" });
		const untranslated = makeEntry("e-untr", { ko: "published" });
		const all = [draft, published, changed, untranslated];

		const order = ["f1", "e1", "e2", "e3", "e4"];
		// ADM-LST-26.1
		expect(selectRange(order, new Set(["f1", "e2"]), "e2", "e4", true, true).selectedIds).toEqual(
			new Set(["f1", "e2", "e3", "e4"]),
		);
		// ADM-LST-26.1
		expect(selectRange(order, new Set(["e4", "e2"]), "e2", "f1", true, true).selectedIds).toEqual(
			new Set(["f1", "e1", "e2", "e4"]),
		);
		// ADM-LST-26.1
		expect(selectRange(order, new Set(order), "e1", "e3", false, true).selectedIds).toEqual(new Set(["f1", "e4"]));

		// ADM-LST-26.2
		expect(hasPublishedSelection(all, new Set(["e-draft"]))).toBe(false);
		// ADM-LST-26.2
		expect(hasPublishedSelection(all, new Set(["e-draft", "e-untr"]))).toBe(true);
		// ADM-LST-26.2
		expect(hasPublishedSelection(all, new Set(["e-chg"]))).toBe(true);

		// ADM-LST-26.3
		expect(publishableIds(all, new Set(all.map((entry) => entry.id)), "en")).toEqual(["e-draft", "e-chg"]);

		// ADM-LST-26.4
		expect(unpublishableIds(all, new Set(all.map((entry) => entry.id)), "en")).toEqual(["e-pub", "e-chg"]);
	});

	it("ADM-LST-27 공백 검색어와 길이 초과 검색어를 안전하게 정규화한다", () => {
		// ADM-LST-27.1
		expect(normalizeSearch("   ")).toBeUndefined();

		const longText = "a".repeat(205);
		// ADM-LST-27.2
		expect(normalizeSearch(longText)).toBe("a".repeat(200));
	});

	it("ADM-LST-43 이어 불러온 묶음을 합칠 때 이미 있는 항목 ID는 중복 없이 한 번만 남긴다", () => {
		const [first, second, third, fourth] = ["첫 글", "둘째 글", "셋째 글", "넷째 글"].map((id) =>
			makeEntry(id, { ko: "draft" }),
		) as [Entry, Entry, Entry, Entry];
		// ADM-LST-43.1
		expect(dedupeById([first, second, third, { ...third }, fourth])).toEqual([first, second, third, fourth]);
	});

	it("ADM-LST-44 주소에서 들어온 허용되지 않은 필터와 정렬 값은 core가 거절하지 않도록 걸러 내고 기본 정렬로 보정한다", () => {
		const untrusted = {
			collection: "posts",
			locale: "ko",
			isMultilingual: false,
			folderId: null,
			status: ["untranslated", "draft"] as const,
			fieldFilters: { unknown: ["x"], title: ["안녕"], cover: ["m1"], tags: [] },
			columns: deriveColumns(POSTS_SCHEMA, LABELS),
			sort: "tags",
			order: "asc" as const,
		};
		const query = buildListQuery(untrusted);
		const mergedSchema = { ...CUSTOM_SCHEMA, fields: { ...POSTS_SCHEMA.fields, ...CUSTOM_SCHEMA.fields } };
		const custom = { ...untrusted, columns: deriveColumns(mergedSchema, LABELS) };

		// ADM-LST-44.1
		expect(query).toMatchObject({ sort: "created_at", order: "desc" });
		// ADM-LST-44.1
		expect(buildListQuery({ ...untrusted, sort: "unknown" })).toMatchObject({ sort: "created_at", order: "desc" });

		// ADM-LST-44.2
		expect("where" in query).toBe(false);
		const unusable = {
			tags: ["안내", "1234", `prefix-${idOf(1, 2)}`, `${idOf(1, 2)}-suffix`],
			series: ["ser-start"],
			category: ["없는 분류"],
			featured: ["yes"],
		};
		// ADM-LST-44.2
		expect("where" in buildListQuery({ ...custom, fieldFilters: unusable })).toBe(false);
		const mixed = { tags: ["안내", idOf(1, 2)], category: ["없는 분류", "a"], featured: ["yes", "false"] };
		// ADM-LST-44.2
		expect(buildListQuery({ ...custom, fieldFilters: mixed }).where).toEqual({
			tags: { in: [idOf(1, 2)] },
			category: { eq: "a" },
			featured: { eq: false },
		});

		// ADM-LST-44.3
		expect(query.publication).toEqual(["draft"]);
	});
});
