import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Collection, Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { createHttpAdminClient } from "../../../shared/api/http-client.ts";
import { publicationReview } from "../../../shared/api/publication-review.ts";
import { isDirty, saveStatus } from "../model/editor-session.ts";
import { createEditorSession, type EditorSession } from "./editor-session.ts";

const AT = Date.UTC(2026, 11, 10, 9, 0);
const versionAt = (n: number) => `v1:1:${n}`;
const COLLECTION: Collection = { label: "글", body: false, fields: { title: { type: "text", label: "제목" } } };

function entry(
	title: string,
	at = AT,
	change: Partial<Entry & { version: string; published_version: string | null }> = {},
): Entry {
	const isLive = Object.values(change.locales ?? {}).some((state) => state !== "draft");
	const liveDate = isLive ? new Date(AT).toISOString() : null;
	return {
		id: "e-1",
		collection: "posts",
		locale: "ko",
		source_locale: "ko",
		folder_id: null,
		slug: "post",
		published_at: liveDate,
		published_updated_at: liveDate,
		created_at: new Date(AT).toISOString(),
		updated_at: new Date(at).toISOString(),
		version: versionAt(at),
		published_version: isLive
			? versionAt((change.published_at ? Date.parse(change.published_at) : AT) + 1_000_000_000_000)
			: null,
		locales: { ko: "draft" },
		fields: { title },
		...change,
	};
}

interface Call {
	op: string;
	input: Record<string, unknown>;
	answered: boolean;
	resolve: (value: unknown) => void;
	reject: (error: unknown) => void;
}

/** 응답을 시험이 손으로 푸는 클라이언트. */
function fakeClient() {
	const calls: Call[] = [];
	const op = (name: string) => (input: Record<string, unknown>) =>
		new Promise((resolve, reject) => calls.push({ op: name, input, answered: false, resolve, reject }));
	const client = {
		entries: {
			create: op("create"),
			update: op("update"),
			get: op("get"),
			publish: op("publish"),
			unpublish: op("unpublish"),
			duplicate: op("duplicate"),
			setSourceLocale: op("setSourceLocale"),
			removeLocale: op("removeLocale"),
		},
		trash: { move: op("trash") },
	} as unknown as AdminClient;
	return { client, calls };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

function scene(
	start: Entry = entry("가"),
	options: { collection?: Collection; hasBody?: boolean; attach?: boolean } = {},
) {
	const { client, calls } = fakeClient();
	const queryClient = new QueryClient();
	const invalidate = vi.spyOn(queryClient, "invalidateQueries");
	const handlers = { current: { created: vi.fn(), openSettings: vi.fn(), notice: vi.fn() } };
	const session = createEditorSession({
		client,
		queryClient,
		collectionKey: "posts",
		collection: options.collection ?? COLLECTION,
		hasBody: options.hasBody ?? false,
		entry: start,
		autosaveDelayMs: 100,
		handlers,
	});
	if (options.attach !== false) session.attach();
	const sent = (name: string) => calls.filter((call) => call.op === name);
	/** 아직 답하지 않은 `name` 호출 가운데 맨 앞의 것에 답한다. */
	async function answer(name: string, outcome: { value?: unknown; error?: unknown }, index = 0) {
		await settle();
		const call = calls.filter((each) => each.op === name && !each.answered)[index];
		if (!call) throw new Error(`${name} 호출이 없다`);
		call.answered = true;
		if ("error" in outcome) call.reject(outcome.error);
		else call.resolve(outcome.value);
		await settle();
	}
	/** 서버로 간 작업들의 이름을 차례대로. */
	const ops = () => calls.map((call) => call.op);
	return { session, queryClient, client, handlers: handlers.current, invalidate, sent, ops, answer };
}

const retitle = (session: EditorSession, title: string) =>
	session.edit((draft) => ({ ...draft, fields: { ...draft.fields, title } }));

/** 서버로 간 고치기의 제목과 `expected_version`. */
const updatesOf = (sent: ReturnType<typeof scene>["sent"]) =>
	sent("update").map(({ input }) => [(input.fields as Record<string, unknown>).title, input.expected_version]);

const kindsOf = (handlers: ReturnType<typeof scene>["handlers"]) =>
	handlers.notice.mock.calls.map(([notice]) => notice.kind);

const conflict = () => new AdminClientError("CONFLICT", "충돌");
const uncertain = () => new AdminClientError("INTERNAL_ERROR", "응답 불명");

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("편집 세션의 줄", () => {
	it("저장이 나가 있는 동안 되돌린 뒤 발행하면, 차례가 왔을 때 다시 판단해 한 번 더 저장하고 발행한다", async () => {
		const { session, sent, answer } = scene();
		retitle(session, "나");
		void session.save();
		await settle();
		retitle(session, "가");
		void session.publish();
		await answer("update", { value: entry("나", AT + 1) });
		await answer("update", { value: entry("가", AT + 2) });
		expect({
			titles: sent("update").map((call) => (call.input.fields as Record<string, unknown>).title),
			expected: sent("update")[1]?.input.expected_version,
			publishes: sent("publish").length,
		}).toEqual({ titles: ["나", "가"], expected: versionAt(AT + 1), publishes: 1 });
	});

	it("저장이 나가 있는 동안 세운 발행 · 복제 · 미리보기는 그 저장이 동시 수정 충돌로 끝나면 나가지 않는다", async () => {
		const outcomes: unknown[] = [];
		for (const run of [
			(s: EditorSession) => s.publish(),
			(s: EditorSession) => s.duplicate(),
			(s: EditorSession) => s.preview(),
		]) {
			const { session, handlers, sent, answer } = scene();
			retitle(session, "나");
			void session.save();
			const result = run(session);
			await answer("update", { error: conflict() });
			await answer("get", { value: entry("다른 곳", AT + 5_000) });
			outcomes.push({
				result: (await result) ?? null,
				conflict: session.getState().conflict !== null,
				writes: sent("update").length + sent("publish").length + sent("duplicate").length,
				notices: kindsOf(handlers),
			});
		}
		expect(outcomes).toEqual(Array(3).fill({ result: null, conflict: true, writes: 1, notices: [] }));
	});

	it("저장이 나가 있는 동안 세 번 저장해도 이어지는 저장은 한 번이고, 앞 응답의 시각을 보낸다", async () => {
		const { session, sent, answer } = scene();
		retitle(session, "나");
		void session.save();
		await settle();
		for (const title of ["다", "라", "마"]) {
			retitle(session, title);
			void session.save();
		}
		await answer("update", { value: entry("나", AT + 1) });
		expect(
			sent("update").map((call) => [(call.input.fields as Record<string, unknown>).title, call.input.expected_version]),
		).toEqual([
			["나", versionAt(AT)],
			["마", versionAt(AT + 1)],
		]);
	});

	it("새 글을 두 번 저장해도 만들기는 한 번이다", async () => {
		const { session, handlers, sent, answer } = scene(entry("", AT, { id: "new" }));
		void session.save();
		void session.save();
		await answer("create", { value: entry("", AT, { id: "e-9" }) });
		await settle();
		expect({
			creates: sent("create").length,
			updates: sent("update").length,
			created: handlers.created.mock.calls.length,
		}).toEqual({ creates: 1, updates: 0, created: 1 });
	});
});

describe("저장한 뒤", () => {
	it("회귀: 저장하면 글 조회를 모두 다시 읽게 한다(목록에 옛 제목이 남지 않는다)", async () => {
		const { session, invalidate, answer } = scene();
		retitle(session, "나");
		void session.save();
		await answer("update", { value: entry("나", AT + 1) });
		expect(invalidate.mock.calls).toEqual([[{ queryKey: entryQueries.all }]]);
	});
});

describe("거절된 저장", () => {
	it("회귀: 새 글의 첫 저장이 `CONFLICT`면 다시 읽지 않고 주소 중복으로 알리며 글 설정을 연다", async () => {
		const { session, handlers, sent, answer } = scene(entry("", AT, { id: "new" }));
		void session.save();
		await answer("create", { error: conflict() });
		expect({
			reads: sent("get").length,
			notices: handlers.notice.mock.calls.map(([notice]) => notice.kind),
			settings: handlers.openSettings.mock.calls.length,
			slugTaken: session.getState().slugTaken,
		}).toEqual({ reads: 0, notices: ["slugTaken"], settings: 1, slugTaken: true });
	});

	it("회귀: `CONFLICT` 뒤 다시 읽기가 실패하면 처음의 `CONFLICT` 오류를 알리고, 충돌 창 없이 초안을 지킨다", async () => {
		const { session, handlers, answer } = scene();
		const refused = conflict();
		retitle(session, "나");
		void session.save();
		await answer("update", { error: refused });
		await answer("get", { error: new Error("연결 끊김") });
		const { conflict: dialog, draft } = session.getState();
		expect({ dialog, title: draft.fields.title }).toEqual({ dialog: null, title: "나" });
		expect(handlers.notice.mock.calls.map(([{ kind, error }]) => ({ kind, same: error === refused }))).toEqual([
			{ kind: "error", same: true },
		]);
	});

	it("회귀: 발행 앞의 저장이 실패하면 발행하지 않고 오류를 한 번만 알린다", async () => {
		const { session, handlers, sent, answer } = scene();
		retitle(session, "나");
		void session.publish();
		await answer("update", { error: new AdminClientError("INTERNAL_ERROR", "실패") });
		expect({
			publishes: sent("publish").length,
			notices: handlers.notice.mock.calls.map(([notice]) => notice.kind),
		}).toEqual({ publishes: 0, notices: ["error"] });
	});
});

describe("글 작업", () => {
	it("회귀: 휴지통 · 발행 취소 · 되돌리기는 연달아 두 번 눌러도 한 번만 보내고, 저장한 적 없는 새 글은 보내지 않는다", async () => {
		const tasks = [
			{ run: (s: EditorSession) => s.trash(), ops: ["trash"] },
			{ run: (s: EditorSession) => s.unpublish(), ops: ["unpublish"] },
			{ run: (s: EditorSession) => s.revert(), ops: ["get", "get", "update"] },
		];
		const requests = [];
		for (const { run, ops } of tasks) {
			const twice = scene();
			void run(twice.session);
			void run(twice.session);
			for (const op of ops) await twice.answer(op, { value: entry("가", AT + 1) });
			const fresh = scene(entry("", AT, { id: "new" }));
			const refused = await run(fresh.session);
			requests.push({ twice: twice.ops(), fresh: fresh.ops(), refused });
		}
		expect(requests).toEqual(tasks.map(({ ops }) => ({ twice: ops, fresh: [], refused: false })));
	});

	it("회귀: 다른 작업이 진행 중이면 미리보기는 글을 돌려주지 않는다", async () => {
		const { session, answer } = scene();
		void session.unpublish();
		const ready = session.preview();
		await answer("unpublish", { value: entry("가", AT + 1) });
		expect(await ready).toBeNull();
	});
});

describe("떠난 세션", () => {
	it("회귀: 앞 저장이 나가 있는 동안 누른 저장은, 자동 저장이 이미 줄에 서 있었어도 화면을 떠난 뒤 마지막 초안으로 나간다", async () => {
		const updates = [];
		for (const autosaveWaits of [false, true]) {
			const { session, sent, answer } = scene();
			retitle(session, "나");
			void session.save();
			await settle();
			retitle(session, "다");
			if (autosaveWaits) await vi.advanceTimersByTimeAsync(100);
			void session.save();
			session.detach();
			await answer("update", { value: entry("나", AT + 1) });
			updates.push(updatesOf(sent));
		}
		const both = [
			["나", versionAt(AT)],
			["다", versionAt(AT + 1)],
		];
		expect(updates).toEqual([both, both]);
	});

	it("회귀: 앞 저장이 나가 있는 동안 줄에 선 자동 저장은, 겹쳐 걸렸어도 화면을 떠나거나 글을 버리면 나가지 않는다", async () => {
		const updates = [];
		for (const leave of [(s: EditorSession) => s.detach(), (s: EditorSession) => s.discard()]) {
			const { session, sent, answer } = scene();
			retitle(session, "나");
			void session.save();
			await settle();
			for (const title of ["다", "라"]) {
				retitle(session, title);
				await vi.advanceTimersByTimeAsync(100);
			}
			leave(session);
			await answer("update", { value: entry("나", AT + 1) });
			updates.push(updatesOf(sent).map(([title]) => title));
		}
		expect(updates).toEqual([["나"], ["나"]]);
	});

	it("회귀: 앞 저장이 나가 있는 동안 저장이나 발행을 눌러 두었어도, 나가기로 버린 글은 서버로 보내지 않는다", async () => {
		const sentAfterLeaving = [];
		for (const press of [(s: EditorSession) => s.save(), (s: EditorSession) => s.publish()]) {
			const { session, sent, ops, answer } = scene();
			retitle(session, "나");
			void session.save();
			await settle();
			retitle(session, "버릴 제목");
			void press(session);
			session.discard();
			session.detach();
			await answer("update", { value: entry("나", AT + 1) });
			sentAfterLeaving.push([updatesOf(sent).map(([title]) => title), ops()]);
		}
		expect(sentAfterLeaving).toEqual([
			[["나"], ["update"]],
			[["나"], ["update"]],
		]);
	});

	it("자동 저장 타이머는 나가지 않는다", async () => {
		const { session, sent } = scene();
		retitle(session, "나");
		session.detach();
		await vi.advanceTimersByTimeAsync(500);
		expect(sent("update")).toHaveLength(0);
	});

	it("줄에 서 있던 발행은 저장과 발행을 끝까지 보내지만, 화면에는 아무것도 돌려주지 않는다", async () => {
		const { session, handlers, invalidate, sent, answer } = scene();
		const listener = vi.fn();
		session.subscribe(listener);
		retitle(session, "나");
		void session.save();
		await settle();
		retitle(session, "다");
		const published = session.publish();
		session.detach();
		listener.mockClear();
		await answer("update", { value: entry("나", AT + 1) });
		await answer("update", { value: entry("다", AT + 2) });
		await answer("publish", { value: entry("다", AT + 2) });
		await answer("get", { value: entry("다", AT + 2) });
		await published;
		expect({
			expected: sent("update")[1]?.input.expected_version,
			publishes: sent("publish").length,
			told: listener.mock.calls.length + handlers.notice.mock.calls.length + handlers.created.mock.calls.length,
			invalidated: invalidate.mock.calls.length > 0,
		}).toEqual({ expected: versionAt(AT + 1), publishes: 1, told: 0, invalidated: true });
	});

	it("복제는 서버에서 끝나지만 화면에는 복제본을 돌려주지 않는다", async () => {
		const { session, invalidate, sent, answer } = scene();
		const copy = session.duplicate();
		await settle();
		session.detach();
		await answer("duplicate", { value: entry("가", AT, { id: "e-2" }) });
		expect({ copy: await copy, sent: sent("duplicate").length, invalidated: invalidate.mock.calls.length > 0 }).toEqual(
			{
				copy: null,
				sent: 1,
				invalidated: true,
			},
		);
	});
});

describe("세션의 수명과 자동 저장", () => {
	it("버린 세션은 잃을 것이 없고, 다시 고치면 잃을 것이 생기고 자동 저장이 다시 걸린다", async () => {
		const { session, sent } = scene();
		retitle(session, "나");
		session.discard();
		const discarded = session.losesWork();
		await vi.advanceTimersByTimeAsync(500);
		const beforeEdit = sent("update").length;
		retitle(session, "다");
		const edited = session.losesWork();
		await vi.advanceTimersByTimeAsync(100);
		expect({ discarded, beforeEdit, edited, after: sent("update").length }).toEqual({
			discarded: false,
			beforeEdit: 0,
			edited: true,
			after: 1,
		});
	});

	it("떼었다 다시 붙이면(StrictMode) 고친 뒤 자동 저장이 나간다", async () => {
		const { session, sent } = scene();
		session.detach();
		session.attach();
		retitle(session, "나");
		await vi.advanceTimersByTimeAsync(100);
		expect(sent("update")).toHaveLength(1);
	});

	it("자동 저장을 멈추면 나가지 않고, 다시 걸면 나간다", async () => {
		const { session, sent } = scene();
		retitle(session, "나");
		session.pauseAutosave();
		await vi.advanceTimersByTimeAsync(500);
		const paused = sent("update").length;
		session.resumeAutosave();
		await vi.advanceTimersByTimeAsync(100);
		expect({ paused, resumed: sent("update").length }).toEqual({ paused: 0, resumed: 1 });
	});

	it("올리는 파일이 있으면 발행 · 복제를 막고 알리며, 다 올라가면 막지 않는다", async () => {
		const { session, handlers, sent } = scene();
		session.uploadTracker.started("u-1");
		await session.publish();
		const copy = await session.duplicate();
		const held = {
			copy,
			writes: sent("publish").length + sent("duplicate").length,
			notices: handlers.notice.mock.calls.map(([notice]) => notice.kind),
		};
		session.uploadTracker.ended("u-1");
		void session.publish();
		await settle();
		expect({ held, publishes: sent("publish").length }).toEqual({
			held: { copy: null, writes: 0, notices: ["uploadWait", "uploadWait"] },
			publishes: 1,
		});
	});

	it("회귀: 복제하는 동안 고친 글은 복제가 끝난 뒤에도 잃을 것으로 남고 자동 저장된다. 고친 것이 없으면 묻지 않는다", async () => {
		const untouched = scene();
		const copied = untouched.session.duplicate();
		await untouched.answer("duplicate", { value: entry("가", AT, { id: "e-2" }) });

		const typed = scene();
		const copy = typed.session.duplicate();
		await settle();
		retitle(typed.session, "나");
		await typed.answer("duplicate", { value: entry("가", AT, { id: "e-2" }) });
		const afterCopy = typed.session.losesWork();
		await vi.advanceTimersByTimeAsync(100);
		expect({
			copies: [(await copied)?.id, (await copy)?.id],
			asks: [untouched.session.losesWork(), afterCopy],
			saved: typed.sent("update").map((call) => (call.input.fields as Record<string, unknown>).title),
		}).toEqual({ copies: ["e-2", "e-2"], asks: [false, true], saved: ["나"] });
	});

	it("회귀: 거절된 저장이 나가 있는 동안 고쳤으면 충돌 창을 닫은 뒤 자동 저장이 한 번 나가고, 고치지 않았으면 다시 보내지 않는다", async () => {
		const sends: number[] = [];
		for (const typing of [false, true]) {
			const { session, sent, answer } = scene();
			retitle(session, "나");
			void session.save();
			await settle();
			if (typing) retitle(session, "다");
			await vi.advanceTimersByTimeAsync(100);
			await answer("update", { error: conflict() });
			await answer("get", { value: entry("다른 곳", AT + 5_000) });
			await vi.advanceTimersByTimeAsync(500);
			session.closeConflict();
			await vi.advanceTimersByTimeAsync(500);
			sends.push(sent("update").length);
		}
		expect(sends).toEqual([1, 2]);
	});

	it("회귀: 휴지통으로 보내는 동안 줄에 선 자동 저장은 글이 휴지통으로 간 뒤 나가지 않는다", async () => {
		const { session, sent, answer } = scene();
		void session.trash();
		await settle();
		retitle(session, "나");
		await vi.advanceTimersByTimeAsync(100);
		await answer("trash", { value: undefined });
		await vi.advanceTimersByTimeAsync(500);
		expect(sent("update")).toHaveLength(0);
	});
});

describe("글 작업의 요청과 결과", () => {
	const DRAFT = { id: "e-1", locale: "ko" };

	it("빠진 칸이 있으면 발행하지 않고 빠진 칸을 표시하며 글 설정을 열어 알린다", async () => {
		const fields: Collection["fields"] = { title: { type: "text", label: "제목", required: true } };
		const { session, handlers, ops } = scene(entry(""), { collection: { ...COLLECTION, fields } });
		await session.publish();
		expect({
			ops: ops(),
			missing: session.getState().missing,
			opened: handlers.openSettings.mock.calls.length,
		}).toEqual({
			ops: [],
			missing: ["title"],
			opened: 1,
		});
		expect(handlers.notice.mock.calls[0]?.[0]).toEqual({ kind: "missing", keys: ["title"] });
	});

	it("발행은 준 시각만 보내고, 끝나면 받은 글로 상태를 바꿔 알리며 줄을 비운다", async () => {
		const { session, handlers, invalidate, sent, answer } = scene();
		const live = entry("가", AT + 1, {
			locales: { ko: "published" },
			published_at: new Date(AT + 1).toISOString(),
			published_updated_at: new Date(AT + 1).toISOString(),
		});
		void session.publish();
		await settle();
		expect(session.getState().tasks).toEqual(["publish"]);
		await answer("publish", { value: live });
		await answer("get", { value: live });
		void session.publish("2026-12-01T00:00:00.000Z");
		await answer("publish", { value: live });
		await answer("get", { value: live });
		expect(sent("publish").map(({ input }) => input)).toEqual([
			publicationReview(entry("가")),
			{ ...publicationReview(live), published_at: "2026-12-01T00:00:00.000Z" },
		]);
		expect([session.getState().entry, session.getState().tasks]).toEqual([live, []]);
		expect([kindsOf(handlers), invalidate.mock.calls.length]).toEqual([["published", "published"], 2]);
	});

	it("회귀: 발행 응답에서 거른 필드는 편집 초안을 대체하지 않고 실제 작업본만 받는다", async () => {
		const cover = "media-ref";
		const original = entry("가", AT, { fields: { title: "가", cover } });
		const { session, answer, sent } = scene(original);
		const publishing = session.publish();
		const projected = entry("가", AT, { locales: { ko: "published" } });
		await answer("publish", { value: projected });
		await answer("get", {
			value: {
				...original,
				locales: { ko: "published" },
				published_at: projected.published_at,
				published_updated_at: projected.published_updated_at,
				published_version: projected.published_version,
			},
		});
		await publishing;
		retitle(session, "다른 제목");
		const saving = session.save();
		await answer("update", { value: entry("다른 제목", AT + 1, { fields: { title: "다른 제목", cover } }) });
		await saving;
		expect(sent("update")[0]?.input.fields).toEqual({ title: "다른 제목", cover });
	});

	it("회귀: 발행 뒤 작업본 읽기가 실패해도 옛 저장 기준을 보내고 다른 세션이 고쳤다면 기존 충돌 창을 기다린다", async () => {
		const original = entry("가", AT, { fields: { title: "가", cover: "media-ref" } });
		const { session, answer, sent, handlers, invalidate } = scene(original);
		const publishing = session.publish();
		const projected = entry("다른 글", AT + 5_000, { locales: { ko: "published" } });
		await answer("publish", { value: projected });
		await answer("get", { error: new AdminClientError("INTERNAL_ERROR", "읽기 실패") });
		await publishing;
		expect([
			session.getState().draft.fields,
			session.getState().entry.updated_at,
			session.getState().entry.locales.ko,
		]).toEqual([original.fields, original.updated_at, "published"]);
		expect([kindsOf(handlers), invalidate.mock.calls.length]).toEqual([["published"], 1]);
		retitle(session, "내가 이어서 고친 제목");
		await vi.advanceTimersByTimeAsync(100);
		expect(updatesOf(sent)).toEqual([["내가 이어서 고친 제목", original.version]]);
		await answer("update", { error: conflict() });
		const latest = { ...projected, fields: { title: "다른 글", cover: "media-ref" } };
		await answer("get", { value: latest });
		expect(session.getState().conflict?.latestEntry).toEqual(latest);
		expect(session.getState().draft.fields).toEqual({ title: "내가 이어서 고친 제목", cover: "media-ref" });
		await vi.advanceTimersByTimeAsync(1_000);
		expect(sent("update")).toHaveLength(1);
	});

	it("회귀: 발행 뒤 읽기가 실패해도 다른 곳에서 고치지 않았다면 다음 자동 저장은 정상으로 끝난다", async () => {
		const { session, answer, sent, ops } = scene();
		const publishing = session.publish();
		const live = entry("가", AT, { locales: { ko: "published" } });
		await answer("publish", { value: live });
		await answer("get", { error: new AdminClientError("INTERNAL_ERROR", "읽기 실패") });
		await publishing;
		retitle(session, "내 제목");
		await vi.advanceTimersByTimeAsync(100);
		expect(ops()).toEqual(["publish", "get", "update"]);
		await answer("update", { value: entry("내 제목", AT + 1, { locales: { ko: "changed" } }) });
		expect(updatesOf(sent)).toEqual([["내 제목", live.version]]);
		expect(session.getState().saved.fields.title).toBe("내 제목");
		expect(session.getState().conflict).toBeNull();
	});

	it("회귀: 발행 뒤 읽기가 실패해도 무효화한 작업본을 받으면 깨끗한 초안은 실제 최신본으로 갱신된다", async () => {
		const { session, answer, sent, queryClient, client } = scene();
		const publishing = session.publish();
		const latest = entry("다른 글", AT + 1, { locales: { ko: "published" } });
		await answer("publish", { value: latest });
		await answer("get", { error: new AdminClientError("INTERNAL_ERROR", "읽기 실패") });
		await publishing;
		expect(session.getState().draft.fields.title).toBe("가");
		const key = entryQueries.detail(client, latest.id, latest.locale).queryKey;
		session.receive(queryClient.setQueryData(key, latest) as Entry, key);
		expect(session.getState().draft.fields.title).toBe("다른 글");
		retitle(session, "내 제목");
		const saving = session.save();
		await answer("update", { value: entry("내 제목", AT + 2) });
		await saving;
		expect(updatesOf(sent)).toEqual([["내 제목", latest.version]]);
	});

	it("발행 취소는 이 언어만 내리고, 끝나면 `true`와 함께 상태를 바꿔 알린다", async () => {
		const { session, handlers, invalidate, sent, answer } = scene();
		const down = entry("가", AT + 1);
		const done = session.unpublish();
		await answer("unpublish", { value: down });
		expect([await done, sent("unpublish")[0]?.input, session.getState().entry]).toEqual([
			true,
			publicationReview(entry("가")),
			down,
		]);
		expect([kindsOf(handlers), invalidate.mock.calls.length]).toEqual([["unpublished"], 1]);
	});

	it("되돌리기는 발행본의 내용을 최신 작업본의 시각으로 덮어쓰고, 걸려 있던 자동 저장 없이 본문을 새로 연다", async () => {
		const body = (id: string) => ({ body: { blocks: [{ id, type: "paragraph", content: [] }] } });
		const { session, handlers, invalidate, sent, answer } = scene(entry("가", AT, body("mine")), { hasBody: true });
		const done = session.revert();
		await settle();
		retitle(session, "버릴 글");
		await answer("get", { value: entry("가", AT + 5, body("mine")) });
		await answer("get", { value: entry("발행한 제목", AT, { slug: "live", ...body("live") }) });
		await answer("update", { value: entry("발행한 제목", AT + 6, { slug: "live", ...body("live") }) });
		await vi.advanceTimersByTimeAsync(500);
		expect(sent("get").map(({ input }) => input)).toEqual([
			{ ...DRAFT, draft: true },
			{ ...DRAFT, draft: false },
		]);
		expect(sent("update").map(({ input }) => input)).toEqual([
			{
				...DRAFT,
				slug: "live",
				fields: { title: "발행한 제목" },
				...body("live"),
				expected_version: versionAt(AT + 5),
			},
		]);
		const { draft, docVersion } = session.getState();
		expect([await done, draft.fields.title, docVersion]).toEqual([true, "발행한 제목", 1]);
		expect([kindsOf(handlers), invalidate.mock.calls.length]).toEqual([["reverted"], 1]);
	});

	it("회귀: 되돌리기의 저장이 충돌로 거절되면 초안을 그대로 두고 오류를 알린다", async () => {
		const { session, handlers, answer } = scene();
		const done = session.revert();
		await settle();
		retitle(session, "나");
		await answer("get", { value: entry("가") });
		await answer("get", { value: entry("발행한 제목") });
		await answer("update", { error: conflict() });
		expect([await done, session.getState().draft.fields.title, kindsOf(handlers)]).toEqual([false, "나", ["error"]]);
	});

	it("복제는 고친 글을 먼저 저장하고 복제하며, 휴지통은 보낸 뒤 나갈 때 묻지 않는다", async () => {
		const copying = scene();
		retitle(copying.session, "나");
		void copying.session.duplicate();
		await copying.answer("update", { value: entry("나", AT + 1) });
		await copying.answer("duplicate", { value: entry("나", AT, { id: "e-2" }) });
		expect([copying.ops(), copying.sent("duplicate")[0]?.input, kindsOf(copying.handlers)]).toEqual([
			["update", "duplicate"],
			{ id: "e-1" },
			["duplicated"],
		]);

		const trashing = scene();
		retitle(trashing.session, "나");
		const done = trashing.session.trash();
		await trashing.answer("trash", { value: undefined });
		expect([await done, trashing.sent("trash")[0]?.input, trashing.session.losesWork()]).toEqual([
			true,
			{ id: "e-1" },
			false,
		]);
		expect(trashing.invalidate.mock.calls.map(([arg]) => arg?.queryKey)).toEqual([["entries"], ["trash"]]);
	});

	it("회귀: 서버가 거절한 작업은 `false`로 끝나 오류를 알리고, 줄이 비어 다음 작업을 받는다", async () => {
		const refused = new AdminClientError("INTERNAL_ERROR", "실패");
		const runs = [
			{ op: "unpublish", run: (s: EditorSession) => s.unpublish() },
			{ op: "trash", run: (s: EditorSession) => s.trash() },
		];
		for (const { op, run } of runs) {
			const { session, handlers, sent, answer } = scene();
			const done = run(session);
			await answer(op, { error: refused });
			expect([await done, handlers.notice.mock.calls[0]?.[0]]).toEqual([false, { kind: "error", error: refused }]);
			void run(session);
			await settle();
			expect(sent(op)).toHaveLength(2);
		}
	});

	it("미리보기는 고친 글을 저장한 뒤 저장된 글을 돌려준다", async () => {
		const { session, answer } = scene();
		const untouched = session.preview();
		await settle();
		expect((await untouched)?.id).toBe("e-1");
		retitle(session, "나");
		const ready = session.preview();
		const saved = entry("나", AT + 1);
		await answer("update", { value: saved });
		expect(await ready).toBe(saved);
	});
});

describe("동시 수정 충돌에서 고르기", () => {
	/** 저장이 충돌로 거절되어 충돌 창이 열린 세션. */
	async function conflicted() {
		const opened = scene();
		retitle(opened.session, "내 글");
		void opened.session.save();
		await opened.answer("update", { error: conflict() });
		await opened.answer("get", { value: entry("다른 곳", AT + 5_000) });
		return opened;
	}

	it("충돌을 가리려고 다시 읽는 것은 이 언어의 작업본이다", async () => {
		const { session, sent } = await conflicted();
		expect(sent("get")[0]?.input).toEqual({ id: "e-1", locale: "ko", draft: true });
		expect(session.getState().conflict?.latestEntry.fields.title).toBe("다른 곳");
	});

	it("최신본을 고르면 요청 없이 초안을 최신본으로 바꾸고 창을 닫으며, 자동 저장이 덮어쓰지 않는다", async () => {
		const { session, handlers, sent } = await conflicted();
		retitle(session, "더 고침");
		session.loadLatest();
		await vi.advanceTimersByTimeAsync(500);
		const { conflict: dialog, draft } = session.getState();
		expect({ dialog, title: draft.fields.title, updates: sent("update").length, notices: kindsOf(handlers) }).toEqual({
			dialog: null,
			title: "다른 곳",
			updates: 1,
			notices: ["resolved"],
		});
	});

	it("내 글을 고르면 최신본의 시각으로 다시 저장하고, 저장되면 창을 닫는다", async () => {
		const { session, handlers, sent, answer } = await conflicted();
		const kept = session.keepMine();
		await settle();
		expect([session.getState().conflict !== null, session.getState().tasks]).toEqual([true, ["save"]]);
		await answer("update", { value: entry("내 글", AT + 6_000) });
		await kept;
		expect(updatesOf(sent)).toEqual([
			["내 글", versionAt(AT)],
			["내 글", versionAt(AT + 5_000)],
		]);
		expect([session.getState().conflict, kindsOf(handlers)]).toEqual([null, ["resolved"]]);
	});

	it("회귀: 내 글로 다시 저장하는 사이 또 고쳐졌으면 창을 닫지 않고 새 최신본을 보인다", async () => {
		const { session, handlers, answer } = await conflicted();
		void session.keepMine();
		await answer("update", { error: conflict() });
		await answer("get", { value: entry("또 다른 곳", AT + 9_000) });
		expect([session.getState().conflict?.latestEntry.fields.title, kindsOf(handlers)]).toEqual(["또 다른 곳", []]);
	});

	it("충돌 창이 없으면 고르기는 아무 일도 하지 않는다", async () => {
		const { session, handlers, ops } = scene();
		retitle(session, "나");
		session.loadLatest();
		await session.keepMine();
		expect([session.getState().draft.fields.title, ops(), kindsOf(handlers)]).toEqual(["나", [], []]);
	});

	it("회귀: 작업본이 그대로인데 거절되면 주소 중복으로 알리고 충돌 창을 열지 않는다", async () => {
		const { session, handlers, answer } = scene();
		retitle(session, "나");
		void session.save();
		await answer("update", { error: conflict() });
		await answer("get", { value: entry("가") });
		expect([session.getState().conflict, session.getState().slugTaken, kindsOf(handlers)]).toEqual([
			null,
			true,
			["slugTaken"],
		]);
		expect(handlers.openSettings).toHaveBeenCalledTimes(1);
	});
});

describe("화면에 붙고 떨어지기", () => {
	it("한 번도 붙지 않은 세션은 고쳐도 알리지 않고 자동 저장도 하지 않는다", async () => {
		const { session, sent } = scene(entry("가"), { attach: false });
		const listener = vi.fn();
		session.subscribe(listener);
		retitle(session, "나");
		await vi.advanceTimersByTimeAsync(500);
		expect([listener.mock.calls.length, session.losesWork(), sent("update")]).toEqual([0, false, []]);
	});

	it("떨어져 있거나 구독을 끊은 뒤에는 알리지 않고, 붙으면 그사이 바뀐 것을 바로 알린다", () => {
		const { session } = scene();
		const listener = vi.fn();
		const stop = session.subscribe(listener);
		session.detach();
		retitle(session, "나");
		const detached = listener.mock.calls.length;
		session.attach();
		const attached = listener.mock.calls.length;
		stop();
		retitle(session, "다");
		expect([detached, attached, listener.mock.calls.length]).toEqual([0, 1, 1]);
	});

	it("떨어져 있는 동안 고친 글은 잃을 것이 있다고 묻지 않고, 다시 붙으면 자동 저장이 나간다", async () => {
		const { session, sent } = scene();
		session.detach();
		retitle(session, "나");
		await vi.advanceTimersByTimeAsync(500);
		const away = [session.losesWork(), sent("update").length];
		session.attach();
		await vi.advanceTimersByTimeAsync(100);
		expect([away, session.losesWork(), sent("update").length]).toEqual([[false, 0], true, 1]);
	});

	it("첫 저장이 끝나기 전에 떠난 새 글은 만들어지지만 화면을 그 글로 옮기지 않는다", async () => {
		const { session, handlers, sent, answer } = scene(entry("", AT, { id: "new" }));
		const saved = session.save();
		await settle();
		session.detach();
		await answer("create", { value: entry("", AT, { id: "e-9" }) });
		expect([await saved, sent("create").length, handlers.created.mock.calls.length]).toEqual([null, 1, 0]);
	});

	it("있는 글의 저장은 새 글이 된 것으로 알리지 않고, 저장이 끝나면 저장 중 표시가 꺼진다", async () => {
		const { session, handlers, answer } = scene();
		retitle(session, "나");
		void session.save();
		await settle();
		const during = session.getState().sending;
		await answer("update", { value: entry("나", AT + 1) });
		expect([during, session.getState().sending, session.getState().tasks, handlers.created.mock.calls]).toEqual([
			true,
			false,
			[],
			[],
		]);
	});

	it("고칠 때마다 자동 저장을 미뤄 마지막으로 고친 뒤 한 번만 보낸다", async () => {
		const { session, sent } = scene();
		for (const title of ["나", "다", "라"]) {
			retitle(session, title);
			await vi.advanceTimersByTimeAsync(60);
		}
		const typing = sent("update").length;
		await vi.advanceTimersByTimeAsync(500);
		expect([typing, updatesOf(sent).map(([title]) => title)]).toEqual([0, ["라"]]);
	});

	it("붙어 있는 동안에는 고칠 때마다 알린다", () => {
		const { session } = scene();
		const listener = vi.fn();
		session.subscribe(listener);
		retitle(session, "나");
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it("글을 고치지 않았어도 파일을 올리는 중이면 나갈 때 잃는 것이 있다", () => {
		const { session } = scene();
		const before = session.losesWork();
		session.uploadTracker.started("u-1");
		expect([before, session.losesWork()]).toEqual([false, true]);
	});

	it("발행본을 보는 동안 초안이 바뀌어도 자동 저장을 걸지 않는다", async () => {
		const { session, sent } = scene();
		session.pauseAutosave();
		retitle(session, "나");
		await vi.advanceTimersByTimeAsync(500);
		expect(sent("update")).toHaveLength(0);
	});

	it("고친 것이 없는 글의 저장은 요청 없이 지금 글을 돌려준다", async () => {
		const start = entry("가");
		const { session, ops } = scene(start);
		expect([await session.save(), ops()]).toEqual([start, []]);
	});

	it("회귀: 화면을 떠난 뒤 저장이 주소 중복으로 거절되어도 글 설정을 열거나 알리지 않는다", async () => {
		const { session, handlers, answer } = scene();
		retitle(session, "나");
		void session.save();
		await settle();
		session.detach();
		await answer("update", { error: conflict() });
		await answer("get", { value: entry("가") });
		expect([session.getState().slugTaken, handlers.openSettings.mock.calls, kindsOf(handlers)]).toEqual([true, [], []]);
	});
});

describe("글의 언어 작업", () => {
	const english = (title: string, at = AT, change: Partial<Entry> = {}) =>
		entry(title, at, { locale: "en", ...change });

	it("회귀: 원문 언어로 바꾸는 사이 다른 곳에서 고친 글은 깨끗한 초안에 반영하며 다음 저장의 기준이 된다", async () => {
		const { session, sent, answer } = scene(english("Hello"));
		const changing = session.setSourceLocale();
		const elsewhere = english("Elsewhere", AT + 5_000, { source_locale: "en" });
		await answer("setSourceLocale", { value: elsewhere });
		expect([await changing, session.getState().entry.source_locale, session.getState().draft.fields.title]).toEqual([
			true,
			"en",
			"Elsewhere",
		]);
		retitle(session, "Mine");
		const saving = session.save();
		await answer("update", { value: english("Mine", AT + 6_000, { source_locale: "en" }) });
		await saving;
		expect([updatesOf(sent), session.getState().conflict, session.getState().draft.fields.title]).toEqual([
			[["Mine", elsewhere.version]],
			null,
			"Mine",
		]);
	});

	it("회귀: 언어를 지우면 그 언어의 캐시만 버린다", async () => {
		const { session, queryClient, answer } = scene(english("Hello"));
		const keyOf = (locale?: string) => entryQueries.detail({} as AdminClient, "e-1", locale).queryKey;
		for (const locale of ["en", "ko", undefined]) queryClient.setQueryData(keyOf(locale), entry("캐시"));
		const removing = session.removeLocale();
		await answer("removeLocale", { value: { id: "e-1", locale: "en" } });
		const held = ["en", "ko", undefined].map((locale) => queryClient.getQueryData(keyOf(locale)) !== undefined);
		expect([await removing, held]).toEqual(["ko", [false, true, true]]);
	});
});

it("ADM-EDT-68 발행·취소 뒤 늦게 전달된 조회는 현재 발행 상태를 되돌리지 않는다", async () => {
	for (const operation of ["publish", "unpublish"] as const) {
		const date = new Date(AT).toISOString();
		const beforePublished = operation === "unpublish";
		const working = entry("가", AT, {
			version: "v1:4:9007199254740993",
			published_version: beforePublished ? "v1:4:9007199254740994" : null,
			published_at: beforePublished ? date : null,
			published_updated_at: beforePublished ? date : null,
			locales: { ko: beforePublished ? "published" : "draft" },
		});
		const completed = {
			...working,
			published_version: beforePublished ? null : "v1:4:9007199254740995",
			published_at: beforePublished ? null : date,
			published_updated_at: beforePublished ? null : date,
			locales: { ko: beforePublished ? "draft" : "published" } as Entry["locales"],
		};
		const { session, queryClient, client, answer } = scene(working);
		const detail = entryQueries.detail(client, working.id, working.locale);
		const cacheEntry = () => {
			const data = queryClient.getQueryData<Entry>(detail.queryKey);
			if (!data) throw new Error("현재 조회의 캐시 결과가 필요하다");
			return data;
		};
		try {
			// Query의 읽기는 정상적으로 끝났지만 React effect의 전달은 뒤로 미뤄진 경우를 재현한다.
			const previousRead = queryClient.fetchQuery(detail);
			await answer("get", { value: working });
			await previousRead;
			const delayedDelivery = cacheEntry();
			const action = operation === "publish" ? session.publish() : session.unpublish();
			await answer(operation, {
				value: operation === "publish" ? { ...completed, version: completed.published_version } : completed,
			});
			if (operation === "publish") await answer("get", { value: completed });
			await action;
			session.receive(delayedDelivery, detail.queryKey);
			const afterLate = session.getState();
			const review = session.reviewPublication();
			// ADM-EDT-68.1
			expect({
				state: afterLate.entry.locales.ko,
				work: afterLate.entry.version,
				live: afterLate.entry.published_version,
				review,
			}).toEqual({
				state: completed.locales.ko,
				work: working.version,
				live: completed.published_version,
				review: {
					id: working.id,
					locale: working.locale,
					expected_version: working.version,
					expected_published_version: completed.published_version,
				},
			});
			// 이후 실제 query에서 돌아온 반대 발행 상태는 적용하면서 미저장 입력은 그대로 둔다.
			session.pauseAutosave();
			retitle(session, "내 미저장 제목");
			const later = {
				...working,
				published_version: beforePublished ? "v1:4:9007199254740996" : null,
			};
			const currentRead = queryClient.fetchQuery(detail);
			await answer("get", { value: later });
			await currentRead;
			session.receive(cacheEntry(), detail.queryKey);
			const afterCurrent = session.getState();
			// 이어서 실제 외부 작업본 수정이 조회되면 기존 충돌 처리 규칙을 사용해야 한다.
			const laterDraft = { ...later, version: "v1:4:9007199254740997", fields: { title: "외부 제목" } };
			const changedRead = queryClient.fetchQuery(detail);
			await answer("get", { value: laterDraft });
			await changedRead;
			session.receive(cacheEntry(), detail.queryKey);
			const conflicted = session.getState();
			// ADM-EDT-68.2
			expect({
				state: afterCurrent.entry.locales.ko,
				live: afterCurrent.entry.published_version,
				local: afterCurrent.draft.fields.title,
				conflict: conflicted.conflict?.latestEntry.fields.title,
				kept: conflicted.draft.fields.title,
			}).toEqual({
				state: later.locales.ko,
				live: later.published_version,
				local: "내 미저장 제목",
				conflict: "외부 제목",
				kept: "내 미저장 제목",
			});
		} finally {
			session.detach();
			queryClient.clear();
		}
	}
});

it("회귀: 발행·취소 정상 완료 뒤 아직 진행 중인 이전 query 응답도 캐시를 되돌릴 수 없다", async () => {
	for (const operation of ["publish", "unpublish"] as const) {
		const date = new Date(AT).toISOString();
		const beforePublished = operation === "unpublish";
		const before = entry("가", AT, {
			version: "v1:4:9007199254740993",
			published_version: beforePublished ? "v1:4:9007199254740994" : null,
			published_at: beforePublished ? date : null,
			published_updated_at: beforePublished ? date : null,
			locales: { ko: beforePublished ? "published" : "draft" },
		});
		const completed = {
			...before,
			published_version: beforePublished ? null : "v1:4:9007199254740995",
			published_at: beforePublished ? null : date,
			published_updated_at: beforePublished ? null : date,
			locales: { ko: beforePublished ? "draft" : "published" } as Entry["locales"],
		};
		const { session, queryClient, client, answer } = scene(before);
		const detail = entryQueries.detail(client, before.id, before.locale);
		try {
			queryClient.setQueryData(detail.queryKey, before);
			const older = queryClient.fetchQuery(detail).catch(() => null);
			const action = operation === "publish" ? session.publish() : session.unpublish();
			await answer(operation, {
				value: operation === "publish" ? { ...completed, version: completed.published_version } : completed,
			});
			// 발행의 직접 작업본 확인은 먼저 시작한 query보다 뒤에 출발한다. 뒤쪽 응답을 먼저 전달한다.
			if (operation === "publish") await answer("get", { value: completed }, 1);
			await action;
			// 오래된 네트워크 요청은 취소를 무시하고 나중에 답하는 교통 경계도 재현한다.
			await answer("get", { value: before });
			await older;
			const current = queryClient.getQueryData<Entry>(detail.queryKey);
			if (!current) throw new Error("현재 query snapshot이 필요하다");
			session.receive(current, detail.queryKey);
			expect({
				cache: current.published_version,
				state: session.getState().entry.locales.ko,
				reviewed: session.reviewPublication().expected_published_version,
			}).toEqual({
				cache: completed.published_version,
				state: completed.locales.ko,
				reviewed: completed.published_version,
			});
		} finally {
			session.detach();
			queryClient.clear();
		}
	}
});

describe("응답을 확인하지 못한 기존 글 저장", () => {
	async function failed(first = scene(), error: unknown = uncertain()) {
		retitle(first.session, "중간값");
		await vi.advanceTimersByTimeAsync(100);
		await first.answer("update", { error });
		return first;
	}

	it("ADM-EDT-72 기존 글 자동 저장 복구는 서버가 다시 응답할 때까지 간격을 두고 확인하되 명시적 거절·세션 수명을 지킨다", async () => {
		const offline = await failed();
		const beforeChecks: number[] = [];
		const afterChecks: number[] = [];
		for (const delay of [1000, 2000, 4000, 8000, 15000, 30000, 30000, 30000]) {
			await vi.advanceTimersByTimeAsync(delay - 1);
			retitle(offline.session, `오프라인 입력 ${delay}`);
			beforeChecks.push(offline.sent("get").length);
			await vi.advanceTimersByTimeAsync(1);
			afterChecks.push(offline.sent("get").length);
			await offline.answer("get", { error: uncertain() });
		}
		// 확인은 성공했지만 복구 쓰기 응답이 다시 불명이어도 이미 도달한 최대 간격을 유지한다.
		await vi.advanceTimersByTimeAsync(30_000);
		await offline.answer("get", { value: entry("가") });
		await offline.answer("update", { error: uncertain() });
		await vi.advanceTimersByTimeAsync(29_999);
		const retryBefore = offline.sent("get").length;
		await vi.advanceTimersByTimeAsync(1);
		const retryAfter = offline.sent("get").length;
		await offline.answer("get", { error: uncertain() });
		offline.session.detach();
		const afterOutages = [];
		for (const duration of [5_000, 12_000, 30_000, 120_000]) {
			const start = Date.now() + 100;
			const r = httpScene((method) => {
				if (Date.now() < start + duration) return new Response("<offline>", { status: 502 });
				return Response.json(method === "GET" ? entry("가") : entry("마지막 입력", AT + 1));
			});
			retitle(r.session, "처음 입력");
			await vi.advanceTimersByTimeAsync(100);
			retitle(r.session, "마지막 입력");
			for (const delay of [1000, 2000, 4000, 8000, 15000, 30000, 30000, 30000]) {
				await vi.advanceTimersByTimeAsync(delay);
				if (saveStatus(r.session.getState()) === "saved") break;
			}
			afterOutages.push({ at: Date.now() - start, patches: r.patches, status: saveStatus(r.session.getState()) });
			r.session.detach();
		}
		// ADM-EDT-72.1
		expect({ beforeChecks, afterChecks, retryBefore, retryAfter, afterOutages }).toEqual({
			beforeChecks: [0, 1, 2, 3, 4, 5, 6, 7],
			afterChecks: [1, 2, 3, 4, 5, 6, 7, 8],
			retryBefore: 9,
			retryAfter: 10,
			afterOutages: [7000, 15000, 30000, 120000].map((at) => ({
				at,
				patches: [
					["처음 입력", versionAt(AT)],
					["마지막 입력", versionAt(AT)],
				],
				status: "saved",
			})),
		});
		// ADM-EDT-72.2
		expect(offline.sent("update")).toHaveLength(2);

		const refused = await failed(scene(), new AdminClientError("BAD_REQUEST", "거절"));
		await vi.advanceTimersByTimeAsync(120_000);
		const rejectedRecovery = await failed();
		await vi.advanceTimersByTimeAsync(1000);
		await rejectedRecovery.answer("get", { value: entry("가") });
		await rejectedRecovery.answer("update", { error: new AdminClientError("BAD_REQUEST", "거절") });
		await vi.advanceTimersByTimeAsync(120_000);
		// ADM-EDT-72.3
		expect({
			initial: refused.ops(),
			recovery: rejectedRecovery.ops(),
			unknown: rejectedRecovery.session.getState().unconfirmed?.version,
			status: saveStatus(rejectedRecovery.session.getState()),
		}).toEqual({
			initial: ["update"],
			recovery: ["update", "get", "update"],
			unknown: versionAt(AT),
			status: "unsaved",
		});

		const partial = { id: "e-1", collection: "posts", locale: "ko", version: versionAt(AT + 1) };
		const uncertainResponses = [
			() => Response.json({ error: { code: "INTERNAL_ERROR", message: "응답 불명" } }, { status: 500 }),
			() => new Response("<gateway error>", { status: 502 }),
			() => new Response("<malformed success>", { status: 200 }),
			() => Response.json(partial),
		];
		const recovered = [];
		for (const first of uncertainResponses) {
			for (const changed of [false, true]) {
				const r = httpScene((method, ordinal) => {
					if (ordinal === 1) return first();
					if (method === "GET") return Response.json(changed ? entry("마지막 입력", AT + 1) : entry("가"));
					return Response.json(entry("마지막 입력", AT + 1));
				});
				retitle(r.session, "중간값");
				await vi.advanceTimersByTimeAsync(100);
				retitle(r.session, "마지막 입력");
				await vi.advanceTimersByTimeAsync(1000);
				await vi.advanceTimersByTimeAsync(120_000);
				recovered.push({
					methods: [...r.methods],
					lastPatch: r.patches.at(-1),
					acknowledged: r.saved.mock.calls.length,
					status: saveStatus(r.session.getState()),
					conflict: r.session.getState().conflict?.latestEntry.version ?? null,
					local: r.session.getState().draft.fields.title,
				});
				r.session.detach();
			}
		}
		// ADM-EDT-72.4
		expect(recovered).toEqual(
			uncertainResponses.flatMap(() => [
				{
					methods: ["PATCH", "GET", "PATCH"],
					lastPatch: ["마지막 입력", versionAt(AT)],
					acknowledged: 1,
					status: "saved",
					conflict: null,
					local: "마지막 입력",
				},
				{
					methods: ["PATCH", "GET"],
					lastPatch: ["중간값", versionAt(AT)],
					acknowledged: 0,
					status: "unsaved",
					conflict: versionAt(AT + 1),
					local: "마지막 입력",
				},
			]),
		);

		const stopped = [];
		for (const stop of [
			(s: EditorSession) => s.pauseAutosave(),
			(s: EditorSession) => s.discard(),
			(s: EditorSession) => s.detach(),
		]) {
			const r = await failed();
			await vi.advanceTimersByTimeAsync(1000);
			stop(r.session);
			await r.answer("get", { value: entry("가") });
			await vi.advanceTimersByTimeAsync(120_000);
			stopped.push(r.ops());
			r.session.detach();
		}
		const resumed = await failed();
		await vi.advanceTimersByTimeAsync(1000);
		resumed.session.pauseAutosave();
		resumed.session.resumeAutosave();
		await resumed.answer("get", { value: entry("가") });
		const resumedOps = [...resumed.ops()];
		await vi.advanceTimersByTimeAsync(2000);
		await resumed.answer("get", { value: entry("가") });
		await resumed.answer("update", { value: entry("중간값", AT + 1) });
		await vi.advanceTimersByTimeAsync(120_000);
		// ADM-EDT-72.5
		expect({ stopped, resumedOps, final: resumed.ops() }).toEqual({
			stopped: Array.from({ length: 3 }, () => ["update", "get"]),
			resumedOps: ["update", "get"],
			final: ["update", "get", "get", "update"],
		});
		resumed.session.detach();
		const fresh = scene(entry("", AT, { id: "new" }));
		retitle(fresh.session, "새 글");
		await vi.advanceTimersByTimeAsync(100);
		await fresh.answer("create", { error: uncertain() });
		await vi.advanceTimersByTimeAsync(120_000);
		// ADM-EDT-72.6
		expect(fresh.ops()).toEqual(["create"]);

		const connection = new EventTarget();
		vi.stubGlobal("addEventListener", connection.addEventListener.bind(connection));
		vi.stubGlobal("removeEventListener", connection.removeEventListener.bind(connection));
		try {
			const online = await failed();
			await vi.advanceTimersByTimeAsync(300);
			connection.dispatchEvent(new Event("online"));
			connection.dispatchEvent(new Event("online"));
			await settle();
			const immediate = [...online.ops()];
			connection.dispatchEvent(new Event("online"));
			await online.answer("get", { value: entry("가") });
			connection.dispatchEvent(new Event("online"));
			await online.answer("update", { value: entry("중간값", AT + 1) });
			await vi.advanceTimersByTimeAsync(120_000);
			online.session.detach();
			connection.dispatchEvent(new Event("online"));
			await settle();
			// ADM-EDT-72.7
			expect({ immediate, after: online.ops() }).toEqual({
				immediate: ["update", "get"],
				after: ["update", "get", "update"],
			});
		} finally {
			vi.unstubAllGlobals();
		}

		const manualResults = [];
		for (const paused of [false, true]) {
			const r = scene();
			if (paused) r.session.pauseAutosave();
			retitle(r.session, "직접 저장");
			const manual = r.session.save();
			await r.answer("update", { error: uncertain() });
			await manual;
			await vi.advanceTimersByTimeAsync(120_000);
			const before = [...r.ops()];
			retitle(r.session, "다음 입력");
			await vi.advanceTimersByTimeAsync(1000);
			if (!paused) {
				await r.answer("get", { value: entry("가") });
				await r.answer("update", { value: entry("다음 입력", AT + 1) });
			}
			manualResults.push({ before, after: r.ops(), writes: updatesOf(r.sent) });
			r.session.detach();
		}
		// ADM-EDT-72.8
		expect(manualResults).toEqual([
			{
				before: ["update"],
				after: ["update", "get", "update"],
				writes: [
					["직접 저장", versionAt(AT)],
					["다음 입력", versionAt(AT)],
				],
			},
			{ before: ["update"], after: ["update"], writes: [["직접 저장", versionAt(AT)]] },
		]);
	});

	it("ADM-EDT-73 재확인하는 동안 다른 편집이 끼어들어도 원래 저장 기준을 바꾸지 않는다", async () => {
		const r = await failed();
		await vi.advanceTimersByTimeAsync(1000);
		const latest = entry("중간값", AT + 1);
		const key = entryQueries.detail(r.client, latest.id, latest.locale).queryKey;
		r.queryClient.setQueryData(key, latest);
		r.session.receive(latest, key);
		await r.answer("get", { value: entry("가") });
		// ADM-EDT-73.1
		expect(updatesOf(r.sent)).toEqual([
			["중간값", versionAt(AT)],
			["중간값", versionAt(AT)],
		]);
		await r.answer("update", { error: conflict() });
		await r.answer("get", { value: latest });
		await vi.advanceTimersByTimeAsync(20_000);
		// ADM-EDT-73.2
		expect({ writes: r.sent("update").length, saved: saveStatus(r.session.getState()) }).toEqual({
			writes: 2,
			saved: "unsaved",
		});
		// ADM-EDT-73.3
		expect(r.session.getState().conflict?.latestEntry).toEqual(latest);
	});

	it("ADM-EDT-74 응답을 잃은 저장이 진행 중일 때 같은 버전을 읽어도 완료로 판단하지 않는다", async () => {
		async function undone() {
			const r = scene();
			retitle(r.session, "중간값");
			await vi.advanceTimersByTimeAsync(100);
			retitle(r.session, "가");
			await r.answer("update", { error: uncertain() });
			await vi.advanceTimersByTimeAsync(1000);
			await r.answer("get", { value: entry("가") });
			return r;
		}
		const first = await undone();
		// ADM-EDT-74.1
		expect(first.ops()).toEqual(["update", "get"]);
		// ADM-EDT-74.2
		expect({
			status: saveStatus(first.session.getState()),
			needsSave: isDirty(first.session.getState()),
			leave: first.session.losesWork(),
		}).toEqual({ status: "unsaved", needsSave: true, leave: true });
		const explicit = first.session.save();
		await first.answer("get", { value: entry("가") });
		// ADM-EDT-74.3
		expect(updatesOf(first.sent)).toEqual([
			["중간값", versionAt(AT)],
			["가", versionAt(AT)],
		]);
		await first.answer("update", { value: entry("가", AT + 1) });
		await explicit;
		// ADM-EDT-74.4
		expect({ status: saveStatus(first.session.getState()), token: first.session.getState().entry.version }).toEqual({
			status: "saved",
			token: versionAt(AT + 1),
		});
		const second = await undone();
		void second.session.save();
		await second.answer("get", { value: entry("가") });
		await second.answer("update", { error: conflict() });
		await second.answer("get", { value: entry("중간값", AT + 1) });
		// ADM-EDT-74.5
		expect({
			latest: second.session.getState().conflict?.latestEntry.fields.title,
			writes: second.sent("update").length,
		}).toEqual({ latest: "중간값", writes: 2 });
	});

	it("회귀: 복구 확인 중 추가로 친 값으로 저장하고 같은 세션의 다음 발행을 막지 않는다", async () => {
		const r = await failed();
		await vi.advanceTimersByTimeAsync(1000);
		retitle(r.session, "마지막 입력");
		await r.answer("get", { value: entry("가") });
		await r.answer("update", { value: entry("마지막 입력", AT + 1) });
		const done = r.session.publish();
		await r.answer("publish", { value: entry("마지막 입력", AT + 1, { locales: { ko: "published" } }) });
		await r.answer("get", { value: entry("마지막 입력", AT + 1, { locales: { ko: "published" } }) });
		await done;
		expect({ updates: updatesOf(r.sent), publish: r.sent("publish")[0]?.input.expected_version }).toEqual({
			updates: [
				["중간값", versionAt(AT)],
				["마지막 입력", versionAt(AT)],
			],
			publish: versionAt(AT + 1),
		});
	});

	it("회귀: 응답 불명 뒤 기존 비교에서 다시 쓴 응답도 잃으면 그때의 사본을 완료로 선택하지 않는다", async () => {
		const r = await failed();
		await vi.advanceTimersByTimeAsync(1000);
		const newer = entry("다른 곳", AT + 1);
		await r.answer("get", { value: newer });
		void r.session.keepMine();
		await r.answer("update", { error: uncertain() });
		r.session.loadLatest();
		expect({
			dirty: isDirty(r.session.getState()),
			base: r.session.getState().unconfirmed?.version,
			draft: r.session.getState().draft.fields.title,
		}).toEqual({ dirty: true, base: newer.version, draft: "중간값" });
	});
	it("회귀: 복구 쓰기가 진행 중일 때 추가로 친 내용도 성공 응답 뒤 정상 자동 저장으로 이어 간다", async () => {
		const r = await failed();
		await vi.advanceTimersByTimeAsync(1000);
		await r.answer("get", { value: entry("가") });
		retitle(r.session, "복구 쓰기 뒤 입력");
		await r.answer("update", { value: entry("중간값", AT + 1) });
		await vi.advanceTimersByTimeAsync(100);
		await r.answer("update", { value: entry("복구 쓰기 뒤 입력", AT + 2) });
		expect(updatesOf(r.sent)).toEqual([
			["중간값", versionAt(AT)],
			["중간값", versionAt(AT)],
			["복구 쓰기 뒤 입력", versionAt(AT + 1)],
		]);
	});
	function httpScene(
		respond: (method: string | undefined, ordinal: number) => Response,
		start = entry("가"),
		hasBody = false,
	) {
		const methods: (string | undefined)[] = [];
		const patches: unknown[][] = [];
		const client = createHttpAdminClient({
			fetch: async (_url, init) => {
				methods.push(init?.method);
				if (init?.method === "PATCH" && typeof init.body === "string") {
					const input = JSON.parse(init.body);
					patches.push([input.fields.title, input.expected_version]);
				}
				return respond(init?.method, methods.length);
			},
		});
		const notices = vi.fn();
		const saved = vi.fn();
		const queryClient = new QueryClient();
		const session = createEditorSession({
			client,
			queryClient,
			collectionKey: "posts",
			collection: { ...COLLECTION, body: hasBody },
			hasBody,
			entry: start,
			autosaveDelayMs: 100,
			handlers: { current: { created: vi.fn(), openSettings: vi.fn(), notice: notices, captureOwnSave: () => saved } },
		});
		session.attach();
		return { methods, patches, session, notices, saved, queryClient, client };
	}

	it("회귀: 저장 성공 JSON이 일부만 왔거나 본문이 누락되면 확인된 저장으로 보지 않는다", async () => {
		const partial = { id: "e-1", locale: "ko", collection: "posts", version: versionAt(AT + 1) };
		const cases = [
			{ value: partial, start: entry("가"), hasBody: false },
			{ value: { ...entry("나", AT + 1), fields: null }, start: entry("가"), hasBody: false },
			{ value: entry("나", AT + 1), start: entry("가", AT, { body: { blocks: [] } }), hasBody: true },
			{
				value: { ...entry("나", AT + 1), body: { blocks: [null] } },
				start: entry("가", AT, { body: { blocks: [] } }),
				hasBody: true,
			},
		];
		const results = [];
		for (const { value, start, hasBody } of cases) {
			const r = httpScene(() => Response.json(value), start, hasBody);
			retitle(r.session, "나");
			await vi.advanceTimersByTimeAsync(100);
			await vi.advanceTimersByTimeAsync(20_000);
			const state = r.session.getState();
			results.push({
				methods: r.methods,
				status: saveStatus(state),
				retained: state.draft.fields.title,
				version: state.entry.version,
				leave: r.session.losesWork(),
				ownAcks: r.saved.mock.calls.length,
				token: state.unconfirmed?.version,
			});
			r.session.detach();
		}
		expect(results).toEqual(
			cases.map(() => ({
				methods: ["PATCH", "GET", "GET", "GET", "GET"],
				status: "unsaved",
				retained: "나",
				version: versionAt(AT),
				leave: true,
				ownAcks: 0,
				token: versionAt(AT),
			})),
		);
	});

	it("회귀: 복구 GET의 일부 JSON은 예전 버전·새 버전 어느 쪽도 재쓰기나 비교의 근거가 되지 않는다", async () => {
		const partial = (at: number) => ({ id: "e-1", collection: "posts", locale: "ko", version: versionAt(at) });
		const r = httpScene((_method, ordinal) => {
			if (ordinal === 1) throw new TypeError("fetch failed");
			if (ordinal === 2) return Response.json(partial(AT));
			if (ordinal === 3) return Response.json(partial(AT + 1));
			return Response.json(entry("다른 곳", AT + 1));
		});
		retitle(r.session, "나");
		await vi.advanceTimersByTimeAsync(100);
		await vi.advanceTimersByTimeAsync(1000);
		await vi.advanceTimersByTimeAsync(2000);
		const before = {
			methods: [...r.methods],
			conflict: r.session.getState().conflict,
			status: saveStatus(r.session.getState()),
			token: r.session.getState().unconfirmed?.version,
		};
		await vi.advanceTimersByTimeAsync(4000);
		expect({
			before,
			methods: r.methods,
			latest: r.session.getState().conflict?.latestEntry.fields.title,
			acknowledgments: r.saved.mock.calls.length,
		}).toEqual({
			before: { methods: ["PATCH", "GET", "GET"], conflict: null, status: "unsaved", token: versionAt(AT) },
			methods: ["PATCH", "GET", "GET", "GET"],
			latest: "다른 곳",
			acknowledgments: 0,
		});
	});

	it("회귀: 미확인 저장 중 일반 조회가 일부 JSON을 돌려줘도 충돌에 넣지 않고 유효한 확인으로 이어 간다", async () => {
		const results = [];
		for (const changed of [false, true]) {
			const r = httpScene((method, ordinal) => {
				if (ordinal === 1) return new Response("<gateway error>", { status: 502 });
				if (ordinal === 2)
					return Response.json({ id: "e-1", collection: "posts", locale: "ko", version: versionAt(AT + 1) });
				if (method === "GET") return Response.json(changed ? entry("다른 곳", AT + 1) : entry("가"));
				return Response.json(entry("나", AT + 1));
			});
			retitle(r.session, "나");
			await vi.advanceTimersByTimeAsync(100);
			const detail = entryQueries.detail(r.client, "e-1", "ko");
			const partial = await r.queryClient.fetchQuery(detail);
			r.session.receive(partial, detail.queryKey);
			const before = {
				status: saveStatus(r.session.getState()),
				conflict: r.session.getState().conflict,
				methods: [...r.methods],
			};
			await vi.advanceTimersByTimeAsync(1000);
			results.push({
				before,
				methods: r.methods,
				status: saveStatus(r.session.getState()),
				conflict: r.session.getState().conflict?.latestEntry.fields.title ?? null,
				local: r.session.getState().draft.fields.title,
			});
			r.session.detach();
			r.queryClient.clear();
		}
		expect(results).toEqual([
			{
				before: { status: "unsaved", conflict: null, methods: ["PATCH", "GET"] },
				methods: ["PATCH", "GET", "GET", "PATCH"],
				status: "saved",
				conflict: null,
				local: "나",
			},
			{
				before: { status: "unsaved", conflict: null, methods: ["PATCH", "GET"] },
				methods: ["PATCH", "GET", "GET"],
				status: "unsaved",
				conflict: "다른 곳",
				local: "나",
			},
		]);
	});

	it("회귀: 복구 쓰기가 충돌한 뒤 일부 최신본 응답이면 비교에 넣지 않고 미확인 입력을 지킨다", async () => {
		const r = httpScene((_method, ordinal) => {
			if (ordinal === 1) throw new TypeError("fetch failed");
			if (ordinal === 2) return Response.json(entry("가"));
			if (ordinal === 3) return Response.json({ error: { code: "CONFLICT", message: "다른 저장" } }, { status: 409 });
			return Response.json({ id: "e-1", locale: "ko", collection: "posts", version: versionAt(AT + 1) });
		});
		retitle(r.session, "나");
		await vi.advanceTimersByTimeAsync(100);
		await vi.advanceTimersByTimeAsync(1000);
		await vi.advanceTimersByTimeAsync(20_000);
		const state = r.session.getState();
		expect({
			methods: r.methods,
			status: saveStatus(state),
			draft: state.draft.fields.title,
			conflict: state.conflict,
			unconfirmed: state.unconfirmed?.version,
		}).toEqual({
			methods: ["PATCH", "GET", "PATCH", "GET"],
			status: "unsaved",
			draft: "나",
			conflict: null,
			unconfirmed: versionAt(AT),
		});
	});
	it("회귀: 복구 조회에서 검토했던 본문이 빠지면 쓰지 않고 본문이 원래 없던 글은 정상 확인한다", async () => {
		const body = { blocks: [{ id: "p-1", type: "paragraph", content: [{ type: "text" as const, text: "본문" }] }] };
		const known = httpScene(
			(_method, ordinal) => {
				if (ordinal === 1) throw new TypeError("fetch failed");
				if (ordinal === 2) return Response.json(entry("가"));
				if (ordinal === 3) return Response.json(entry("가", AT + 1));
				if (ordinal === 4) return Response.json(entry("가", AT, { body }));
				return Response.json(entry("나", AT + 1, { body }));
			},
			entry("가", AT, { body }),
			true,
		);
		retitle(known.session, "나");
		await vi.advanceTimersByTimeAsync(100);
		await vi.advanceTimersByTimeAsync(1000);
		await vi.advanceTimersByTimeAsync(2000);
		const before = {
			methods: [...known.methods],
			status: saveStatus(known.session.getState()),
			conflict: known.session.getState().conflict,
		};
		await vi.advanceTimersByTimeAsync(4000);
		const absent = httpScene(
			(_method, ordinal) => {
				if (ordinal === 1) throw new TypeError("fetch failed");
				if (ordinal === 2) return Response.json(entry("가"));
				return Response.json(entry("나", AT + 1, { body: { blocks: [] } }));
			},
			entry("가"),
			true,
		);
		retitle(absent.session, "나");
		await vi.advanceTimersByTimeAsync(100);
		await vi.advanceTimersByTimeAsync(1000);
		expect({
			before,
			known: {
				methods: known.methods,
				status: saveStatus(known.session.getState()),
				body: known.session.getState().entry.body,
			},
			absent: {
				methods: absent.methods,
				status: saveStatus(absent.session.getState()),
				body: absent.session.getState().entry.body,
			},
		}).toEqual({
			before: { methods: ["PATCH", "GET", "GET"], status: "unsaved", conflict: null },
			known: { methods: ["PATCH", "GET", "GET", "GET", "PATCH"], status: "saved", body },
			absent: { methods: ["PATCH", "GET", "PATCH"], status: "saved", body: { blocks: [] } },
		});
	});
});
