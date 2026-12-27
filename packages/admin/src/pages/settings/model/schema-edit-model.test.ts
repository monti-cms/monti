import { describe, expect, it } from "vitest";
import type { Collection as CollectionSchema, Schema } from "../../../data/types.ts";
import {
	findCollectionReferences,
	moveConditionalSubfield,
	moveField,
	removeCollection,
	removeConditionalSubfield,
	removeField,
	syncConditionalBranches,
	upsertCollection,
	upsertConditionalSubfield,
	upsertField,
	validateBranchName,
	validateCollectionKey,
	validateFieldKey,
	validateFieldOptions,
} from "./schema-edit-model.ts";

describe("설정 컬렉션·필드 스키마 변경 계산", () => {
	it("ADM-SET-62 컬렉션 추가·수정 함수가 원본 맵을 바꾸지 않고 새 컬렉션 맵을 돌려준다", () => {
		const base: Schema["collections"] = {
			posts: { label: "글", body: true, fields: { title: { type: "text", label: "제목" } } },
		};
		const added = upsertCollection(base, "notes", { label: "메모", body: false, fields: {} });
		const edited = upsertCollection(added, "notes", {
			label: "짧은 메모",
			description: "메모 모음",
			body: true,
			fields: {},
		});
		// ADM-SET-62.1
		expect([Object.keys(added), edited.notes?.label, edited.notes?.description, edited.notes?.body]).toEqual([
			["posts", "notes"],
			"짧은 메모",
			"메모 모음",
			true,
		]);
		// ADM-SET-62.2
		expect(Object.keys(base)).toEqual(["posts"]);
	});

	it("ADM-SET-83 컬렉션 삭제 함수가 원본 맵을 바꾸지 않고 해당 키만 제외한 새 맵을 돌려준다", () => {
		const base: Schema["collections"] = {
			posts: { label: "글", fields: {} },
			notes: { label: "메모", fields: {} },
		};
		const next = removeCollection(base, "notes");
		// ADM-SET-83.1
		expect(Object.keys(next)).toEqual(["posts"]);
		// ADM-SET-83.2
		expect(Object.keys(base)).toEqual(["posts", "notes"]);
	});

	it("ADM-SET-63 최상위 필드 추가·수정 함수가 원본을 바꾸지 않고 새 컬렉션 정의를 돌려준다", () => {
		const base: CollectionSchema = {
			label: "글",
			fields: { title: { type: "text", label: "제목" } },
		};
		const added = upsertField(base, "summary", { type: "text", label: "요약", max: 160 });
		const edited = upsertField(added, "summary", { type: "text", label: "짧은 요약", max: 200 });
		// ADM-SET-63.1
		expect([Object.keys(added.fields), edited.fields.summary]).toEqual([
			["title", "summary"],
			{ type: "text", label: "짧은 요약", max: 200 },
		]);
		// ADM-SET-63.2
		expect(Object.keys(base.fields)).toEqual(["title"]);
	});

	it("ADM-SET-84 최상위 필드 순서 이동과 삭제 함수가 원본을 바꾸지 않고 새 필드 맵을 돌려준다", () => {
		const base: CollectionSchema = {
			label: "글",
			fields: {
				title: { type: "text", label: "제목" },
				summary: { type: "text", label: "요약" },
			},
		};
		const moved = moveField(base, "summary", -1);
		const removed = removeField(moved, "title");
		// ADM-SET-84.1
		expect([Object.keys(moved.fields), Object.keys(removed.fields)]).toEqual([["summary", "title"], ["summary"]]);
		// ADM-SET-84.2
		expect(Object.keys(base.fields)).toEqual(["title", "summary"]);
	});

	it("ADM-SET-64 조건부 하위 필드 추가·수정 함수가 원본을 바꾸지 않고 새 컬렉션 정의를 돌려준다", () => {
		const base: CollectionSchema = {
			label: "글",
			fields: {
				hero: {
					type: "conditional",
					label: "히어로",
					options: { image: { fields: { cover: { type: "media", label: "이미지" } } } },
				},
			},
		};
		const added = upsertConditionalSubfield(base, "hero", "image", "caption", { type: "text", label: "설명" });
		const edited = upsertConditionalSubfield(added, "hero", "image", "caption", {
			type: "text",
			label: "이미지 설명",
			max: 80,
		});
		const editedHero = edited.fields.hero;
		const baseHero = base.fields.hero;
		// ADM-SET-64.1
		expect(editedHero?.type === "conditional" ? editedHero.options.image?.fields.caption : undefined).toEqual({
			type: "text",
			label: "이미지 설명",
			max: 80,
		});
		// ADM-SET-64.2
		expect(baseHero?.type === "conditional" ? Object.keys(baseHero.options.image?.fields ?? {}) : []).toEqual([
			"cover",
		]);
	});

	it("ADM-SET-85 조건부 하위 필드 순서 이동과 삭제 함수가 원본을 바꾸지 않고 새 분기 필드 맵을 돌려준다", () => {
		const base: CollectionSchema = {
			label: "글",
			fields: {
				hero: {
					type: "conditional",
					label: "히어로",
					options: {
						image: {
							fields: {
								cover: { type: "media", label: "이미지" },
								caption: { type: "text", label: "설명" },
							},
						},
					},
				},
			},
		};
		const moved = moveConditionalSubfield(base, "hero", "image", "caption", -1);
		const removed = removeConditionalSubfield(moved, "hero", "image", "cover");
		const movedHero = moved.fields.hero;
		const removedHero = removed.fields.hero;
		const baseHero = base.fields.hero;
		// ADM-SET-85.1
		expect([
			movedHero?.type === "conditional" ? Object.keys(movedHero.options.image?.fields ?? {}) : [],
			removedHero?.type === "conditional" ? Object.keys(removedHero.options.image?.fields ?? {}) : [],
		]).toEqual([["caption", "cover"], ["caption"]]);
		// ADM-SET-85.2
		expect(baseHero?.type === "conditional" ? Object.keys(baseHero.options.image?.fields ?? {}) : []).toEqual([
			"cover",
			"caption",
		]);
	});

	it("ADM-SET-65 컬렉션을 참조하는 다른 컬렉션 목록을 최상위 관계 필드와 조건부 하위 관계 필드 모두에서 찾고 자기 참조는 제외한다", () => {
		const collections: Schema["collections"] = {
			posts: {
				label: "글",
				fields: {
					title: { type: "text", label: "제목" },
					tags: { type: "relation", to: "tags", many: true },
				},
			},
			pages: {
				label: "페이지",
				fields: {
					hero: {
						type: "conditional",
						options: {
							plain: { fields: { note: { type: "text" }, other: { type: "relation", to: "posts" } } },
							featured: { fields: { caption: { type: "text" }, tag: { type: "relation", to: "tags" } } },
						},
					},
				},
			},
			notes: { label: "메모", fields: { post: { type: "relation", to: "posts" } } },
			drafts: {
				label: "초안",
				fields: {
					title: { type: "text" },
					hero: {
						type: "conditional",
						options: {
							plain: { fields: { note: { type: "text" }, other: { type: "relation", to: "posts" } } },
						},
					},
				},
			},
			tags: { label: "태그", fields: { parent: { type: "relation", to: "tags" } } },
		};
		const refs = findCollectionReferences(collections, "tags");
		// ADM-SET-65.1
		expect(refs).toEqual(["posts", "pages"]);
		// ADM-SET-65.2
		expect(refs.includes("tags")).toBe(false);
	});
});

describe("설정 컬렉션·필드 입력 검증과 경계 방어", () => {
	it("ADM-SET-66 컬렉션 키 검사가 빈 값·금지 기호·코어 예약어·접미사·중복·63바이트 초과를 거절한다", () => {
		const existing = ["posts"];
		const bad = ["", "a.b", "a__b", 'a"b', "admin", "post_data", "post_rels", "posts", "a".repeat(59)].map((key) =>
			validateCollectionKey(key, existing),
		);
		// ADM-SET-66.1
		expect(bad).toEqual([
			{ ok: false, reason: "empty" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "reserved" },
			{ ok: false, reason: "reserved" },
			{ ok: false, reason: "reserved" },
			{ ok: false, reason: "duplicate" },
			{ ok: false, reason: "tooLong" },
		]);
		// ADM-SET-66.2
		expect(validateCollectionKey("  notes  ", existing)).toEqual({ ok: true, key: "notes" });
	});

	it("ADM-SET-67 필드 키 검사가 빈 값·금지 기호·고정 열 예약어·정수 인덱스·중복·63바이트 초과를 거절한다", () => {
		const existing = ["title"];
		const bad = [
			validateFieldKey("", existing),
			validateFieldKey("a.b", existing),
			validateFieldKey("a__b", existing),
			validateFieldKey('a"b', existing),
			validateFieldKey("slug", existing),
			validateFieldKey("body", existing),
			validateFieldKey("0", existing),
			validateFieldKey("title", existing),
			validateFieldKey("a".repeat(64), existing),
			validateFieldKey("a".repeat(51), [], "hero__image__"),
		];
		// ADM-SET-67.1
		expect(bad).toEqual([
			{ ok: false, reason: "empty" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "reserved" },
			{ ok: false, reason: "reserved" },
			{ ok: false, reason: "integer" },
			{ ok: false, reason: "duplicate" },
			{ ok: false, reason: "tooLong" },
			{ ok: false, reason: "tooLong" },
		]);
		// ADM-SET-67.2
		expect(validateFieldKey("  subtitle  ", existing)).toEqual({ ok: true, key: "subtitle" });
	});

	it("ADM-SET-68 조건부 분기 이름 검사가 빈 값·금지 기호·중복·63바이트 초과를 거절한다", () => {
		const existing = ["image"];
		const bad = ["", "a.b", "a__b", 'a"b', "image", "a".repeat(64)].map((name) =>
			validateBranchName(name, existing, "hero"),
		);
		// ADM-SET-68.1
		expect(bad).toEqual([
			{ ok: false, reason: "empty" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "forbidden" },
			{ ok: false, reason: "duplicate" },
			{ ok: false, reason: "tooLong" },
		]);
		// ADM-SET-68.2
		expect(validateBranchName("  quote  ", existing, "hero")).toEqual({ ok: true, name: "quote" });
	});

	it("ADM-SET-78 필드 세부 옵션 검사가 잘못된 최대 글자 수·빈 또는 공백·중복 선택지·없는 관계 대상·빈 분기 목록을 거절한다", () => {
		const collections = ["posts", "tags"];
		const bad = [
			validateFieldOptions({ type: "text", max: 0 }, collections),
			validateFieldOptions({ type: "text", max: 1.5 }, collections),
			validateFieldOptions({ type: "select", options: [] }, collections),
			validateFieldOptions({ type: "select", options: ["a", "   "] }, collections),
			validateFieldOptions({ type: "select", options: ["a", " a "] }, collections),
			validateFieldOptions({ type: "relation", to: "missing" }, collections),
			validateFieldOptions({ type: "conditional", branches: [] }, collections),
		];
		// ADM-SET-78.1
		expect(bad).toEqual([
			{ ok: false, reason: "invalidMax" },
			{ ok: false, reason: "invalidMax" },
			{ ok: false, reason: "emptyOptions" },
			{ ok: false, reason: "blankOption" },
			{ ok: false, reason: "duplicateOption" },
			{ ok: false, reason: "missingRelation" },
			{ ok: false, reason: "emptyBranches" },
		]);
		// ADM-SET-78.2
		expect([
			validateFieldOptions({ type: "text" }, collections),
			validateFieldOptions({ type: "text", max: 80 }, collections),
			validateFieldOptions({ type: "select", options: ["a", "b"] }, collections),
			validateFieldOptions({ type: "relation", to: "tags" }, collections),
			validateFieldOptions({ type: "conditional", branches: ["image"] }, collections),
		]).toEqual([{ ok: true }, { ok: true }, { ok: true }, { ok: true }, { ok: true }]);
	});

	it("ADM-SET-69 범위 밖 필드 이동과 정수 인덱스 키 이동은 예외 없이 기존 사본을 돌려준다", () => {
		const base: CollectionSchema = {
			label: "글",
			fields: {
				"0": { type: "text", label: "숫자키" },
				title: { type: "text", label: "제목" },
			},
		};
		// ADM-SET-69.1
		expect([
			moveField(base, "0", 1),
			moveField(base, "title", -1),
			moveField(base, "title", 1),
			moveField(base, "missing", 1),
		]).toEqual([base, base, base, base]);
	});

	it("ADM-SET-86 존재하지 않는 컬렉션·필드·하위 필드 삭제는 예외 없이 기존 사본을 돌려준다", () => {
		const baseCollection: CollectionSchema = {
			label: "글",
			fields: {
				title: { type: "text", label: "제목" },
				hero: {
					type: "conditional",
					options: { image: { fields: { cover: { type: "media" } } } },
				},
			},
		};
		const baseCollections: Schema["collections"] = { posts: baseCollection };
		// ADM-SET-86.1
		expect([
			removeCollection(baseCollections, "missing"),
			removeField(baseCollection, "missing"),
			removeConditionalSubfield(baseCollection, "missing", "image", "cover"),
			removeConditionalSubfield(baseCollection, "hero", "missing", "cover"),
			removeConditionalSubfield(baseCollection, "hero", "image", "missing"),
		]).toEqual([baseCollections, baseCollection, baseCollection, baseCollection, baseCollection]);
	});

	it("회귀: 분기 동기화·정수 인덱스 경계·코어 예약어·존재하지 않는 분기 하위 작업의 안전성을 검증한다", () => {
		const synced = syncConditionalBranches(
			{
				image: { fields: { cover: { type: "media" } } },
				quote: { fields: { text: { type: "text" } } },
			},
			["image", "video"],
		);
		expect(synced).toEqual({
			image: { fields: { cover: { type: "media" } } },
			video: { fields: {} },
		});
		expect(validateCollectionKey("a".repeat(58), []).ok).toBe(true);
		expect(validateFieldKey("a".repeat(63), []).ok).toBe(true);
		expect(validateFieldKey("a".repeat(50), [], "hero__image__").ok).toBe(true);
		expect(validateBranchName("a".repeat(63), [], "hero").ok).toBe(true);
		expect(validateBranchName("a".repeat(55), [], "hero", ["cover"])).toEqual({ ok: false, reason: "tooLong" });
		expect(validateBranchName("a".repeat(50), [], "hero", ["cover"]).ok).toBe(true);
		expect(validateFieldKey("1", [])).toEqual({ ok: false, reason: "integer" });
		expect(validateFieldKey("4294967294", [])).toEqual({ ok: false, reason: "integer" });
		expect(validateFieldKey("4294967295", []).ok).toBe(true);
		expect(validateFieldKey("01", []).ok).toBe(true);
		expect(validateFieldKey("1a", []).ok).toBe(true);
		expect(validateFieldKey("a1", []).ok).toBe(true);
		const col: CollectionSchema = { label: "글", fields: { title: { type: "text" } } };
		expect(upsertConditionalSubfield(col, "title", "image", "cover", { type: "text" })).toEqual(col);
		expect(moveConditionalSubfield(col, "title", "image", "cover", -1)).toEqual(col);
		const reservedCols = [
			"templates",
			"folders",
			"media",
			"media_uses",
			"loose_files",
			"session",
			"api_keys",
			"migrations",
		];
		expect(reservedCols.every((k) => !validateCollectionKey(k, []).ok)).toBe(true);
		const reservedFields = [
			"entry_id",
			"locale",
			"status",
			"published_at",
			"created_at",
			"updated_at",
			"translation_seen",
		];
		expect(reservedFields.every((k) => !validateFieldKey(k, []).ok)).toBe(true);
	});
});
