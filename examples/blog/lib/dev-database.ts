import { migrateMonti } from "@monti-cms/core";
import config from "../monti.config";
import { db } from "./db";
import { schema } from "./schema";

/** 개발 서버에서만 Node.js DB를 준비한다. */
export async function prepareDevDatabase() {
	try {
		await migrateMonti({ db, config, schema });
	} catch (error) {
		const message = databaseSetupMessage(error);
		if (message === undefined) throw error;
		// Next.js가 같은 오류의 스택을 덧붙이지 않게 안내를 내고 개발 서버를 끝낸다.
		console.error(`Monti: ${message}`);
		process.exit(1);
	}
}

/** 연결 주소에서 DB 이름과 로컬 주소가 예제 기본값인 경우에만 실행 예시를 만든다. 접속 정보는 출력하지 않는다. */
function exampleCreateCommand(databaseUrl: string | undefined): string | undefined {
	const url = URL.parse(databaseUrl ?? "");
	if (url === null || !["postgres:", "postgresql:"].includes(url.protocol) || url.search !== "") return undefined;
	if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return undefined;
	const name = url.pathname.slice(1);
	if (!["monti_blog", "monti_blog_dev"].includes(name)) return undefined;
	const host = url.hostname === "[::1]" ? "::1" : url.hostname;
	return `createdb -h ${host}${url.port ? ` -p ${url.port}` : ""} ${name}`;
}

/** DB가 없거나 연결을 거절한 경우만 안전한 안내로 바꾼다. 그 밖의 실패는 그대로 전달한다. */
function databaseSetupMessage(error: unknown): string | undefined {
	const { code } = Object(error) as { code?: unknown };
	if (code === "3D000") {
		const command = exampleCreateCommand(process.env.DATABASE_URL);
		return command === undefined
			? "DB가 없다. PostgreSQL에서 사용할 DB를 만들거나 DATABASE_URL을 확인한다."
			: `DB가 없다. ${command} 또는 DATABASE_URL을 확인한다.`;
	}
	if (code === "ECONNREFUSED") return "DB에 연결하지 못했다. PostgreSQL 서버가 실행 중인지와 DATABASE_URL을 확인한다.";
	return undefined;
}
