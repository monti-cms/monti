import type { Migration } from "../types";
import { initial } from "./0001-initial";
import { coreRevisionMigration } from "./0002-entry-revisions";
import { coreEntryMediaUsesMigration } from "./0003-entry-media-uses";

/** 코어 내장 마이그레이션 목록, 실행 순서대로. */
export const coreMigrations: readonly Migration[] = [initial, coreRevisionMigration, coreEntryMediaUsesMigration];
