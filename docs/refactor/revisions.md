# `@monti-cms/revisions` 개발 기준

이 문서는 `@monti-cms/revisions`(`packages/revisions`)를 개발할 때 따르는 유일한 기준이다. 코어의 계약(`Operation`, `Plugin`, `ctx.core`, `onEvent`, `flushEvents`, `transaction`, `dryRun`, `validateDoc`, `MigrationDb`, `MontiError`)은 [core.md](core.md)를, 어드민 화면 확장 계약(`defineAdminPlugin`, `AdminPluginApi`, `AdminPluginContext`, `StatusBar`)은 [admin.md](admin.md)를 따른다.

## 1. 경계와 원칙

판단 기준은 하나다. **"글의 발행 시점 스냅샷 이력을 기록·조회·삭제·복원하는 최소 서버 플러그인과, 이를 편집기 상태 줄에 연결하는 어드민 플러그인 UI를 만드는 데 필요한가?"**

**`revisions`가 하는 일**
- **코어 서버 플러그인 (`revisions(options?)`, `.`)**:
  - `monti.config.ts`에 `plugins: [revisions()]` 한 줄로 전용 PostgreSQL `revisions` 스키마 마이그레이션(`0001-initial`), 이벤트 기반 자동 기록·정리(`onEvent`), 그리고 Operation 4종(`revisions.list`, `revisions.get`, `revisions.delete`, `revisions.restore`)을 엔진에 등록한다.
  - 추가 배선 없이 `@monti-cms/cli`, `@monti-cms/http`, `@monti-cms/ai`, `monti.spec()`에서 모두 같은 파이프라인으로 동작한다.
- **발행 이력 자동 기록·정리 (`onEvent`)**:
  - `entries.publish` 커밋 후 내부 직렬 큐에서 `(entry_id, locale)`별 스냅샷을 순차 버전 번호(`1, 2, ...`)로 기록하고, `maxPerLocale`를 넘으면 오래된 이력을 정리한다.
  - `entries.removeLocale`, `trash.delete`, `schema.update`에 맞춰 사라진 언어·글·컬렉션의 이력을 정리한다.
  - `onEvent`가 내부 직렬 큐의 작업 Promise를 반환하므로 단기 프로세스(CLI 등)와 테스트는 별도 메서드 없이 코어의 `monti.flushEvents()`로 완료를 기다린다.
- **조회·삭제·복원 Operation 4종**:
  - `revisions.list` (`defineRead`): `REPEATABLE READ` 읽기 스냅샷으로 이력 요약 목록과 전체 개수를 반환한다.
  - `revisions.get` (`defineRead`): 단건 이력의 전체 스냅샷(`fields`, `body?`)을 반환한다.
  - `revisions.delete` (`defineWrite`): 단건 이력을 삭제한다.
  - `revisions.restore` (`defineWrite`): 선택한 이력의 스냅샷을 현재 스키마·활성 참조·본문·슬러그에 맞춰 안전하게 보정한 뒤 `ctx.core.entries.update`로 작업본에만 복원하고 경고 목록(`warnings`)을 돌려준다.
- **타입 안전 헬퍼 (`revisionsOf`)**: `monti`, `monti.transaction`의 `tx`, `monti.dryRun`의 `tx`에서 `revisions` 리소스 클라이언트를 타입 안전하게 꺼낸다.
- **어드민 UI 플러그인 (`./admin` · `./admin.css`)**:
  - 서버 코드를 브라우저 번들에 섞지 않도록 분리된 `./admin` 서브패스(`export default revisionsAdmin`)에서 `defineAdminPlugin({ name: "revisions", editorViews: [...] })`를 제공한다.
  - 편집기 상단 `발행 및 글 작업` 메뉴(`발행 이력`)와 하단 상태 줄 단추(`이력` + 개수 배지)에서 진입하는 **전체 화면 이력 모드(`EditorShell`)**를 제공한다: 왼쪽 `DocumentCanvas`에서 선택한 버전을 실제 문서 타이포와 인라인 `SourceDiff`(`변경 표시` ↔ `원본 보기`)로 읽고 복원(`dryRun` 사전 경고 + `expected_version` 직렬 복원)·삭제하며, 오른쪽 전체 높이 `FloatingPanel surface="inset"`에서 이력 목록을 1클릭으로 탐색한다.

**`revisions`가 하지 않는 일**
- 초안 저장(`entries.update`)마다 이력 생성(발행 시점 스냅샷만 기록한다).
- 플러그인 설치 전 이미 발행되어 있던 글의 소급 이력 생성(설치 이후 다음 `entries.publish`부터 기록한다).
- `entries.replaceReferences` 실행 시 별도 이력 생성(기존 발행 이력은 발행 당시 스냅샷을 그대로 보존한다).
- `revisions.restore`에서의 자동 발행(작업본에만 저장하며, 발행은 편집자가 확인 후 `entries.publish`로 실행한다).
- `schema.update`에서 `locales` 배열에서 언어를 제거할 때 이력 삭제(코어가 `<collection>_data` 행을 유지하므로 이력도 유지한다).
- 별도의 `flush()` 메서드나 `revisionsMigrations` 공개 export(코어의 `monti.flushEvents()`와 `revisions().migrations`를 그대로 사용한다).

## 2. 공개 API

```ts
import type { Doc, DocIssue, Entry, ListResult, Monti, MontiEvent, Plugin } from "@monti-cms/core";

export interface RevisionsPluginOptions {
	/** `(entry_id, locale)`당 최대 보관 이력 수(`1..2_147_483_647` 정수, 생략하면 무제한). */
	maxPerLocale?: number;
	/** `onEvent` 처리 중 오류가 났을 때 호출하는 콜백(생략하면 오류를 격리해 무시한다). */
	onError?: (error: unknown, event: MontiEvent) => void;
}

export interface RevisionSummary {
	id: string;
	entry_id: string;
	collection: string;
	locale: string;
	version: number;
	slug: string;
	/** 발행본의 `published_at` 시각(재발행 시 유지될 수 있으므로 발행 이력 구분 시각은 `created_at`이 기준이다). */
	published_at: Date;
	/** 이력이 기록된 시각(밀리초 정밀도). */
	created_at: Date;
}

export interface Revision extends RevisionSummary {
	fields: Record<string, unknown>;
	/** 발행 당시 본문 스냅샷. 본문이 꺼진 컬렉션(`body`가 `null`)이면 키를 생략한다. */
	body?: Doc;
}

export interface RevisionsListInput {
	entry_id: string;
	locale?: string;
	order?: "asc" | "desc";
	limit?: number;
	offset?: number;
}

export interface RevisionIdInput {
	id: string;
}

export interface RevisionRestoreInput {
	id: string;
	expected_version?: string;
}

export type RestoreWarning =
	| { kind: "dropped_field"; path: string }
	| { kind: "incompatible_field"; path: string; reason: string }
	| { kind: "dropped_reference"; path: string; refId: string }
	| { kind: "dropped_body" }
	| { kind: "incompatible_body"; issues: DocIssue[] }
	| { kind: "body_unchanged" }
	| { kind: "slug_conflict"; requested: string; kept: string | null };

export interface RestoreResult {
	entry: Entry;
	revision: RevisionSummary;
	warnings: RestoreWarning[];
}

export interface RevisionsClient {
	list(input: RevisionsListInput): Promise<ListResult<RevisionSummary>>;
	get(input: RevisionIdInput): Promise<Revision>;
	delete(input: RevisionIdInput): Promise<void>;
	restore(input: RevisionRestoreInput): Promise<RestoreResult>;
}

/** `monti.transaction` 콜백이 받는 클라이언트 타입. */
export type TransactionClient = Parameters<Parameters<Monti["transaction"]>[0]>[0];
/** `monti.dryRun` 콜백이 받는 쓰기 전용 클라이언트 타입. */
export type DryRunClient = Parameters<Parameters<Monti["dryRun"]>[0]>[0];

export function revisions(options?: RevisionsPluginOptions): Plugin;

export function revisionsOf(monti: Monti): RevisionsClient;
export function revisionsOf(tx: TransactionClient): RevisionsClient;
export function revisionsOf(tx: DryRunClient): Pick<RevisionsClient, "delete" | "restore">;
```

- **플러그인 이름**: `name: "@monti-cms/revisions"`.
- **옵션 검증**: `maxPerLocale`이 주어졌는데 `1..2_147_483_647` 범위의 정수가 아니면 `revisions(options)` 호출 시 즉시 `MontiError("BAD_REQUEST", ...)`를 던진다.
- **`revisionsOf`**: `monti`·`transaction`의 `tx`·`dryRun`의 `tx`에서 `revisions` 리소스를 꺼낸다. 플러그인이 등록되어 있지 않거나 필요한 작업이 없으면 `MontiError("BAD_REQUEST", ...)`를 던진다.

## 3. 데이터베이스 구조 (`revisions` 스키마)

코어 규칙([core.md](core.md) 5절)에 따라 `public` 스키마는 건드리지 않고, 전용 PostgreSQL 스키마 `revisions` 아래 단일 테이블을 둔다. 마이그레이션 `0001-initial`은 `MigrationDb`로 실행하며 `search_path`를 변경하지 않는다.

```mermaid
erDiagram
  revisions {
    uuid id PK
    uuid entry_id "NOT NULL"
    text collection "NOT NULL"
    text locale "NOT NULL"
    integer version "NOT NULL CHECK (version >= 1)"
    text slug "NOT NULL"
    jsonb fields "NOT NULL"
    jsonb body "NULL"
    timestamptz_3 published_at "NOT NULL"
    timestamptz_3 created_at "NOT NULL DEFAULT date_trunc('milliseconds', now())"
  }
```

| 열 | 타입 | 제약 | 설명 |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY` | 이력 고유 식별자 |
| `entry_id` | `uuid` | `NOT NULL` | 원글 ID |
| `collection` | `text` | `NOT NULL` | 컬렉션 키 |
| `locale` | `text` | `NOT NULL` | 언어 코드 |
| `version` | `integer` | `NOT NULL CHECK (version >= 1)` | `(entry_id, locale)`별 발행 순번(`1`부터 증가) |
| `slug` | `text` | `NOT NULL` | 발행 당시 슬러그 |
| `fields` | `jsonb` | `NOT NULL` | 발행 당시 필드 값 스냅샷 |
| `body` | `jsonb` | `NULL` | 발행 당시 본문 스냅샷(본문이 꺼진 컬렉션은 `NULL`) |
| `published_at` | `timestamptz(3)` | `NOT NULL` | 발행본의 `published_at`(재발행 시 유지될 수 있음) |
| `created_at` | `timestamptz(3)` | `NOT NULL DEFAULT date_trunc('milliseconds', now())` | 이력 생성 시각(발행 이력 구분 기준 시각) |

- **제약 및 색인**:
  - `revisions_entry_locale_version_key`: `UNIQUE (entry_id, locale, version)` — 같은 `(entry_id, locale)`의 버전 중복을 막고, PostgreSQL B-Tree 역방향 스캔으로 `(entry_id, locale, version DESC/ASC)` 조회를 함께 처리한다(중복 인덱스 생략).
  - `revisions_collection_entry_idx`: `INDEX (collection, entry_id)` — 컬렉션·글 단위 고아 정리와 삭제 조회를 가속한다.
- **컬렉션 테이블에 외래 키를 두지 않는 이유**: 사용자 컬렉션 테이블은 `monti.schema.ts`에 따라 동적으로 생성·삭제되므로 정적 마이그레이션에서 FK를 걸 수 없다. 대신 4절의 `FOR KEY SHARE` 생존 확인과 단일 멱등 정리 루틴으로 정합성을 보장한다.

## 4. 이벤트 기록과 정리 (`onEvent`)

### 4.1 직렬 큐와 오류 격리

- 플러그인 인스턴스는 내부 직렬 Promise 큐를 가진다. `onEvent(event, { monti })`가 호출되면 관심 이벤트(`entries.publish`, `entries.removeLocale`, `trash.delete`, `schema.update`)를 큐 뒤에 매달고 그 작업이 끝날 때 풀리는 Promise를 반환한다.
- 코어의 `monti.flushEvents()`는 이 반환 Promise를 추적하므로, 호출자가 `await monti.flushEvents()`를 실행하면 그때까지 발행된 모든 이벤트의 기록·정리가 DB에 반영된 뒤 반환한다.
- 큐 안의 작업이 실패하면 `options.onError?.(error, event)`를 호출하고(`onError` 내부가 던지는 예외도 격리) 오류를 삼킨 뒤 다음 큐 항목을 정상 처리한다.

### 4.2 `entries.publish` — 스냅샷 기록과 `maxPerLocale` 정리

1. `monti.transaction(async (_tx, trx) => ...)` 안에서 `(entry_id, locale)` 트랜잭션 자문 잠금(`pg_advisory_xact_lock(hashtextextended('monti:revisions:' || entry_id || ':' || locale, 0))`)을 잡는다.
2. `${sql.table(`${collection}_data`)}`에서 `entry_id = $1 AND locale = $2 AND status = 'draft'` 행에 `FOR KEY SHARE`를 걸어 조회한다.
   - 행이 없거나(이미 `entries.removeLocale`·`trash.delete`로 영구 삭제됨) **컬렉션 테이블**(`${collection}_data`) 자체가 사라져 PostgreSQL `42P01`(`undefined_table`)이 나면(트랜잭션 밖에서 컬렉션 테이블 조회 단계의 `42P01`만 잡아 무시) 이력을 삽입하지 않고 건너뛴다. 이로써 프로세스 간 발행↔삭제 경합으로 인한 고아 이력을 방지한다. 반대로 `revisions.revisions` 테이블 자체가 없는 경우의 `42P01`은 무시하지 않고 `onError`로 전달한다.
   - `trash.move`는 `<collection>_data` 행을 지우지 않으므로 발행 직후 휴지통으로 옮겨진 글의 정당한 발행 이력은 그대로 기록된다.
3. 행이 살아 있으면 같은 트랜잭션 안에서 `COALESCE(MAX(version), 0) + 1`로 다음 버전을 정하고 `revisions.revisions`에 스냅샷을 삽입한다(`body`는 `entry.body === undefined ? null : entry.body`).
4. `options.maxPerLocale`가 설정되어 있으면 같은 `(entry_id, locale)`에서 `version DESC` 기준 최신 `maxPerLocale`개만 남기고 나머지 오래된 이력을 같은 트랜잭션 안에서 삭제한다.
   - 버전 번호는 항상 `COALESCE(MAX(version), 0) + 1`로 부여하므로 `maxPerLocale`로 오래된 버전이 정리되어도 버전 번호는 계속 증가한다. 별도 시퀀스 카운터를 두지 않으므로 최신 버전을 `revisions.delete`로 직접 삭제한 뒤 재발행하면 삭제했던 번호가 다시 부여될 수 있다.

### 4.3 `entries.removeLocale` — 언어 이력 삭제

- `monti.transaction(async (_tx, trx) => ...)` 안에서 같은 `(entry_id, locale)` 자문 잠금을 잡은 뒤 `revisions.revisions`의 해당 `(entry_id, locale)` 행을 모두 삭제한다.

### 4.4 `trash.delete` · `schema.update` — 단일 멱등 정리 루틴

- **`trash.move`는 이력을 유지한다**: 휴지통에 버린 글은 `trash.restore`로 복원할 수 있으므로 이력을 지우지 않는다.
- **`schema.update`에서 `locales` 제거 시 이력을 유지한다**: 코어가 `<collection>_data`의 기존 언어 행을 삭제하지 않으므로 이력도 지우지 않는다.
- `trash.delete`와 `schema.update`는 **단일 멱등 정리 루틴**을 실행한다:
  1. 실행기의 구성 스키마 대신 `revisions.revisions`에 남아 있는 고유 `collection` 목록을 조회한다.
  2. 각 `collection`마다 짧은 독립 트랜잭션에서 core의 서버 전용 `@monti-cms/core/collection-storage`의 `lockCollectionStorage`로 기존 스키마 자문 잠금의 공유 모드를 먼저 잡는다. 운영 SQL과 개발 동기화의 배타 잠금과 같은 키라 이력 삭제가 커밋될 때까지 컬렉션 등록과 물리 테이블 판정이 바뀌지 않는다.
     - 현재 DB 스키마의 등록 기록과 실제 표식·물리 테이블이 확인된 컬렉션은 `sql.id(scope, collection)`으로 정확한 DB 스키마를 지정하여 원글이 없는 고아 이력만 삭제한다:
       ```sql
       DELETE FROM revisions.revisions r
       WHERE r.collection = $1
         AND NOT EXISTS (SELECT 1 FROM <scope>.<collection> e WHERE e.id = r.entry_id)
       ```
     - 등록 테이블을 확인했지만 해당 등록 행과 물리 테이블이 모두 없으면 실제 제거된 컬렉션으로 판정하여 그 컬렉션의 이력을 모두 삭제한다.
     - 등록 기록 자체가 없거나 등록·물리 구조가 불일치하거나 기존 표식 컬렉션이 등록되기 전이면 삭제를 건너뛴다. 다른 `search_path`의 동명 테이블로 대신 판정하지 않는다.
     - 관리되는 스키마 변경은 공유 잠금 때문에 판정과 삭제 사이에 끼어들지 않는다. 확인되지 않은 상태는 보존하고 그 밖의 DB 실행 오류는 기존 `onError` 경로로 전달한다.

## 5. Operation 4종

모든 입력 Zod 스키마는 `z.toJSONSchema({ io: "input" })` 호환 형태를 유지하며, UUID 입력(`entry_id`, `id`)은 소문자로 정규화한다(`z.uuid().overwrite((id) => id.toLowerCase())`).

| Operation | 종류 | 입력 | 반환 | 주요 거절 |
|---|---|---|---|---|
| `revisions.list` | `read` | `{ entry_id, locale?, order?, limit?, offset? }` | `ListResult<RevisionSummary>` | 잘못된 UUID·범위 밖 `limit`/`offset` `BAD_REQUEST` |
| `revisions.get` | `read` | `{ id }` | `Revision` (`body`가 `null`이면 키 생략) | 잘못된 UUID `BAD_REQUEST`, 없는 이력 `NOT_FOUND` |
| `revisions.delete` | `write` | `{ id }` | `void` | 잘못된 UUID `BAD_REQUEST`, 없는 이력 `NOT_FOUND` |
| `revisions.restore` | `write` | `{ id, expected_version? }` | `RestoreResult` (`{ entry, revision, warnings }`) | 잘못된 입력 `BAD_REQUEST`, 없는 이력·비활성/삭제된 원글·언어·컬렉션 `NOT_FOUND`, `expected_version` 불일치 `CONFLICT` (이전 `expected_updated_at` 명시 시 `BAD_REQUEST`) |

### 5.1 `revisions.list` (`defineRead`)

- `order`: `"asc" | "desc"` (기본 `"desc"`).
- `limit`: `1..200` 정수 (기본 `50`), `offset`: `0..2_147_483_647` 정수 (기본 `0`).
- 이미 트랜잭션 안이면 그 트랜잭션을 쓰고, 직접 읽기 호출이면 읽기 전용 `REPEATABLE READ` 트랜잭션을 열어 `items`와 `total`을 같은 스냅샷에서 조회한다.
- 정렬 기준:
  - `locale`을 지정하면 `version DESC/ASC`.
  - `locale`을 생략하면 `created_at DESC/ASC, version DESC/ASC, id DESC/ASC`.

### 5.2 `revisions.get` (`defineRead`)

- `id`로 `revisions.revisions`를 조회해 없으면 `NOT_FOUND`.
- `body`가 `null`이면 반환 객체에서 `body` 키를 생략하고, `null`이 아니면 `body: row.body`를 포함한다.

### 5.3 `revisions.delete` (`defineWrite`)

- `id`로 `revisions.revisions` 행을 삭제한다. 삭제된 행이 없으면 `NOT_FOUND`.

### 5.4 `revisions.restore` (`defineWrite`)

선택한 이력의 스냅샷을 현재 글의 **작업본(draft)** 에만 복원한다. `defineWrite`이므로 `monti.dryRun`, CLI `--dry-run`, HTTP `?dryRun=true`가 네이티브로 동작한다.

1. **대상 확인**:
   - `revisions.revisions`에서 `id`를 조회한다(없으면 `NOT_FOUND`).
   - 현재 스키마(`ctx.schema.collections`)에 `rev.collection`이 없거나, `ctx.core.entries.get({ id: rev.entry_id, locale: rev.locale, draft: true })`가 `NOT_FOUND`이면(삭제됨·휴지통에 있음·언어 삭제됨) `NOT_FOUND`로 거절한다.
2. **필드·참조 보정**:
   - 현재 컬렉션의 `fields` 정의와 `rev.fields`를 대조한다. 작업본 `fields`는 보정된 결과로 통째로 교체된다(이력 발행 이후 새로 추가된 필드는 경고 없이 비워진다).
   - 스키마에서 사라진 필드(`"<field>"`), 사라진 조건부 분기(`"<field>.<option>"`), 사라진 조건부 하위 필드(`"<field>.<option>.<subField>"`)는 제외하고 `{ kind: "dropped_field", path }`를 추가한다.
   - 타입 불일치, `text.max` 초과, `select.options`에 없는 값, `many` 단건↔다건 불일치, 잘못된 날짜/UUID 등 현재 스키마 제약에 맞지 않는 값은 제외하고 `{ kind: "incompatible_field", path, reason }`을 추가한다.
   - `media` 참조 활성 여부는 `storage` 미설정 사이트에서도 동작하도록 `ctx.core.media.get` 대신 `ctx.db.selectFrom("media").where("id", "in", ids).where("trashed_at", "is", null)`로 확인한다. 비활성/없는 ID는 제외하고 `{ kind: "dropped_reference", path, refId }`를 추가한다(단건 필드는 키 생략, 다건 배열은 유효 ID만 남기고 모두 빠지면 키 생략).
   - `relation` 참조 활성 여부는 `ctx.core.entries.get({ id: refId, draft: true })`로 확인해 대상이 활성 글이고 `entry.collection === field.to`인지 검증한다. 없거나 휴지통·컬렉션 불일치이면 제외하고 `{ kind: "dropped_reference", path, refId }`를 추가한다(모두 빠지면 키 생략).
3. **본문(`body`) 보정**:
   - 현재 컬렉션에 `body !== true`인데 `rev.body !== null`이면 본문을 보내지 않고 `{ kind: "dropped_body" }`를 추가한다.
   - 현재 컬렉션에 `body === true`이고 `rev.body !== null`이면:
     - 본문 블록 트리를 순회하며 `attrs.mediaId`가 비활성/없는 미디어이면 블록과 나머지 속성(캡션·`alt` 등)은 유지한 채 `attrs.mediaId`만 제거하고, `attrs.mediaIds`에서는 비활성/없는 ID를 걸러낸 뒤 각각 `{ kind: "dropped_reference", path: "body", refId }`를 추가한다(`@monti-cms/transfer`와 동일).
     - `validateDoc(body, { blocks: ctx.config.blocks, marks: ctx.config.marks })`로 검사한다. 이슈가 있으면 `entries.update`에서 `body`를 생략해 **현재 작업본 본문을 유지**하고 `{ kind: "incompatible_body", issues }`를 추가한다.
   - 현재 컬렉션에 `body === true`이고 `rev.body === null`인데 현재 작업본에 본문(`current.body !== undefined`)이 있으면 `body`를 생략해 **현재 작업본 본문을 유지**하고 `{ kind: "body_unchanged" }`를 추가한다(현재 작업본도 본문이 없으면 경고 없음).
   - 단, 유지하려는 **현재 작업본의 본문 자체**가 현재 블록·마크 규칙에 어긋나거나 영구 삭제된 미디어를 가리키고 있으면 코어의 `entries.update`가 작업본 본문 재검증에서 `BAD_REQUEST`로 거절하고 작업본을 바꾸지 않는다.
4. **슬러그 충돌 사전 확인**:
   - `entries.update`가 던지는 DB `CONFLICT`를 `catch`하면 트랜잭션이 중단되므로 `catch`하지 않는다([core.md](core.md) 3.4절).
   - 대신 사전에 `ctx.core.entries.get({ collection: rev.collection, locale: rev.locale, slug: rev.slug, draft: true })`로 조회해 다른 활성 글(`found.id !== rev.entry_id`)이 이미 그 슬러그를 쓰고 있으면 `entries.update`에서 `slug`를 생략해 현재 작업본의 `slug`를 유지하고 `{ kind: "slug_conflict", requested: rev.slug, kept: current.slug }`를 추가한다.
5. **작업본 반영**:
   - `ctx.core.entries.update`에 `id: rev.entry_id`, `locale: rev.locale`, 결정된 `slug`(유지 시 생략), 보정된 `fields`, 결정된 `body`(유지 시 생략), 그리고 입력의 `expected_version`(주어진 경우)을 전달해 작업본에만 저장한다.
   - `{ entry, revision, warnings }`를 반환한다(`revision`은 복원 기준 이력의 `RevisionSummary`).

## 6. 폴더 구조와 코드 규칙

`core`·`ai`·`transfer`와 동일하게 단방향 층 구조, 함수 30줄 제한, 타입 전용 `types.ts`, 린트·가드 규칙을 따른다.

```text
packages/revisions/src/
├── types.ts                        층 0: 공개 타입 및 내부 DB 테이블 타입 (`types-only`)
├── db/                             층 1: 마이그레이션·잠금·스냅샷 저장·정리 SQL
│   ├── migrations/
│   │   └── 0001-initial.ts         `revisions` 스키마·`revisions.revisions` 테이블·제약·색인
│   ├── locks.ts                    `(entry_id, locale)` 자문 잠금
│   └── queries.ts                  스냅샷 삽입·정리·조회·삭제·고아 정리 쿼리
├── events/                         층 2: `onEvent` 직렬 큐·오류 격리·이벤트별 처리
│   └── handler.ts                  `entries.publish`·`entries.removeLocale`·`trash.delete`·`schema.update`
├── operations/                     층 3: Operation 4종 및 복원 보정
│   ├── inputs.ts                   Zod 입력 스키마 (`z.toJSONSchema` 호환, UUID 소문자 정규화)
│   ├── list.ts                     `revisions.list`
│   ├── get.ts                      `revisions.get`
│   ├── delete.ts                   `revisions.delete`
│   ├── reconcile.ts                복원 시 스키마·참조·본문 보정
│   └── restore.ts                  `revisions.restore`
├── plugin.ts                       층 4: `revisions(options?)` 조립·옵션 검증 + `revisionsOf`
├── index.ts                        서버 공개 출구 (`.`)
└── admin/                          어드민 UI 서브패스 (`./admin` · `./admin.css`, 서버 런타임과 완전 격리)
    ├── index.ts                    어드민 공개 출구 (`export default revisionsAdmin` 단일 export)
    ├── styles.css                  `@source ".";` (`./admin.css`)
    ├── messages.ts                 `ko` · `en` 문구 사전
    ├── model/                      순수 TS 계산 (React · DOM · UI import 금지, 함수 30줄 상한, Stryker 대상)
    │   ├── guard.ts                표시 조건(`canShowRevisions`), 페이지네이션(`nextRevisionOffset`), 덮어쓰기 여부(`hasUnpublishedDraft`)
    │   ├── diff.ts                 스냅샷 ↔ 현재 초안 슬러그·필드·본문 비교(`diffRevision`)
    │   └── format.ts               버전·필드 값·복원 경고(`formatRestoreWarning`, 스키마 라벨 사용·내부 `reason` 숨김) 포맷
    ├── ui/                         `@monti-cms/ui` 조합 화면 (파일 300줄 상한, 직접 페인팅 금지)
    │   └── (화면 · 데이터 훅 · 표시 보조 파일 자유 구성)
    └── plugin.tsx                  `defineAdminPlugin({ name: "revisions", editorViews: [...] })`
```

- **단방향 의존**:
  - 서버: `types.ts` → `db/` → `events/` · `operations/`(서로 독립) → `plugin.ts` → `index.ts`. 서버 코드는 `src/admin/`과 웹 프레임워크·UI 패키지를 import하지 않는다.
  - 어드민 UI: `src/types.ts`(타입만) → `src/admin/model/`(순수 TS) · `src/admin/messages.ts` → `src/admin/ui/` → `src/admin/plugin.tsx` → `src/admin/index.ts`. `src/admin/`은 서버 런타임 파일(`db/`, `events/`, `operations/`, `plugin.ts`, `index.ts`)과 `kysely`·`pg`·`next`·`@base-ui/react`를 import하지 않는다.
- **환경 변수**: 프로덕션 코드는 `process.env`를 읽지 않는다(`env.d.ts`는 테스트 DB용 `TEST_DATABASE_URL`만 선언).

## 7. 어드민 UI (`@monti-cms/revisions/admin`)

[admin.md](admin.md) 4절의 플러그인 패키징 계약에 따라 `@monti-cms/revisions`가 `./admin` 서브패스(`export default revisionsAdmin`)와 `./admin.css`(`@source ".";`)를 함께 제공한다.

- **진입점과 배지 (`editorViews`)**:
  - `AdminPlugin.name`은 `"revisions"`, `editorViews` 항목 `id`는 `"history"`, `label`은 `"이력"`, `menuLabel`은 `"발행 이력"`이다.
  - `when(ctx)`는 저장된 글의 편집 화면(`ctx.screen === "editor"`, `ctx.entryId`가 비어 있지 않고 `"new"`가 아니며 `ctx.locale`이 있음)에서만 참을 돌려준다.
  - 편집기 상단 `발행 및 글 작업` 메뉴의 `발행 이력`과 하단 상태 줄의 `이력` 단추 양쪽에서 같은 전체 화면 이력 모드를 열고 닫는다.
  - `useBadge(api, ctx)`와 이력 화면은 같은 무한 쿼리 훅(`queryKey: ["revisions", "list", entryId, locale]`)을 공유해 캐시 모양 충돌을 막고, 배지는 첫 묶음의 `total`을 읽는다(`0` 이하는 숨김).
  - 코어의 `onEvent`는 `entries.publish` 응답 뒤에 비동기로 이력을 기록하므로(스키마 정의 변경으로 비교 버전만 바뀐 경우는 새 발행이 아니다), `ctx.entry`의 발행 상태가 `"published"`로 바뀌거나 실제 공개본의 `published_at`·`published_updated_at`이 바뀌면 맨 위 이력의 `version`이 바뀔 때까지 짧게(최대 5회) 목록을 다시 조회한다.
- **전체 화면 이력 모드 (편집기 안 전용 보기)**:
  - 작은 팝업·모달 대신 편집기 전체 화면을 쓰는 이력 보기로 구성한다. `@monti-cms/ui` 부품만 조합해 Monti 어드민의 편집기 문법과 자연스럽게 어우러지게 설계한다.
  - 최신순 이력 목록(`revisions.list`, `order: "desc"`, `limit: 20`, 페이지네이션, 로딩·빈 상태·조회 오류 재시도, 각 줄의 시각은 `created_at`)에서 최신 이력이 자동 선택되고, 다른 이력을 고르면 문서 보기가 즉시 전환된다.
  - 선택된 이력에 대해 `revisions.get({ id })`와 `revisions.restore({ id, expected_version: context.entry?.version }, { dryRun: true })`를 함께 호출한다(`dryRun` 쿼리 키에 `version` 포함).
  - 문서 보기에서는 `변경 표시`(현재 초안과의 차이 강조, 변경 없음 시 안내)와 `원본 보기`(스냅샷 그대로 읽기)를 전환할 수 있다. 평소 읽기 화면에는 안내 상자를 띄우지 않는다(조회·`dryRun`·실행 오류만 표시).
  - `dryRun`이 실패하면 문서 내용은 유지한 채 오류를 안내하고 복원을 막는다(`CONFLICT`는 글을 다시 열어 확인하도록 안내, 그 외는 다시 시도 제공).
  - `이 버전으로 복원`은 확인 창을 거쳐 미발행 작업본 덮어쓰기 안내(`hasUnpublishedDraft`)와 `dryRun` 보정 경고(`RestoreWarning[]`, 스키마 라벨 사용·내부 `reason` 숨김)를 복원 직전에 보여 주고, 확정 시 `api.replaceEntry(async (expectedUpdatedAt) => ...)` 안에서 `revisions.restore`를 실행해 초안으로 돌아간다. 실패 시 모드를 유지하고 초안을 건드리지 않는다.
  - `이력 삭제`는 확인 창 뒤 `revisions.delete({ id })`를 호출하고 `["revisions"]` 캐시를 무효화해 목록을 갱신한다.
  - 복원·삭제 진행 중 중복 실행을 막고, `entryId`나 `locale`이 바뀌면 이전 선택과 확인 창을 초기화한다.

## 8. 작업 단계

0. **선행 변경 (완료)**: `@monti-cms/core`에 `monti.flushEvents()` 추가, `@monti-cms/cli`의 `withMonti` 종료 전 `flushEvents()` 대기, 형제 패키지 타입(`http`, `ai`)·문서·AC·테스트 동기화.
1. **패키지 기반 세팅 (완료)**: `docs/refactor/revisions.md`, `packages/revisions` 설정 파일, `commitlint.config.mjs` `"revisions"` 스코프, 루트 `package.json` 스크립트 연결.
2. **1단계 (`storage-and-events`, 완료)**: `docs/acceptance/revisions/storage-and-events.md` 승인 → `0001-initial` 마이그레이션, `onEvent` 직렬 큐·발행 기록·`maxPerLocale`·`onError` 격리·삭제/스키마 정리 구현·테스트.
3. **2단계 (`operations`, 완료)**: `docs/acceptance/revisions/operations.md` 승인 → `revisions.list`, `revisions.get`, `revisions.delete`, `revisionsOf`, `spec` 호환 구현·테스트.
4. **3단계 (`restore` + 마무리, 완료)**: `docs/acceptance/revisions/restore.md` 승인 → `revisions.restore`(스키마·참조·본문·슬러그 보정·`dryRun`·낙관적 잠금) 구현·테스트, 통합 테스트, `README.md`·`README.ko.md`, Stryker 마무리.
5. **4단계 선행 (PM 설정 · 가드)**: `packages/revisions/{package.json,tsconfig.json,biome.json,.dependency-cruiser.cjs,knip.jsonc,.jscpd.json,vitest.config.ts,stryker.config.mjs}`, `agent-guard/design-lint.mjs`, 루트 `package.json`, `.github/workflows/ci.yml`에 `src/admin/` 격리·브라우저 테스트(`unit`/`browser` 분리)·디자인 린트·CI `stories` 매트릭스 연결. (`agent-guard/fence.mjs`는 admin 외 패키지에서 `*.test.*`만 1:1 매칭하므로 UI AC는 `src/admin/ui/*.browser.test.tsx`로 검증한다.)
6. **4단계 (`admin` UI 구현 · 검수)**: `@monti-cms/admin` 플러그인 계약 보강(`ADM-PLG-32`~`34`, `ADM-EDT-46`~`50`)과 `docs/acceptance/revisions/admin.md`(`REV-ADM-1`~`24`) 승인·커밋 → `./admin` · `./admin.css` 구현, 단위·Stryker·Chromium 브라우저 테스트, `README.md`·`README.ko.md` `./admin` 사용법 반영, 데모 미리보기(`packages/revisions/dev/`) 기반 브라우저 3단계 검수 및 오너 `agentation` 마감.

## 9. 정하지 않은 것 (추후 확장)

- 초안 자동 저장 이력이나 수동 스냅샷(태그/메모) 생성.
- 이력 보관 기간(TTL) 기반 만료 정리.
- 두 과거 버전 간(v1 ↔ v2) 직접 비교.
- 비교 창에서 관계·미디어 필드 UUID를 글 제목·파일명으로 치환 표시(충돌 비교 창과 함께 추후 정리).
