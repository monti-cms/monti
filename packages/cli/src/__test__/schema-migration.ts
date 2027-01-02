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

/** 구형 프로젝트의 합법 사용자 필드와 조건부 하위 필드. */
export const legacyMigrationSchema: Schema = (() => {
	const schema = structuredClone(migrationSchema);
	const fields = schema.collections.posts.fields;
	for (const name of ["version", "revision", "schema_epoch"]) fields[name] = { type: "text" };
	fields.layout = {
		type: "conditional",
		options: {
			one: { fields: { version: { type: "text" }, revision: { type: "text" }, schema_epoch: { type: "text" } } },
		},
	};
	return schema;
})();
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

/** 코어 공개 스냅샷이 기록하는 적용 의미. */
export function expectedSemantic(schema: Schema, collection: string): string {
	return Reflect.get(snapshotOf(schema).collections[collection], "semantic") as string;
}
export interface Metadata {
	epoch: string;
	semantic: string;
}
export async function registryOf(db: Kysely<Database>, collection: string): Promise<Metadata | null> {
	const found = await sql<{
		found: boolean;
	}>`select to_regclass(format('%I.%I',current_schema(),'__monti_collection_versions')) is not null as found`.execute(
		db,
	);
	if (!found.rows[0].found) return null;
	const { rows } =
		await sql<Metadata>`select epoch::text as epoch, semantic from __monti_collection_versions where collection=${collection}`.execute(
			db,
		);
	return rows[0] ?? null;
}
export type Versioned = Entry & { version: string; published_version: string | null };
/** 실제 조회한 작업본·발행본 검토 버전을 요청값으로 옮긴다. */
export function reviewed(entry: Entry) {
	const versioned = entry as Versioned;
	return {
		id: entry.id,
		locale: entry.locale,
		expected_version: versioned.version,
		expected_published_version: versioned.published_version,
	};
}
