/** 개발 서버가 뜰 때 DB의 표를 `monti.schema.ts`에 맞춘다. 운영에서는 `pnpm db:migrate`가 마이그레이션 파일로 맞춘다. */
export async function register() {
	if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "development") return;
	const { migrateMonti } = await import("@monti-cms/core");
	const { db } = await import("./lib/db");
	const { default: config } = await import("./monti.config");
	const { schema } = await import("./lib/schema");
	await migrateMonti({ db, config, schema });
}
