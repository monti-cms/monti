import type { QueryExecutorProvider } from "kysely";
import { mediaReindexRequired, mediaUsesReady } from "../../db/media-use-reindex";
import { MontiError } from "../../engine/errors";

export function rejectUnreadyMediaUses(ready: boolean): void {
	if (!ready) throw new MontiError("CONFLICT", mediaReindexRequired);
}

export async function requireMediaUsesReady(db: QueryExecutorProvider): Promise<void> {
	rejectUnreadyMediaUses(await mediaUsesReady(db));
}
