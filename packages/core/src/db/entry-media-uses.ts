import { type QueryExecutorProvider, sql } from "kysely";
import { folderScopeLockPrefix } from "./locks";
import { sqlString } from "./sql-text";

const bodyRefsFunction = "__monti_entry_body_media_refs";
const refsFunction = "__monti_entry_media_refs";
const recountFunction = "__monti_recount_entry_media_uses";
const registrationFunction = "__monti_reindex_registered_entry_media_uses";

export const entryMediaReindexRetry = "글 미디어 사용처 교정과 다른 쓰기가 겹쳤다. 마이그레이션을 다시 실행해야 한다";

/** 블록 트리의 자식만 따라간다. 배열 단위로 실제 하위 목록을 순회해 재귀 CTE의 행 추정치가 기하급수로 증가하지
 * 않으며 깊이 때문에 SQL 함수의 호출 스택이 쌓이지 않는다. ROWS는 바깥의 결합 계획에만 쓰는 본문당 참조 추정치다. */
const bodyMediaRefsSql = `
CREATE FUNCTION ${bodyRefsFunction}(p_blocks jsonb)
RETURNS SETOF text LANGUAGE plpgsql IMMUTABLE ROWS 8 AS $monti_body_media$
DECLARE batches jsonb[] := ARRAY[p_blocks]; batch_index integer := 1; block jsonb; ref jsonb;
BEGIN
 IF jsonb_typeof(p_blocks) IS DISTINCT FROM 'array' THEN RETURN; END IF;
 WHILE batch_index <= cardinality(batches) LOOP
  FOR block IN SELECT value FROM jsonb_array_elements(batches[batch_index]) LOOP
   IF jsonb_typeof(block#>'{attrs,mediaId}')='string' THEN
     RETURN NEXT block#>>'{attrs,mediaId}';
   END IF;
   IF jsonb_typeof(block#>'{attrs,mediaIds}')='array' THEN
     FOR ref IN SELECT value FROM jsonb_array_elements(block#>'{attrs,mediaIds}') LOOP
       IF jsonb_typeof(ref)='string' THEN RETURN NEXT ref#>>'{}'; END IF;
     END LOOP;
   END IF;
   IF jsonb_typeof(block->'children')='array' THEN
     batches := array_append(batches,block->'children');
   END IF;
  END LOOP;
  batch_index := batch_index+1;
 END LOOP;
END
$monti_body_media$;
`;

/** 등록된 저장 의미와 실제 사본으로부터 경로별 미디어 참조를 고른다. 모든 언어·사본에서 같은 글과 경로의 같은 미디어는 한 번만
 * 센다. 테이블 식별자는 PostgreSQL의 %I로 인용하고, 스키마 의미와 글 ID는 바인딩한다. */
const entryMediaRefsSql = `
CREATE FUNCTION ${refsFunction}(p_schema text, p_collection text, p_entry uuid[])
RETURNS TABLE(source_id uuid, field_path text, media_id uuid)
LANGUAGE plpgsql AS $monti_media_uses$
DECLARE meaning jsonb;
BEGIN
 EXECUTE format('select semantic::jsonb from %I.__monti_collection_versions where collection=$1',p_schema)
 INTO STRICT meaning USING p_collection;
 RETURN QUERY EXECUTE format($monti_media_query$
 WITH
 copies AS MATERIALIZED (
    SELECT d.entry_id,d.locale,d.status,to_jsonb(d) AS content
    FROM %I.%I d WHERE ($2 IS NULL OR d.entry_id=any($2))
 ),
 slots(path,column_name,selector,branch,many) AS (
    SELECT f.key,f.key,NULL::text,NULL::text,coalesce((f.value->>'many')::boolean,false)
    FROM jsonb_each($1->'fields') f WHERE f.value->>'type'='media'
    UNION ALL
    SELECT f.key||'.'||o.key||'.'||sub.key,f.key||'__'||o.key||'__'||sub.key,
           f.key,o.key,coalesce((sub.value->>'many')::boolean,false)
    FROM jsonb_each($1->'fields') f
    CROSS JOIN LATERAL jsonb_each(CASE WHEN f.value->>'type'='conditional' THEN f.value->'options' ELSE '{}'::jsonb END) o
    CROSS JOIN LATERAL jsonb_each(o.value) sub WHERE sub.value->>'type'='media'
 ),
 fields(entry_id,path,reference) AS (
    SELECT c.entry_id,s.path,c.content->>s.column_name
    FROM copies c CROSS JOIN slots s
    WHERE NOT s.many AND (s.selector IS NULL OR c.content->>s.selector=s.branch)
    UNION ALL
    SELECT c.entry_id,s.path,r.media_id::text
    FROM copies c JOIN %I.%I r USING (entry_id,locale,status)
    JOIN slots s ON s.many AND r.path=s.path
    WHERE s.selector IS NULL OR c.content->>s.selector=s.branch
 ),
 body_refs(entry_id,path,reference) AS (
    SELECT c.entry_id,'body',r.value FROM copies c
    CROSS JOIN LATERAL %I.${bodyRefsFunction}(c.content#>'{body,blocks}') r(value)
    WHERE coalesce(($1->>'body')::boolean,false)
 ),
 wanted AS (SELECT * FROM fields UNION ALL SELECT * FROM body_refs)
 SELECT DISTINCT w.entry_id,w.path,m.id
 FROM wanted w JOIN %I.media m
 ON m.id=CASE WHEN w.reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN w.reference::uuid ELSE NULL END
 $monti_media_query$,p_schema,p_collection||'_data',p_schema,p_collection||'_rels',p_schema,p_schema)
 USING meaning,p_entry;
END
$monti_media_uses$;
`;

/** 사용처 행을 교체하기 전에 참조 미디어 행을 id 순으로 잠근다. 잠금을 기다리는 동안 지워진 미디어는 다시 고를 때 제외한다. */
const recountSql = `
CREATE FUNCTION ${recountFunction}(p_schema text,p_collection text,p_entry uuid[])
RETURNS void LANGUAGE plpgsql AS $monti_media_uses$
BEGIN
 EXECUTE format('select m.id from %I.media m where m.id in (select media_id from %I.${refsFunction}($1,$2,$3)) order by m.id for key share',p_schema,p_schema)
 USING p_schema,p_collection,p_entry;
 EXECUTE format('delete from %I.media_uses where source_kind=''entry'' and source_id in (select id from %I.%I where $1 is null or id=any($1))',p_schema,p_schema,p_collection)
 USING p_entry;
 EXECUTE format('insert into %I.media_uses(media_id,source_kind,source_id,field_path) select media_id,''entry'',source_id,field_path from %I.${refsFunction}($1,$2,$3)',p_schema,p_schema)
 USING p_schema,p_collection,p_entry;
END
$monti_media_uses$;
`;

/** 구형 DB의 등록은 프로젝트 SQL이 적용될 때 일어난다. 이미 사본이 있는 컬렉션만 교정하고, 스키마 잠금 아래에서 다른 범위 잠금을 기다리지 않는다. */
const registrationSql = `
CREATE FUNCTION ${registrationFunction}() RETURNS trigger LANGUAGE plpgsql AS $monti_media_uses$
DECLARE has_copies boolean; scope_name text;
BEGIN
 EXECUTE format('select exists(select 1 from %I.%I)',TG_TABLE_SCHEMA,NEW.collection||'_data') INTO has_copies;
 IF NOT has_copies THEN RETURN NEW; END IF;
 FOR scope_name IN SELECT scope FROM unnest(array[NEW.collection,'media']) AS scopes(scope) ORDER BY scope COLLATE "C" LOOP
   IF NOT pg_try_advisory_xact_lock(hashtextextended(${sqlString(folderScopeLockPrefix)}||scope_name,0)) THEN
     RAISE EXCEPTION USING ERRCODE='55P03',MESSAGE=${sqlString(entryMediaReindexRetry)};
   END IF;
 END LOOP;
 EXECUTE format('select %I.${recountFunction}($1,$2,NULL::uuid[])',TG_TABLE_SCHEMA)
 USING TG_TABLE_SCHEMA,NEW.collection;
 RETURN NEW;
END
$monti_media_uses$;
`;

const registrationTriggerSql = `
CREATE TRIGGER ${registrationFunction} AFTER INSERT ON __monti_collection_versions
FOR EACH ROW EXECUTE FUNCTION ${registrationFunction}();
`;

/** 최초 설치용 SQL. 등록된 컬렉션의 교정과 이후 첫 등록에서 같은 추출·교체 절차를 쓴다. */
export const entryMediaUsesStatements = [
	bodyMediaRefsSql,
	entryMediaRefsSql,
	recountSql,
	registrationSql,
	registrationTriggerSql,
];

/** ids가 null이면 컬렉션 전체, 아니면 지정한 글들의 사용처만 교체한다. */
export async function reindexEntryMediaUses(
	db: QueryExecutorProvider,
	collection: string,
	ids: string[] | null,
): Promise<void> {
	await sql`select ${sql.id(recountFunction)}(current_schema()::text,${collection},${ids}::uuid[])`.execute(db);
}
