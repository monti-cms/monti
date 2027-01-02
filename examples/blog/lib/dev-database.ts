import { migrateMonti } from "@monti-cms/core";
import { sql } from "kysely";
import config from "../monti.config";
import { schema } from "./schema";

/** 개발 서버에서만 Node.js DB를 준비한다. */
export async function prepareDevDatabase() {
	if (!process.env.DATABASE_URL) stopWithMessage("DATABASE_URL이 없다. .env.local에 PostgreSQL 주소를 적는다.");
	const { db } = await import("./db");
	try {
		await sql`select 1`.execute(db);
	} catch (error) {
		const message = databaseSetupMessage(error);
		if (message === undefined) throw error;
		stopWithMessage(message);
	}
	// 초기 연결 이후 발생한 마이그레이션·플러그인 오류는 DB 준비 문제로 바꾸지 않는다.
	await migrateMonti({ db, config, schema });
}

/** Next.js가 같은 오류의 스택을 덧붙이지 않게 안내를 내고 개발 서버를 끝낸다. */
function stopWithMessage(message: string): never {
	console.error(`Monti: ${message}`);
	process.exit(1);
}

/** 연결 주소에서 DB 이름과 로컬 주소가 예제 기본값인 경우에만 실행 예시를 만든다. 접속 정보는 출력하지 않는다. */
function exampleCreateCommand(databaseUrl: string | undefined): string | undefined {
	const url = URL.parse(databaseUrl ?? "");
	if (url === null || !["postgres:", "postgresql:"].includes(url.protocol) || url.search !== "") return undefined;
	if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return undefined;
	const name = url.pathname.slice(1);
	if (!["monti_blog", "monti_blog_dev"].includes(name)) return undefined;
	const user = safeCommandUser(url.username);
	if (user === undefined) return undefined;
	const host = url.hostname === "[::1]" ? "::1" : url.hostname;
	return `createdb -h ${host}${url.port ? ` -p ${url.port}` : ""}${user ? ` -U ${user}` : ""} ${name}`;
}

/** 터미널 종류에 따라 다르게 해석되는 사용자 이름은 명령에 넣지 않는다. 빈 이름은 기본 접속 사용자다. */
function safeCommandUser(encoded: string): string | undefined {
	try {
		const name = decodeURIComponent(encoded);
		return name === "" || /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name) ? name : undefined;
	} catch {
		return undefined;
	}
}

/** 초기 DB 연결 실패 중 DB·서버·인증 설정만 안전한 안내로 바꾼다. 그 밖의 실패는 그대로 전달한다. */
function databaseSetupMessage(error: unknown): string | undefined {
	const { code } = Object(error) as { code?: unknown };
	if (code === "3D000") {
		const command = exampleCreateCommand(process.env.DATABASE_URL);
		return command === undefined
			? "DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다."
			: `DB가 없다. ${command} 또는 DATABASE_URL을 확인한다.`;
	}
	if (code === "ECONNREFUSED") return "DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다.";
	if (code === "28000") return "PostgreSQL에 로그인할 수 없다. 역할과 DATABASE_URL을 확인한다.";
	if (code === "28P01") return "PostgreSQL 인증에 실패했다. 사용자·비밀번호와 DATABASE_URL을 확인한다.";
	return undefined;
}
