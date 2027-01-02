import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Kysely, type KyselyPlugin, sql, type Transaction } from "kysely";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { createTestDatabase, type TestDatabase } from "../__test__/database";
import { gate, holdingAfter } from "../__test__/race";
import { migrate } from "../db/migrate";
import { initial } from "../db/migrations/0001-initial";
import type { Database } from "../db/types";
import { createMonti } from "./engine";
import { MontiError } from "./errors";
import { defineEffect, defineRead, defineWrite } from "./operation";
import type { Monti, MontiEvent, Plugin, ReadContext, WriteContext } from "./types";

let testDb: TestDatabase;
let db: Kysely<Database>;

beforeEach(async () => {
	testDb = await createTestDatabase();
	await migrate(testDb.db, "@monti-cms/core", [initial]);
	db = testDb.db as Kysely<Database>;
});

afterEach(async () => {
	await testDb.drop();
});

const folderInput = z.object({ id: z.uuid(), name: z.string() });

async function insertFolder(input: z.infer<typeof folderInput>, ctx: WriteContext): Promise<{ id: string }> {
	await ctx.db.insertInto("folders").values({ id: input.id, scope: "media", name: input.name }).execute();
	return { id: input.id };
}

/** The names of the folders, read through the test's own connection: only committed rows are seen. */
async function folderNames(): Promise<string[]> {
	const rows = await db.selectFrom("folders").select("name").orderBy("name").execute();
	return rows.map((row) => row.name);
}

it("ENG-OP-1 runs a read called directly without a transaction", async () => {
	await db.insertInto("folders").values({ id: randomUUID(), scope: "media", name: "Photos" }).execute();
	let inTransaction: boolean | undefined;
	const list = defineRead({
		input: z.object({ scope: z.string() }),
		run: async (input, ctx) => {
			inTransaction = ctx.db.isTransaction;
			return ctx.db.selectFrom("folders").select("name").where("scope", "=", input.scope).execute();
		},
	});
	const monti = createMonti(db, { folders: { list } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const output = await monti.folders.list({ scope: "media" });

	// ENG-OP-1.1
	expect(inTransaction).toBe(false);
	// ENG-OP-1.2
	expect(output).toEqual([{ name: "Photos" }]);
	// ENG-OP-1.3
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-OP-2 runs a write called directly in a transaction and sends its event after the commit", async () => {
	let inTransaction: boolean | undefined;
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			inTransaction = ctx.db.isTransaction;
			return insertFolder(input, ctx);
		},
	});
	const monti = createMonti(db, { folders: { create } });
	const listener = vi.fn();
	let namesAtEvent: Promise<string[]> | undefined;
	monti.onEvent((event) => {
		listener(event);
		namesAtEvent = folderNames();
	});
	const input = { id: randomUUID(), name: "Photos" };

	const output = await monti.folders.create(input);

	// ENG-OP-2.1
	expect(inTransaction).toBe(true);
	// ENG-OP-2.2
	expect(await folderNames()).toEqual(["Photos"]);
	// ENG-OP-2.3
	expect(output).toEqual({ id: input.id });
	// ENG-OP-2.4
	expect(listener).toHaveBeenCalledExactlyOnceWith({ operation: "folders.create", input, output });
	// ENG-OP-2.4
	expect(await namesAtEvent).toEqual(["Photos"]);
});

it("ENG-OP-3 입력이 스키마에 맞지 않으면 실행하지 않고 거절한다", async () => {
	const run = vi.fn(async () => null);
	// 모든 항목이 선택이라 빈 입력(`{}`)은 통과하는 입력 스키마다.
	const input = z.object({ name: z.string().optional() });
	const monti = createMonti(db, { folders: { rename: defineWrite({ input, run }) } });
	const listener = vi.fn();
	monti.onEvent(listener);
	// 타입 검사를 거치지 않은 호출자가 보내는 모양: `name`이 문자열이 아니다.
	const wrong: z.infer<typeof input> = JSON.parse(JSON.stringify({ name: 1 }));

	const call = monti.folders.rename(wrong);

	// ENG-OP-3.1
	await expect(call).rejects.toBeInstanceOf(MontiError);
	// ENG-OP-3.1
	await expect(call).rejects.toMatchObject({ code: "BAD_REQUEST" });
	// ENG-OP-3.2
	expect(run).not.toHaveBeenCalled();
	// ENG-OP-3.3
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-OP-4 rolls back a write that fails while running and sends no event", async () => {
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await insertFolder(input, ctx);
			throw new Error("the write fails");
		},
	});
	const monti = createMonti(db, { folders: { create } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const call = monti.folders.create({ id: randomUUID(), name: "Photos" });

	// ENG-OP-4.1
	await expect(call).rejects.toThrow("the write fails");
	// ENG-OP-4.2
	expect(await folderNames()).toEqual([]);
	// ENG-OP-4.3
	expect(listener).not.toHaveBeenCalled();
});

/** 외부 효과 테스트의 입력: 보낼 알림의 대상. */
const notifyInput = z.object({ to: z.string() });

it("ENG-OP-5 외부 효과 작업을 직접 호출하면 트랜잭션 없이 실행하고 끝난 뒤 이벤트를 통지한다", async () => {
	let inTransaction: boolean | undefined;
	let notifiedWhileRunning: number | undefined;
	const listener = vi.fn();
	const send = defineEffect({
		input: notifyInput,
		run: async (input, ctx) => {
			inTransaction = ctx.db.isTransaction;
			notifiedWhileRunning = listener.mock.calls.length;
			return { sent: input.to };
		},
	});
	const monti = createMonti(db, { notices: { send } });
	monti.onEvent(listener);
	const input = { to: "editor@example.com" };

	const output = await monti.notices.send(input);

	// ENG-OP-5.1
	expect(inTransaction).toBe(false);
	// ENG-OP-5.2
	expect(output).toEqual({ sent: input.to });
	// ENG-OP-5.3
	expect(listener).toHaveBeenCalledExactlyOnceWith({ operation: "notices.send", input, output });
	// ENG-OP-5.3
	expect(notifiedWhileRunning).toBe(0);
});

it("ENG-OP-6 외부 효과 작업이 실행 중 실패하면 이벤트를 통지하지 않는다", async () => {
	const send = defineEffect({
		input: notifyInput,
		run: async () => {
			throw new Error("외부 효과 실패");
		},
	});
	const monti = createMonti(db, { notices: { send } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const call = monti.notices.send({ to: "editor@example.com" });

	// ENG-OP-6.1
	await expect(call).rejects.toThrow("외부 효과 실패");
	// ENG-OP-6.2
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-EVT-1 keeps the write's result and the other subscribers when a subscriber fails", async () => {
	const monti = createMonti(db, { folders: { create: defineWrite({ input: folderInput, run: insertFolder }) } });
	monti.onEvent(() => {
		throw new Error("the subscriber throws");
	});
	monti.onEvent(async () => {
		throw new Error("the subscriber's promise fails");
	});
	const listener = vi.fn();
	monti.onEvent(listener);
	const input = { id: randomUUID(), name: "Photos" };

	const output = await monti.folders.create(input);

	// ENG-EVT-1.1
	expect(output).toEqual({ id: input.id });
	// ENG-EVT-1.2
	expect(await folderNames()).toEqual(["Photos"]);
	// ENG-EVT-1.3
	expect(listener).toHaveBeenCalledExactlyOnceWith({ operation: "folders.create", input, output });
});

it("ENG-EVT-2 does not notify a subscriber that was removed", async () => {
	const monti = createMonti(db, { folders: { create: defineWrite({ input: folderInput, run: insertFolder }) } });
	const listener = vi.fn();
	const off = monti.onEvent(listener);
	off();

	await monti.folders.create({ id: randomUUID(), name: "Photos" });

	// ENG-EVT-2.1
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-EVT-6 민감 작업은 성공해도 이벤트 구독자에게 통지하지 않는다", async () => {
	const create = defineWrite({ input: folderInput, sensitive: true, run: insertFolder });
	const send = defineEffect({ input: notifyInput, sensitive: true, run: async (input) => ({ sent: input.to }) });
	const monti = createMonti(db, { folders: { create }, notices: { send } });
	const listener = vi.fn();
	monti.onEvent(listener);
	const first = { id: randomUUID(), name: "Photos" };
	const second = { id: randomUUID(), name: "Videos" };

	const outputs = [
		await monti.folders.create(first),
		await monti.notices.send({ to: "editor@example.com" }),
		await monti.transaction((tx) => tx.folders.create(second)),
	];

	// ENG-EVT-6.1
	expect(outputs).toEqual([{ id: first.id }, { sent: "editor@example.com" }, { id: second.id }]);
	// ENG-EVT-6.2
	expect(listener).not.toHaveBeenCalled();
});

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

it("ENG-EVT-7 진행 중인 이벤트 구독자와 그 안에서 이어진 이벤트 작업이 모두 끝날 때까지 기다릴 수 있다", async () => {
	const create = defineWrite({ input: folderInput, run: insertFolder });
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { create, add } });
	let firstDone = false;
	let chainedDone = false;
	monti.onEvent(async (event) => {
		if (event.operation !== "folders.create") return;
		await delay(20);
		await monti.folders.add({ id: randomUUID(), name: "Chained" });
		firstDone = true;
	});
	monti.onEvent(async (event) => {
		if (event.operation !== "folders.add") return;
		await delay(20);
		chainedDone = true;
	});
	monti.onEvent(async () => {
		await delay(10);
		throw new Error("구독자 실패");
	});

	await monti.folders.create({ id: randomUUID(), name: "First" });
	const beforeFlush = { firstDone, chainedDone };
	const flushed = monti.flushEvents();

	// ENG-EVT-7.1
	expect(beforeFlush).toEqual({ firstDone: false, chainedDone: false });
	// ENG-EVT-7.2
	await expect(flushed).resolves.toBeUndefined();
	// ENG-EVT-7.3
	expect({ names: await folderNames(), chainedDone }).toEqual({ names: ["Chained", "First"], chainedDone: true });
});

it("ENG-TX-1 shares one transaction across a transaction callback's calls and sends their events in call order after the commit", async () => {
	const contexts: ReadContext["db"][] = [];
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			contexts.push(ctx.db);
			return insertFolder(input, ctx);
		},
	});
	const add = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			contexts.push(ctx.db);
			return insertFolder(input, ctx);
		},
	});
	const list = defineRead({
		input: z.object({}),
		run: async (_input, ctx) => {
			contexts.push(ctx.db);
			const rows = await ctx.db.selectFrom("folders").select("name").orderBy("name").execute();
			return rows.map((row) => row.name);
		},
	});
	const monti = createMonti(db, { folders: { create, add, list } });
	const events: MontiEvent[] = [];
	const namesAtEvents: Promise<string[]>[] = [];
	monti.onEvent((event) => {
		events.push(event);
		namesAtEvents.push(folderNames());
	});
	const first = { id: randomUUID(), name: "Photos" };
	const second = { id: randomUUID(), name: "Videos" };
	let namesInCallback: string[] | undefined;
	let eventsInCallback: number | undefined;

	const result = await monti.transaction(async (tx) => {
		await tx.folders.create(first);
		namesInCallback = await tx.folders.list({});
		await tx.folders.add(second);
		eventsInCallback = events.length;
		return "done";
	});

	// ENG-TX-1.1
	expect(contexts[1]).toBe(contexts[0]);
	// ENG-TX-1.1
	expect(contexts[2]).toBe(contexts[0]);
	// ENG-TX-1.1
	expect(contexts[0]?.isTransaction).toBe(true);
	// ENG-TX-1.2
	expect(namesInCallback).toEqual(["Photos"]);
	// ENG-TX-1.3
	expect(eventsInCallback).toBe(0);
	// ENG-TX-1.4
	expect(events).toEqual([
		{ operation: "folders.create", input: first, output: { id: first.id } },
		{ operation: "folders.add", input: second, output: { id: second.id } },
	]);
	// ENG-TX-1.4
	expect(await Promise.all(namesAtEvents)).toEqual([
		["Photos", "Videos"],
		["Photos", "Videos"],
	]);
	// ENG-TX-1.5
	expect(result).toBe("done");
});

it("ENG-TX-2 rolls back a transaction callback that fails midway and sends no event", async () => {
	const monti = createMonti(db, { folders: { create: defineWrite({ input: folderInput, run: insertFolder }) } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const call = monti.transaction(async (tx) => {
		await tx.folders.create({ id: randomUUID(), name: "Photos" });
		throw new Error("the callback fails");
	});

	// ENG-TX-2.1
	await expect(call).rejects.toThrow("the callback fails");
	// ENG-TX-2.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-2.3
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-TX-3 shows only the writes in a dryRun callback, rolls them back and sends no event", async () => {
	const list = defineRead({
		input: z.object({}),
		run: async (_input, ctx) => ctx.db.selectFrom("folders").select("name").execute(),
	});
	const create = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { create, list } });
	const listener = vi.fn();
	monti.onEvent(listener);
	const input = { id: randomUUID(), name: "Photos" };
	let actions: string[] | undefined;

	const output = await monti.dryRun(async (tx) => {
		actions = Object.keys(tx.folders);
		return tx.folders.create(input);
	});

	// ENG-TX-3.1
	expect(actions).toEqual(["create"]);
	// ENG-TX-3.2
	expect(output).toEqual({ id: input.id });
	// ENG-TX-3.3
	expect(await folderNames()).toEqual([]);
	// ENG-TX-3.4
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-TX-12 외부 효과 작업은 트랜잭션과 시험 실행 안에서 부를 수 없다", async () => {
	const list = defineRead({ input: z.object({}), run: async () => [] });
	const create = defineWrite({ input: folderInput, run: insertFolder });
	const send = defineEffect({ input: notifyInput, run: async (input) => ({ sent: input.to }) });
	const monti = createMonti(db, { folders: { list, create, send } });

	const inTransaction = await monti.transaction(async (tx) => Object.keys(tx.folders));
	const inDryRun = await monti.dryRun(async (tx) => Object.keys(tx.folders));

	// ENG-TX-12.1
	expect(inTransaction).toEqual(["list", "create"]);
	// ENG-TX-12.2
	expect(inDryRun).toEqual(["create"]);
});

it("ENG-PLG-1 connects a plugin's operations and onEvent to the engine", async () => {
	const create = defineWrite({ input: folderInput, run: insertFolder });
	const pluginListener = vi.fn();
	let namesAtEvent: Promise<string[]> | undefined;
	const plugin: Plugin = {
		name: "albums-plugin",
		operations: { albums: { create } },
		onEvent: (event, ctx) => {
			pluginListener(event, ctx);
			namesAtEvent = folderNames();
		},
	};
	const monti = createMonti(db, { folders: { list: defineRead({ input: z.object({}), run: async () => [] }) } }, [
		plugin,
	]);
	const withPlugin = monti as unknown as Monti<{ albums: { create: typeof create } }>;
	const input = { id: randomUUID(), name: "Photos" };

	const output = await withPlugin.albums.create(input);

	// ENG-PLG-1.1
	expect(output).toEqual({ id: input.id });
	// ENG-PLG-1.2
	expect(pluginListener).toHaveBeenCalledExactlyOnceWith({ operation: "albums.create", input, output }, { monti });
	// ENG-PLG-1.2
	expect(pluginListener.mock.calls[0]?.[1].monti).toBe(monti);
	// ENG-PLG-1.2
	expect(await namesAtEvent).toEqual(["Photos"]);
});

it("ENG-PLG-2 rejects a plugin whose operation path is already taken", () => {
	const create = defineWrite({ input: folderInput, run: insertFolder });
	const plugin: Plugin = { name: "folders-plugin", operations: { folders: { create } } };

	// ENG-PLG-2.1
	expect(() => createMonti(db, { folders: { create } }, [plugin])).toThrow(
		new MontiError(
			"CONFLICT",
			'The plugin "folders-plugin" adds the operation "folders.create", whose path is already taken.',
		),
	);
});

/** ENG-SPEC-1의 엔진: 읽기·쓰기·민감한 외부 효과를 가진 리소스와, 같은 리소스에 쓰기를 더하는 플러그인. */
function specMonti() {
	const get = defineRead({
		input: z.object({ id: z.string(), locale: z.string().optional() }),
		run: async () => null,
	});
	const create = defineWrite({ input: folderInput, run: insertFolder });
	const upload = defineEffect({ input: notifyInput, sensitive: true, run: async () => null });
	const rename = defineWrite({ input: folderInput, run: insertFolder });
	const plugin: Plugin = { name: "albums-plugin", operations: { albums: { rename } } };
	return createMonti(db, { albums: { get, create, upload } }, [plugin]);
}

it("ENG-SPEC-1 명세는 엔진의 모든 Operation을 이름, 종류, 민감 여부, 입력 JSON Schema로 나열한다", () => {
	const spec = specMonti().spec();
	const named = (name: string) => spec.find((entry) => entry.name === name);
	const keys = (name: string) => Object.keys(named(name) ?? {}).sort();

	// ENG-SPEC-1.1
	expect(["albums.get", "albums.create", "albums.rename"].map(keys)).toEqual(Array(3).fill(["input", "kind", "name"]));
	// ENG-SPEC-1.1
	expect(spec.map((entry) => entry.name).sort()).toEqual([
		"albums.create",
		"albums.get",
		"albums.rename",
		"albums.upload",
	]);
	// ENG-SPEC-1.2
	expect(["albums.get", "albums.create", "albums.upload"].map((name) => named(name)?.kind)).toEqual([
		"read",
		"write",
		"effect",
	]);
	// ENG-SPEC-1.3
	expect(named("albums.get")?.input).toEqual({
		$schema: "https://json-schema.org/draft/2020-12/schema",
		type: "object",
		properties: { id: { type: "string" }, locale: { type: "string" } },
		required: ["id"],
	});
	// ENG-SPEC-1.4
	expect(named("albums.rename")).toMatchObject({ name: "albums.rename", kind: "write" });
	// ENG-SPEC-1.5
	expect(keys("albums.upload")).toEqual(["input", "kind", "name", "sensitive"]);
	// ENG-SPEC-1.5
	expect(named("albums.upload")?.sensitive).toBe(true);
});

it("ENG-TX-4 turns a PostgreSQL unique violation in a write into CONFLICT and rolls it back", async () => {
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await insertFolder(input, ctx);
			return insertFolder(input, ctx);
		},
	});
	const monti = createMonti(db, { folders: { create } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const direct = monti.folders.create({ id: randomUUID(), name: "Photos" });

	// ENG-TX-4.1
	await expect(direct).rejects.toBeInstanceOf(MontiError);
	// ENG-TX-4.1
	await expect(direct).rejects.toMatchObject({ code: "CONFLICT" });

	const dryRun = monti.dryRun((tx) => tx.folders.create({ id: randomUUID(), name: "Videos" }));
	// ENG-TX-4.1
	await expect(dryRun).rejects.toBeInstanceOf(MontiError);
	// ENG-TX-4.1
	await expect(dryRun).rejects.toMatchObject({ code: "CONFLICT" });
	// ENG-TX-4.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-4.3
	expect(listener).not.toHaveBeenCalled();
});

/** 콜백이 받는 클라이언트 가운데 폴더 쓰기 두 개. */
interface FolderWrites {
	folders: Record<"add" | "create", (input: z.infer<typeof folderInput>) => Promise<unknown>>;
}

/** 중복으로 `CONFLICT`가 나는 `create`를 잡아 무시하고, `followUp`이면 DB 쓰기를 하나 더 이어간 뒤 정상 반환한다. */
async function ignoreConflict(tx: FolderWrites, followUp: boolean): Promise<string> {
	// 중복 앞의 `add`는 통지되면 안 되는 이벤트를 쌓는다.
	await tx.folders.add({ id: randomUUID(), name: "Albums" });
	await tx.folders.create({ id: randomUUID(), name: "Photos" }).catch(() => undefined);
	if (followUp) await tx.folders.add({ id: randomUUID(), name: "Videos" });
	return "done";
}

it("ENG-TX-5 콜백이 잡아 무시한 CONFLICT 뒤에 정상 반환하거나 후속 DB 쓰기를 이어가도 transaction과 dryRun은 CONFLICT로 실패한다", async () => {
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await insertFolder(input, ctx);
			return insertFolder(input, ctx);
		},
	});
	const monti = createMonti(db, { folders: { add, create } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const outcomes: unknown[] = [];
	for (const followUp of [false, true]) {
		outcomes.push(await monti.transaction((tx) => ignoreConflict(tx, followUp)).catch((error: unknown) => error));
		outcomes.push(await monti.dryRun((tx) => ignoreConflict(tx, followUp)).catch((error: unknown) => error));
	}

	// ENG-TX-5.1
	expect(outcomes.every((outcome) => outcome instanceof MontiError)).toBe(true);
	// ENG-TX-5.1
	expect(outcomes.map((outcome) => (outcome as MontiError).code)).toEqual([
		"CONFLICT",
		"CONFLICT",
		"CONFLICT",
		"CONFLICT",
	]);
	// ENG-TX-5.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-5.3
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-EVT-3 구독자가 받은 이벤트 값을 고치려 해도 다른 구독자와 호출자의 반환값은 바뀌지 않는다", async () => {
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => ({ ...(await insertFolder(input, ctx)), name: input.name }),
	});
	const monti = createMonti(db, { folders: { create } });
	monti.onEvent((event) => {
		Object.assign(event.output as object, { name: "바꾼 이름" });
	});
	let received: unknown;
	monti.onEvent((event) => {
		received = event.output;
	});
	const input = { id: randomUUID(), name: "Photos" };

	const output = await monti.folders.create(input);

	// ENG-EVT-3.1
	expect(output).toEqual({ id: input.id, name: "Photos" });
	// ENG-EVT-3.2
	expect(received).toEqual({ id: input.id, name: "Photos" });
});

it("ENG-EVT-5 이벤트로 보낼 값을 복사할 수 없으면 쓰기가 저장되지 않는다", async () => {
	const withFunctionOutput = defineWrite({
		input: folderInput,
		run: async (input, ctx) => ({ ...(await insertFolder(input, ctx)), format: () => input.name }),
	});
	const withFunctionInput = defineWrite({
		input: folderInput.extend({ format: z.custom<() => string>((value) => typeof value === "function") }),
		run: insertFolder,
	});
	const monti = createMonti(db, { folders: { withFunctionOutput, withFunctionInput } });

	const outcomes = [
		await monti.folders
			.withFunctionInput({ id: randomUUID(), name: "Photos", format: () => "Photos" })
			.catch((error: unknown) => error),
		await monti.folders.withFunctionOutput({ id: randomUUID(), name: "Videos" }).catch((error: unknown) => error),
	];

	// ENG-EVT-5.1
	expect(outcomes).toEqual([expect.any(Error), expect.any(Error)]);
	// ENG-EVT-5.2
	expect(await folderNames()).toEqual([]);
});

/** 정상 폴더 하나를 만든 뒤, 없는 부모를 가리켜 외래 키 오류가 나는 폴더 쓰기를 잡아 무시하고 정상 반환한다. */
async function ignoreForeignKeyError(tx: Record<"folders", FolderWrites["folders"]>): Promise<string> {
	await tx.folders.add({ id: randomUUID(), name: "Photos" });
	await tx.folders.create({ id: randomUUID(), name: "Orphan" }).catch(() => undefined);
	return "done";
}

it("ENG-TX-6 콜백 안에서 DB 쓰기가 실패하면 콜백이 그 오류를 잡아도 트랜잭션과 드라이런은 실패한다", async () => {
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const create = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			const parent_id = randomUUID();
			await ctx.db
				.insertInto("folders")
				.values({ id: input.id, scope: "media", name: input.name, parent_id })
				.execute();
			return { id: input.id };
		},
	});
	const monti = createMonti(db, { folders: { add, create } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const outcomes = [
		await monti.transaction(ignoreForeignKeyError).catch((error: unknown) => error),
		await monti.dryRun(ignoreForeignKeyError).catch((error: unknown) => error),
	];

	// ENG-TX-6.1
	expect(outcomes).toMatchObject([{ code: "23503" }, { code: "23503" }]);
	// ENG-TX-6.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-6.3
	expect(listener).not.toHaveBeenCalled();
});

/** 콜백이 받는 클라이언트 가운데 폴더 쓰기 `add` 하나. */
type FolderAdd = Record<"folders", Pick<FolderWrites["folders"], "add">>;

/** `tx`로 폴더 쓰기를 실행하고 `trx`로 다른 폴더를 직접 넣은 뒤, `trx`로 읽은 폴더 이름들을 돌려준다. */
async function writeBoth(tx: FolderAdd, trx: Transaction<Database>): Promise<string[]> {
	await tx.folders.add({ id: randomUUID(), name: "Photos" });
	await trx.insertInto("folders").values({ id: randomUUID(), scope: "media", name: "Videos" }).execute();
	const rows = await trx.selectFrom("folders").select("name").orderBy("name").execute();
	return rows.map((row) => row.name);
}

it("ENG-TX-7 `transaction` 콜백이 두 번째 인자로 받은 트랜잭션 DB에 직접 쓴 행은 Operation 쓰기와 함께 커밋된다", async () => {
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { add } });

	const seen = await monti.transaction(writeBoth);

	// ENG-TX-7.1
	expect(seen).toEqual(["Photos", "Videos"]);
	// ENG-TX-7.2
	expect(await folderNames()).toEqual(["Photos", "Videos"]);
});

it("ENG-TX-8 `transaction` 콜백이 실패하면 트랜잭션 DB에 직접 쓴 행도 함께 롤백된다", async () => {
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { add } });

	const failed = monti.transaction(async (tx, trx) => {
		await writeBoth(tx, trx);
		throw new Error("콜백 실패");
	});

	// ENG-TX-8.1
	await expect(failed).rejects.toThrow("콜백 실패");
	// ENG-TX-8.2
	expect(await folderNames()).toEqual([]);
});

it("ENG-TX-9 `dryRun` 콜백도 두 번째 인자로 트랜잭션 DB를 받고, 직접 쓴 행은 실행 뒤 롤백된다", async () => {
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { add } });

	const seen = await monti.dryRun(writeBoth);

	// ENG-TX-9.1
	expect(seen).toEqual(["Photos", "Videos"]);
	// ENG-TX-9.2
	expect(await folderNames()).toEqual([]);
});

/** 정상 폴더 쓰기 뒤에, 없는 부모를 가리키는 폴더를 `trx`로 직접 넣어 난 외래 키 오류를 잡아 무시하고 정상 반환한다. */
async function ignoreRawForeignKeyError(tx: FolderAdd, trx: Transaction<Database>): Promise<string> {
	await tx.folders.add({ id: randomUUID(), name: "Photos" });
	const orphan = { id: randomUUID(), scope: "media", name: "Orphan", parent_id: randomUUID() };
	await trx
		.insertInto("folders")
		.values(orphan)
		.execute()
		.catch(() => undefined);
	return "done";
}

it("ENG-TX-10 콜백이 트랜잭션 DB에 직접 실행한 쿼리의 DB 오류를 잡고 정상 반환해도 트랜잭션과 드라이런은 실패한다", async () => {
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { add } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const outcomes = [
		await monti.transaction(ignoreRawForeignKeyError).catch((error: unknown) => error),
		await monti.dryRun(ignoreRawForeignKeyError).catch((error: unknown) => error),
	];

	// ENG-TX-10.1
	expect(outcomes).toMatchObject([{ code: "25P02" }, { code: "25P02" }]);
	// ENG-TX-10.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-10.3
	expect(listener).not.toHaveBeenCalled();
});

/**
 * 콜백이 받는 클라이언트: 폴더 하나를 넣는 `add`, 두 폴더를 넣되 그 사이에 멈출 수 있는 `addTwo`, 멈췄다가 폴더 하나를
 * 넣는 `addLater`.
 */
type LateWrites = Record<
	"folders",
	Record<"add" | "addTwo" | "addLater", (input: z.infer<typeof folderInput>) => Promise<unknown>>
>;

/** 기다리지 않는 작업을 시작할 때 쓰는 것들: 콜백이 받은 `tx`·`trx`와, 시작한 작업을 맡겨 끝까지 지켜볼 `start`. */
interface LateTools {
	tx: LateWrites;
	trx: Transaction<Database>;
	start: (work: Promise<unknown>) => void;
	/** `addTwo`가 두 문장 사이에 닿으면 풀린다. */
	parked: Promise<void>;
}

/** 기다리지 않는 작업 하나. `inside`는 콜백 안에서, `beforeCommit`은 콜백이 끝난 뒤 엔진의 확인 조회가 멈춘 동안 실행한다. */
interface LateCase {
	name: string;
	inside?: (tools: LateTools) => Promise<void>;
	beforeCommit?: (tools: LateTools) => void;
}

/** 이름이 겹치지 않는 폴더 행: 앞선 입력의 행이 남아 있어도 다음 입력이 이름 충돌로 실패하지 않는다. */
function row(name: string): { id: string; name: string } {
	return { id: randomUUID(), name: `${name} ${randomUUID()}` };
}

function insertLate(trx: Transaction<Database>): Promise<unknown> {
	return trx
		.insertInto("folders")
		.values({ ...row("Late"), scope: "media" })
		.execute();
}

/** 쿼리와 결과를 그대로 넘기는 Kysely 플러그인: `trx`에서 실행기를 가르는 데만 쓴다. */
const passThrough: KyselyPlugin = {
	transformQuery: ({ node }) => node,
	transformResult: async ({ result }) => result,
};

/** 플러그인을 붙인 raw SQL로 폴더 행 하나를 넣는다. */
function insertLateRaw(trx: Transaction<Database>): Promise<unknown> {
	const { id, name } = row("Late");
	return sql`insert into folders (id, name, scope) values (${id}, ${name}, 'media')`
		.withPlugin(passThrough)
		.execute(trx);
}

const lateCases: LateCase[] = [
	{
		name: "두 문장 사이에 멈춘 Operation",
		inside: async ({ tx, start, parked }) => {
			const work = tx.folders.addTwo(row("Late"));
			start(work);
			await Promise.race([parked, work]);
		},
	},
	{
		name: "실행 중인 trx 쿼리",
		inside: async ({ trx, start }) => {
			start(insertLate(trx));
		},
	},
	{
		name: "withSchema로 갈라진 trx의 실행 중인 쿼리",
		inside: async ({ trx, start }) => {
			start(insertLate(trx.withSchema("public")));
		},
	},
	{
		name: "withPlugin으로 갈라진 trx의 실행 중인 쿼리",
		inside: async ({ trx, start }) => {
			start(insertLate(trx.withPlugin(passThrough)));
		},
	},
	{
		name: "플러그인을 붙인 raw SQL의 실행 중인 쿼리",
		inside: async ({ trx, start }) => {
			start(insertLateRaw(trx));
		},
	},
	{
		name: "withoutPlugins로 갈라진 trx의 실행 중인 쿼리",
		inside: async ({ trx, start }) => {
			start(insertLate(trx.withoutPlugins()));
		},
	},
	{
		name: "마이크로태스크로 시작한 Operation",
		inside: async ({ tx, start }) => {
			queueMicrotask(() => start(tx.folders.add(row("Late"))));
		},
	},
	{
		name: "마이크로태스크로 시작한 trx 쿼리",
		inside: async ({ trx, start }) => {
			queueMicrotask(() => start(insertLate(trx)));
		},
	},
	{
		name: "커밋 전에 붙잡아 둔 tx로 시작한 Operation",
		beforeCommit: ({ tx, start }) => start(tx.folders.addLater(row("Late"))),
	},
	{ name: "커밋 전에 붙잡아 둔 trx로 시작한 쿼리", beforeCommit: ({ trx, start }) => start(insertLate(trx)) },
	{
		name: "커밋 전에 붙잡아 둔 trx를 withoutPlugins로 갈라 시작한 쿼리",
		beforeCommit: ({ trx, start }) => start(insertLate(trx.withoutPlugins())),
	},
];

/**
 * `run`의 콜백에서 행 하나를 기다려 저장한 뒤 `late`의 작업을 기다리지 않고 반환한다. 호출이 던졌는지를 돌려주고, 돌려주기
 * 전에 멈춘 작업을 모두 풀어 끝까지 실행시킨다.
 */
async function runWithLate(
	run: "transaction" | "dryRun",
	late: LateCase,
	onEvent: (event: MontiEvent) => void,
): Promise<boolean> {
	// 엔진은 콜백이 끝난 뒤 커밋·롤백 전에 `select 1`로 트랜잭션을 확인한다: 그 결과를 붙잡아 둔 동안 늦은 작업을 시작한다.
	const held = gate();
	const parked = gate();
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const addTwo = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await insertFolder(input, ctx);
			await parked.pass();
			return insertFolder(row("Late"), ctx);
		},
	});
	const addLater = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await parked.pass();
			return insertFolder(input, ctx);
		},
	});
	const monti = createMonti(holdingAfter(db, /^select 1$/, held.pass), { folders: { add, addTwo, addLater } });
	monti.onEvent(onEvent);
	// 거절된 늦은 작업이 처리되지 않은 거절로 남지 않게, 시작하자마자 결과를 받아 둔다.
	const started: Promise<unknown>[] = [];
	const start = (work: Promise<unknown>) => started.push(work.catch(() => undefined));
	const stash: LateTools[] = [];
	const call = monti[run](async (tx, trx) => {
		const tools = { tx, trx, start, parked: parked.reached };
		stash.push(tools);
		await tx.folders.add(row("First"));
		await late.inside?.(tools);
		return "done";
	});
	try {
		if (late.beforeCommit !== undefined) {
			await held.reached;
			late.beforeCommit(stash[0]);
		}
		held.open();
		return await call.then(
			() => false,
			() => true,
		);
	} finally {
		held.open();
		parked.open();
		await Promise.allSettled([call, ...started]);
	}
}

it("ENG-TX-11 콜백이 기다리지 않은 쓰기가 있으면 트랜잭션과 드라이런은 실패하고 아무것도 저장하지 않는다", async () => {
	const listener = vi.fn();
	const runs = ["transaction", "dryRun"] as const;
	const outcomes = [];
	for (const run of runs) {
		for (const late of lateCases) {
			outcomes.push({ run, late: late.name, threw: await runWithLate(run, late, listener) });
		}
	}

	// ENG-TX-11.1
	expect(outcomes).toEqual(runs.flatMap((run) => lateCases.map((late) => ({ run, late: late.name, threw: true }))));
	// ENG-TX-11.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-11.3
	expect(listener).not.toHaveBeenCalled();
});

const emptyInput = z.object({});

/** `ctx.core` 테스트용 코어 리소스: 폴더 목록 읽기, 폴더 추가 쓰기, 외부 효과 핑, 사이트 이름 수정 쓰기. */
function coreTestResources() {
	const list = defineRead({
		input: emptyInput,
		run: async (_input, ctx) => {
			const rows = await ctx.db.selectFrom("folders").select("name").orderBy("name").execute();
			return rows.map((item) => item.name);
		},
	});
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const ping = defineEffect({
		input: z.object({ label: z.string() }),
		run: async (input) => `pong:${input.label}`,
	});
	const getConfig = defineRead({
		input: emptyInput,
		run: async (_input, ctx) => ({ name: ctx.config.name }),
	});
	const updateConfig = defineWrite({
		input: z.object({ name: z.string() }),
		run: async (input, ctx) => {
			await ctx.setConfig({ name: input.name });
			return { name: input.name };
		},
	});
	return { folders: { list, add, ping }, config: { get: getConfig, update: updateConfig } };
}

type CoreTestResources = ReturnType<typeof coreTestResources>;

/** 개발 서버 설정 파일이 있는 임시 디렉터리를 만들어 `initial` 상태와 정리 함수를 돌려준다. */
async function devInitialState(name: string) {
	const dir = await mkdtemp(path.join(tmpdir(), "monti-eng-core-"));
	const configFile = path.join(dir, "monti.config.ts");
	const schemaFile = path.join(dir, "monti.schema.ts");
	await writeFile(configFile, `export default { name: "${name}", dev: true };\n`, "utf8");
	await writeFile(schemaFile, `export default { locales: ["ko"], collections: {} };\n`, "utf8");
	return {
		initial: {
			schema: { locales: ["ko"], collections: {} },
			config: { name, dev: true },
			schemaFile,
			configFile,
		},
		cleanup: () => rm(dir, { recursive: true, force: true }),
	};
}

it("ENG-PLG-4 플러그인 읽기 작업은 `ctx.core`로 코어 읽기 작업을 호출할 수 있다", async () => {
	await db.insertInto("folders").values({ id: randomUUID(), scope: "media", name: "Photos" }).execute();
	const resources = coreTestResources();
	const mirror = defineRead<Record<string, never>, string[], CoreTestResources>({
		input: emptyInput,
		run: async (_input, ctx) => ctx.core.folders.list(),
	});
	const plugin: Plugin<CoreTestResources> = { name: "mirror", operations: { extra: { mirror } } };
	const monti = createMonti(db, resources, [plugin]) as Monti<CoreTestResources> & {
		extra: { mirror: () => Promise<string[]> };
	};

	const names = await monti.extra.mirror();

	// ENG-PLG-4.1
	expect(names).toEqual(["Photos"]);
});

it("ENG-PLG-5 트랜잭션 안에서 부른 플러그인 읽기 작업의 `ctx.core`는 같은 트랜잭션의 미커밋 변경을 본다", async () => {
	const resources = coreTestResources();
	const mirror = defineRead<Record<string, never>, string[], CoreTestResources>({
		input: emptyInput,
		run: async (_input, ctx) => ctx.core.folders.list(),
	});
	const plugin: Plugin<CoreTestResources> = { name: "mirror", operations: { extra: { mirror } } };
	type WithExtra = CoreTestResources & { extra: { mirror: typeof mirror } };
	const monti = createMonti(db, resources, [plugin]) as unknown as Monti<WithExtra>;

	const seen = await monti.transaction(async (tx) => {
		await tx.folders.add({ id: randomUUID(), name: "Drafts" });
		return tx.extra.mirror();
	});

	// ENG-PLG-5.1
	expect(seen).toEqual(["Drafts"]);
});

it("ENG-PLG-6 플러그인 쓰기 작업은 `ctx.core`로 코어 읽기·쓰기 작업을 같은 트랜잭션에서 실행하고 커밋 뒤 완료 순서대로 이벤트를 통지한다", async () => {
	const resources = coreTestResources();
	const createAndRead = defineWrite<{ name: string }, string[], CoreTestResources>({
		input: z.object({ name: z.string() }),
		run: async (input, ctx) => {
			const created = (await ctx.core.folders.add({ id: randomUUID(), name: input.name })) as Record<string, unknown>;
			// 내부 반환값을 나중에 오염시켜도 큐에 확정된 내부 이벤트 사본이 손상되지 않아야 한다.
			created.poison = () => "boom";
			return ctx.core.folders.list();
		},
	});
	const plugin: Plugin<CoreTestResources> = { name: "helper", operations: { extra: { createAndRead } } };
	const monti = createMonti(db, resources, [plugin]) as Monti<CoreTestResources> & {
		extra: { createAndRead: (input: { name: string }) => Promise<string[]> };
	};
	const events: MontiEvent[] = [];
	const namesAtEvents: Promise<string[]>[] = [];
	monti.onEvent((event) => {
		events.push(event);
		namesAtEvents.push(folderNames());
	});

	const seen = await monti.extra.createAndRead({ name: "Photos" });

	// ENG-PLG-6.1
	expect(seen).toEqual(["Photos"]);
	// ENG-PLG-6.2
	expect({ ops: events.map((event) => event.operation), committed: await Promise.all(namesAtEvents) }).toEqual({
		ops: ["folders.add", "extra.createAndRead"],
		committed: [["Photos"], ["Photos"]],
	});
	// ENG-PLG-6.3
	expect(events[0].output).toEqual({ id: expect.any(String) });
});

it("ENG-PLG-7 플러그인 쓰기 작업이 실패하면 내부 `ctx.core` 쓰기와 단계 변경이 함께 롤백되고 이벤트는 통지되지 않는다", async () => {
	const { initial, cleanup } = await devInitialState("Original");
	try {
		const resources = coreTestResources();
		const failAfterWrite = defineWrite<Record<string, never>, void, CoreTestResources>({
			input: emptyInput,
			run: async (_input, ctx) => {
				await ctx.core.folders.add({ id: randomUUID(), name: "Transient" });
				await ctx.core.config.update({ name: "Changed" });
				throw new Error("플러그인 실패");
			},
		});
		const plugin: Plugin<CoreTestResources> = { name: "helper", operations: { extra: { failAfterWrite } } };
		const monti = createMonti(db, resources, [plugin], initial) as Monti<CoreTestResources> & {
			extra: { failAfterWrite: () => Promise<void> };
		};
		const listener = vi.fn();
		monti.onEvent(listener);

		// ENG-PLG-7.1
		await expect(monti.extra.failAfterWrite()).rejects.toThrow("플러그인 실패");
		// ENG-PLG-7.2
		expect({
			folders: await folderNames(),
			config: await monti.config.get(),
			file: await readFile(initial.configFile, "utf8"),
		}).toEqual({
			folders: [],
			config: { name: "Original" },
			file: 'export default { name: "Original", dev: true };\n',
		});
		// ENG-PLG-7.3
		expect(listener).not.toHaveBeenCalled();
	} finally {
		await cleanup();
	}
});

it("ENG-PLG-8 `monti.dryRun` 안에서 실행한 플러그인 쓰기 작업의 `ctx.core` 읽기·쓰기와 단계 변경은 시험 실행 뒤 함께 롤백된다", async () => {
	const { initial, cleanup } = await devInitialState("Original");
	try {
		const resources = coreTestResources();
		const writeAndInspect = defineWrite<
			Record<string, never>,
			{ folders: string[]; config: { name: string } },
			CoreTestResources
		>({
			input: emptyInput,
			run: async (_input, ctx) => {
				await ctx.core.folders.add({ id: randomUUID(), name: "Preview" });
				await ctx.core.config.update({ name: "Preview Site" });
				return { folders: await ctx.core.folders.list(), config: await ctx.core.config.get() };
			},
		});
		const plugin: Plugin<CoreTestResources> = { name: "helper", operations: { extra: { writeAndInspect } } };
		type WithExtra = CoreTestResources & { extra: { writeAndInspect: typeof writeAndInspect } };
		const monti = createMonti(db, resources, [plugin], initial) as unknown as Monti<WithExtra>;
		const listener = vi.fn();
		monti.onEvent(listener);

		const seen = await monti.dryRun((tx) => tx.extra.writeAndInspect());

		// ENG-PLG-8.1
		expect(seen).toEqual({ folders: ["Preview"], config: { name: "Preview Site" } });
		// ENG-PLG-8.2
		expect({
			folders: await folderNames(),
			config: await monti.config.get(),
			file: await readFile(initial.configFile, "utf8"),
		}).toEqual({
			folders: [],
			config: { name: "Original" },
			file: 'export default { name: "Original", dev: true };\n',
		});
		// ENG-PLG-8.3
		expect(listener).not.toHaveBeenCalled();
	} finally {
		await cleanup();
	}
});

it("ENG-PLG-9 플러그인 외부 효과 작업은 `ctx.core`로 코어 읽기·쓰기·외부 효과 작업을 실행할 수 있다", async () => {
	const resources = coreTestResources();
	const runAll = defineEffect<Record<string, never>, { pong: string; folders: string[] }, CoreTestResources>({
		input: emptyInput,
		run: async (_input, ctx) => {
			const pong = await ctx.core.folders.ping({ label: "ok" });
			await ctx.core.folders.add({ id: randomUUID(), name: "SavedByEffect" });
			const folders = await ctx.core.folders.list();
			return { pong, folders };
		},
	});
	const plugin: Plugin<CoreTestResources> = { name: "helper", operations: { extra: { runAll } } };
	const monti = createMonti(db, resources, [plugin]) as Monti<CoreTestResources> & {
		extra: { runAll: () => Promise<{ pong: string; folders: string[] }> };
	};

	const events: string[] = [];
	monti.onEvent((event) => {
		events.push(event.operation);
	});

	const result = await monti.extra.runAll();

	// ENG-PLG-9.1
	expect(result).toEqual({ pong: "pong:ok", folders: ["SavedByEffect"] });
	// ENG-PLG-9.2
	expect({ folders: await folderNames(), events }).toEqual({
		folders: ["SavedByEffect"],
		events: ["folders.ping", "folders.add", "extra.runAll"],
	});
});

it("ENG-PLG-10 읽기·쓰기·외부 효과 컨텍스트의 `ctx.core`에는 플러그인 작업과 허용되지 않은 작업 종류가 노출되지 않는다", async () => {
	const resources = coreTestResources();
	const inspectCore = (core: Record<string, Record<string, unknown>>) => ({
		resources: Object.keys(core).sort(),
		folderActions: Object.keys(core.folders ?? {}).sort(),
	});
	const checkRead = defineRead({
		input: emptyInput,
		run: async (_input, ctx) => inspectCore(ctx.core as unknown as Record<string, Record<string, unknown>>),
	});
	const checkWrite = defineWrite({
		input: emptyInput,
		run: async (_input, ctx) => inspectCore(ctx.core as unknown as Record<string, Record<string, unknown>>),
	});
	const checkEffect = defineEffect({
		input: emptyInput,
		run: async (_input, ctx) => inspectCore(ctx.core as unknown as Record<string, Record<string, unknown>>),
	});
	const plugin: Plugin = {
		name: "ext",
		operations: {
			folders: { custom: defineRead({ input: emptyInput, run: async () => null }) },
			extra: { checkRead, checkWrite, checkEffect },
		},
	};
	const monti = createMonti(db, resources, [plugin]) as Monti<CoreTestResources> & {
		extra: {
			checkRead: () => Promise<{ resources: string[]; folderActions: string[] }>;
			checkWrite: () => Promise<{ resources: string[]; folderActions: string[] }>;
			checkEffect: () => Promise<{ resources: string[]; folderActions: string[] }>;
		};
	};

	const [readShape, writeShape, effectShape] = [
		await monti.extra.checkRead(),
		await monti.extra.checkWrite(),
		await monti.extra.checkEffect(),
	];

	// ENG-PLG-10.1
	expect(
		[readShape, writeShape, effectShape].every(
			(shape) => !shape.resources.includes("extra") && !shape.folderActions.includes("custom"),
		),
	).toBe(true);
	// ENG-PLG-10.2
	expect(readShape.folderActions).toEqual(["list"]);
	// ENG-PLG-10.3
	expect(writeShape.folderActions).toEqual(["add", "list"]);
});

it("ENG-PLG-11 플러그인 쓰기 작업이 `ctx.core`의 DB 오류를 잡아도 트랜잭션 전체가 실패하고 롤백된다", async () => {
	const resources = coreTestResources();
	const bad = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await ctx.db
				.insertInto("folders")
				.values({ id: input.id, scope: "media", name: input.name, parent_id: randomUUID() })
				.execute();
			return { id: input.id };
		},
	});
	const extendedResources = { ...resources, folders: { ...resources.folders, bad } };
	type ExtendedCore = typeof extendedResources;
	const swallowError = defineWrite<Record<string, never>, string, ExtendedCore>({
		input: emptyInput,
		run: async (_input, ctx) => {
			await ctx.core.folders.add({ id: randomUUID(), name: "Photos" });
			await ctx.core.folders.bad({ id: randomUUID(), name: "Orphan" }).catch(() => undefined);
			return "ok";
		},
	});
	const plugin: Plugin<ExtendedCore> = { name: "helper", operations: { extra: { swallowError } } };
	const monti = createMonti(db, extendedResources, [plugin]) as Monti<ExtendedCore> & {
		extra: { swallowError: () => Promise<string> };
	};
	const listener = vi.fn();
	monti.onEvent(listener);

	const outcome = await monti.extra.swallowError().catch((error: unknown) => error);

	// ENG-PLG-11.1
	expect(outcome).toMatchObject({ code: "23503" });
	// ENG-PLG-11.2
	expect(await folderNames()).toEqual([]);
	// ENG-PLG-11.3
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-PLG-12 플러그인 쓰기 작업이 `ctx.core` 호출을 기다리지 않고 반환하면 직접 호출과 트랜잭션 안 모두에서 실패하고 롤백된다", async () => {
	const parked = gate();
	const started: Promise<unknown>[] = [];
	const slowAdd = defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await parked.pass();
			return insertFolder(input, ctx);
		},
	});
	const resources = { folders: { add: defineWrite({ input: folderInput, run: insertFolder }), slowAdd } };
	type SlowCore = typeof resources;
	const forgetAwait = defineWrite<Record<string, never>, string, SlowCore>({
		input: emptyInput,
		run: async (_input, ctx) => {
			await ctx.core.folders.add(row("First"));
			const pending = ctx.core.folders.slowAdd(row("Late"));
			started.push(pending.catch(() => undefined));
			return "early";
		},
	});
	const plugin: Plugin<SlowCore> = { name: "helper", operations: { extra: { forgetAwait } } };
	type WithExtra = SlowCore & { extra: { forgetAwait: typeof forgetAwait } };
	const monti = createMonti(db, resources, [plugin]) as unknown as Monti<WithExtra>;
	const listener = vi.fn();
	monti.onEvent(listener);

	try {
		const directOutcome = await monti.extra.forgetAwait().then(
			() => false,
			() => true,
		);
		const txOutcome = await monti
			.transaction(async (tx) => {
				await tx.extra.forgetAwait().catch(() => undefined);
				// 바깥 콜백이 잠깐 기다리는 동안 내부 미대기 호출이 끝나더라도 이미 실패로 기록되어 롤백되어야 한다.
				parked.open();
				await Promise.allSettled(started);
				return "done";
			})
			.then(
				() => false,
				() => true,
			);

		// ENG-PLG-12.1
		expect([directOutcome, txOutcome]).toEqual([true, true]);
		// ENG-PLG-12.2
		expect(await folderNames()).toEqual([]);
		// ENG-PLG-12.3
		expect(listener).not.toHaveBeenCalled();
	} finally {
		parked.open();
		await Promise.allSettled(started);
	}
});

/** DB에 폴더를 넣은 뒤 지정된 오류로 실패하는 쓰기. */
function failingFolderWrite(error: Error) {
	return defineWrite({
		input: folderInput,
		run: async (input, ctx) => {
			await insertFolder(input, ctx);
			throw error;
		},
	});
}

it("ENG-TX-13 여러 쓰기 작업 중 하나가 실행 중 실패하면 호출자가 오류를 잡아도 전체를 되돌린다", async () => {
	const { initial, cleanup } = await devInitialState("Original");
	try {
		const error = new MontiError("BAD_REQUEST", "폴더 쓰기 실패");
		const core = coreTestResources();
		const resources = { ...core, folders: { ...core.folders, fail: failingFolderWrite(error) } };
		const monti = createMonti(db, resources, [], initial);
		const listener = vi.fn();
		monti.onEvent(listener);
		const originalFile = await readFile(initial.configFile);

		const outcome = await monti
			.transaction(async (tx, trx) => {
				await tx.folders.add(row("First"));
				await trx
					.insertInto("folders")
					.values({ ...row("Raw"), scope: "media" })
					.execute();
				await tx.config.update({ name: "Changed" });
				await tx.folders.fail(row("Partial")).catch(() => undefined);
				return "ok";
			})
			.catch((caught: unknown) => caught);

		// ENG-TX-13.1
		expect(outcome).toBe(error);
		// ENG-TX-13.2
		expect(await folderNames()).toEqual([]);
		// ENG-TX-13.3
		expect(await monti.config.get()).toEqual({ name: "Original" });
		// ENG-TX-13.4
		expect(await readFile(initial.configFile)).toEqual(originalFile);
		// ENG-TX-13.5
		expect(listener).not.toHaveBeenCalled();
	} finally {
		await cleanup();
	}
});

it("ENG-TX-14 시험 실행에서 쓰기가 실패하면 오류를 잡아도 성공으로 끝나지 않는다", async () => {
	const error = new Error("폴더 쓰기 실패");
	const add = defineWrite({ input: folderInput, run: insertFolder });
	const monti = createMonti(db, { folders: { add, fail: failingFolderWrite(error) } });
	const listener = vi.fn();
	monti.onEvent(listener);

	const outcome = await monti
		.dryRun(async (tx) => {
			await tx.folders.add(row("First"));
			await tx.folders.fail(row("Partial")).catch(() => undefined);
			return "ok";
		})
		.catch((caught: unknown) => caught);

	// ENG-TX-14.1
	expect(outcome).toBe(error);
	// ENG-TX-14.2
	expect(await folderNames()).toEqual([]);
	// ENG-TX-14.3
	expect(listener).not.toHaveBeenCalled();
});

it("ENG-PLG-13 플러그인이 내부 쓰기 오류를 잡아도 앞서 실행한 쓰기까지 모두 되돌린다", async () => {
	const { initial, cleanup } = await devInitialState("Original");
	try {
		const error = new MontiError("CONFLICT", "폴더 쓰기 실패");
		const core = coreTestResources();
		const resources = { ...core, folders: { ...core.folders, fail: failingFolderWrite(error) } };
		type ExtendedCore = typeof resources;
		const swallowError = defineWrite<Record<string, never>, string, ExtendedCore>({
			input: emptyInput,
			run: async (_input, ctx) => {
				await ctx.core.folders.add(row("First"));
				await ctx.core.config.update({ name: "Changed" });
				await ctx.core.folders.fail(row("Partial")).catch(() => undefined);
				return "ok";
			},
		});
		const plugin: Plugin<ExtendedCore> = { name: "helper", operations: { extra: { swallowError } } };
		type WithExtra = ExtendedCore & { extra: { swallowError: typeof swallowError } };
		const monti = createMonti(db, resources, [plugin], initial) as unknown as Monti<WithExtra>;
		const listener = vi.fn();
		monti.onEvent(listener);
		const originalFile = await readFile(initial.configFile);

		const outcome = await monti.extra.swallowError().catch((caught: unknown) => caught);

		// ENG-PLG-13.1
		expect(outcome).toBe(error);
		// ENG-PLG-13.2
		expect(await folderNames()).toEqual([]);
		// ENG-PLG-13.3
		expect(await monti.config.get()).toEqual({ name: "Original" });
		// ENG-PLG-13.4
		expect(await readFile(initial.configFile)).toEqual(originalFile);
		// ENG-PLG-13.5
		expect(listener).not.toHaveBeenCalled();
	} finally {
		await cleanup();
	}
});
