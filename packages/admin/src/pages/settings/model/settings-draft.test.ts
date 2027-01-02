import { describe, expect, it } from "vitest";
import type { Collection, Field } from "../../../data/types.ts";
import type { Collections } from "./schema-edit.ts";
import { impactsOf } from "./settings-changes.ts";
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
	rebaseDraft,
	type SettingsDraft,
	withCollectionsEdit,
	writeCollection,
	writeField,
} from "./settings-draft.ts";
import { schemaUpdateOf, settleSettings } from "./settings-save.ts";

// 통합 초안의 편집 · 저장 준비 · 충돌 뒤 다시 얹기. 화면에서 보는 조건은 스토리(`ADM-SET-65`~`116`)가 확인한다.

const TITLE: Field = { type: "text", label: "제목", max: 80 };
const KIND: Field = { type: "select", label: "갈래", options: ["공지", "소식"] };
const URL_FIELD = { type: "text", label: "주소" } as const;
const HERO: Field = {
	type: "conditional",
	label: "머리",
	options: { 영상: { fields: { url: URL_FIELD } }, 그림: { fields: {} } },
};
const TAGS: Collection = { label: "태그", fields: {} };
const posts = (fields: Record<string, Field>, rest: Partial<Collection> = {}): Collections => ({
	posts: { label: "글", body: true, fields, ...rest },
});
const SAVED: Collections = { ...posts({ title: TITLE, kind: KIND, hero: HERO }), tags: TAGS };
const at = (path: string) => ({ collection: "posts", path });

/** 저장된 스키마에서 시작한 편집에 `change`를 차례로 적용한 초안. */
function edited(...changes: ((edit: CollectionsEdit) => CollectionsEdit)[]): SettingsDraft {
	return changes.reduce<SettingsDraft>(
		(draft, change) => withCollectionsEdit(draft, change(collectionsEditOf(draft, SAVED))),
		{},
	);
}

/** 필드 패널에서 칸 몇 개를 고친다. */
const typed =
	(path: string, patch: object) =>
	(edit: CollectionsEdit): CollectionsEdit => {
		const written = fieldWrittenAt(edit, at(path));
		return written ? writeField(edit, at(path), { ...written, ...patch }) : edit;
	};
const typedInfo = (patch: object) => (edit: CollectionsEdit) => {
	const written = collectionWrittenAt(edit, "posts");
	return written ? writeCollection(edit, "posts", { ...written, ...patch }) : edit;
};
const withNew = (map: Collections) => (edit: CollectionsEdit) => ({ ...edit, mine: { ...edit.mine, ...map } });

const mineOf = (draft: SettingsDraft) => draft.collections?.mine;
const fieldsOf = (collections: Collections | undefined) => collections?.posts?.fields ?? {};
const latestSchema = (collections: Collections) => ({ locales: ["ko"], collections });

describe("통합 초안의 편집", () => {
	it("회귀: 고친 값을 저장된 값으로 되돌려 적으면 초안이 깨끗해진다", () => {
		const renamed = editSiteName({}, "블로그", "저널");
		const added = editLocales({}, ["ko", "en"], ["ko", "en", "ja"]);
		const drafts = [
			[renamed, editSiteName(renamed, "딴 이름", "블로그")],
			[added, editLocales(added, ["ko"], ["ko", "en"])],
			[edited(typed("title", { max: "0" })), edited(typed("title", { max: "0" }), typed("title", { max: "80" }))],
			[edited(typedInfo({ label: "아티클" })), edited(typedInfo({ label: "아티클" }), typedInfo({ label: "글" }))],
			[
				edited(withNew({ memo: { fields: {} } })),
				edited(withNew({ memo: { fields: {} } }), (edit) => dropCollection(edit, "memo")),
			],
		];
		expect(drafts.map((pair) => pair.map((draft) => draft && isDraftDirty(draft)))).toEqual(
			drafts.map(() => [true, false]),
		);
	});

	it("회귀: 아이콘을 고르거나 다른 것으로 바꾸거나 기본값으로 되돌리면 고친 것으로 세고 그대로 담는다", () => {
		const iconAfter = (before: Collection["icon"], icon: Collection["icon"]) => {
			const saved = posts({}, { icon: before });
			const draft = withCollectionsEdit({}, typedInfo({ icon })(collectionsEditOf({}, saved)));
			return [isDraftDirty(draft), mineOf(draft)?.posts];
		};
		const written = { label: "글", body: true, fields: {} };
		expect([iconAfter(undefined, "book-open"), iconAfter("book-open", "rocket")]).toEqual([
			[true, { ...written, icon: "book-open" }],
			[true, { ...written, icon: "rocket" }],
		]);
		expect(iconAfter("book-open", undefined)).toStrictEqual([true, written]);
	});

	it("회귀: 추가 칸의 빈칸은 고친 것으로 세지 않고, 앞뒤 공백과 잘못된 최대 글자는 적은 그대로 남는다", () => {
		expect(isDraftDirty(edited(typed("kind", { pending: "  " })))).toBe(false);
		const draft = edited(typed("title", { label: "새 제목 ", max: "0" }));
		const edit = collectionsEditOf(draft, SAVED);
		expect(fieldWrittenAt(edit, at("title"))).toMatchObject({ label: "새 제목 ", max: "0" });
		expect(fieldsOf(mineOf(draft)).title).toEqual({ ...TITLE, label: "새 제목" });
	});

	it("회귀: 뺐다가 다시 넣은 저장된 분기는 하위 필드를 되찾는다", () => {
		const draft = edited(typed("hero", { options: ["그림"] }), typed("hero", { options: ["영상", "그림"] }));
		expect(isDraftDirty(draft)).toBe(false);
	});

	it("회귀: 필드를 지우면 그 필드와 하위 필드에 적다 만 글자도 함께 버린다", () => {
		const draft = edited(typed("hero.영상.url", { max: "0" }), typed("title", { max: "0" }), (edit) =>
			dropField(edit, at("hero")),
		);
		expect(Object.keys(draft.collections?.written ?? {})).toEqual(["posts.title"]);
	});
});

describe("통합 초안의 저장 준비", () => {
	it("회귀: 고친 필드의 적다 만 값만 담고 검사하며 손대지 않은 필드의 문제는 세지 않는다", () => {
		const broken: Collections = posts({ title: TITLE, old: { type: "select", options: [] }, kind: KIND });
		const start = collectionsEditOf({}, broken);
		const ok = settleSettings(withCollectionsEdit({}, typed("kind", { pending: " 안내 " })(start)));
		expect([ok.errors, fieldsOf(mineOf(ok.draft)).kind]).toEqual([{}, { ...KIND, options: ["공지", "소식", "안내"] }]);
		const bad = settleSettings(
			withCollectionsEdit({}, typed("old", { label: "옛것" })(typed("title", { max: "0" })(start))),
		);
		expect(bad.errors).toEqual({ "posts.title": { max: "max" }, "posts.old": { options: "noOptions" } });
	});

	it("회귀: 다듬고 나면 저장된 값과 같은 초안은 보낼 것이 없다", () => {
		const draft = editSiteName(edited(typed("title", { label: "제목 " })), "블로그", "블로그 ");
		expect(isDraftDirty(draft)).toBe(true);
		const settled = settleSettings(draft);
		expect([isDraftDirty(settled.draft), settled.isNameEmpty, schemaUpdateOf(settled.draft)]).toEqual([
			false,
			false,
			undefined,
		]);
	});

	it("회귀: 앞뒤 공백이 있는 저장된 이름 · 설명은 고친 것으로 세지 않는다", () => {
		const spaced: Field = { type: "text", label: "  제목  ", description: " 설명 ", max: 80 };
		const map = posts({ title: spaced }, { label: "  글  " });
		const edit = typedInfo({ description: "  기술 글  " })(typed("title", { max: "40" })(collectionsEditOf({}, map)));
		expect(settleSettings(withCollectionsEdit({}, edit)).draft.collections?.mine).toEqual(
			posts({ title: { ...spaced, max: 40 } }, { label: "  글  ", description: "기술 글" }),
		);
	});

	it("회귀: 저장된 것이 지워지거나 크게 달라지는 변경 6종만 모아 묻는다", () => {
		const draft = editLocales(
			edited(
				typedInfo({ body: false }),
				withNew({ memo: { fields: {} } }),
				typed("title", { max: "40" }),
				typed("kind", { options: ["공지"] }),
				typed("hero", { options: ["그림"] }),
				(edit) => dropField(edit, at("title")),
				(edit) => dropCollection(edit, "tags"),
			),
			["ko", "en", "ja"],
			["en", "ko", "fr"],
		);
		expect(impactsOf(draft).map(({ kind, path, fields }) => [kind, path, fields])).toEqual([
			["source", ["en"], []],
			["locale", ["ja"], []],
			["body", ["글"], []],
			["field", ["글", "제목"], []],
			["branch", ["글", "머리", "영상"], ["url"]],
			["collection", ["태그"], []],
		]);
		const inner = edited((edit) => dropField(edit, at("hero.영상.url")));
		expect(impactsOf(inner).map(({ kind, path }) => [kind, path])).toEqual([["field", ["글", "머리", "영상", "주소"]]]);
	});

	it("회귀: 바뀐 것만 고치기 시작할 때의 기준과 함께 보낸다", () => {
		const locales = editLocales({}, ["ko"], ["ko", "ja"]);
		expect(schemaUpdateOf(locales)).toEqual({ locales: ["ko", "ja"], expected: { locales: ["ko"] } });
		const both = { ...locales, ...edited(typedInfo({ label: "아티클" })) };
		expect(schemaUpdateOf(both)).toEqual({
			locales: ["ko", "ja"],
			collections: { ...SAVED, posts: { ...SAVED.posts, label: "아티클" } },
			expected: { locales: ["ko"], collections: SAVED },
		});
		expect(schemaUpdateOf(editSiteName({}, "블로그", "저널"))).toBeUndefined();
	});
});

describe("충돌 뒤 통합 초안을 최신 스키마에 다시 얹기", () => {
	const rebased = (draft: SettingsDraft, latest: Collections) => rebaseDraft(draft, latestSchema(latest));

	it("회귀: 내가 고친 것과 새로 만든 것만 얹고 서버의 증감과 수정은 그대로 둔다", () => {
		const memo: Collection = { label: "메모", fields: {} };
		const draft = edited(
			typed("hero.영상.url", { label: "영상 주소" }),
			typed("title", { max: "40" }),
			withNew({ memo }),
		);
		const latest: Collections = {
			...posts({ title: { ...TITLE, label: "동료 제목" }, hero: HERO, summary: TITLE }, { label: "동료 글" }),
			pages: TAGS,
		};
		const next = rebased(draft, latest).draft.collections;
		expect([next?.base, next?.problems]).toEqual([latest, {}]);
		expect(Object.keys(next?.mine ?? {})).toEqual(["posts", "pages", "memo"]);
		expect(next?.mine.posts).toEqual({
			label: "동료 글",
			body: true,
			fields: {
				title: { ...TITLE, label: "동료 제목", max: 40 },
				hero: {
					...HERO,
					options: { 영상: { fields: { url: { ...URL_FIELD, label: "영상 주소" } } }, 그림: { fields: {} } },
				},
				summary: TITLE,
			},
		});
	});

	it("회귀: 얹지 못한 항목은 내 것을 남기고 저장을 막으며, 지우면 서버의 것으로 돌아간다", () => {
		const draft = edited(typed("title", { label: "새 제목" }), typed("kind", { label: "구분" }), (edit) => ({
			...edit,
			mine: { ...edit.mine, ...posts({ ...fieldsOf(edit.mine), memo: TITLE }) },
		}));
		const theirs: Collections = posts({ kind: { ...KIND, many: true }, hero: HERO, memo: KIND });
		const { draft: next } = rebased(draft, theirs);
		expect(next.collections?.problems).toEqual({
			"posts.title": "missing",
			"posts.kind": "structure",
			"posts.memo": "duplicate",
		});
		expect(settleSettings(next).errors).toEqual({
			"posts.title": { item: "missing" },
			"posts.kind": { item: "structure" },
			"posts.memo": { item: "duplicate" },
		});
		const solved = [at("title"), at("memo")].reduce(dropField, collectionsEditOf(next, theirs));
		expect([solved.mine.posts?.fields.memo, solved.mine.posts?.fields.title, solved.problems["posts.memo"]]).toEqual([
			KIND,
			undefined,
			undefined,
		]);
	});

	it("회귀: 서버가 지운 분기 안을 고쳤으면 조건부 필드에서 알리고, 그 분기를 빼면 풀린다", () => {
		const draft = edited(typed("hero.영상.url", { label: "영상 주소" }));
		const theirs = posts({ title: TITLE, kind: KIND, hero: { ...HERO, options: { 그림: { fields: {} } } } });
		const { draft: next } = rebased(draft, theirs);
		expect(settleSettings(next).errors).toEqual({ "posts.hero": { item: "missing" } });
		const solved = withCollectionsEdit(next, typed("hero", { options: ["그림"] })(collectionsEditOf(next, theirs)));
		expect(isDraftDirty(solved)).toBe(false);
	});

	it("회귀: 서버에 먼저 생긴 컬렉션과 겹친 새 컬렉션을 지우면 서버의 것이 남는다", () => {
		const theirs = { ...SAVED, memo: { label: "동료 메모", fields: {} } };
		const { draft } = rebased(edited(withNew({ memo: { label: "메모", fields: {} } })), theirs);
		expect(draft.collections?.problems).toEqual({ memo: "duplicate" });
		expect(isDraftDirty(withCollectionsEdit(draft, dropCollection(collectionsEditOf(draft, theirs), "memo")))).toBe(
			false,
		);
	});

	it("회귀: 다른 컬렉션이 가리키게 된 컬렉션은 그것이 가리키는 컬렉션까지 지우기를 푼다", () => {
		const relation = (to: string): Field => ({ type: "relation", to });
		const base: Collections = {
			...posts({ title: TITLE }),
			tags: { fields: { up: relation("groups") } },
			groups: TAGS,
		};
		const start = collectionsEditOf({}, base);
		const removed = withCollectionsEdit({}, dropCollection(dropCollection(start, "tags"), "groups"));
		const latest = { ...base, ...posts({ title: TITLE, tag: relation("tags") }) };
		const next = rebased(removed, latest);
		expect([next.released, isDraftDirty(next.draft)]).toEqual([["tags", "groups"], false]);
	});

	it("회귀: 서버와 부딪힌 원문은 서버의 것을 남기고 그 언어를 알린다", () => {
		const draft = editLocales({}, ["ko", "en", "ja"], ["ja", "ko", "en"]);
		const next = rebaseDraft(draft, { locales: ["en", "ko", "ja"], collections: {} });
		expect([next.draft.locales?.mine, next.keptSource]).toEqual([["en", "ja", "ko"], "en"]);
	});
});
