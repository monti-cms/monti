import { describe, expect, it } from "vitest";
import type { Block, Entry } from "../../../data/types.ts";
import type { ColumnDef } from "./columns.ts";
import {
	extractCoverMediaId,
	extractPreviewLines,
	isOutdated,
	publishableIds,
	ROW_STATUSES,
	summarizeValues,
	toggleStatus,
} from "./rows.ts";

const entry = (fields: Entry["fields"], blocks?: Block[]): Entry => ({
	id: "e-1",
	collection: "posts",
	locale: "ko",
	source_locale: "ko",
	folder_id: null,
	slug: "post",
	published_at: null,
	published_updated_at: null,
	version: "v1:1:1",
	published_version: null,
	created_at: new Date(0).toISOString(),
	updated_at: new Date(0).toISOString(),
	locales: { ko: "draft" },
	fields,
	...(blocks ? { body: { blocks } } : {}),
});
const paragraph = (id: string, ...texts: string[]): Block => ({
	id,
	type: "paragraph",
	content: texts.map((text) => ({ type: "text", text })),
});

describe("목록 상태 필터", () => {
	it("고르면 넣고 다시 고르면 빼며, 고른 차례와 상관없이 보여 주는 차례로 돌려준다", () => {
		expect(ROW_STATUSES).toEqual(["draft", "changed", "published", "untranslated"]);
		expect(toggleStatus(["untranslated", "published"], "draft")).toEqual(["draft", "published", "untranslated"]);
		expect(toggleStatus(["published", "draft"], "published")).toEqual(["draft"]);
	});
});

describe("시트 타일의 미리보기", () => {
	it("본문은 글이 있는 블록만 앞에서 세 개까지, 공백을 다듬어 보인다", () => {
		const blocks: Block[] = [
			{ id: "d", type: "divider" },
			{ id: "q", type: "quote", children: [paragraph("in", "인용 안")] },
			paragraph("empty", "  "),
			{
				id: "br",
				type: "paragraph",
				content: [{ type: "text", text: " 첫" }, { type: "hardBreak" }, { type: "text", text: "줄 " }],
			},
			paragraph("2", "둘"),
			paragraph("3", "셋"),
			paragraph("4", "넷"),
		];
		expect(extractPreviewLines(entry({}, blocks))).toEqual(["첫줄", "둘", "셋"]);
	});

	it("요약이 있으면 맨 앞에 두고, 본문에 같은 글이 있으면 되풀이하지 않으며, 모두 세 줄까지다", () => {
		const blocks = ["요약", "둘", "셋"].map((text, index) => paragraph(`${index}`, text));
		expect(extractPreviewLines(entry({ summary: " 요약 " }, blocks))).toEqual(["요약", "둘", "셋"]);
		expect(extractPreviewLines(entry({ summary: "다른 요약" }, blocks))).toEqual(["다른 요약", "요약", "둘"]);
		expect([extractPreviewLines(entry({ summary: 3 })), extractPreviewLines(entry({ summary: " " }))]).toEqual([
			[],
			[],
		]);
	});

	it("대표 그림은 `cover` 칸을 먼저, 없으면 첫 미디어 칸에서 고르고, 빈 값은 그림이 없는 것으로 본다", () => {
		const column = (key: string, fieldType: ColumnDef["fieldType"]): ColumnDef => ({
			key,
			label: key,
			kind: "field",
			fieldType,
			sortable: false,
			filterable: false,
			defaultVisible: false,
		});
		const columns = [column("note", "text"), column("photo", "media"), column("cover", "media")];
		const filled = entry({ note: "글", photo: "m-photo", cover: "m-cover" });
		expect([
			extractCoverMediaId(filled, columns),
			extractCoverMediaId(filled, columns.slice(0, 2)),
			extractCoverMediaId(filled, columns.slice(0, 1)),
			extractCoverMediaId(entry({ cover: " " }), columns),
			extractCoverMediaId(entry({ cover: 3 }), columns),
		]).toEqual(["m-cover", "m-photo", undefined, undefined, undefined]);
	});
});

describe("목록 행의 경계", () => {
	it("고르지 않은 글은 발행 대상이 아니다", () => {
		expect(publishableIds([entry({})], new Set(["다른 글"]), "ko")).toEqual([]);
	});

	it("값이 여럿인 칸은 빈 값을 세지 않는다", () => {
		expect(summarizeValues([" 리뷰 ", " ", "", "번역"])).toBe("리뷰, 번역");
	});

	it("원문 바뀜 판정은 번역본이 있고 원문 언어가 아니며 바뀐 수가 양수일 때만 참이다", () => {
		const multi: Entry = { ...entry({}), locales: { ko: "published", en: "published" } };
		const counts = new Map([["e-1", 2]]);
		expect(isOutdated(multi, "en", counts)).toBe(true);
		expect(isOutdated(multi, "en", new Map([["e-1", 0]]))).toBe(false);
		expect(isOutdated(multi, "en")).toBe(false);
		expect(isOutdated(multi, "ko", counts)).toBe(false);
		expect(isOutdated(multi, "ja", counts)).toBe(false);
	});
});
