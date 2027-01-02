import type { Database } from "@monti-cms/core";
import { createTestDatabase as createDatabase, type TestDatabase as DatabaseFixture } from "@monti-cms/test-db";

export type TestDatabase = DatabaseFixture<Database>;

export function createTestDatabase(): Promise<TestDatabase> {
	return createDatabase<Database>("http");
}
