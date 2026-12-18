import { describe, expect, it } from "vitest";
import type { Collection, Entry } from "../../../data/types.ts";
import {
	adoptEntry,
	afterSave,
	conflictKind,
	edited,
	firstSessionKey,
	followAddress,
	isDirty,
	openSession,
	type SessionAddress,
	type SessionState,
	saveStep,
	sendStarted,
	slugRejected,
	staleConflict,
} from "./editor-session.ts";

const AT = new Date(Date.UTC(2026, 11, 10, 9, 0));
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
		created_at: AT,
		updated_at: AT,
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
		const conflicted = staleConflict(open, entry({ updated_at: new Date(AT.getTime() + 5_000) }), COLLECTION, false);
		expect({ auto: saveStep(conflicted, "auto"), action: saveStep(conflicted, "action") }).toEqual({
			auto: "blocked",
			action: "blocked",
		});
	});

	it("새 글은 고친 것이 없어도 저장 단추와 작업 앞의 저장이 만든다", () => {
		const fresh = openSession(entry({ id: "new" }), false);
		expect([saveStep(fresh, "button"), saveStep(fresh, "action"), saveStep(fresh, "auto")]).toEqual([
			"send",
			"send",
			"clean",
		]);
	});

	it("CONFLICT 뒤 다시 읽은 작업본의 시각이 보낸 값과 같으면 주소 중복, 다르면 동시 수정이다", () => {
		expect([conflictKind(AT, entry()), conflictKind(AT, entry({ updated_at: new Date(AT.getTime() + 1) }))]).toEqual([
			"slug",
			"stale",
		]);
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
