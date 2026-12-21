import { describe, expect, it } from "vitest";
import type { Block, Doc, Field, TranslationStatus } from "../../../data/types.ts";
import { type SourceValueWords, sourceValueText } from "./source-value.ts";
import {
	blockIdSet,
	localeItems,
	nextJump,
	parseSplitRatio,
	sourceUnits,
	translationCounts,
	withConfirmed,
} from "./translation-model.ts";

const line = (id: string, text: string): Block => ({ id, type: "paragraph", content: [{ type: "text", text }] });

const SOURCE: Doc = {
	blocks: [
		line("p-1", "첫 문단"),
		{ id: "q-1", type: "quote", children: [line("q-1-p", "인용 안")] },
		{
			id: "l-1",
			type: "bulletList",
			children: [
				{ id: "l-1-1", type: "listItem", children: [line("l-1-1-p", "항목 하나")] },
				{ id: "l-1-2", type: "listItem", children: [line("l-1-2-p", "항목 둘")] },
			],
		},
		{ id: "t-1", type: "table", attrs: { rows: [[[{ type: "text", text: "칸" }]]] } },
	],
};

describe("원문 블록 찾기와 상태 해석", () => {
	it("ADM-TRN-25 서버 블록 상태 순서를 따라 원문 본문에서 블록을 찾는다", () => {
		const statuses: TranslationStatus["blocks"] = [
			{ id: "t-1", status: "unseen" },
			{ id: "p-1", status: "unseen" },
			{ id: "q-1-p", status: "outdated", link: "en-q-p" },
			{ id: "l-1-1-p", status: "seen", link: "en-q" },
			{ id: "l-1-2-p", status: "outdated", exclude: true },
		];
		const units = sourceUnits(SOURCE, statuses);
		// ADM-TRN-25.1
		expect(units.map(({ id, block }) => [id, block.id, block.type])).toEqual([
			["t-1", "t-1", "table"],
			["p-1", "p-1", "paragraph"],
			["q-1-p", "q-1-p", "paragraph"],
			["l-1-1-p", "l-1-1-p", "paragraph"],
			["l-1-2-p", "l-1-2-p", "paragraph"],
		]);
		// ADM-TRN-25.2
		expect(units.map(({ status }) => status)).toEqual(["unseen", "unseen", "outdated", "seen", "outdated"]);
	});

	it("원문과 상태를 읽는 사이에 지워진 블록은 빼고, 본문이 없는 글에서는 아무 블록도 찾지 않는다", () => {
		const statuses: TranslationStatus["blocks"] = [
			{ id: "gone", status: "unseen" },
			{ id: "p-1", status: "seen", link: "en-1" },
		];
		expect(sourceUnits(SOURCE, statuses).map(({ id }) => id)).toEqual(["p-1"]);
		expect([sourceUnits(undefined, statuses), blockIdSet(undefined).size]).toEqual([[], 0]);
	});
});

const statusOf = (
	fields: TranslationStatus["fields"],
	blocks: TranslationStatus["blocks"],
	removed_blocks: TranslationStatus["removed_blocks"] = [],
): TranslationStatus => ({
	id: "e-1",
	collection: "posts",
	locale: "en",
	source_locale: "ko",
	fields,
	blocks,
	removed_blocks,
});

describe("남은 일과 바로 가기", () => {
	const pending = statusOf(
		{ summary: { status: "unseen" }, title: { status: "outdated" }, tags: { status: "outdated" } },
		[
			{ id: "b-seen", status: "seen" },
			{ id: "b-outdated", status: "outdated" },
			{ id: "b-unseen", status: "unseen" },
		],
	);

	it("ADM-TRN-26 번역 상태에서 바뀜·미확인 개수와 바로 가기 순환 대상을 계산한다", () => {
		// ADM-TRN-26.1
		expect(translationCounts(pending)).toEqual({ outdated: 3, unseen: 2 });

		const first = nextJump(pending, "title", "outdated", null);
		const second = nextJump(pending, "title", "outdated", first);
		const third = nextJump(pending, "title", "outdated", second);
		// ADM-TRN-26.2
		expect([first, second, third, nextJump(pending, "title", "outdated", third)]).toEqual([
			{ kind: "title", key: "title" },
			{ kind: "block", key: "b-outdated" },
			{ kind: "field", key: "tags" },
			{ kind: "title", key: "title" },
		]);

		const done = statusOf({ title: { status: "seen" } }, [{ id: "b-seen", status: "seen" }]);
		// ADM-TRN-26.3
		expect([nextJump(done, "title", "outdated", null), nextJump(done, "title", "unseen", first)]).toEqual([null, null]);
	});

	it("방금 간 곳을 확인해 남은 일에서 빠져도 그 다음 자리로 이어 간다", () => {
		const after = { kind: "block", key: "b-seen" } as const;
		expect(nextJump(pending, "title", "unseen", after)).toEqual({ kind: "block", key: "b-unseen" });
	});
	it("원문 삭제된 번역 블록은 바뀜으로 세고 본문 블록 다음, 글 설정 필드 앞에 들른다", () => {
		const orphan = { id: "gone", link: "en-9", seen_value: line("gone", "사라진 원문") };
		const withRemoved = statusOf(pending.fields, pending.blocks, [orphan]);
		const after = { kind: "block", key: "b-outdated" } as const;
		expect([translationCounts(withRemoved).outdated, nextJump(withRemoved, "title", "outdated", after)]).toEqual([
			4,
			{ kind: "removed", key: "gone" },
		]);
	});
});

describe("확인한 항목 반영", () => {
	const held = statusOf({ title: { status: "seen" }, summary: { status: "unseen" } }, [
		{ id: "b-1", status: "unseen" },
		{ id: "b-2", status: "seen", link: "en-2" },
	]);

	it("겹쳐 보낸 블록 확인의 늦은 응답은 그사이 확인한 다른 블록과 필드를 되돌리지 않는다", () => {
		const answer = statusOf({ title: { status: "unseen" }, summary: { status: "unseen" } }, [
			{ id: "b-1", status: "seen", link: "en-1" },
			{ id: "b-2", status: "unseen" },
		]);
		expect(withConfirmed(held, answer, { blocks: { "b-1": { link: "en-1" } } })).toEqual({
			...held,
			blocks: [{ id: "b-1", status: "seen", link: "en-1" }, held.blocks[1]],
		});
	});

	it("필드 확인은 확인한 필드만 바꾸고, 응답에 없는 항목은 그대로 둔다", () => {
		const answer = statusOf({ title: { status: "outdated" }, summary: { status: "seen" } }, []);
		expect([
			withConfirmed(held, answer, { fields: { summary: true } }),
			withConfirmed(held, answer, { blocks: { "b-1": null } }),
		]).toEqual([{ ...held, fields: { ...held.fields, summary: { status: "seen" } } }, held]);
	});

	it("늦은 응답이 오더라도 이미 정리한 원문 삭제 기록을 되살리지 않는다", () => {
		const orphanA = { id: "gone-a", link: "en-a", seen_value: line("gone-a", "사라진 A") };
		const orphanB = { id: "gone-b", link: "en-b", seen_value: line("gone-b", "사라진 B") };
		const current = statusOf(held.fields, held.blocks, [orphanB]);
		const staleAnswer = statusOf(
			held.fields,
			[{ id: "b-1", status: "seen", link: "en-1" }, held.blocks[1]],
			[orphanA, orphanB],
		);
		expect(withConfirmed(current, staleAnswer, { blocks: { "b-1": { link: "en-1" } } }).removed_blocks).toEqual([
			orphanB,
		]);
		expect(withConfirmed(current, staleAnswer, { blocks: { "gone-b": null } }).removed_blocks).toEqual([]);
	});
});

describe("언어 메뉴 항목", () => {
	it("ADM-TRN-27 사이트 언어와 글 상태를 합쳐 언어 메뉴 항목 목록을 만든다", () => {
		const items = localeItems(["ko", "en", "ja"], { ko: "published", en: "changed" }, [
			{ locale: "en", outdated_count: 2 },
		]);
		// ADM-TRN-27.1
		expect(items).toEqual([
			{ code: "ko", name: "한국어", status: "published", outdated: undefined },
			{ code: "en", name: "English", status: "changed", outdated: 2 },
			{ code: "ja", name: "日本語", status: undefined, outdated: undefined },
		]);
	});
});

describe("원문 필드 값의 글", () => {
	const words: SourceValueWords = {
		yes: "예",
		no: "아니요",
		empty: "—",
		missingEntry: "없는 글",
		missingMedia: "없는 파일",
		date: (value) => value.toISOString().slice(0, 10),
		entryTitles: new Map([
			["t-1", "리뷰"],
			["t-2", "디자인"],
		]),
		mediaNames: new Map([["m-1", "cover.png"]]),
	};
	const conditional: Field = {
		type: "conditional",
		options: {
			link: { fields: { url: { type: "text", label: "주소" }, file: { type: "media" }, note: { type: "text" } } },
			none: { fields: {} },
		},
	};
	const read = (field: Field, value: unknown) => sourceValueText(field, value, words);

	it("ADM-TRN-28 선택·관계·미디어·조건부 등 원문 필드 값을 읽을 수 있는 문자열로 변환한다", () => {
		const tags: Field = { type: "relation", to: "tags", many: true };
		const files: Field = { type: "media", many: true };
		const many: Field = { type: "select", options: ["a", "b"], many: true };
		// ADM-TRN-28.1
		expect([
			read({ type: "text" }, "요약"),
			read({ type: "boolean" }, true),
			read({ type: "boolean" }, false),
			read({ type: "number" }, 0),
			read({ type: "date" }, "2026-12-10T09:00:00.000Z"),
			read({ type: "select", options: ["a", "b"] }, "a"),
			read(many, ["a", "b"]),
			read({ type: "relation", to: "tags" }, "t-1"),
			read(tags, ["t-1", "t-2"]),
			read({ type: "media" }, "m-1"),
			read(conditional, { option: "link", fields: { url: "/a", file: "m-1", note: "" } }),
			read(conditional, { option: "none" }),
		]).toEqual([
			"요약",
			"예",
			"아니요",
			"0",
			"2026-12-10",
			"a",
			"a, b",
			"리뷰",
			"리뷰, 디자인",
			"cover.png",
			"link · 주소: /a · file: cover.png",
			"none",
		]);

		const blanks = [undefined, null, "", []].map((value) => read(files, value));
		// ADM-TRN-28.2
		expect([
			read(tags, ["t-1", "gone"]),
			read(files, ["m-1", "gone"]),
			read(conditional, { option: "gone", fields: {} }),
			read({ type: "date" }, "날짜 아님"),
			...blanks,
		]).toEqual(["리뷰, 없는 글", "cover.png, 없는 파일", "gone", "날짜 아님", "—", "—", "—", "—"]);
	});
	it("조건부 값에 안쪽 칸이 빠져 있으면 고른 선택지만 쓴다", () => {
		expect(read(conditional, { option: "link" })).toBe("link");
	});
});

describe("원문 칸의 저장한 비율", () => {
	it("ADM-TRN-29 저장된 원문 칸 분할 비율이 숫자가 아니면 기본값으로 복구한다", () => {
		// ADM-TRN-29.1
		expect([null, "abc", "NaN", "Infinity", " "].map(parseSplitRatio)).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
		// ADM-TRN-29.2
		expect(parseSplitRatio("0.4")).toBe(0.4);
	});
});
