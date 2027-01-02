import { describe, expect, it } from "vitest";
import type { Collection, Entry } from "../../../data/types.ts";
import {
	adoptEntry,
	afterSave,
	conflictKind,
	edited,
	finished,
	firstSessionKey,
	followAddress,
	isDirty,
	losesWork,
	missingFound,
	openSession,
	queued,
	replaced,
	type SessionAddress,
	type SessionState,
	saveRequest,
	saveStatus,
	saveStep,
	sendEnded,
	sendStarted,
	slugRejected,
	staleConflict,
	uploadEnded,
	uploadStarted,
} from "./editor-session.ts";

const AT_MS = Date.UTC(2026, 11, 10, 9, 0);
const AT = new Date(AT_MS).toISOString();
const versionAt = (at: number) => `v1:1:${at}`;
const COLLECTION: Collection = { label: "글", body: false, fields: { title: { type: "text", label: "제목" } } };

function entry(change: Partial<Entry> = {}): Entry {
	return {
		id: "e-1",
		collection: "posts",
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		slug: "post",
		published_at: null,
		published_updated_at: null,
		created_at: AT,
		updated_at: AT,
		version: versionAt(Date.parse(change.updated_at ?? AT)),
		published_version: null,
		locales: { ko: "draft" },
		fields: { title: "제목", eventAt: "2026-12-14T10:30:00+09:00" },
		...change,
	};
}

const retitled = (s: SessionState, title: string) =>
	edited(s, (draft) => ({ ...draft, fields: { ...draft.fields, title } }));

describe("편집 세션 규칙", () => {
	it("서버가 날짜를 다른 모양으로 돌려줘도 저장한 뒤에는 고친 것이 없다", () => {
		const sent = retitled(openSession(entry(), false), "새 제목");
		const response = entry({ fields: { title: "새 제목", eventAt: "2026-12-14T01:30:00.000Z" } });
		expect(isDirty(afterSave(sendStarted(sent), sent.draft, response))).toBe(false);
	});

	it("자동 저장은 실패한 같은 초안을 다시 보내지 않고, 저장 단추는 다시 보낸다", () => {
		const failed = sendStarted(retitled(openSession(entry(), false), "새 제목"));
		expect({ auto: saveStep(failed, "auto"), button: saveStep(failed, "button") }).toEqual({
			auto: "clean",
			button: "send",
		});
		expect(saveStep(retitled(failed, "또 고침"), "auto")).toBe("send");
	});

	it("충돌 창이 열려 있으면 자동 저장과 작업 앞의 저장은 보내지 않는다", () => {
		const open = retitled(openSession(entry(), false), "새 제목");
		const conflicted = staleConflict(
			open,
			entry({ updated_at: new Date(AT_MS + 5_000).toISOString() }),
			COLLECTION,
			false,
		);
		expect({ auto: saveStep(conflicted, "auto"), action: saveStep(conflicted, "action") }).toEqual({
			auto: "blocked",
			action: "blocked",
		});
		expect(saveStep(conflicted, "button")).toBe("send");
	});

	it("새 글은 고친 것이 없어도 저장 단추와 작업 앞의 저장이 만든다", () => {
		const fresh = openSession(entry({ id: "new" }), false);
		expect([saveStep(fresh, "button"), saveStep(fresh, "action"), saveStep(fresh, "auto")]).toEqual([
			"send",
			"send",
			"clean",
		]);
	});

	it("CONFLICT 뒤 다시 읽은 작업본의 버전이 보낸 값과 같으면 주소 중복, 다르면 동시 수정이다", () => {
		expect([
			conflictKind(versionAt(AT_MS), entry()),
			conflictKind(versionAt(AT_MS), entry({ version: versionAt(AT_MS + 1) })),
		]).toEqual(["slug", "stale"]);
	});

	it("회귀: 주소 중복으로 거절된 초안을 다시 보내 저장되면 주소 중복 표시를 지운다", () => {
		const rejected = slugRejected(openSession(entry(), false));
		expect([rejected.slugTaken, afterSave(rejected, rejected.draft, entry()).slugTaken]).toEqual([true, false]);
	});
});

describe("편집 세션 키", () => {
	const fresh: SessionAddress = { collection: "posts", id: "new", template: "t-1", folder: "f-1" };
	const created = entry({ id: "e-9" });
	const adopted = adoptEntry(firstSessionKey(fresh), created);

	it("같은 주소면 같은 세션이다", () => {
		const held = firstSessionKey({ collection: "posts", id: "e-1", locale: "ko" });
		expect(followAddress(held, { collection: "posts", id: "e-1", locale: "ko" })).toBe(held);
	});

	it("새 글이 만든 글로 가는 주소는 언어를 빼도, 같은 언어를 줘도 같은 세션을 잇는다", () => {
		expect([
			followAddress(adopted, { collection: "posts", id: "e-9" }).key,
			followAddress(adopted, { collection: "posts", id: "e-9", locale: "ko" }).key,
		]).toEqual([adopted.key, adopted.key]);
	});

	it("만든 글의 다른 언어판, 다른 글, 새 글 단추를 또 누른 주소는 새 세션이다", () => {
		const moved = followAddress(adopted, { collection: "posts", id: "e-9" });
		const keys = [
			followAddress(adopted, { collection: "posts", id: "e-9", locale: "en" }).key,
			followAddress(adopted, { collection: "posts", id: "e-2" }).key,
			followAddress(moved, fresh).key,
		];
		expect(keys.filter((key) => key === adopted.key)).toEqual([]);
	});

	it("회귀: 새 글 주소에서 템플릿이나 폴더만 바뀌어도 새 세션이다", () => {
		const held = firstSessionKey(fresh);
		const keys = [
			followAddress(held, { ...fresh, template: "t-2" }).key,
			followAddress(held, { ...fresh, folder: "f-2" }).key,
		];
		expect(keys.filter((key) => key === held.key)).toEqual([]);
	});
});

describe("편집 세션 상태", () => {
	const start = openSession(entry(), false);

	it("막 연 글은 저장됨이고, 고치면 저장 안 됨, 보내는 동안은 저장 중이며, 끝나면 다시 고친 상태로 돌아온다", () => {
		const typed = retitled(start, "새 제목");
		const sending = sendStarted(typed);
		expect([start, typed, sending, sendEnded(sending)].map(saveStatus)).toEqual([
			"saved",
			"unsaved",
			"saving",
			"unsaved",
		]);
		expect(start).toMatchObject({ slugTaken: false, missing: [], tasks: [], docVersion: 0 });
	});

	it("고친 것이 없어도 올리는 파일이 있으면 나갈 때 잃는 것이 있다", () => {
		const uploading = uploadStarted(uploadStarted(start, "u-1"), "u-2");
		const states = [start, uploading, uploadEnded(uploading, "u-1"), uploadEnded(uploadEnded(uploading, "u-1"), "u-2")];
		expect(states.map(losesWork)).toEqual([false, true, true, false]);
	});

	it("고치면 주소 중복과 빠진 칸 표시를 지운다", () => {
		const marked = missingFound(slugRejected(start), ["title"]);
		expect([marked.slugTaken, marked.missing]).toEqual([true, ["title"]]);
		const typed = retitled(marked, "새 제목");
		expect([typed.slugTaken, typed.missing]).toEqual([false, []]);
	});

	it("같은 일이 줄에 둘 있어도 하나가 끝나면 하나만 빠지고, 줄에 없는 일은 아무것도 바꾸지 않는다", () => {
		const line = queued(queued(queued(start, "publish"), "save"), "save");
		expect([finished(line, "save").tasks, finished(line, "publish").tasks]).toEqual([
			["publish", "save"],
			["save", "save"],
		]);
		expect(finished(line, "trash")).toBe(line);
	});

	it("최신본으로 바꾸면 초안 · 충돌 · 주소 중복 · 빠진 칸이 모두 처음으로 돌아가고 본문 편집기를 새로 연다", () => {
		const latest = entry({ fields: { title: "다른 곳" }, updated_at: new Date(AT_MS + 5_000).toISOString() });
		const tangled = staleConflict(
			missingFound(slugRejected(sendStarted(retitled(start, "내 글"))), ["title"]),
			latest,
			COLLECTION,
			false,
		);
		expect(tangled.conflict).toMatchObject({
			latestEntry: latest,
			diff: { fields: [{ mine: "내 글", latest: "다른 곳" }, {}] },
		});
		const next = replaced(tangled, latest, false);
		expect(next).toMatchObject({
			entry: latest,
			draft: { fields: latest.fields },
			attempted: null,
			conflict: null,
			slugTaken: false,
			missing: [],
			docVersion: 1,
		});
		expect([isDirty(next), replaced(next, latest, false).docVersion]).toEqual([false, 2]);
	});

	it("새 글은 연 폴더에 만들고, 있는 글은 마지막 응답이나 넘겨받은 최신본의 버전으로 고치며, 본문은 본문이 있는 컬렉션만 보낸다", () => {
		const body = { blocks: [{ id: "b-1", type: "paragraph", content: [] }] };
		const draft = { locale: "ko", slug: "post", fields: entry().fields };
		const fresh = openSession(entry({ id: "new", folder_id: "f-1", body }), true);
		expect(saveRequest(fresh, "posts", true)).toEqual({
			create: { ...draft, collection: "posts", folder_id: "f-1", body },
		});
		const saved = openSession(entry({ body }), true);
		const later = versionAt(AT_MS + 5_000);
		expect([saveRequest(saved, "posts", true), saveRequest(saved, "posts", false, later)]).toEqual([
			{ update: { ...draft, id: "e-1", body, expected_version: versionAt(AT_MS) } },
			{ update: { ...draft, id: "e-1", expected_version: later } },
		]);
	});

	it("새 글을 닫고 같은 주소로 다시 열면 키가 겹치지 않고, 언어를 빼고 연 글은 언어를 적은 주소와 다른 키다", () => {
		const post: SessionAddress = { collection: "posts", id: "e-1" };
		const first = firstSessionKey(post);
		const away = followAddress(first, { ...post, id: "e-2" });
		const back = followAddress(away, post);
		const english = followAddress(back, { ...post, locale: "en" });
		const other = followAddress(english, { ...post, collection: "pages", locale: "en" });
		expect(new Set([first, away, back, english, other].map(({ key }) => key)).size).toBe(5);
	});

	it("회귀: 같은 글이라도 언어를 바꾸면 새 세션이고, 있는 글은 폴더나 템플릿이 달라도 같은 세션이다", () => {
		const held = firstSessionKey({ collection: "posts", id: "e-1", locale: "ko" });
		expect(followAddress(held, { collection: "posts", id: "e-1", locale: "en" }).key).not.toBe(held.key);
		const korean = firstSessionKey({ collection: "posts", id: "new", locale: "ko" });
		expect(followAddress(korean, { collection: "posts", id: "new", locale: "en" }).key).not.toBe(korean.key);
		expect(followAddress(held, { ...held.address, folder: "f-1", template: "t-1" })).toBe(held);
	});

	it("본문이 있는 컬렉션의 글에 본문이 없으면 빈 본문으로 연다", () => {
		expect(openSession(entry(), true).draft.body).toEqual({ blocks: [] });
	});

	it("만든 글과 id가 같아도 컬렉션이 다르면 세션을 잇지 않는다", () => {
		const adopted = adoptEntry(firstSessionKey({ collection: "posts", id: "new" }), entry({ id: "e-9" }));
		expect(followAddress(adopted, { collection: "pages", id: "e-9" }).key).not.toBe(adopted.key);
	});
});
