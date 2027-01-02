import { COLLECTION_ICONS } from "@monti-cms/core/icons";
import { describe, expect, it } from "vitest";
import type { Field } from "../../../data/types.ts";
import { searchCollectionIcons } from "../../../entities/schema/model/icon-search.ts";
import {
	type CollectionsLocation,
	collectionsPath,
	leavesPlace,
	resolveCollectionsScreen,
} from "./collections-location.ts";
import { fieldDraftOf, fieldFromDraft, validateFieldOptions } from "./schema-draft.ts";
import {
	type Collections,
	moveBranch,
	moveField,
	moveSubfield,
	removeBranch,
	usesOfCollection,
} from "./schema-edit.ts";
import { suggestSchemaKey, validateBranchName, validateCollectionKey, validateFieldKey } from "./schema-keys.ts";
import { deletedBranches, isDeletionWidened, mergeCollections, mergeFieldEdit } from "./schema-merge.ts";
import { collectionsEditOf, fieldWrittenAt, rebaseDraft, withCollectionsEdit, writeField } from "./settings-draft.ts";
import { schemaUpdateOf, settleSettings } from "./settings-save.ts";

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

	it("회귀: core의 예약 컬렉션 키와 예약 필드 키를 모두 거절한다", () => {
		const reservedCollections = [
			...["entry", "templates", "folders", "media", "media_uses", "loose_files", "admin", "session", "api_keys"],
			...["migrations", "posts_data", "posts_rels", suggestSchemaKey("Entry")],
		];
		const reservedFields = [
			...["entry_id", "locale", "status", "slug", "published_at", "created_at", "updated_at"],
			...["translation_seen", "body"],
		];
		const accepted = [
			...reservedCollections.filter((key) => validateCollectionKey(key, {}).ok),
			...reservedFields.filter((key) => validateFieldKey(key, postsWith({}), { collection: "posts" }).ok),
		];
		expect(accepted).toEqual([]);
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

describe("컬렉션 화면 해석", () => {
	const collections = { posts: { label: "글", fields: { title: { type: "text", label: "제목" } as Field } } };
	const screenAt = (location: object) =>
		resolveCollectionsScreen(location as CollectionsLocation, { collections, dev: true, drafting: false });

	it("ADM-SET-108 컬렉션 화면 해석은 쿼리가 없으면 기본 보기를 열고 필드 관련 쿼리가 있으면 잘못된 view와 섞여도 필드 보기를 우선한다", () => {
		const collection = "posts";
		const opened = { kind: "fields", collection, preview: false, panel: { field: "title" } };
		const creating = {
			kind: "fields",
			collection,
			preview: false,
			panel: { createIn: { collection, branch: undefined } },
		};
		// ADM-SET-108.1
		expect(screenAt({ collection })).toEqual({ kind: "info", collection });
		// ADM-SET-108.2
		expect([
			screenAt({ collection, view: "fields" }),
			screenAt({ collection, field: "title" }),
			screenAt({ collection, new: "field" }),
			screenAt({ collection, view: "invalid", field: "title" }),
			screenAt({ collection, view: "invalid", new: "field" }),
			collectionsPath({ collection, view: "fields" }),
		]).toEqual([
			{ kind: "fields", collection, preview: false, panel: undefined },
			opened,
			creating,
			opened,
			creating,
			"/settings/collections/posts?view=fields",
		]);
	});

	it("ADM-SET-130 컬렉션 주소 해석은 preview=form을 필드 보기의 독립 미리보기 상태로 열고 필드·생성 패널과 공존시킨다", () => {
		const preview = { collection: "posts", preview: "form" } as const;
		const opened = { kind: "fields", collection: "posts", preview: true, panel: undefined };
		const onServer = (dev: boolean, location: CollectionsLocation = preview) =>
			resolveCollectionsScreen(location, { collections, dev, drafting: false });
		// ADM-SET-130.1
		expect([onServer(true), onServer(false), collectionsPath(preview)]).toEqual([
			opened,
			opened,
			"/settings/collections/posts?preview=form",
		]);
		const editing = { collection: "posts", field: "title", preview: "form" } as const;
		const creating = { collection: "posts", new: "field", preview: "form" } as const;
		// ADM-SET-130.2
		expect([onServer(true, editing), onServer(false, editing), onServer(true, creating)]).toEqual([
			{ ...opened, panel: { field: "title" } },
			{ ...opened, panel: { field: "title" } },
			{ ...opened, panel: { createIn: { collection: "posts", branch: undefined } } },
		]);
		// ADM-SET-130.2
		expect([editing, creating].map(collectionsPath)).toEqual([
			"/settings/collections/posts?field=title&preview=form",
			"/settings/collections/posts?new=field&preview=form",
		]);
	});

	it("회귀: 미리보기를 여닫는 이동은 자리를 떠나는 것으로 세지 않고, 보기나 패널을 바꾸면 센다", () => {
		const at = (rest: CollectionsLocation) => ({ collection: "posts", ...rest });
		const toggles: [CollectionsLocation, CollectionsLocation][] = [
			[at({ new: "field" }), at({ new: "field", preview: "form" })],
			[at({ view: "fields", new: "field" }), at({ new: "field", preview: "form" })],
			[at({ view: "fields" }), at({ preview: "form" })],
		];
		expect(toggles.map(([from, to]) => [leavesPlace(from, to), leavesPlace(to, from)])).toEqual(
			toggles.map(() => [false, false]),
		);
		const creating = at({ new: "field", preview: "form" });
		const moves = [
			at({}),
			at({ preview: "form" }),
			at({ field: "title", preview: "form" }),
			{ ...creating, in: "hero.영상" },
		];
		expect([...moves, { ...creating, collection: "tags" }].map((to) => leavesPlace(creating, to))).toEqual(
			Array(5).fill(true),
		);
		expect(leavesPlace(at({ preview: "form" }), at({}))).toBe(true);
	});
});

describe("스키마 키 제안", () => {
	it("ADM-SET-109 스키마 키 자동 제안은 영문과 숫자 이름에서 유효한 소문자 스네이크 키를 만들고 만들 수 없는 이름이면 빈 문자열을 돌려준다", () => {
		// ADM-SET-109.1
		expect(["Author Name", "Hero-Image 2"].map(suggestSchemaKey)).toEqual(["author_name", "hero_image_2"]);
		// ADM-SET-109.2
		expect(["작성자", "1234"].map(suggestSchemaKey)).toEqual(["", ""]);
	});
});

describe("필드 옵션 검사", () => {
	const keys = ["posts", "authors"];

	it("ADM-SET-87 텍스트 필드의 최대 글자가 1 이상의 정수가 아니면 거절한다", () => {
		const results = ["0", "-5", "1.5", "abc"].map((max) => validateFieldOptions({ type: "text", max }, keys));
		// ADM-SET-87.1
		expect(results).toEqual(Array.from({ length: 4 }, () => ({ ok: false, reason: "max" })));
	});

	it("회귀: 숫자로 바꾸면 값이 달라지는 큰 최대 글자는 거절하고 안전한 정수까지는 받는다", () => {
		const accepts = (max: string) => validateFieldOptions({ type: "text", max }, keys).ok;
		expect(["9".repeat(310), "9007199254740992", "9007199254740991", "1"].map(accepts)).toEqual([
			false,
			false,
			true,
			true,
		]);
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
				영상: { fields: { url: { type: "text", label: "주소", max: 200 }, source: { type: "text", label: "출처" } } },
				그림: { fields: { file: { type: "media", label: "파일", required: true } } },
			}),
		});

	it("ADM-SET-94 조건부 분기 순서 이동 계산은 원본 스키마를 바꾸지 않고 기존 하위 필드를 보존한다", () => {
		const collections = withHero();
		const next = moveBranch(collections, { collection: "posts", field: "hero", branch: "그림" }, -1);
		// ADM-SET-94.1
		expect([branchesOf(next.posts?.fields.hero), next]).toEqual([
			[
				["그림", ["file"]],
				["영상", ["url", "source"]],
			],
			withHero(),
		]);
		// ADM-SET-94.2
		expect([branchesOf(collections.posts?.fields.hero), collections]).toEqual([
			[
				["영상", ["url", "source"]],
				["그림", ["file"]],
			],
			withHero(),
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
	const title = { collection: "posts", path: "title" };

	it("ADM-SET-76 충돌 뒤 텍스트 필드 수정 병합은 바꾼 속성만 적용하고 서버의 다른 속성 변경을 보존한다", () => {
		const base: Field = { type: "text", label: "제목", max: 80 };
		const latest = postsWith({ title: { ...base, max: 200 } });
		const merged = mergeFieldEdit(latest, title, { base, mine: renamed(base, "글 제목") });
		// ADM-SET-76.1
		expect(merged).toMatchObject({ ok: true, field: { type: "text", label: "글 제목", max: 200 } });

		const saved = postsWith({ title: { ...base, max: 0 } });
		const start = collectionsEditOf({}, saved);
		const written = fieldWrittenAt(start, title);
		if (!written) throw new Error("제목 필드가 없다");
		const draft = withCollectionsEdit({}, writeField(start, title, { ...written, label: "글 제목", max: "" }));
		const latestWithDescription: Collections = { posts: { ...saved.posts, description: "동료 설명" } };
		const settled = settleSettings(rebaseDraft(draft, { locales: ["ko"], collections: latestWithDescription }).draft);
		// ADM-SET-76.2
		expect([settled.errors, schemaUpdateOf(settled.draft)]).toEqual([
			{},
			{
				collections: {
					posts: { ...saved.posts, fields: { title: { type: "text", label: "글 제목" } }, description: "동료 설명" },
				},
				expected: { collections: latestWithDescription },
			},
		]);
	});

	it("ADM-SET-96 충돌 뒤 조건부 분기 병합은 분기 증감과 상대 순서를 반영하고 서버의 삭제·선추가 분기와 하위 필드를 보존한다", () => {
		const base = conditional(emptyBranches("image", "banner", "video"));
		const mine = conditional(emptyBranches("banner", "image", "video", "quote"));
		const quote: Branches[string] = { fields: { text: { type: "text", label: "인용문", max: 200 } } };
		const latest = postsWith({
			hero: conditional({
				...emptyBranches("image", "banner", "embed"),
				quote,
			}),
		});
		const merged = mergeFieldEdit(latest, hero, { base, mine });
		const branches = merged.ok ? branchesOf(merged.field) : [];
		// ADM-SET-96.1
		expect(branches.map(([name]) => name)).toEqual(["banner", "image", "embed", "quote"]);
		// ADM-SET-96.2
		expect(merged.ok && merged.field.type === "conditional" && merged.field.options.quote).toEqual(quote);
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

	it("ADM-SET-124 컬렉션 충돌 3-way 병합은 서버의 이름 변경과 내 아이콘 변경을 함께 보존한다", () => {
		const base: Collections = { posts: { label: "글", fields: {} } };
		const latest: Collections = { posts: { label: "게시글", fields: {} } };
		const mine: Collections = { posts: { label: "글", icon: "book-open", fields: {} } };
		// ADM-SET-124.1
		expect(mergeCollections(latest, { base, mine }).collections.posts).toEqual({
			label: "게시글",
			icon: "book-open",
			fields: {},
		});
	});

	it("ADM-SET-97 충돌 뒤 삭제 분기 범위 검증은 그 사이 하위 필드가 추가된 분기의 삭제 범위 확대를 감지한다", () => {
		const confirmed = deletedBranches(conditional(emptyBranches("empty", "image")), ["empty"]);
		const latest = conditional({ ...emptyBranches("image"), empty: { fields: { note: { type: "text" } } } });
		// ADM-SET-97.1
		expect(isDeletionWidened(confirmed, deletedBranches(latest, ["empty"]))).toBe(true);
	});
});

describe("컬렉션 아이콘 검색", () => {
	it("ADM-SET-123 컬렉션 아이콘 검색 필터는 96종을 한글·초성·영문 키워드로 걸러내고 일치하는 항목이 없으면 빈 목록을 돌려준다", () => {
		// ADM-SET-123.1
		expect(searchCollectionIcons("")).toEqual(COLLECTION_ICONS);
		// ADM-SET-123.2
		for (const query of ["책", "독서", "ㅊ", "ㅍㅊㅊ"]) expect(searchCollectionIcons(query)).toContain("book-open");
		// ADM-SET-123.2
		expect(searchCollectionIcons("rocket")).toEqual(["rocket"]);
		// ADM-SET-123.3
		expect(searchCollectionIcons("zzzzzz")).toEqual([]);
	});

	it("회귀: 다음 글자의 첫 자음까지 친 조합 중인 검색어로도 찾는다", () => {
		expect(searchCollectionIcons("책ㄱ")).toContain("bookmark");
	});
});
