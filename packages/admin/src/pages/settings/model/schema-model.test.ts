import { describe, expect, it } from "vitest";
import type { Field } from "../../../data/types.ts";
import { fieldDraftOf, fieldFromDraft, validateFieldOptions } from "./schema-draft.ts";
import {
	type Collections,
	moveBranch,
	moveField,
	moveSubfield,
	removeBranch,
	usesOfCollection,
} from "./schema-edit.ts";
import { validateBranchName, validateCollectionKey, validateFieldKey } from "./schema-keys.ts";
import { deletedBranches, isDeletionWidened, mergeFieldEdit } from "./schema-merge.ts";

const text = (label?: string): Field => ({ type: "text", ...(label && { label }) });

type Branches = Extract<Field, { type: "conditional" }>["options"];
const conditional = (options: Branches): Field => ({ type: "conditional", options });

/** 하위 필드가 없는 분기들. */
const emptyBranches = (...names: string[]): Branches => Object.fromEntries(names.map((name) => [name, { fields: {} }]));

const postsWith = (fields: Record<string, Field>): Collections => ({ posts: { label: "글", fields } });

/** 조건부 필드의 분기 순서와 분기마다의 하위 필드 순서. */
const branchesOf = (field: Field | undefined): [string, string[]][] =>
	field?.type === "conditional"
		? Object.entries(field.options).map(([name, branch]) => [name, Object.keys(branch.fields)])
		: [];

/** 이름만 고친 저장본. */
const renamed = (base: Field, label: string): Field => fieldFromDraft({ ...fieldDraftOf("kind", base), label }, base);

describe("스키마 키 검사", () => {
	it("ADM-SET-73 컬렉션 키와 필드 키와 분기 이름이 규칙을 어기면 거절하고 유효한 입력은 공백을 정리한다", () => {
		const collections = postsWith({
			title: text(),
			hero: conditional({ 영상: { fields: { url: { type: "text" } } } }),
		});
		const collectionKey = (raw: string) => validateCollectionKey(raw, collections);
		const fieldKey = (raw: string) => validateFieldKey(raw, collections, { collection: "posts" });
		const branchName = (raw: string) => validateBranchName(raw, { field: "hero", taken: ["영상"], subfields: ["url"] });
		// `hero__` 6바이트와 `__url` 5바이트를 더하면 64바이트다.
		const longBranch = "b".repeat(53);

		const rejected = [
			...["", "a.b", "a__b", "123", "admin", "posts_data", "posts", "c".repeat(59)].map(collectionKey),
			...["body", "entry_id", "title", "1"].map(fieldKey),
			...["", "a.b", "영상", longBranch].map(branchName),
		];
		// ADM-SET-73.1
		expect(rejected.map((result) => (result.ok ? "통과" : result.reason))).toEqual([
			"empty",
			"characters",
			"characters",
			"numeric",
			"reserved",
			"reserved",
			"duplicate",
			"tooLong",
			"reserved",
			"reserved",
			"duplicate",
			"numeric",
			"empty",
			"characters",
			"duplicate",
			"tooLong",
		]);
		// ADM-SET-73.2
		expect([collectionKey("  notices  "), fieldKey("  summary  "), branchName("  quote  ")]).toEqual([
			{ ok: true, key: "notices" },
			{ ok: true, key: "summary" },
			{ ok: true, key: "quote" },
		]);
	});

	it("ADM-SET-93 충돌 뒤 컬렉션 생성 키 재검증은 최신 스키마에 이미 선점된 컬렉션 키를 거절한다", () => {
		const latest: Collections = { ...postsWith({}), notices: { fields: {} } };
		// ADM-SET-93.1
		expect(validateCollectionKey("notices", latest)).toEqual({ ok: false, reason: "duplicate" });
	});

	it("ADM-SET-104 충돌 뒤 필드 생성 키 재검증은 최신 스키마에 이미 선점된 필드 키를 거절한다", () => {
		const latest = postsWith({ summary: text() });
		// ADM-SET-104.1
		expect(validateFieldKey("summary", latest, { collection: "posts" })).toEqual({ ok: false, reason: "duplicate" });
	});
});

describe("필드 옵션 검사", () => {
	const keys = ["posts", "authors"];

	it("ADM-SET-87 텍스트 필드의 최대 글자가 1 이상의 정수가 아니면 거절한다", () => {
		const results = ["0", "-5", "1.5", "abc"].map((max) => validateFieldOptions({ type: "text", max }, keys));
		// ADM-SET-87.1
		expect(results).toEqual(Array.from({ length: 4 }, () => ({ ok: false, reason: "max" })));
	});

	it("ADM-SET-98 선택 필드의 선택지 목록이 비어 있으면 거절한다", () => {
		// ADM-SET-98.1
		expect(validateFieldOptions({ type: "select", options: [] }, keys)).toEqual({ ok: false, reason: "noOptions" });
	});

	it("ADM-SET-99 조건부 필드의 분기 객체가 비어 있으면 거절한다", () => {
		// ADM-SET-99.1
		expect(validateFieldOptions({ type: "conditional", options: {} }, keys)).toEqual({
			ok: false,
			reason: "noBranches",
		});
	});

	it("ADM-SET-100 관계 필드가 존재하지 않는 컬렉션을 가리키면 거절한다", () => {
		// ADM-SET-100.1
		expect(validateFieldOptions({ type: "relation", to: "missing" }, keys)).toEqual({ ok: false, reason: "target" });
	});

	it("ADM-SET-92 기존 선택 필드에 선택지가 비어 있으면 이름만 고쳐 저장하려 해도 거절한다", () => {
		const draft = { ...fieldDraftOf("kind", { type: "select", options: [] }), label: "분류" };
		// ADM-SET-92.1
		expect(validateFieldOptions(draft, keys)).toEqual({ ok: false, reason: "noOptions" });
	});

	it("ADM-SET-101 기존 조건부 필드에 분기가 비어 있으면 이름만 고쳐 저장하려 해도 거절한다", () => {
		const draft = { ...fieldDraftOf("hero", conditional({})), label: "대표 매체" };
		// ADM-SET-101.1
		expect(validateFieldOptions(draft, keys)).toEqual({ ok: false, reason: "noBranches" });
	});
});

describe("컬렉션 맵 편집", () => {
	it("ADM-SET-74 최상위 필드 순서 이동 계산은 원본 스키마를 바꾸지 않고 새 순서의 컬렉션 맵을 돌려준다", () => {
		const collections = postsWith({ title: text(), kind: text(), hero: conditional(emptyBranches("영상")) });
		const next = moveField(collections, { collection: "posts", field: "kind" }, -1);
		// ADM-SET-74.1
		expect(Object.keys(next.posts?.fields ?? {})).toEqual(["kind", "title", "hero"]);
		// ADM-SET-74.2
		expect(Object.keys(collections.posts?.fields ?? {})).toEqual(["title", "kind", "hero"]);
	});

	const withHero = () =>
		postsWith({
			hero: conditional({
				영상: { fields: { url: { type: "text" }, source: { type: "text" } } },
				그림: { fields: { file: { type: "media" } } },
			}),
		});

	it("ADM-SET-94 조건부 분기 순서 이동 계산은 원본 스키마를 바꾸지 않고 기존 하위 필드를 보존한다", () => {
		const collections = withHero();
		const next = moveBranch(collections, { collection: "posts", field: "hero", branch: "그림" }, -1);
		// ADM-SET-94.1
		expect(branchesOf(next.posts?.fields.hero)).toEqual([
			["그림", ["file"]],
			["영상", ["url", "source"]],
		]);
		// ADM-SET-94.2
		expect(branchesOf(collections.posts?.fields.hero)).toEqual([
			["영상", ["url", "source"]],
			["그림", ["file"]],
		]);
	});

	it("ADM-SET-95 조건부 하위 필드 순서 이동 계산은 원본 스키마를 바꾸지 않고 새 순서를 돌려준다", () => {
		const collections = withHero();
		const next = moveSubfield(
			collections,
			{ collection: "posts", field: "hero", branch: "영상", subfield: "source" },
			-1,
		);
		// ADM-SET-95.1
		expect(branchesOf(next.posts?.fields.hero)[0]).toEqual(["영상", ["source", "url"]]);
		// ADM-SET-95.2
		expect(branchesOf(collections.posts?.fields.hero)[0]).toEqual(["영상", ["url", "source"]]);
	});

	it("ADM-SET-91 조건부 분기가 하나뿐이면 분기 삭제 계산이 기존 분기를 유지한다", () => {
		const collections = postsWith({ hero: conditional(emptyBranches("영상")) });
		const next = removeBranch(collections, { collection: "posts", field: "hero", branch: "영상" });
		// ADM-SET-91.1
		expect(branchesOf(next.posts?.fields.hero)).toEqual([["영상", []]]);
	});

	it("ADM-SET-75 컬렉션 역참조 계산은 최상위 관계 필드와 조건부 하위 관계 필드를 모두 찾아 돌려준다", () => {
		const collections: Collections = {
			...postsWith({ title: text(), author: { type: "relation", to: "authors" } }),
			pages: {
				fields: { blocks: conditional({ card: { fields: { writer: { type: "relation", to: "authors" } } } }) },
			},
			authors: { fields: { friend: { type: "relation", to: "posts" } } },
		};
		// ADM-SET-75.1
		expect(usesOfCollection(collections, "authors").map((use) => `${use.collection}.${use.path}`)).toEqual([
			"posts.author",
			"pages.blocks.card.writer",
		]);
	});
});

describe("충돌 뒤 병합", () => {
	const hero = { collection: "posts", path: "hero" };

	it("ADM-SET-76 충돌 뒤 텍스트 필드 수정 병합은 바꾼 이름만 적용하고 서버의 최대 글자 변경을 보존한다", () => {
		const base: Field = { type: "text", label: "제목", max: 80 };
		const latest = postsWith({ title: { ...base, max: 200 } });
		const merged = mergeFieldEdit(
			latest,
			{ collection: "posts", path: "title" },
			{ base, mine: renamed(base, "글 제목") },
		);
		// ADM-SET-76.1
		expect(merged).toMatchObject({ ok: true, field: { type: "text", label: "글 제목", max: 200 } });
	});

	it("ADM-SET-96 충돌 뒤 조건부 분기 병합은 분기 증감과 상대 순서를 반영하고 서버의 삭제·선추가 분기와 하위 필드를 보존한다", () => {
		const base = conditional(emptyBranches("image", "banner", "video"));
		const mine = conditional(emptyBranches("banner", "image", "video", "quote"));
		const latest = postsWith({
			hero: conditional({
				...emptyBranches("image", "banner", "embed"),
				quote: { fields: { text: { type: "text" } } },
			}),
		});
		const merged = mergeFieldEdit(latest, hero, { base, mine });
		const branches = merged.ok ? branchesOf(merged.field) : [];
		// ADM-SET-96.1
		expect(branches.map(([name]) => name)).toEqual(["banner", "image", "embed", "quote"]);
		// ADM-SET-96.2
		expect(branches.at(-1)).toEqual(["quote", ["text"]]);
	});

	it("ADM-SET-88 충돌 뒤 수정 병합은 고정 구조의 여러 개 속성이 바뀐 필드를 거절한다", () => {
		const base: Field = { type: "select", options: ["공지"] };
		const latest = postsWith({ kind: { ...base, many: true } });
		const merged = mergeFieldEdit(latest, { collection: "posts", path: "kind" }, { base, mine: renamed(base, "구분") });
		// ADM-SET-88.1
		expect(merged).toEqual({ ok: false, reason: "structure" });
	});

	it("ADM-SET-102 충돌 뒤 수정 병합은 최신 스키마에서 이미 삭제된 최상위 필드를 거절한다", () => {
		const base = text("제목");
		const merged = mergeFieldEdit(
			postsWith({ kind: text() }),
			{ collection: "posts", path: "title" },
			{ base, mine: renamed(base, "글 제목") },
		);
		// ADM-SET-102.1
		expect(merged).toEqual({ ok: false, reason: "missing" });
	});

	it("ADM-SET-103 충돌 뒤 수정 병합은 상위 조건부 분기가 이미 삭제된 하위 필드를 거절한다", () => {
		const base = text("주소");
		const latest = postsWith({ hero: conditional(emptyBranches("image")) });
		const place = { collection: "posts", path: "hero.video.url" };
		// ADM-SET-103.1
		expect(mergeFieldEdit(latest, place, { base, mine: renamed(base, "영상 주소") })).toEqual({
			ok: false,
			reason: "missing",
		});
	});

	it("ADM-SET-97 충돌 뒤 삭제 분기 범위 검증은 그 사이 하위 필드가 추가된 분기의 삭제 범위 확대를 감지한다", () => {
		const confirmed = deletedBranches(conditional(emptyBranches("empty", "image")), ["empty"]);
		const latest = conditional({ ...emptyBranches("image"), empty: { fields: { note: { type: "text" } } } });
		// ADM-SET-97.1
		expect(isDeletionWidened(confirmed, deletedBranches(latest, ["empty"]))).toBe(true);
	});
});
