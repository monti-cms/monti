import type { Database, Entry } from "@monti-cms/core";
import { createTestDatabase as createDatabase, type TestDatabase as DatabaseFixture } from "@monti-cms/test-db";

export type TestDatabase = DatabaseFixture<Database>;

export function createTestDatabase(): Promise<TestDatabase> {
	return createDatabase<Database>("http");
}

/** 검토한 작업본의 두 버전을 그대로 발행 요청에 담는다. */
export function publicationInput(entry: Entry) {
	return {
		id: entry.id,
		locale: entry.locale,
		expected_version: entry.version,
		expected_published_version: entry.published_version,
	};
}

/** 테스트 글의 실제 작업본·발행본 행. */
export function publicationRows(db: TestDatabase["db"], id: string) {
	return db
		.withTables<Record<string, Record<string, unknown>>>()
		.selectFrom("posts_data")
		.selectAll()
		.where("entry_id", "=", id)
		.orderBy("locale")
		.orderBy("status")
		.execute();
}
