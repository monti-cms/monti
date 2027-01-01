import { describe, expect, it } from "vitest";
import type { Collection, Field } from "../../../data/types.ts";
import { type Collections, moveBranch, moveField, moveSubfield, withField } from "./schema-edit.ts";
import { dirtyTabsOf, settingsChangesOf } from "./settings-changes.ts";
import {
	type CollectionsEdit,
	collectionsEditOf,
	collectionWrittenAt,
	dropCollection,
	dropField,
	editLocales,
	editSiteName,
	fieldWrittenAt,
	isDraftDirty,
	type SettingsDraft,
	withCollectionsEdit,
	writeCollection,
	writeField,
} from "./settings-draft.ts";

// 통합 초안을 헤더의 `변경 N건` 목록과 탭의 변경 점으로 요약하는 계산.

type Change = (edit: CollectionsEdit) => CollectionsEdit;

const TEXT: Field = { type: "text", label: "새것" };
const HERO: Field = {
	type: "conditional",
	label: "머리",
	options: {
		영상: { fields: { url: { type: "text", label: "주소" }, note: { type: "text" } } },
		그림: { fields: { file: { type: "media", label: "파일" } } },
	},
};
const POSTS: Collection = {
	label: "글",
	body: true,
	fields: {
		title: { type: "text", label: "제목" },
		kind: { type: "select", label: "갈래", options: ["공지"] },
		hero: HERO,
	},
};
const SAVED: Collections = { posts: POSTS, tags: { fields: {} } };
const at = (path: string) => ({ collection: "posts", path });

/** 저장된 스키마에서 시작한 편집에 `changes`를 차례로 적용한 초안. */
const editedFrom = (saved: Collections, ...changes: Change[]): SettingsDraft =>
	changes.reduce<SettingsDraft>(
		(draft, change) => withCollectionsEdit(draft, change(collectionsEditOf(draft, saved))),
		{},
	);
const edited = (...changes: Change[]) => editedFrom(SAVED, ...changes);
const mapped =
	(change: (mine: Collections) => Collections): Change =>
	(edit) => ({ ...edit, mine: change(edit.mine) });
/** 필드 패널에서 칸 몇 개를 고친다. */
const typed =
	(path: string, patch: object): Change =>
	(edit) => {
		const written = fieldWrittenAt(edit, at(path));
		return written ? writeField(edit, at(path), { ...written, ...patch }) : edit;
	};
/** `기본` 보기에서 칸 몇 개를 고친다. */
const typedInfo =
	(patch: object, key = "posts"): Change =>
	(edit) => {
		const written = collectionWrittenAt(edit, key);
		return written ? writeCollection(edit, key, { ...written, ...patch }) : edit;
	};
const added = (path: string) => mapped((mine) => withField(mine, at(path), TEXT));
const removed =
	(path: string): Change =>
	(edit) =>
		dropField(edit, at(path));
const locales = (...mine: string[]) => editLocales({}, ["ko", "en", "ja"], mine);

const summary = (draft: SettingsDraft) =>
	settingsChangesOf(draft).map(({ kind, path }) => [kind, ...path] as readonly string[]);
const targets = (draft: SettingsDraft) => settingsChangesOf(draft).map(({ target }) => target);

const CASES: [SettingsDraft, (readonly string[])[]][] = [
	[{}, []],
	[editSiteName({}, "블로그", "저널"), [["siteName"]]],
	[locales("en", "ko", "ja"), [["localeSource", "en"]]],
	[locales("ko", "en", "ja", "fr"), [["localeAdded", "fr"]]],
	[locales("ko", "fr", "en", "ja"), [["localeAdded", "fr"]]],
	[locales("ko", "ja"), [["localeRemoved", "en"]]],
	[locales("ko", "ja", "en"), [["localeReordered"]]],
	[locales("en", "ja", "ko"), [["localeSource", "en"], ["localeReordered"]]],
	[
		locales("fr", "ja", "en"),
		[["localeSource", "fr"], ["localeAdded", "fr"], ["localeRemoved", "ko"], ["localeReordered"]],
	],
	[
		edited(mapped((mine) => ({ ...mine, memo: { label: "메모", fields: { a: TEXT } } }))),
		[["collectionAdded", "메모"]],
	],
	[edited((edit) => dropCollection(edit, "tags")), [["collectionRemoved", "tags"]]],
	[
		edited(mapped((mine) => ({ tags: mine.tags as Collection, posts: mine.posts as Collection }))),
		[["collectionsReordered"]],
	],
	[edited(typedInfo({ label: "아티클" })), [["collectionEdited", "아티클"]]],
	[edited(typedInfo({ icon: "rocket" })), [["collectionEdited", "글"]]],
	[edited(typedInfo({ body: true }, "tags")), [["collectionEdited", "tags"]]],
	[edited(typedInfo({ label: "아티클", body: false })), [["collectionBodyOff", "아티클"]]],
	[edited(added("lead")), [["fieldAdded", "글", "새것"]]],
	[edited(added("hero.영상.lead")), [["fieldAdded", "글", "머리", "영상", "새것"]]],
	[edited(typed("title", { label: "글 제목" })), [["fieldEdited", "글", "글 제목"]]],
	[edited(typed("hero.영상.url", { label: "링크" })), [["fieldEdited", "글", "머리", "영상", "링크"]]],
	[edited(removed("title")), [["fieldRemoved", "글", "제목"]]],
	[edited(removed("hero")), [["fieldRemoved", "글", "머리"]]],
	[edited(removed("hero.영상.note")), [["fieldRemoved", "글", "머리", "영상", "note"]]],
	[edited(mapped((mine) => moveField(mine, { collection: "posts", field: "title" }, 1))), [["fieldsReordered", "글"]]],
	[
		edited(
			mapped((mine) => moveField(mine, { collection: "posts", field: "title" }, 1)),
			mapped((mine) => moveSubfield(mine, { collection: "posts", field: "hero", branch: "영상", subfield: "url" }, 1)),
		),
		[["fieldsReordered", "글"]],
	],
	[
		edited(
			mapped((mine) => moveSubfield(mine, { collection: "posts", field: "hero", branch: "영상", subfield: "url" }, 1)),
		),
		[["fieldsReordered", "글"]],
	],
	[edited(typed("hero", { options: ["그림"] })), [["branchRemoved", "글", "머리", "영상"]]],
	[
		edited(typed("hero", { options: ["그림"], label: "대표" })),
		[
			["fieldEdited", "글", "대표"],
			["branchRemoved", "글", "대표", "영상"],
		],
	],
	[
		edited(typed("hero", { options: ["영상", "그림", "인용"] }), added("hero.인용.lead")),
		[["fieldEdited", "글", "머리"]],
	],
	[
		edited(mapped((mine) => moveBranch(mine, { collection: "posts", field: "hero", branch: "영상" }, 1))),
		[["fieldEdited", "글", "머리"]],
	],
	// 스키마 값은 그대로이고 적다 만 글자(`written`)만 있다. 빈칸만 적은 것은 세지 않는다.
	[edited(typed("title", { max: "0" })), [["fieldEdited", "글", "제목"]]],
	[edited(typed("hero.영상.url", { max: "0" })), [["fieldEdited", "글", "머리", "영상", "주소"]]],
	[edited(typedInfo({ label: "글 " })), [["collectionEdited", "글"]]],
	[edited(typed("kind", { pending: " " }), typed("title", { max: "0" })), [["fieldEdited", "글", "제목"]]],
	[edited(added("lead"), typed("lead", { max: "0" })), [["fieldAdded", "글", "새것"]]],
	// 충돌 뒤에는 기준의 종류가 내 것과 다를 수 있다.
	[edited(mapped((mine) => withField(mine, at("hero"), TEXT))), [["fieldEdited", "글", "새것"]]],
	[edited(mapped((mine) => withField(mine, at("title"), HERO))), [["fieldEdited", "글", "머리"]]],
];

const INHERITED = ["constructor", "toString", "__proto__"];
const inherited = (label: string): Collections =>
	Object.fromEntries(INHERITED.map((key) => [key, { label, fields: {} }]));

describe("통합 초안 요약", () => {
	it("ADM-SET-135 통합 초안 변경 요약과 탭 표시 계산은 사이트·언어·컬렉션·필드·분기·미확정 입력의 모든 변경을 중복 없이 집계하고 정확한 이동 대상을 돌려준다", () => {
		const none = { site: false, languages: false, collections: false, admin: false };
		const all = { ...locales("ko"), ...editSiteName({}, "블로그", "저널"), ...edited(removed("title")) };
		// ADM-SET-135.1
		expect(
			[{}, locales("ko"), editSiteName({}, "블로그", "저널"), edited(removed("title")), all].map(dirtyTabsOf),
		).toEqual([
			none,
			{ ...none, languages: true },
			{ ...none, site: true },
			{ ...none, collections: true },
			{ site: true, languages: true, collections: true, admin: false },
		]);
		// ADM-SET-135.1
		expect(CASES.map(([draft]) => summary(draft))).toEqual(CASES.map(([, changes]) => changes));
		// ADM-SET-135.1
		expect(CASES.map(([draft]) => isDraftDirty(draft))).toEqual(CASES.map(([, changes]) => changes.length > 0));
		// ADM-SET-135.1
		expect(
			[all, edited(removed("title"), removed("kind"), typed("hero", { options: ["인용"] }))].map(
				(draft) => new Set(settingsChangesOf(draft).map(({ id }) => id)).size,
			),
		).toEqual([4, 5]);

		const place = (location: object) => ({ tab: "collections", location });
		// ADM-SET-135.2
		expect(
			[
				editSiteName({}, "블로그", "저널"),
				locales("en", "ja", "fr"),
				edited((edit) => dropCollection(edit, "tags")),
				edited(mapped((mine) => ({ tags: mine.tags as Collection, posts: mine.posts as Collection }))),
				edited(mapped((mine) => ({ ...mine, memo: { fields: {} } }))),
				edited(typedInfo({ body: false })),
				edited(removed("hero.영상.note")),
				edited(typed("hero", { options: ["그림"] })),
				edited(typed("hero.영상.url", { label: "링크" })),
				edited(added("hero.영상.lead")),
				edited(mapped((mine) => moveField(mine, { collection: "posts", field: "title" }, 1))),
			].map(targets),
		).toEqual([
			[{ tab: "site" }],
			Array.from({ length: 3 }, () => ({ tab: "languages" })),
			[place({})],
			[place({})],
			[place({ collection: "memo" })],
			[place({ collection: "posts" })],
			[place({ collection: "posts", view: "fields" })],
			[place({ collection: "posts", field: "hero" })],
			[place({ collection: "posts", field: "hero.영상.url" })],
			[place({ collection: "posts", field: "hero.영상.lead" })],
			[place({ collection: "posts", view: "fields" })],
		]);

		const renamed = editedFrom(inherited("옛것"), ...INHERITED.map((key) => typedInfo({ label: "새것" }, key)));
		const created = editedFrom(
			{},
			mapped(() => inherited("새것")),
		);
		const dropped = editedFrom(
			inherited("옛것"),
			mapped(() => ({})),
		);
		const fields = editedFrom(
			{ posts: { fields: {} } },
			mapped(() => ({ posts: { fields: Object.fromEntries(INHERITED.map((key) => [key, TEXT])) } })),
		);
		// ADM-SET-135.1
		expect([all, renamed, created, dropped, fields].map(isDraftDirty)).toEqual(Array.from({ length: 5 }, () => true));
		// ADM-SET-135.2
		expect([renamed, created, dropped, fields].map(summary)).toEqual([
			INHERITED.map(() => ["collectionEdited", "새것"]),
			INHERITED.map(() => ["collectionAdded", "새것"]),
			INHERITED.map(() => ["collectionRemoved", "옛것"]),
			INHERITED.map(() => ["fieldAdded", "posts", "새것"]),
		]);
	});
});
