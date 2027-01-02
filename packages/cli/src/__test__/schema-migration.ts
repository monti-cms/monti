import { type Database, type Entry, type Schema, snapshotOf } from "@monti-cms/core";
import { type Kysely, sql } from "kysely";

/** 이전 snapshot의 허용 컬렉션 키에 달러 인용 구분자가 있어도 SQL 문장 경계가 깨지면 안 된다. */
export const catalogCollection = "catalog$monti_scope$";

/** 서로 다른 다건 관계 경로가 같은 대상 열을 쓰며 각 언어에 저장/발행할 수 있는 스키마. */
export const migrationSchema: Schema = {
	locales: ["ko", "en"],
	collections: {
		posts: {
			body: true,
			fields: {
				title: { type: "text" },
				obsolete: { type: "text" },
				related: { type: "relation", many: true, to: "notes" },
				secondary: { type: "relation", many: true, to: "notes" },
			},
		},
		notes: { fields: { title: { type: "text" } } },
		[catalogCollection]: { fields: { title: { type: "text" } } },
	},
};

/** 물리 열 타입은 같지만 허용 값의 의미가 달라지는 새 스키마. 인용부호도 유효한 선택 값이다. */
export function selectSchema(): Schema {
	const next = structuredClone(migrationSchema);
	next.collections.posts.fields.title = {
		type: "select",
		options: ["Draft", "Public", "Updated", "Translation", "Changed", "O'Brien; -- 한글 \\ $monti$"],
	};
	return next;
}

/** 두 경로가 같은 대상 열을 공유하므로 물리 구조를 바꾸지 않고 하나의 경로를 바꾼다. */
export function relationSchema(): Schema {
	const next = structuredClone(migrationSchema);
	delete next.collections.posts.fields.related;
	next.collections.posts.fields.replacement = { type: "relation", many: true, to: "notes" };
	return next;
}

/** 구버전과 같은 물리 열 정보만 보관한 파일 스냅샷. */
export function legacySnapshotOf(schema: Schema) {
	return {
		collections: Object.fromEntries(
			Object.entries(snapshotOf(schema).collections).map(([name, { data, rels }]) => [name, { data, rels }]),
		),
	};
}

/** 코어의 공개 스냅샷 계약이 기록하는 정규화 저장 의미를 읽는다. */
export function expectedComment(schema: Schema, collection: string): string {
	const semantic = Reflect.get(snapshotOf(schema).collections[collection], "semantic");
	return `monti:semantic:v1:${semantic}`;
}

/** 실제 DB에 적용된 저장 의미는 시스템 소유 데이터 테이블 comment에 기록한다. */
export async function semanticComment(db: Kysely<Database>, collection: string): Promise<string | null> {
	const { rows } = await sql<{ value: string | null }>`
		select obj_description(c.oid, 'pg_class') as value from pg_class c
		join pg_namespace n on n.oid = c.relnamespace
		where n.nspname = current_schema() and c.relname = ${`${collection}_data`}
	`.execute(db);
	return rows[0]?.value ?? null;
}

/** 실제 조회한 작업본·발행본 검토 시각을 요청값으로 옮긴다. */
export function reviewed(entry: Entry) {
	return {
		id: entry.id,
		locale: entry.locale,
		expected_updated_at: entry.updated_at.toISOString(),
		expected_published:
			entry.published_at !== null && entry.published_updated_at !== null
				? { updated_at: entry.published_updated_at.toISOString(), published_at: entry.published_at.toISOString() }
				: null,
	};
}
