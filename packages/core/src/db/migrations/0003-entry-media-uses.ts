import { installMediaUseQueue, reindexRegisteredEntryMediaUses } from "../media-use-reindex";
import type { Migration, MigrationDb } from "../types";

/** 기존 등록 컬렉션의 작업본 및 발행본 사용처를 함께 교정한다. */
function upgrade(db: MigrationDb): Promise<void> {
	return reindexRegisteredEntryMediaUses(db, () => installMediaUseQueue(db));
}

export const entryMediaUsesMigration: Migration = { name: "0003-entry-media-uses", up: upgrade };
