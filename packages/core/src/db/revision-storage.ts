import { sql } from "kysely";
import { sqlName, sqlString } from "./sql-text";
import type { MigrationDb } from "./types";

export const revisionColumn = "__monti_revision";
export const publishedFromRevisionColumn = "__monti_published_from_revision";
export const collectionVersionsTable = "__monti_collection_versions";
const sequence = "__monti_revision_seq";

/** 컬렉션 기본 테이블에만 다는 식별용 주석. */
export const collectionMarker = "monti:collection";

/** 현재 DB 스키마의 예약 sequence에서 새 사본 번호를 얻는다. */
export function nextRevision() {
	return sql.raw<string>(nextRevisionText);
}

export const nextRevisionText = `nextval(format('%I.%I', current_schema(), ${sqlString(sequence)})::regclass)`;

/** 새 테이블의 기본값은 생성 시점의 현재 스키마 sequence에 연결한다. */
export const newCopyStorageDDL = `
		${sqlName(revisionColumn)} bigint not null default nextval('${sequence}'::regclass),
		${sqlName(publishedFromRevisionColumn)} bigint,`;

/** 코어 단계에서 처음 만드는 예약 객체. 이미 있는 사용자 객체를 가져오지 않는다. */
export async function createRevisionStorage(db: MigrationDb): Promise<void> {
	await sql.raw(`create sequence ${sqlName(sequence)} as bigint minvalue 1 no cycle cache 1`).execute(db);
	await sql
		.raw(`create table ${sqlName(collectionVersionsTable)} (
		collection text primary key,
		epoch bigint not null check (epoch > 0),
		semantic text not null
	)`)
		.execute(db);
}

/** 현재 스키마에서 Monti가 실제 만든 컬렉션만 읽는다. */
export async function markedCollections(db: Pick<MigrationDb, "getExecutor">): Promise<string[]> {
	const { rows } = await sql<{ name: string }>`
		select c.relname as name from pg_class c join pg_namespace n on n.oid=c.relnamespace
		where n.nspname=current_schema() and c.relkind='r' and obj_description(c.oid,'pg_class')=${collectionMarker}
		order by c.relname
	`.execute(db);
	return rows.map(({ name }) => name);
}

/** 옛 프로젝트 0001 또는 core 0002가 아직 고정 버전 열을 만들지 않은 실제 테이블만 보완한다. */
export function ensureLegacyStorageSql(collection: string): string {
	const body = `declare
		scope text := current_schema();
		target text := format('%I.%I', scope, ${sqlString(`${collection}_data`)});
		seq_name text := format('%I.%I', scope, ${sqlString(sequence)});
		target_oid regclass := to_regclass(target);
		seq_oid regclass := to_regclass(seq_name);
		rev_att pg_attribute%rowtype;
		marker_att pg_attribute%rowtype;
	begin
		if target_oid is null or seq_oid is null or not exists
			(select 1 from pg_class where oid=target_oid and relkind='r') or not exists
			(select 1 from pg_class where oid=seq_oid and relkind='S') then
			raise exception '현재 스키마의 예약 버전 저장 구조가 없다';
		end if;
		select * into rev_att from pg_attribute where attrelid=target_oid and attname=${sqlString(revisionColumn)} and not attisdropped;
		select * into marker_att from pg_attribute where attrelid=target_oid and attname=${sqlString(publishedFromRevisionColumn)} and not attisdropped;
		if rev_att.attnum is null and marker_att.attnum is null then
			execute format('alter table %s add column ${sqlName(revisionColumn)} bigint not null default nextval(%L::regclass),
				add column ${sqlName(publishedFromRevisionColumn)} bigint', target, seq_name);
			execute format('update %s p set ${sqlName(publishedFromRevisionColumn)}=d.${sqlName(revisionColumn)}
				from %s d where p.entry_id=d.entry_id and p.locale=d.locale and p.status=''published''
				and d.status=''draft'' and d.updated_at<=p.updated_at', target,target);
		elsif rev_att.attnum is null or marker_att.attnum is null
			or rev_att.atttypid<>'bigint'::regtype or marker_att.atttypid<>'bigint'::regtype
			or not rev_att.attnotnull or marker_att.attnotnull or not rev_att.atthasdef or marker_att.atthasdef
			or not exists (select 1 from pg_attrdef def join pg_depend dep on dep.objid=def.oid and dep.classid='pg_attrdef'::regclass
				where def.adrelid=target_oid and def.adnum=rev_att.attnum and dep.refobjid=seq_oid and dep.refclassid='pg_class'::regclass) then
			raise exception '예약된 사본 버전 열이 충돌한다';
		end if;
	end;`;
	return `do ${sqlString(body)}`;
}
