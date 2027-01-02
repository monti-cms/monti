/** 개발 서버가 뜰 때 DB의 표를 `monti.schema.ts`에 맞춘다. 운영에서는 `pnpm db:migrate`가 마이그레이션 파일로 맞춘다. */
export async function register() {
	if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "development") {
		const { prepareDevDatabase } = await import("./lib/dev-database");
		await prepareDevDatabase();
	}
}
