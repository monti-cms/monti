import { sql } from "kysely";
import pg from "pg";
import { expect, it } from "vitest";
import { createTestDatabase, testServer } from "./index";

async function remaining(name: string) {
	const server = new pg.Client(testServer());
	await server.connect();
	try {
		const databases = await server.query("select datname from pg_database where datname = $1", [name]);
		const sessions = await server.query("select pid from pg_stat_activity where datname = $1", [name]);
		return { databases: databases.rowCount, sessions: sessions.rowCount };
	} finally {
		await server.end();
	}
}

it("서로 다른 실제 DB를 쓰고 기본 풀과 별도 연결을 닫으면 DB와 세션이 남지 않는다", async () => {
	const first = await createTestDatabase("lifecycle");
	const second = await createTestDatabase("lifecycle");
	const separate = new pg.Client({ connectionString: first.url });
	try {
		await separate.connect();
		await sql`create table fixture (id int)`.execute(first.db);
		const other = await sql<{ found: string | null }>`select to_regclass('fixture')::text as found`.execute(second.db);
		const current = await separate.query("select current_database() as name");
		expect(first.name).not.toBe(second.name);
		expect(current.rows[0].name).toBe(first.name);
		expect(other.rows[0].found).toBeNull();
	} finally {
		await separate.end();
		await Promise.all([first.drop(), second.drop()]);
	}
	expect(await remaining(first.name)).toEqual({ databases: 0, sessions: 0 });
	expect(await remaining(second.name)).toEqual({ databases: 0, sessions: 0 });
});

it("닫지 않은 별도 연결을 강제로 끊지 않고 삭제 오류로 드러내며 닫은 후에는 삭제된다", async () => {
	const fixture = await createTestDatabase("lifecycle");
	const open = new pg.Client({ connectionString: fixture.url });
	await open.connect();
	try {
		await sql`select 1`.execute(fixture.db);
		await expect(fixture.drop()).rejects.toMatchObject({ code: "55006" });
		expect((await open.query("select 1 as value")).rows).toEqual([{ value: 1 }]);
	} finally {
		await open.end();
		await fixture.drop();
	}
	expect(await remaining(fixture.name)).toEqual({ databases: 0, sessions: 0 });
}, 15_000);
