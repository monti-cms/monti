import type { Migration, MigrationDb } from "@monti-cms/core";
import { sql } from "kysely";

/** 저장된 모델을 고른 연결 대상. 과거에 이미 대상이 바뀌었는지는 알 수 없어 현재 연결 대상으로 기존 설정을 유지한다. */
async function addModelTarget(db: MigrationDb): Promise<void> {
	await db.schema
		.withSchema("ai")
		.alterTable("settings")
		.addColumn("model_service", "text")
		.addColumn("model_base_url", "text")
		.execute();
	// 이 버전이 지원한 공급자를 고정한다. 이후 공급자 추가가 과거 마이그레이션의 의미를 바꾸지 않는다.
	await sql`
		update ai.settings s
		set model_service = k.service, model_base_url = k.base_url
		from public.api_keys k
		where s.key_id = k.id and s.model is not null
		and k.service in ('openai', 'anthropic', 'google', 'openrouter', 'openai-compatible')
	`.execute(db);
}

export const modelTarget: Migration = { name: "0002-model-target", up: addModelTarget };
