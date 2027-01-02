# `@monti-cms/core` 개발 기준

이 문서는 core를 개발할 때 따르는 유일한 기준이다. 결정이 나온 경위와 옛 구조 대응표는 [core_legacy.md](core_legacy.md)에 있다. 아직 정하지 않은 것은 맨 끝 "11. 정하지 않은 것"에만 둔다.

## 1. 설계 기준

모든 결정은 아래 일곱 가지로 판정한다.

1. **개념의 수가 적다**: 기존 개념으로 설명되는 일에 새 용어를 만들지 않는다.
2. **같은 일은 한 가지 방법으로만 한다**: 호출자가 달라도 같은 작업은 같은 파이프라인과 모양을 따른다.
3. **예외는 모델 안에서 흡수한다**: 특정 경우를 위한 `if`와 일회성 플래그를 바깥에 두지 않는다.
4. **의존은 한 방향이다**: core는 `ai`, `admin`, `next`, `cli`를 알지 못한다.
5. **사실 하나는 한 곳에만 있다**: 같은 데이터를 두 곳에 중복 저장하지 않는다.
6. **지금 필요한 것만 둔다**: 쓰는 곳이 없거나 한 곳만을 위한 훅·추상화·옵션을 두지 않는다.
7. **바꾸기 쉽다**: 흔한 변경 하나에 고칠 파일 수가 변경 크기에 비례한다.

## 2. core의 경계

판단 기준은 하나다. **"CMS의 DB와 Operation을 정의하고 실행하는 데 필요한가?"** 필요하면 core, 아니면 외부 패키지나 플러그인이다. core는 누가 어떤 경로(HTTP, CLI, AI, 사이트)로 호출했는지 모른다.

**core가 하는 일**
- 고정 도메인 테이블 8개와 컬렉션별 테이블(`<collection>`, `<collection>_data`, `<collection>_rels`), 마이그레이션 실행, 개발 서버에서의 스키마 테이블 동기화.
- 리소스별 Operation 정의·실행·검증, 트랜잭션, `dryRun`, 커밋 뒤 이벤트 통지.
- 스키마 검사, 개발 서버에서의 `monti.schema.ts`·`monti.config.ts` 파일 갱신.
- 본문(리치 텍스트) JSON 구조 검증(`rich-text/`)과 미디어 사용처 색인(`resources/media/`).
- 외부 서비스 키의 암호화 보관(`keys`).
- 공개 호출(`monti.<resource>.<action>(input)`)과 Operation 명세(이름, 종류, 민감 여부, 입력 JSON Schema).

**core가 하지 않는 일**
- HTTP·쿠키·권한 입구(`next`), CLI 입출력과 마이그레이션 파일 생성 명령(`cli`), 관리 화면과 개인 보기 설정(`admin`), AI 대화·제안(`ai`), 콘텐츠 내보내기·가져오기, Markdown/MDX 변환(`mdx`), 본문 화면 렌더링(`rendering`, `blocks`), S3 등 저장소 어댑터 구현(`storage-s3`), SEO(`seo`).

## 3. Operation과 엔진

### 3.1 정의

- Operation은 `defineRead`, `defineWrite`, `defineEffect`로 정의하고 리소스 객체 트리(`{ entries: { list, get, ... } }`)에 둔다. 키 경로(`entries.get`)가 곧 이름이다.
- 필수 속성은 **`input`**(Zod 스키마)과 **`run`**(`(input, ctx) => Promise<output>`)이며, 비밀번호·토큰·API 키·서명된 업로드 URL 등 민감한 값이 오가는 작업은 선택 속성 **`sensitive: true`**를 붙인다. 모든 입력이 선택인 Operation은 인자를 생략해 호출할 수 있다.
- 읽기는 상태를 바꾸지 않는다. 쓰기는 항상 트랜잭션 안에서 실행된다. 외부 효과(`effect`)는 DB 트랜잭션으로 롤백할 수 없는 외부 부수효과 작업으로, 트랜잭션 없이 실행되며 `transaction`·`dryRun`에서 노출되지 않는다.

### 3.2 호출 방식

| 호출 | 동작 |
|---|---|
| 읽기 `monti.a.b(input)` | 입력 검사 후 `run` 실행. 트랜잭션 없음. |
| 쓰기 `monti.a.b(input)` | 입력 검사, 트랜잭션 시작, `run`, 커밋, 파일 반영(스키마·설정 변경 시), 이벤트 통지(`sensitive` 제외). |
| 외부 효과 `monti.a.b(input)` | 입력 검사 후 트랜잭션 없이 `run` 실행. 성공 뒤 이벤트 통지(`sensitive` 제외). `transaction`·`dryRun`에서는 노출되지 않는다. |
| `monti.transaction(async (tx, trx) => …)` | `tx`에는 읽기와 쓰기만 보인다(외부 효과 제외). 콜백 안의 호출들이 한 트랜잭션을 공유한다. 커밋된 뒤 쌓인 이벤트를 호출 순서대로 통지한다. 실패하면 롤백하고 파일 쓰기와 이벤트는 일어나지 않는다. |
| `monti.dryRun(async (tx, trx) => …)` | `tx`에는 쓰기만 보인다(읽기·외부 효과 제외). 실제와 같이 실행한 뒤 마지막에 무조건 롤백한다. 파일 쓰기와 이벤트는 일어나지 않는다. |
| `monti.withStoredKey({ id, service }, use)` | 서버 전용 메서드. 저장된 키의 복호화한 비밀값과 `{ baseUrl }`(저장된 `base_url`, 없으면 `null`)을 `use`에 넘기고 `use`의 결과를 돌려준다. Operation이 아니다. |

- **트랜잭션 DB(`trx`)**: `transaction`과 `dryRun`의 콜백은 두 번째 인자로 그 트랜잭션의 Kysely DB(`Transaction<Database>`)를 받는다. 플러그인은 `trx`로 자기 테이블에 쓴 것을 `tx`의 Operation 쓰기와 함께 커밋하거나 함께 롤백한다. 인자를 하나만 받는 콜백은 그대로 동작한다 (소유자 승인 2026-11-23).
- **`trx`를 쓰는 범위**: `trx`와 `tx`는 콜백이 돌려준 Promise가 끝나기 전까지만 쓰고, 콜백 안에서 시작한 작업은 모두 기다려야 한다. 콜백의 Promise가 끝날 때 콜백이 시작한 `tx`의 Operation이나 `trx`의 쿼리가 아직 실행 중이거나, 그 뒤 커밋·롤백 전에 붙잡아 둔 `trx`·`tx`로 작업이 시작되면 `transaction`과 `dryRun`은 오류를 던지고 롤백해, 콜백이 쓴 것은 하나도 저장되지 않는다 (소유자 결정, 2026-11-24). 여러 문장으로 된 쓰기 Operation이 일부만 저장되거나, 콜백이 끝난 뒤의 쿼리가 함께 커밋되지 않게 하기 위해서다. 콜백이 끝난 뒤 시작한 작업은 실행 전에 거절된다. 이 확인이 다루지 않는 것: 사이에 실행 중인 작업이 없는 `trx` 쿼리들의 연쇄, 일부러 비켜 가는 것(미리 컴파일한 쿼리를 `executeQuery`로 실행, `trx.withoutPlugins()`, `trx.introspection`), 호출이 끝난 뒤(커밋·롤백 뒤)의 사용(Kysely가 거절한다) (소유자 결정, 2026-11-24). 엔진은 마지막 확인을 커밋·롤백 바로 앞에서 하고, 그 뒤 `COMMIT`을 보내기까지의 짧은 사이에 시작한 작업은 실행 전에 거절만 되고 호출은 성공한다 (만들며 정함, 2026-11-24). 엔진의 확인 조회와 커밋은 콜백에 넘기지 않은 원래 트랜잭션을 쓴다. 콜백 안에서 트랜잭션을 직접 끝내는 SQL(`COMMIT`·`ROLLBACK`)은 막지 않는다: 플러그인은 서버 개발자가 쓰는 신뢰된 코드다. 다만 `dryRun`이 넘기는 `trx`에는 직접 커밋하는 메서드가 없어, 시험 실행이 실수로 커밋되지 않는다 (만들며 정함, 2026-11-23).
- **중단된 트랜잭션 확인**: 콜백이 `trx`로 직접 실행한 쿼리의 DB 오류를 잡고 정상 반환해도 그 `transaction`과 `dryRun`은 실패하고 이벤트를 통지하지 않는다 (소유자 승인 2026-11-23). PostgreSQL은 DB 오류가 난 트랜잭션을 중단시키고 그 뒤의 `COMMIT`에 오류 없이 `ROLLBACK`으로 답해, 콜백이 쓴 것은 하나도 저장되지 않기 때문이다. 엔진은 콜백이 정상 반환한 뒤 커밋 전에 `trx`에 `select 1`을 실행해 확인하고, 중단된 트랜잭션이 내는 PostgreSQL 오류(`25P02`)를 감싸지 않고 그대로 던진다(만들며 정함, 2026-11-23). 커밋하지 않는 `dryRun`은 이 확인이 없으면 성공으로 끝난다. `transaction`은 Kysely 0.29.8이 `COMMIT`의 `ROLLBACK` 응답을 `AbortedTransactionError`로 알리지만, 같은 확인을 거쳐 `dryRun`과 같은 오류로, 스키마·설정 파일 변경을 준비하기 전에 실패한다. Operation 쓰기가 낸 DB 오류가 있으면 3.4절대로 그 첫 오류가 먼저다.
- **`monti.withStoredKey`**: `startMonti`는 엔진에 `withStoredKey`를 더한 새 객체를 돌려준다. Operation이 아니므로 `monti.spec()`에 나오지 않고, 플러그인의 `onEvent`가 받는 `monti`에도 없다 (소유자 승인 2026-11-23). 암호화 비밀값(`secret`)이 없거나 저장된 키의 `service`가 넘긴 `service`와 다르면 `BAD_REQUEST`, 그 `id`의 키가 없으면 `NOT_FOUND`다. `use`가 던진 오류는 core가 감싸지 않고 그대로 내보내므로, 그 오류에 키 원문을 담지 않는 것은 `use`를 쓴 플러그인의 책임이다.

```mermaid
sequenceDiagram
  autonumber
  participant Caller as 호출자 (next / ai / cli / 사이트)
  participant Engine as 엔진 (직접 호출 / transaction / dryRun)
  participant DB as PostgreSQL (트랜잭션)
  participant FS as monti.schema.ts · monti.config.ts (개발 서버)
  participant Subscribers as onEvent 구독자

  Caller->>Engine: monti.resource.action(input) 또는 transaction / dryRun
  Engine->>Engine: 1. Zod 입력 검사
  Engine->>DB: 2. BEGIN
  loop 블록 안의 각 호출을 순서대로
    Engine->>DB: 3. op.run(input, ctx)
    DB-->>Engine: output
  end

  alt 실제 실행 (쓰기 또는 transaction)
    Engine->>DB: 4a. COMMIT
    opt 스키마·설정 변경 (schema.update / config.update)
      Engine->>FS: 5a. 코드 파일 동기화
    end
    Engine--)Subscribers: 6a. 호출 순서대로 onEvent({ operation, input, output })
    Engine-->>Caller: 7a. output
  else 시험 실행 (dryRun)
    Engine->>DB: 4b. ROLLBACK
    Engine->>Engine: 트랜잭션 안의 스키마·설정 사본 폐기
    Engine-->>Caller: 7b. 시험 결과 output
  end
```

### 3.3 이벤트 (`onEvent`)

- 쓰기가 커밋된 직후 또는 외부 효과(`effect`)가 성공한 직후 `{ operation, input, output }`을 구독자마다 독립된 값(사본)으로 통지해, 한 구독자가 받은 값을 바꿔도 호출자 반환값이나 다른 구독자에 영향을 주지 않는다. 읽기와 `dryRun`은 통지하지 않는다.
- 비밀번호·세션 토큰·외부 API 키 원문·업로드 티켓(서명된 URL·헤더)이 구독자에게 새어 나가지 않도록, 그런 작업은 정의에 `sensitive: true`를 표시해 `onEvent`로 통지하지 않는다(코어 대상: `admin.create`·`admin.update`·`session.get`·`session.create`·`session.delete`·`keys.services`·`keys.create`·`keys.update`·`keys.check`·`media.startUpload`).
- 통지할 이벤트(`input`·`output`)에 함수처럼 복사할 수 없는 값이 있으면 쓰기는 커밋하지 않고, 외부 효과는 통지하지 않고 오류를 던진다. 이벤트가 조용히 빠지는 대신 작업을 만든 쪽이 바로 알게 한다 (소유자 승인 2026-11-23).
- core는 통지만 발행하고 쓰기 호출 자체는 구독자 완료를 기다리지 않는다. 한 구독자의 실패가 커밋 결과나 다른 구독자의 통지에 영향을 주지 않게 격리해 호출한다.
- **`monti.flushEvents()`**: 진행 중인 모든 `onEvent` 구독자 Promise(구독자 안에서 연쇄 실행된 쓰기가 발행한 이벤트 포함)가 끝날 때까지 기다리고 예외를 던지지 않는다. 단기 실행 프로세스(CLI 등)가 DB 연결을 닫기 전이나 테스트에서 비동기 구독자 완료를 기다릴 때 사용한다.

### 3.4 오류 (`MontiError`)

- 오류는 `MontiError` 하나로 통일하며 코드는 `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` 다섯 가지다.
- 입력 검사 실패는 `BAD_REQUEST`다.
- 쓰기·외부 효과 실행 중 발생하는 PostgreSQL 고유 제약 위반(`23505`, 중복 `id` 등)은 엔진이 `CONFLICT`로 변환한다. DB 쓰기 오류는 트랜잭션 자체를 중단시키므로 콜백이 잡아도 해당 `transaction`·`dryRun`은 끝에서 그 오류로 실패한다.
- 이것은 의도한 동작이다: `monti.transaction` 안에서는 고유 제약 위반의 `CONFLICT`를 포함해 어떤 DB 오류든 트랜잭션 전체를 실패시킨다. 호출자가 `CONFLICT`를 잡고 같은 트랜잭션에서 이어 갈 수 없다 (소유자 승인 2026-11-23).

- **쓰기 실행 중 오류의 전체 롤백** (소유자 승인, 2027-01-02): 쓰기 Operation의 `run` 실행 중 오류가 나면 DB 오류인지와 무관하게 해당 트랜잭션 전체가 실패한다. `transaction`·`dryRun` 콜백이나 플러그인 쓰기가 `ctx.core`의 오류를 잡고 정상 값을 반환하더라도 첫 쓰기 오류를 던지고 DB 변경·스키마/설정 단계 변경·이벤트를 모두 버린다. 입력 검증 실패와 읽기 실패의 기존 계약은 변경하지 않는다. 세이브포인트를 두지 않는다.

### 3.5 주요 타입 계약

```ts
import type { DatabaseIntrospector, Kysely, QueryExecutorProvider, SchemaModule, Transaction } from "kysely";
import type { z } from "zod";

// engine/types.ts는 리소스 트리를 제네릭 `R = Record<never, never>`로 유지하고,
// 공개 출구 index.ts가 `ReadContext`·`WriteContext`·`EffectContext`·`defineRead`·`defineWrite`·`defineEffect`의 기본 `R`을 `CoreResources`로 고정한다.
export interface ReadContext<R extends ResourceTree = CoreResources> {
  db: Kysely<Database> | Transaction<Database>; // 플러그인은 ctx.db.$extendTables<PluginTables>()로 자기 테이블 타입을 더한다
  schema: Schema;
  config: MontiConfig;
  storage?: StorageAdapter;
  core: MontiReadClient<R>; // 코어 기본 리소스의 읽기 작업만 노출(같은 db/trx 공유, 플러그인 제외)
}

export interface WriteContext<R extends ResourceTree = CoreResources> extends ReadContext<R> {
  db: Transaction<Database>;
  core: MontiTransactionClient<R>; // 코어 기본 리소스의 읽기·쓰기 작업(같은 trx·stage·이벤트 큐 공유, 플러그인·effect 제외)
  setSchema: (change: (previous: Schema) => Schema) => Promise<{ previous: Schema; next: Schema }>; // 개발 서버가 아니면 FORBIDDEN. 잠금 획득 뒤 최신 이전 스키마로 다음 스키마를 계산한다
  setConfig: (config: Pick<MontiConfig, "name">) => Promise<void>; // 개발 서버가 아니면 FORBIDDEN
}

export interface EffectContext<R extends ResourceTree = CoreResources> extends ReadContext<R> {
  db: Kysely<Database>; // 엔진 트랜잭션 밖에서 실행한다. 필요하면 안에서 직접 db.transaction()을 연다
  core: MontiClient<R>; // 코어 기본 리소스의 읽기·쓰기·외부 효과 작업(플러그인 제외)
}

export type ErrorCode = "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";

export class MontiError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export interface MontiEvent<TInput = unknown, TOutput = unknown> {
  operation: string;
  input: TInput;
  output: TOutput;
}

export type Monti<R extends ResourceTree = ResourceTree> = MontiClient<R> & {
  transaction<T>(fn: (tx: MontiTransactionClient<R>, trx: Transaction<Database>) => Promise<T>): Promise<T>;
  dryRun<T>(fn: (tx: MontiWriteClient<R>, trx: Transaction<Database>) => Promise<T>): Promise<T>;
  onEvent(listener: (event: MontiEvent) => void | Promise<void>): () => void;
  flushEvents(): Promise<void>;
};

// startMonti가 돌려주는 것: 엔진(Monti)에 서버 전용 메서드를 더한 새 객체
export function startMonti(options: StartOptions): Monti & {
  withStoredKey<T>(key: { id: string; service: string }, use: (apiKey: string, context: { baseUrl: string | null }) => Promise<T>): Promise<T>;
};

export interface MigrationDb extends QueryExecutorProvider {
  readonly schema: SchemaModule;
  readonly introspection: DatabaseIntrospector;
  executeQuery: Kysely<unknown>["executeQuery"];
}

export interface Migration {
  name: string;
  up: (db: MigrationDb) => Promise<void>;
}

export interface Plugin<R extends ResourceTree = ResourceTree> {
  name: string;
  operations?: Record<string, Record<string, ReadOperation<unknown, unknown, R> | WriteOperation<unknown, unknown, R> | EffectOperation<unknown, unknown, R>>>;
  keyServices?: KeyServiceDefinition[];
  migrations?: Migration[];
  onEvent?: (event: MontiEvent, ctx: { monti: Monti<R> }) => void | Promise<void>;
}

export interface StorageAdapter {
  ticket(key: string, info: { mime: string; size: number }): Promise<{ url: string; headers: Record<string, string> }>;
  stat(key: string): Promise<{ mime: string; size: number } | null>;
  url(key: string): string;
  remove(key: string): Promise<void>; // 없는 key도 성공으로 끝난다
}

export interface MontiConfig {
  name: string;
  dev?: boolean;
  storage?: StorageAdapter;
  blocks?: readonly BlockDefinition[];
  marks?: readonly MarkDefinition[];
  preview?: Record<string, string | ((entry: PreviewEntry) => string | null | undefined) | undefined>;
  plugins?: Plugin[];
}
```

## 4. 컨텍스트와 설정

- **개발 서버 판정**: `config.dev === true`일 때만 개발 서버다. 코어는 환경 변수를 직접 읽지 않는다.
- **스키마·설정 수정**: `schema.update`와 `config.update`는 개발 서버에서만 허용되며 운영 서버에서는 `FORBIDDEN`이다. `schema.get`·`config.get`은 내부 상태를 밖에서 고칠 수 없도록 독립 사본을 돌려준다. `schema.update`·`config.update`는 동시 호출을 직렬화하고, 파일 쓰기 가능 여부를 커밋 전에 검증·임시 준비한 뒤 원자적으로 교체해 파일 쓰기에 실패하면 DB 변경과 공유 상태도 남기지 않는다. 롤백이나 `dryRun`이면 버린다. `schema.update`는 `locales`와 `collections` 중 일부만 넘기는 부분 수정(생략한 영역은 잠금 획득 후 최신 스키마를 유지)과 선택적 기준 스키마 `expected`(`locales`·`collections` 중 하나 이상)를 지원해, 잠금 획득 직후 현재 스키마와 다르면 `CONFLICT`로 거절한다(`locales`는 순서·대소문자까지, `collections`는 컬렉션·필드·조건부 분기·분기 하위 필드의 키 순서를 보존하고 개별 정의 객체의 속성 순서와 `undefined` 속성은 무시한 정규화 비교). `locales`·`collections`가 모두 비었거나 `expected`가 빈 객체 `{}`이면 `BAD_REQUEST`다.
- **초안 미리보기 주소(`preview`)**: 선택 설정이다. 컬렉션마다 경로 패턴이나 함수를 정한다. `config.get`은 `preview` 사본과 `previewCollections`(값이 문자열·함수인 컬렉션 이름)를 돌려준다. `preview`는 열거되지 않는 속성이라 JSON 응답에는 `previewCollections`만 나간다. 경로를 풀고 검증하는 일은 `@monti-cms/admin/next`의 `adminRoute`가 맡는다.
- **저장소(`storage`)**: 선택 설정이다. `storage`가 없을 때 `media` 리소스를 호출하면 `BAD_REQUEST`로 거절한다.
- **암호화 비밀값(`secret`)**: `MontiConfig`(`ctx.config`)에 두지 않고 `startMonti({ ..., secret })` 시작 옵션으로만 받아 `keys` 리소스 클로저에 격리해 전달한다. `secret`이 없으면 키 생성(`keys.create`), 새 비밀값이 포함된 키 수정(`keys.update`), 저장된 키 ID로 실행하는 연결 확인(`keys.check({ id })`), 저장된 키를 꺼내 쓰는 `monti.withStoredKey`만 `BAD_REQUEST`로 거절하고 나머지 코어는 정상 동작한다.

## 5. 플러그인

서버 플러그인(`Plugin`)은 `name`, `operations`, `keyServices`, `migrations`, `onEvent` 다섯 속성을 가진다.

- **이름·경로 충돌 차단**: 플러그인 Operation 경로는 기존 경로뿐 아니라 `monti` 최상위 메서드 이름(`spec`, `transaction`, `dryRun`, `onEvent`, `flushEvents`, `withStoredKey`)과도 겹칠 수 없다(`CONFLICT`). `migrateMonti`에서는 플러그인 이름이 서로 겹치면 `CONFLICT`, 예약된 출처 이름(`"@monti-cms/core"`, `"project"`)이면 `BAD_REQUEST`로 DB를 건드리기 전에 거절한다.
- **키 서비스(`keyServices`)**: 플러그인이 키를 필요로 하는 외부 서비스를 `KeyServiceDefinition`(`{ service, label?, description?, baseUrl?, check }`)으로 선언한다. `service`는 저장된 키와 짝짓는 식별자, `label`·`description`은 관리자 화면에 보이는 이름과 설명, `check(secret, context?)`는 연결 확인 함수다. 저장된 키는 `service`로만 확인 함수와 짝지으므로, 빈 `service`는 `BAD_REQUEST`, 같은 플러그인 안이든 다른 플러그인 사이든 겹치는 `service`는 `CONFLICT`로 `startMonti`·`migrateMonti`·`specOf`에서 거절한다(`migrateMonti`는 DB를 건드리기 전에 거절한다). 선언한 서비스는 `keys.services`가 등록 순서대로 `KeyServiceInfo`(`{ service, label, description?, baseUrl?, plugin }`)로 돌려준다(`label`이 없거나 공백이면 `service`, `plugin`은 등록한 플러그인의 이름). `check`는 내놓지 않고, 부를 때마다 새로 복사한 값을 준다.
- **키마다 API 주소를 받는 서비스(`baseUrl: true`)**: 서버 주소가 정해져 있지 않은 서비스(예: OpenAI 호환 API)는 `baseUrl: true`로 선언한다. 이 서비스의 키만 `base_url`을 저장하고, `check`는 둘째 인자 `{ baseUrl }`로 그 주소를 받는다.
  - `keys.create`와 `keys.check({ service, secret })`는 `base_url`이 있어야 한다. `keys.update`에서 생략하면 저장된 주소를 그대로 두고, 빈 값으로 비울 수는 없다. `keys.check({ id })`는 저장된 주소로만 확인하고, `base_url`을 함께 주면 `BAD_REQUEST`다.
  - **저장된 비밀값은 저장된 주소로만 나간다**: `keys.update`에서 정리한 `base_url`이 저장된 주소와 다르면 `secret`도 새로 받아야 하며, 없으면 `BAD_REQUEST`다. 그렇지 않으면 로그인한 세션(XSS 포함)이 저장된 키의 주소를 자기 서버로 돌려 비밀값 원문을 받아 낼 수 있다. 주소가 같으면 `secret` 없이 이름을 바꿀 수 있다. 견주기 전에 키 행을 잠가, 겹친 수정이 새 비밀값을 옛 주소와 짝짓지 못하게 한다.
  - 주소는 앞뒤 공백과 끝의 `/`를 떼어 저장한다. 자격 증명·쿼리·해시가 없는 `https:` 주소여야 하고, 루프백·사설망·링크 로컬·CGNAT·메타데이터 같은 공개 인터넷이 아닌 IP(IPv4를 품은 IPv6 포함)와 `localhost`·`*.localhost`·`*.local`은 `BAD_REQUEST`다. 포트 `0`과, 정리한 주소가 2,048자를 넘는 것도 `BAD_REQUEST`다(한글 경로는 정리하면 `%` 표기로 길어지므로 적은 길이만 보지 않는다). 호스트 이름이 가리키는 IP는 core가 보지 않으므로, 요청을 보내는 플러그인이 연결할 때 확인한다([ai.md](ai.md) 4.1절).
  - **공개 주소 분류의 소유자**: `@monti-cms/core/rules`(`src/rules.ts`)는 외부·서버 코드 import가 없는 브라우저 안전 서브패스이며 `isPublicIpLiteral(address: string): boolean`과 `normalizeKeyBaseUrl(value: string): string | undefined`만 공개한다. IP 분류는 DNS를 조회하지 않고 scope·대괄호 없는 엄격한 실제 IP 리터럴을 판정한다. IPv4 기존 제외 대역은 `0/8`, `10/8`, `100.64/10`, `127/8`, `169.254/16`, `172.16/12`, `192.0.0/24`, `192.0.2/24`, `192.88.99/24`, `192.168/16`, `198.18/15`, `198.51.100/24`, `203.0.113/24`, `224/4`, `240/4`(생략된 옥텟은 0)이다. IPv6는 `2000::/3`만 후보로 두고 `2001::/23`, `2001:db8::/32`, `2002::/16`, `3fff::/20`을 제외한다. Node 서버의 연결 주소 검증은 별도 `src/network-address.ts`의 `isPublicNetworkAddress`가 `SocketAddress`로 연결 가능한 주소 표기를 확인하고 순수 분류에 맡긴다. 서버 진입점에서만 내보내며 DNS 응답 원문은 연결에 그대로 전달한다. Core 키 저장·관리자 키 입력은 `normalizeKeyBaseUrl` 하나를 사용하고, AI·inbox의 실제 연결 전 IP 판정도 같은 규칙을 사용한다. URL/DNS/인증서·리다이렉트 정책은 각 연결 경로에 남기므로 이 함수의 결과만으로 네트워크 접속을 허용하지 않는다.
  - `baseUrl: true`가 아닌 서비스에 `base_url`을 주면 `BAD_REQUEST`다. 공식 주소가 정해진 서비스의 키를 다른 서버로 보낼 길을 두지 않는다.
- **저장된 키의 서비스 바꾸기**: `keys.update`에 저장된 것과 다른 `service`를 주면 키를 그 서비스로 옮긴다. 저장된 비밀값이 다른 공급자로 나가지 않도록 `secret`도 새로 받아야 하며, 없으면 `BAD_REQUEST`다. 등록되지 않은 서비스도 `BAD_REQUEST`다. 주소는 새 키를 만들 때와 같아, `baseUrl: true`인 서비스로 옮기면 `base_url`이 있어야 하고, 아니면 `base_url`을 줄 수 없으며 저장된 주소를 `null`로 비운다. 견주기 전에 같은 행 잠금을 잡는다. `service`를 생략하거나 저장된 것과 같게 주면 서비스는 그대로다.
- **마이그레이션(`migrations`)**: DB 준비 함수 `migrateMonti({ db, schema, config })`가 core(`"@monti-cms/core"`) 먼저, 그다음 플러그인(`plugin.name`) 순서로 한 번씩 실행하고 `migrations` 테이블(`(source, name)`)에 기록한다(`config.dev === true`이면 현재 DB 스키마 기준으로 컬렉션 테이블까지 동기화). 스키마·플러그인 구조 검사(예약/중복 이름·작업 경로와 엔진 메서드 이름 충돌·빈/중복 키 서비스·중복 단계 이름)는 DB 변경 전에 같은 검사를 사용한다. 직접 엔진 조립과 명세 생성도 동일한 플러그인 구조 검사를 수행한다. 명세의 JSON Schema 변환은 명세 생성의 책임이며 DB 준비 검사의 전제가 아니다. `startMonti`는 DB를 변경하지 않는다. 공개 `migrate(db, source, steps)` 계약을 유지하며, 코어와 플러그인 및 프로젝트를 순서대로 실행할 공용 단계 실행기를 둔다. 실제 적용 및 시험 실행은 하나의 DB 연결에서 동일한 세션 마이그레이션 잠금으로 전체 출처 계획을 직렬화하여 잠금 안에서 이력을 확인하고 동일한 단계 실행·기록을 사용한다. 실제 적용은 단계 하나씩 트랜잭션으로 커밋하고, 시험 실행은 전체 계획을 한 트랜잭션에서 실행한 뒤 롤백한다. CLI 연동 전용 서버 출구 `@monti-cms/core/migrate-project`의 `migrateProject({ db, schema, config, projectSteps, dryRun })`는 같은 프로젝트 검사와 내장·프로젝트 단계 실행기를 사용해 실제 적용한 또는 시험 실행한 프로젝트 파일 이름을 돌려준다. 기존 루트 API는 바꾸지 않는다.
- **DB 타입 확장**: core는 플러그인 테이블 타입을 받는 제네릭을 두지 않는다. 플러그인 코드가 Kysely 0.29.8의 `ctx.db.$extendTables<PluginTables>()`(트랜잭션 콜백에서는 `trx.$extendTables<PluginTables>()`)로 자기 테이블 타입을 직접 더해 core 테이블과 함께 조회한다.
- **DB 스키마 분리**: PostgreSQL `public` 스키마는 core의 고정 테이블과 사용자 컬렉션 테이블 전용이다. 플러그인은 자기 전용 PostgreSQL 스키마(예: `ai`)에 테이블을 둔다.
- **코어 Operation 호출 (`ctx.core`)**: 플러그인 Operation은 `ctx.core`를 통해 코어의 기본 리소스 Operation만 단방향으로 호출한다(`ReadContext`는 읽기 전용, `WriteContext`는 같은 트랜잭션·단계·이벤트 큐를 공유하는 읽기+쓰기, `EffectContext`는 트랜잭션 밖 전체 코어 작업). `engine/`은 리소스를 import하지 않고 제네릭 `R`을 유지하며, 공개 출구 `index.ts`가 `ReadContext`·`WriteContext`·`EffectContext`·`defineRead`·`defineWrite`·`defineEffect`의 기본 `R`을 `CoreResources`로 고정한다. `ctx.core`는 플러그인을 합치기 전 코어 기본 트리만으로 조립하므로 플러그인 자신의 리소스나 기존 리소스에 덧붙인 작업이 세 컨텍스트 어디에도 노출되지 않아 자기 재귀·플러그인 간 순환 호출이 구조적으로 불가능하다.
  - **트랜잭션·단계·작업 마감**: 직접 호출한 쓰기 Operation과 `monti.transaction`·`monti.dryRun` 안의 쓰기 Operation 모두 `ctx.core`가 바깥 쓰기와 같은 `trx`·`stage`(`schema.update`·`config.update` 포함)·이벤트 큐를 공유한다. 다만 미대기 작업 추적(`CallbackWork`)은 **각 쓰기 Operation 실행마다 독립 범위를 두어 그 Operation의 `run`이 반환되는 즉시 마감**하므로, 바깥 `transaction` 콜백이 다른 작업을 기다리는 동안 내부 미대기 `ctx.core` 호출이 몰래 끝나 통과하는 일을 막는다. 내부 쓰기 실행 중 오류(DB 오류 포함)는 바깥에서 잡아도 전체 트랜잭션을 실패·롤백시킨다(3.4절).
  - **이벤트 사본 확정과 순서**: 이벤트는 완료 직후 복제 가능성을 검증한 **사본 자체를 큐에 보관**해, 바깥 Operation이 내부 반환값을 나중에 변이시켜도 큐에 쌓인 이벤트가 손상되거나 빠지지 않게 한다. 커밋 뒤에는 완료 순서대로 내부 `ctx.core` 쓰기 이벤트가 통지된 뒤 바깥 쓰기 이벤트가 통지되며, 롤백·`dryRun`이면 모두 버려진다. `monti.dryRun` 안에서 실행된 쓰기 Operation의 `ctx.core`에는 읽기·쓰기가 모두 열려 시험 실행 중 조회 뒤 쓰기를 수행하고 마지막에 함께 롤백한다.

## 6. 데이터베이스와 컬렉션 테이블 구조

DB는 **고정 도메인 테이블 8개**와 스키마의 컬렉션마다 생성되는 **컬렉션별 테이블 세트(최대 3개: `<collection>`, `<collection>_data`, `<collection>_rels`)**로 구성된다.

| 분류 | 테이블 | 역할 |
|---|---|---|
| 콘텐츠 (컬렉션별) | `<collection>` | 해당 컬렉션 글의 공통 정보(`id`, 원문 언어 `source_locale`, `folder_id`, `trashed_at`) |
| | `<collection>_data` | 글의 언어·상태별 데이터(`(entry_id, locale, status)`, `status`는 `'draft'` \| `'published'`, `slug`, `published_at`, `created_at`, `updated_at`, `translation_seen`, `body?`, 각 필드 컬럼) |
| | `<collection>_rels` | 다중 참조(`many: true`인 `media`·`relation`) 연결 행(`(entry_id, locale, status, path, position)`, `media_id` 및 대상 컬렉션별 `<to>_id` 외래 키) |
| 콘텐츠 (고정) | `templates` | 재사용 본문 템플릿(`id`, `collection`, `name`, `content`, `created_at`, `updated_at`) |
| 미디어·폴더 | `media` | 파일 정보(`key`, `filename`, `mime_type`, `size`, `width`, `height`, `created_at`, `updated_at`) |
| | `media_uses` | 글·템플릿의 미디어 사용처 색인 |
| | `loose_files` | 저장소의 업로드 티켓·삭제 대기 파일 목록(`key`, `kind`, `remove_after`) |
| | `folders` | 글·미디어용 폴더 트리(`id`, `scope`, `parent_id`, `name`, `created_at`, `trashed_at`) |
| 인증·키 | `admin` | 관리자 계정 |
| | `session` | 로그인 세션(토큰 해시, 만료 시각) |
| | `api_keys` | 외부 서비스 키의 암호화 보관(`id`, `service`, `name`, `secret`, `last4`, `base_url`, `created_at`). `base_url`은 키마다 API 주소를 받는 서비스의 키에만 있고 나머지는 `null`이다 |

```mermaid
erDiagram
  folders ||--o{ folders : "parent_id"
  folders ||--o{ collection : "folder_id"
  folders ||--o{ media : "folder_id"

  collection ||--|{ collection_data : "entry_id (ON DELETE CASCADE)"
  collection_data ||--o{ collection_rels : "entry_id, locale, status (ON DELETE CASCADE)"
  media ||--o{ collection_rels : "media_id (ON DELETE CASCADE)"
  collection ||--o{ collection_rels : "<to>_id (ON DELETE CASCADE)"

  templates ||--o{ media_uses : "source_kind=template, source_id"
  media ||--o{ media_uses : "media_id (ON DELETE CASCADE)"
  media ||--o{ loose_files : "삭제 대기 파일"

  admin ||--o{ session : "admin_id"

  collection {
    uuid id PK
    text source_locale
    uuid folder_id FK
    timestamptz trashed_at
  }

  collection_data {
    uuid entry_id PK,FK
    text locale PK
    text status PK "draft | published"
    text slug
    timestamptz published_at
    timestamptz created_at
    timestamptz updated_at
    jsonb translation_seen
    jsonb body "body: true일 때"
  }

  collection_rels {
    uuid entry_id PK,FK
    text locale PK,FK
    text status PK,FK
    text path PK
    int position PK
    uuid media_id FK
    uuid to_id FK "대상 컬렉션별 <to>_id"
  }

  templates {
    uuid id PK
    text collection
    text name
    jsonb content
    timestamptz created_at
    timestamptz updated_at
  }

  folders {
    uuid id PK
    text scope "컬렉션 키 | media"
    uuid parent_id FK
    text name
    timestamptz created_at
    timestamptz trashed_at
  }

  media {
    uuid id PK
    uuid folder_id FK
    text key UK
    text filename
    text mime_type
    int size
    int width
    int height
    timestamptz created_at
    timestamptz updated_at
    timestamptz trashed_at
  }

  media_uses {
    uuid media_id PK,FK
    text source_kind PK "entry | template | 플러그인 종류"
    uuid source_id PK
    text field_path PK
  }

  loose_files {
    text key PK
    text kind "upload | cleanup"
    timestamptz remove_after
  }

  admin {
    uuid id PK
    text email
    text password_hash
  }

  session {
    text token_hash PK
    uuid admin_id FK
    timestamptz expires_at
  }

  api_keys {
    text id PK
    text service
    text name
    text secret
    text last4
    text base_url
    timestamptz created_at
  }
```

### 6.1 8종 필드의 DB 매핑 규칙

- **언어 목록(`locales`) 검증**: `locales`는 1개 이상의 문자열 배열이어야 한다. 빈 문자열, 공백 문자(`/\s/`), C0/C1 제어 문자(`U+0000`~`U+001F`, `U+007F`~`U+009F`), `/`·`\`를 포함한 코드와 대소문자 무시 중복(`code.toLowerCase()` 기준)은 `BAD_REQUEST`로 거절한다. 유효한 대소문자 표기(`"zh-Hans"`, `"pt-BR"` 등)는 변환하지 않고 그대로 유지한다. 이 규칙은 스키마 로드(`startMonti`·`migrateMonti`·`snapshotOf`·`planSchemaDiff`)와 `schema.update`에 동일하게 적용한다.
- **컬렉션 아이콘(`icon`) 검증**: `CollectionSchema`는 선택 표시 메타데이터 `icon?: CollectionIcon`을 갖는다. `@monti-cms/core/icons`(`src/icons.ts`, 런타임 외부 의존성 0 · 브라우저 안전 순수 데이터 서브패스)와 루트 `@monti-cms/core`에서 Lucide 표준 kebab-case 이름 96종을 담은 `COLLECTION_ICONS` 상수 배열과 `CollectionIcon` 타입을 공개한다. `schema-file.ts`의 `collectionsShape`는 `icon`을 `COLLECTION_ICONS`에 속한 값(또는 생략)으로만 허용하며, 목록 밖의 문자열·빈 문자열·경로 문자열·프로토타입/상속 속성 이름(`"toString"`·`"__proto__"`)·비문자열은 `BAD_REQUEST`로 거절한다(초기 로드 · `snapshotOf` · `schema.update` · `expected.collections`에 공통 적용). `icon`은 DB 테이블·열 구조(`snapshotOf`·`planSchemaDiff`)를 바꾸지 않지만 `schema.update`의 `expected.collections` 비교에는 포함되어 동시 변경 시 `CONFLICT`를 감지한다.
- **예약어·식별자·관계 대상 차단**: 예약 이름(`entry` — `<collection>_rels`의 고정 `entry_id` 열과 충돌 방지)과 고정 테이블 이름(`templates`, `folders`, `media`, `media_uses`, `loose_files`, `admin`, `session`, `api_keys`, `migrations`), `_data`, `_rels`로 끝나는 이름은 컬렉션 키로 쓸 수 없다. 데이터 테이블의 고정 열 이름(`entry_id`, `locale`, `status`, `slug`, `published_at`, `created_at`, `updated_at`, `translation_seen`, `body`)은 필드(하위 필드 포함) 이름으로 쓸 수 없다. 빈 문자열(`""`)은 컬렉션·필드·분기 키로 쓸 수 없고, 컬렉션 키·필드 키·조건부 분기 이름에는 큰따옴표(`"`), 점(`.`), 연속 밑줄(`__`)을 쓸 수 없으며, 모든 키와 만들어질 테이블·열 이름(`<collection>_data`, `<collection>_rels`, `<field>__<option>__<subfield>`, `<to>_id`)은 PostgreSQL 식별자 한도(UTF-8 63바이트)를 넘을 수 없다. 모든 `relation` 필드(조건부 하위 포함)의 `to`는 같은 스키마의 `collections`에 존재하는 키여야 한다.
- **단일 값 필드 (`<collection>_data` 컬럼)**
  - `text` → `text`
  - `number` → `double precision`
  - `boolean` → `boolean`
  - `date` → `timestamptz` (입출력은 타임존을 포함한 ISO 8601 문자열)
  - `select` → 단건은 `text`, 다건(`many: true`)은 `text[]`
  - `media` (단건) → `uuid REFERENCES media(id) ON DELETE SET NULL`
  - `relation` (단건) → `uuid REFERENCES <to>(id) ON DELETE SET NULL`
  - 컬렉션의 `body: true`이면 리치 텍스트 본문을 담는 `body jsonb` 컬럼을 추가한다.
- **조건부 필드 (`conditional`)**
  - 선택한 분기 이름을 `<field>`(`text`) 컬럼에 저장하고, 각 분기의 단건 하위 필드를 같은 테이블의 `<field>__<option>__<subfield>` 컬럼으로 펼친다.
- **다중 참조 필드 (`many: true`인 `media`·`relation`)**
  - `<collection>_rels` 테이블에 순서(`position`)와 필드 경로(`path`, 조건부 하위 필드는 `"<field>.<option>.<subfield>"`)로 한 줄씩 저장한다.
  - 참조 대상(`media.id` 또는 대상 컬렉션 `<to>.id`)에 `ON DELETE CASCADE` 외래 키를 걸어, 대상이 영구 삭제되면 목록에서도 자동으로 빠져나간다.

### 6.2 스키마 변경과 마이그레이션

- **개발 서버 (`config.dev === true`)**: `migrateMonti` 실행 시와 `schema.update` 실행 시 현재 연결의 DB 스키마(`current_schema()`)에서 컬렉션 테이블 구조를 읽어 같은 트랜잭션 안에서 테이블·컬럼·외래 키를 즉시 맞춘다(`CREATE` / `ALTER` / `DROP`). `schema.update`에서는 같은 트랜잭션 안에서 없어진 다건 참조 경로(제거되거나 대상·종류가 바뀐 `many: true` 필드)의 `<collection>_rels` 행, 없어지거나 미디어가 아니게 되거나 단건↔다건 전환으로 비워진 미디어 자리(단건·다건 `media` 필드, 조건부 하위 필드, 꺼진 `body`)의 글 `media_uses` 행, 그리고 삭제된 컬렉션의 글·템플릿 `media_uses`와 `templates`·`folders` 행을 함께 정리한다(`folders`는 컬렉션 테이블 삭제 뒤 정리). 또한 `schema.update`의 `expected.collections` 비교는 컬렉션·필드·조건부 분기·분기 하위 필드의 키 순서를 보존해 순서 변경도 `CONFLICT`로 감지하되, 개별 정의 객체의 속성 순서는 무시한다. 열의 타입을 바꿀 때 `number`·`boolean`·`date` → `text`는 기존 값을 문자열로 유지하고, `text` → `number`는 숫자 형태의 값만 숫자로 바꾸고 나머지는 `NULL`로 비우며, 단건 `select` → 다건 `select`(`text[]`)는 기존 값을 1개짜리 배열로 감싸고, 다건 `select`(`text[]`) → 단건 `select`는 첫 번째 원소만 남기며, `relation` 필드의 대상 컬렉션(`to`)이 바뀌거나 호환되지 않거나 변환할 수 없는 값은 `NULL`로 비워 변환한다. 변경하지 않은 필드의 기존 값은 그대로 유지한다. 이 스키마 스냅샷·SQL diff 순수 함수(`snapshotOf`, `planSchemaDiff`)는 `index.ts`에서 공개해 개발 서버 동기화와 마이그레이션 CLI가 완전히 동일한 규칙을 공유하며, `planSchemaDiff`는 이전 스냅샷의 식별자도 검증해 허용되지 않은 이름이 있으면 `BAD_REQUEST`로 거절한다.
- **운영 서버 (`config.dev !== true`)**: 서버가 임의로 테이블을 추측해 바꾸지 않고 등록된 마이그레이션 단계만 순서대로 실행한다. 배포 전 마이그레이션 파일 생성과 실행은 CLI가 맡으며, 이를 위해 `index.ts`에서 `migrate`, `specOf`, `snapshotOf`, `planSchemaDiff`를 공개한다.

- **컬렉션 범위의 생성**: `folders.create`와 `templates.create`는 실행 엔진에 알려진 컬렉션이 현재 DB에도 적용되어 있는지 확인하고 생성 트랜잭션이 커밋될 때까지 적용 정의를 고정한다. DB에서 제거된 컬렉션에 대한 이전 엔진의 생성은 `CONFLICT`로 거절한다. 글 필드의 저장 의미가 다른 것만으로는 여전히 존재하는 범위의 생성을 거절하지 않으며, `"media"` 폴더 생성에는 컬렉션 확인이 적용되지 않는다. 기존 컬렉션 제거의 정리 정책은 바꾸지 않는다.
- **글 버전 저장과 스키마 세대**: 사용자 이름에 금지된 `__` 접두 내부 물리 이름으로 DB 스키마별 `__monti_revision_seq`(bigint, non-cycling, cache 1)와 `__monti_collection_versions`(collection별 epoch 및 canonical 저장 의미), 사본별 `__monti_revision`, 발행본의 `__monti_published_from_revision`을 둔다. 기존 `version`, `revision`, `schema_epoch` 등의 합법 사용자 필드와 조건부 경로는 그대로 둔다. 기존 0001 파일/적용 이력은 바꾸지 않고 새 core migration 및 구형 project snapshot에서 생성한 다음 SQL과 개발 catalog 동기화로 실제 버전 저장을 도입한다. 기존 날짜·내용 및 `draft.updated_at <= live.updated_at` 기준으로 보던 기존 발행됨 상태를 초기 marker로 보존한다. 기존 DB와 새 DB에서 구형 project 0001 뒤의 새 migration 모두 지원한다. DB 이름은 현재 `current_schema()`에 한정하고 예약 이름이 잘못된 relation/sequence와 충돌하면 안전하게 실패한다. 스키마별 순수 diff는 저장 의미와 protocol marker를 snapshot에 담고, 실제 epoch 값은 DB에서 정한다. 파괴적 저장 의미 변경이면 영향받은 collection epoch만 새로 발급하며 사본 날짜·revision·marker를 일괄 수정하지 않는다. 호환 가능한 추가 및 validation-only 변경은 canonical 의미만 갱신한다. UI 표시/동일 의미는 갱신하지 않는다. 세 적용 경로는 같은 계획·트랜잭션 안에서 기존 스키마 잠금과 영향받는 데이터 테이블의 lock을 같은 순서로 취한다. DDL·연결 정리·세대 기록은 함께 커밋 또는 롤백한다(시퀀스 gap은 허용). 공개 읽기는 옛 엔진이 알던 저장 의미가 현재 정의에 호환되는 경우에도 정상 동작한다(호환 추가 및 저장 구조가 같은 required/max/선택지 변경 등). 호환되지 않는 공개 읽기 및 현재 canonical 정의와 다른 작업본·번역 읽기와 쓰기는 `CONFLICT`로 거절한다. 읽기 결과의 데이터·사본 버전·스키마 세대·호환성 판정은 동일 SQL snapshot에서 얻고 잠근 쓰기 직전에 검토 버전을 비교한다. 삭제된 동적 열 조회 오류는 확인된 스키마 불일치에서 안전하게 거절한다. 내부 버전 프로토콜 도입 전 서버와 새 DB에 대한 쓰기를 혼용하지 않는다.

### 6.3 초안(`draft`)과 발행본(`published`), `slug`·필수값, 시각·충돌 감지·목록 조회

- `<collection>_data`에서 `status = 'draft'`는 편집자가 작업하는 초안이고, `status = 'published'`는 홈페이지에 노출되는 발행본이다.
- 글 조회(`entries.get`, `entries.list`)는 `draft?: boolean`으로 사본을 선택하며 기본값은 `false`(발행본 조회)이고, `draft: true`이면 작업본을 조회한다.
- **시각(`created_at`·`updated_at`)과 발행 상태 요약(`locales`)**:
  - `<collection>_data`·`media`·`templates`는 `created_at`·`updated_at`을, `folders`·`api_keys`는 `created_at`을 밀리초 정밀도(`timestamptz(3)`)로 저장하고 반환한다.
  - `<collection>_data`의 `created_at`은 해당 언어 작업본이 만들어진 시각(`entries.create`·`addLocale`·`duplicate` 시 새 시각 기록)이다. `entries.publish`는 발행본 행을 저장할 때 작업본의 `created_at`과 `updated_at`을 그대로 복사하므로, 재발행해도 `created_at`이 변하지 않는다.
  - `entries.update`에서 `slug`·`fields`·`body`를 고치면 해당 언어 작업본의 `updated_at`을 이전 값보다 최소 1ms 뒤 시각(`max(now, prev + 1ms)`)으로 갱신한다(`folder_id`만 옮기는 이동은 작업본 `updated_at`을 바꾸지 않는다). 같은 규칙으로 `templates.update`와 실제 변경이 있는 `media.update`도 `updated_at`을 엄격히 뒤 시각으로 갱신한다. `entries.replaceReferences`는 참조가 실제로 바뀐 사본의 `updated_at`과 내부 revision만 갱신하며 사본 사이의 시간 순서를 맞추지 않는다. 이전 발행됨에서 양 사본을 같이 교체하면 발행됨을 유지하고 작업본만 실제 교체하면 바뀜이 된다. 이전 바뀜은 기존대로 바뀜이며 변경 없는 사본의 시각과 revision을 유지한다. `translationStatus.update`·`entries.setSourceLocale`은 작업본 `updated_at`을 바꾸지 않는다.
  - 글의 각 언어 상태(`PublicationState`)는 발행본이 없으면 `"draft"`, 발행본이 있고 작업본 revision과 발행본의 동기화한 작업본 revision 포인터가 다르면 `"changed"`, 같으면 `"published"`다. `Entry`는 기존 날짜와 `version`, `published_version`, `locales: Record<string, PublicationState>`을 돌려준다. `version`은 선택한 사본, `published_version`은 실제 반환 언어의 발행본 버전(없으면 `null`)이다. 두 버전은 외부에 불투명한 문자열로 전달한다. 현재 내부 구현은 `v1:<epoch>:<revision>` 정규 양의 10진수 문자열을 정수로 비교한다. 단, 공개 조회(`draft` 생략/`false`)의 `locales`에는 발행된 언어만 `"published"`로 담아 미발행 번역이나 `"changed"` 여부를 노출하지 않는다.
- **글 낙관적 잠금 (`expected_version`)과 템플릿 잠금**:
  - 단건 `entries.update`는 선택 입력 `expected_version`을 받고 잠근 현재 사본 버전과 비교한다. `templates.update`의 선택 `expected_updated_at`(타임존 포함 ISO 8601)과 현재 `updated_at` 비교 계약은 그대로이다. 검토 값과 다르면 쓰지 않고 `CONFLICT`로 거절한다(존재하지 않거나 휴지통에 있는 대상은 `NOT_FOUND` 우선, 다건 `ids` 수정이나 잘못된 형식은 `BAD_REQUEST`, 생략하면 확인 없이 저장). `entries.update/publish/unpublish` 최상위 입력에 구형 `expected_updated_at` 또는 `expected_published` 키가 있으면 새 키를 함께 보내도 `BAD_REQUEST`이다. `entries.publish/unpublish`는 명시 locale, `expected_version`, `expected_published_version`(문자열 또는 명시적 null)을 필수로 받고 잠금 뒤 두 사본의 현재 토큰과 비교한다. 발행은 실제 내용·발행일이 바뀐 경우 발행본 revision만 새로 발급하고 draft의 내용을 동기화한 marker를 기록한다. 같은 내용·발행일의 재발행 및 현재 부재인 취소는 현재 검토 버전이 맞는 한 토큰을 바꾸지 않는다. 발행본 삭제 뒤의 부재는 `null`이고 별도 부재 이력을 두지 않는다. 신규/실제 재생성 사본은 새 revision, content 쓰기 및 실제 복원 slug 변경은 새 revision과 기존 날짜 증가 규칙, unchanged restore와 폴더/translation_seen 메타 변경은 날짜와 revision을 유지한다.
- **목록 조회 (`entries.list`, `media.list`)**:
  - 두 목록 작업 모두 `{ items, total }` (`ListResult<T>`)를 돌려준다. `total`은 `limit`·`offset` 적용 전 조건에 맞는 전체 개수다. `limit`은 기본 `50`·최대 `200`(1 이상 정수), `offset`은 기본 `0`(0 이상 `2_147_483_647` 이하 정수), `search`는 1~200자, 배열 입력(`publication`·`search_in`·`where.<키>.in`)은 1~100개(빈 배열 `BAD_REQUEST`)다.
  - 모든 조건(`search`·`where`·`sort`·`relation`)은 선택된 유효 사본 행만 기준으로 평가한다(단, 작업본 행에는 자체 `published_at`이 없으므로 `where`/`sort`의 `published_at`만 응답의 `published_at`과 같이 같은 글·언어의 발행본 시각을 읽는다; 공개 `draft: false` 조회에서는 발행본 자신이므로 작업본에 닿지 않는다). `collection`을 생략한 `entries.list`도 모든 컬렉션 결과를 하나의 정렬 순서로 합친 뒤 `limit`·`offset`으로 자른다. 정렬 값이 같으면 `id` 오름차순으로 보조 정렬하고, `NULL` 값은 방향과 무관하게 마지막(`NULLS LAST`)에 둔다.
  - `entries.list`는 `collection`, `locale`, `fallback`, `folder_id`, `relation`, `draft`에 더해 다음을 지원한다. 고정 열 이름(`slug`, `body`, `created_at`, `updated_at`, `published_at`)은 필드 이름으로 예약되어 있으므로 `search_in`·`where`·`sort` 모두 접두사 없이 같은 키 이름(`<고정열>` 또는 `<필드키>`)을 쓰며, 컬렉션 필드를 지정할 때는 `collection`을 함께 주어야 한다(`BAD_REQUEST`):
    - `fallback`: `locale`과 함께 `true`로 지정하면 요청 언어 사본을 우선 선택하고, 요청 언어 사본이 없는 글은 원문(`source_locale`) 사본으로 대체해 반환한다(`entry.locale`은 실제 읽힌 언어이며 `entry.locales`에는 존재하는 언어만 담는다). 공개 조회(`draft` 생략/`false`)에서 `fallback: true`는 요청 언어 발행본이 없으면 원문 발행본으로 대체하되, 요청 언어에 미발행 초안이 있어도 초안 내용·존재를 노출하지 않으며 둘 다 미발행이면 제외한다. `locale` 없이 `fallback: true`를 주거나 `schema.locales`에 없는 `locale`로 `fallback: true`를 주면 `BAD_REQUEST`다.
    - `publication`: 조회하는 언어의 발행 상태(`"draft" | "published" | "changed" | "untranslated"`) 배열 필터. `"untranslated"`는 `locale`과 `fallback: true`를 함께 지정한 경우에만 허용하며(`fallback: true` 없이 `"untranslated"`를 포함하면 `BAD_REQUEST`), 요청 언어의 해당 사본이 없어 원문으로 대체된 글을 고른다. `"draft" | "published" | "changed"`는 요청 언어 사본이 존재하고 그 언어의 발행 상태가 일치하는 글을 고른다.
    - `search`·`search_in`: 대소문자 무시 부분 일치(`%`·`_`·`\` 리터럴 이스케이프). 본문(`body`)은 같은 텍스트 블록 안의 인라인 글자 조각을 이어 붙여 찾고 블록 구조 키는 찾지 않는다. `search_in`을 생략하면 `slug`, 모든 최상위·조건부 하위 `text` 필드, `body`(있을 때) 전체에서 찾고, 지정하면 `"slug"`·`"body"`·최상위 `text` 필드 키만 허용한다(`search` 없이 `search_in`만 주면 `BAD_REQUEST`).
    - `where`: `slug`, `created_at`, `updated_at`, `published_at` 또는 컬렉션 최상위 필드에 대한 `{ eq?, in?, from?, to?, empty? }` 조건(연산자 없는 빈 객체 `{}`는 `BAD_REQUEST`). `eq`(문자열·숫자·불리언, `null` 미허용)와 `in`(문자열·숫자·불리언 배열)은 대상 필드 타입으로 정규화하며(`text`·`select`·`slug`는 문자열로, `number`는 유한 숫자로, `boolean`은 불리언으로, `date`/시각 열은 ISO 8601로, `relation`·`media`는 UUID로), 변환할 수 없는 값이나 호환되지 않는 연산자(다건 필드에 `eq`, `number`·`date`/시각 열 외에 `from`/`to`)는 `BAD_REQUEST`다. 다건 필드(`many: true`)의 `in`은 하나라도 겹침(overlap)이고, `empty: true`는 `NULL`·빈 문자열·빈 배열/연결 없음(`empty: false`는 반대), `from`/`to`는 양 끝 포함 구간(`from > to`면 빈 결과)이다.
    - `sort`·`order`: `"updated_at"`(기본), `"created_at"`, `"published_at"`, `"slug"` 또는 컬렉션의 단건 값 필드(`text`·`number`·`boolean`·`date`·단건 `select`), `order`는 `"asc"` | `"desc"`(기본 `"desc"`). 다건·참조·조건부 필드는 `BAD_REQUEST`다.
  - `media.list`는 `folder_id`에 더해 `search`(파일명 대소문자 무시 부분 일치, `%`·`_`·`\` 리터럴 이스케이프), `kind` (`"image"` | `"video"` | `"audio"` | `"file"`, `"file"`은 `image/*`·`video/*`·`audio/*`를 뺀 나머지 전부), `sort` (`"created_at"` 기본 | `"updated_at"` | `"filename"` | `"size"`), `order` (`"asc"` | `"desc"` 기본), `limit`, `offset`을 지원한다.
- **초안 저장과 발행 검사**: `slug`와 `required: true` 필드는 초안(`draft`)을 만들거나 수정할 때 비워 둘 수 있고(`null`), 발행(`entries.publish`)할 때 모두 채워져 있는지 검사한다.
- **번역 언어 추가(`entries.addLocale`)**: 새 번역 언어를 추가할 때 `slug`를 따로 주지 않으면 원문 언어(`source_locale`) 초안의 `slug`를 기본으로 복사한다.
- **슬러그 중복 방지**: 활성 글(`trashed_at IS NULL`)끼리는 같은 컬렉션·같은 언어·같은 `status` 안에서 `slug`(`null` 제외)가 겹칠 수 없다.

### 6.4 참조, 휴지통, 영구 삭제

- **휴지통 이동 (`trash.move`)**: 글·미디어·폴더는 `trashed_at`에 시각을 기록해 휴지통으로 보낸다. 폴더를 휴지통에 보내면 그 안의 활성 하위 폴더·글·미디어가 같은 `trashed_at`을 받고, 휴지통 목록에서는 그 폴더 한 줄로 묶어 보여 준다.
- **휴지통 조회 (`trash.list` · `trash.get`)**: `kind`별 판별 유니온(`TrashItem`)을 최근 버린 순으로 돌려준다. 모든 항목은 `kind`, `id`, `scope`(글은 컬렉션 키, 폴더는 `folders.scope`, 미디어는 `"media"`), `name`, `trashed_at`을 가진다. 글의 `name`은 원문 언어(`source_locale`) 작업본에서 컬렉션 스키마의 대표 최상위 `text` 필드(`title` → `name` → 스키마 첫 최상위 `text` 필드)의 비어 있지 않은 값(`NULLIF(..., '')`)을 우선 쓰고, 비어 있거나 해당 필드가 없으면 `slug`(둘 다 없으면 `null`)를 돌려준다. 폴더의 `name`은 `folders.name`, 미디어의 `name`은 `media.filename`이며 미디어 항목은 `mime_type`과 `url`(`ctx.storage?.url(media.key) ?? null`)을 함께 가진다.
- **휴지통의 구조 검증**: 휴지통은 모든 컬렉션을 대상으로 하므로 최신 적용 정의로만 조회·쓰기한다. 현재 DB와 다른 정의는 `CONFLICT`이며 공개 글 조회의 호환 예외는 적용하지 않는다. 조회 결과와 적용 정의는 같은 SQL 읽기 시점에 확인하고 쓰기는 전체 정의를 커밋까지 고정한다.
- **휴지통 항목을 가리키는 참조**: 참조된 글이나 미디어가 휴지통에 들어가도 나중에 복원할 수 있도록 DB의 참조 값은 그대로 남겨 둔다.
  - **발행본 조회 (`draft` 생략/`false`, 기본값)**: 홈페이지에 노출되는 발행본을 조회(`entries.get`·`list`)할 때는 참조 대상이 휴지통에 들어가 있으면 `fields`에서 빈칸(단일 참조는 생략, 다중 참조는 목록에서 제외)으로 걸러 돌려준다(본문 `body` 블록 트리는 그대로 돌려준다).
  - **초안 조회 (`draft: true`)**: 편집자가 작업하는 초안을 조회할 때는 참조 대상이 휴지통에 들어가 있더라도 DB에 저장된 참조 ID를 숨기지 않고 그대로 돌려주어, 편집기에서 휴지통 항목임을 표시하고 다른 필드를 수정·저장할 때 기존 연결이 유실되지 않게 한다.
  - **생성·언어 추가·복제 (`entries.create`·`addLocale`·`duplicate`, `templates.create`)**: 새로 만드는 글·번역 언어·복제본·템플릿의 필드가 없거나 휴지통에 있는 미디어·글을 참조하거나, 본문이 없거나 휴지통에 있는 미디어를 참조하면 `BAD_REQUEST`로 거절한다.
  - **수정 (`entries.update`, `templates.update`)**: 존재하지 않는 대상을 참조하거나 휴지통에 있는 대상을 새로 참조하면 `BAD_REQUEST`로 거절한다. 다만 고치는 작업본(같은 언어)이나 템플릿의 같은 경로에 이미 저장되어 있던 참조 ID는 대상이 휴지통에 있어도 그대로 둔 채 저장할 수 있다. 경로는 `_rels.path`·`media_uses.field_path`와 같은 단위(최상위 필드 `"<field>"`, 조건부 하위 필드 `"<field>.<option>.<subfield>"`, 글 본문 `"body"`, 템플릿 본문 `"content"`)이며, 다건 필드는 순서와 관계없이 그 목록에 이미 있던 ID면 유지로 보고 본문은 블록 위치와 관계없이 그 본문에 이미 있던 미디어 ID면 유지로 본다.
  - **발행 (`entries.publish`)**: 발행할 때는 작업본의 필드(`required` 여부와 무관)나 본문(`body`)이 가리키는 참조 대상(미디어·글) 중 하나라도 존재하지 않거나 휴지통에 들어가 있으면 `BAD_REQUEST`로 거절한다.
- **휴지통 복원 (`trash.restore`)**:
  - 글을 되살리면 모든 언어의 발행본(`status = 'published'`)을 지워 초안 상태로 되살린다.
  - 원래 상위 폴더가 휴지통에 있으면 같은 이름의 활성 폴더를 원래 위치에 새로 만들어(이미 있으면 그 폴더를 써서) 그 안에 되살린다.
  - 되살릴 때 활성 폴더 이름이나 활성 글의 초안 `slug`와 겹치면 거절하지 않고 뒤에 `-2`, `-3`…을 붙인다.
- **영구 삭제 (`trash.delete`)**: 글이나 미디어를 영구 삭제하면 DB 외래 키(`ON DELETE SET NULL` / `ON DELETE CASCADE`)가 다른 글의 참조 컬럼·다중 참조 행과 삭제된 미디어의 `media_uses`를 자동 정리하고, 삭제된 글이 쓰던 `media_uses`도 함께 지운다. 미디어를 영구 삭제하거나 파일을 교체할 때 남는 실제 저장소 파일 키는 `loose_files` 대기열(영구 삭제는 즉시, 파일 교체는 24시간 뒤)에 적재해 정리한다.

### 6.5 번역 상태와 미디어 사용처 색인

- **번역 상태 (`translation_seen`)**: 번역 언어 초안(`status = 'draft'`)의 `translation_seen` 컬럼에 번역자가 확인한 원문 값과 본문 블록 연결·번역 제외 여부를 기록한다. 읽을 때 현재 원문 값과 비교해 `unseen`(미확인)·`seen`(최신)·`outdated`(원문 변경됨)를 계산해 돌려준다.
- **미디어 사용처 (`media_uses`)**: 글 저장·발행·발행 취소·복원 시 모든 언어의 작업본과 발행본에서 존재하는 미디어 참조의 합집합을 같은 트랜잭션에서 교체한다. 같은 글·경로·미디어는 한 번만 기록하며 `source_id`는 글 ID, 경로는 최상위 필드 `"<field>"`, 조건부 하위 필드 `"<field>.<option>.<subfield>"`, 글 본문 `"body"`, 템플릿 본문 `"content"`이다. 같은 TS 저장 사본 추출·교체 함수를 일반 글 쓰기와 기존 자료 교정이 재사용한다. 본문의 미디어 ID 추출기는 입력 검증과 글·템플릿·플러그인 사용처에 공용이며 실제 블록의 자식과 `attrs.mediaId`·`attrs.mediaIds`만 순회한다. 잘못 저장된 배열/객체를 안전하게 무시한다. 등록된 저장 의미와 실제 사본을 기준으로 경로를 고르고 미디어 행을 ID 순으로 잠근 뒤 삭제된 ID를 제외하여 교체한다.
- **사용처 교정**: 내장 0003은 기존 등록 컬렉션의 사용처를 같은 TS 함수로 교정하고 전용 내부 대기 큐(`__monti_entry_media_reindex_pending`, 등록 컬렉션 외래 키)와 등록 트리거를 설치한다. 트리거는 신규 등록에 기존 글 행이 있을 때만 대기를 남기며 새 빈 컬렉션은 준비된 것으로 둔다. SQL/내장 단계가 성공 기록을 남기기 전 및 개발 동기화의 등록 후에 같은 트랜잭션으로 대기 컬렉션을 교정한다. 미적용 단계가 없더라도 마이그레이션 실행은 대기 교정을 수행한다. 기존 범위·스키마 잠금 순서를 지키며 스키마 잠금을 이미 가진 쪽에서 새로운 범위 잠금을 기다리지 않고 실패·원복·재시도한다. 대기 기록과 사용처 교정은 원자적이며 기존 SQL 파일은 수정하지 않는다. 교정 과정은 실제 콘텐츠·날짜·버전·발행/휴지통 상태, 템플릿·플러그인의 사용처를 바꾸지 않는다.
- **교정 준비 확인**: 내장 0003이 아직 적용되지 않았거나 교정 대기 또는 저장 의미 미등록의 기존 글 컬렉션이 있으면 활성 미디어의 `media.get` 사용처 조회와 실제 미디어가 포함된 영구 삭제만 마이그레이션 실행을 안내하는 `CONFLICT`로 거절한다. 사용처와 준비 여부는 동일 조회 시점에서 읽고 실제 미디어를 삭제하기 전 범위 잠금 아래에서 확인한다. 일반 글/미디어 읽기·쓰기, 미디어 목록, 미디어가 없는 영구 삭제는 기존 계약을 유지한다. 구버전과 새 런타임의 동시 쓰기는 지원하지 않는다.
- **플러그인 미디어 사용처**: 플러그인도 같은 트랜잭션 안에서 자기 본문의 미디어 사용처를 기록·삭제할 수 있도록 `replacePluginMediaUses(ctx, source, field_path, doc, kept?)`와 `removePluginMediaUses(ctx, source)`를 공개한다. 두 함수 모두 `source_kind`(코어 예약값 `"entry"`·`"template"`, 빈 문자열, 앞뒤 공백 거절)와 `source_id`(소문자 UUID 정규화)를 검증하고 `(source_kind, source_id)` 단위의 트랜잭션 자문 잠금으로 같은 출처의 동시 교체·삭제를 직렬화한다. `replacePluginMediaUses`는 `field_path`(빈 문자열·앞뒤 공백 거절)와 `doc`(`validateDoc` 검증, `kept`는 기존 미디어 ID 추출에만 사용)을 검사한 뒤 해당 `(source_kind, source_id)`의 기존 `media_uses` 행을 새 본문의 참조로 통째로 교체하며, 참조 미디어 행을 `FOR KEY SHARE`로 잠가 동시 영구 삭제와 직렬화한다.

## 7. 리소스

`<resource>.<verb>` 이름은 표준 동사 `list`, `get`, `create`, `update`, `delete`와 고유 액션으로 구성한다. `entries.update`, `media.update`, `trash.delete`는 단건과 다건 입력을 함께 처리한다.

| 리소스 | 동사 | 고유 액션 |
|---|---|---|
| `entries` | `list`, `get`, `create`, `update`(필드·본문·폴더·슬러그) | `publish`, `unpublish`, `duplicate`, `replaceReferences`, `addLocale`, `removeLocale`, `setSourceLocale` |
| `translationStatus` | `list`, `get`, `update`(원문 확인·블록 연결·번역 제외) | |
| `templates` | `list`, `get`, `create`, `update`, `delete` | |
| `folders` | `list`, `create`, `update`(이름·이동) | |
| `media` | `list`, `get`, `create`(업로드 등록), `update`(메타·이동·파일 교체) | `startUpload` |
| `trash` | `list`, `get`, `delete`(선택·전체·만료 정리) | `move`, `restore` |
| `schema` | `get`, `update`(개발 서버만) | |
| `config` | `get`, `update`(개발 서버만) | |
| `keys` | `list`, `create`(등록된 키 서비스만), `update`, `delete` | `services`(등록된 키 서비스 목록), `check` |
| `session` | `get`, `create`(로그인), `delete` | |
| `admin` | `create`(최초 계정), `update` | |

## 8. 폴더 구조와 코드 규칙

폴더는 층으로 나눈다. 아래 층은 위 층을 import하지 않는다.

```text
packages/core/src/
├── index.ts                    [함수] 엔진·리소스·플러그인 조립, 공개 export
├── rules.ts                    층 0: 브라우저 안전 공개 주소 순수 규칙, import 없음
│
├── rich-text/                  층 0: 아무것도 import하지 않는다
│   ├── types.ts                [타입] Doc, Block, BlockDefinition, MarkDefinition
│   └── validate-doc.ts         [함수] 본문 검사(오류를 던지지 않고 문제 목록 반환)
│
├── db/                         층 1: rich-text만 import할 수 있다
│   ├── types.ts                [타입] Database, 고정 테이블 8개의 행 타입, MigrationDb, Migration
│   ├── migrate.ts              [함수] migrations 테이블로 마이그레이션 단계를 순서대로 실행
│   └── migrations/
│       └── 0001-initial.ts     [함수] 고정 도메인 테이블 첫 마이그레이션
│
├── engine/                     층 2: db, rich-text만 import한다
│   ├── types.ts                [타입] 컨텍스트, Operation, Plugin, MontiConfig, Schema, StorageAdapter 등
│   ├── errors.ts               [함수] MontiError
│   ├── operation.ts            [함수] defineRead, defineWrite, defineEffect
│   ├── engine.ts               [함수] 직접 호출, transaction, dryRun
│   ├── events.ts               [함수] onEvent 구독 및 통지
│   ├── state.ts                [함수] 현재 schema·config 상태와 트랜잭션 사본 관리
│   ├── schema-file.ts          [함수] 스키마 검증, monti.schema.ts 파일 쓰기
│   ├── config-file.ts          [함수] monti.config.ts의 name 갱신
│   ├── plugins.ts              [함수] 플러그인 Operation·마이그레이션·키 서비스 수집
│   └── spec.ts                 [함수] Operation 명세 생성
│
├── resources/                  층 3: db, rich-text, engine, 다른 리소스(순환 금지)
│   ├── _shared/                공통 입력·본문 오류 변환 도우미
│   ├── entries/  translation-status/  templates/  folders/  trash/
│   ├── media/                  uses.ts(본문·필드 미디어 사용처 갱신) 포함
│   ├── schema/  config/        스키마 테이블 동기화 및 schema·config 조회·수정
│   └── keys/  session/  admin/
│
└── __test__/                   [함수] 테스트용 DB·메모리 저장소 도우미
```

**코드 규칙**
1. **단방향 층 구조**: `rich-text/` → `db/` → `engine/` → `resources/` → `index.ts`. `rules.ts`는 별도의 최하위 순수 규칙 입구로 다른 모듈을 import하지 않으며 키 리소스와 외부 패키지가 사용할 수 있다.
2. **타입 분리**: `db/`·`rich-text/`·`engine/`에는 타입만 담긴 `types.ts`를 하나씩 둔다.
3. **용어 통일**: `schema`는 사용자 스키마(`monti.schema.ts`)만 가리키고, DB 쪽은 `database`라 부른다.
4. **크기 제한**: 파일 하나에 역할 하나만 두고, 함수 본문은 빈 줄 제외 30줄 이하로 유지한다(린트 강제).
5. **설정 보호**: 에이전트는 린트·테스트·가드 설정 파일(`biome.json`, `.dependency-cruiser.cjs`, `stryker.config.mjs`, `agent-guard/` 등)을 수정하지 않는다.

## 9. 작업 방식

1. **`db/`**: 고정 테이블 마이그레이션, 마이그레이션 실행기, 컬렉션 테이블 동기화 받침.
2. **`engine/`**: Operation 정의·실행, 트랜잭션, `dryRun`, 이벤트, 오류, 플러그인 조립.
3. **`resources/`와 `rich-text/`**: 리소스별 Operation과 본문 검증.
4. **공개 출구(`index.ts`)와 명세**: `startMonti`, `migrateMonti`, `coreMigrations`, `specOf`, `migrate`, `snapshotOf`, `planSchemaDiff`, `defineRead`·`defineWrite`·`defineEffect`, `MontiError`, `validateDoc`, `removeLooseFiles`와 Operation 명세.

- **인수 조건(AC)**: 단계마다 `docs/acceptance/core/`에 1~2초 안에 읽히는 쉬운 문장으로 규칙 하나당 AC 하나씩 간결하게 적고 소유자의 승인을 받는다. 제목에는 오류 코드나 내부 변수명을 넣지 않는다.
- **테스트와 검증**: 승인된 AC마다 테스트 하나를 작성하며 제목은 AC 번호로 시작하고 각 `expect` 위에 결과 번호(`// DB-3.1`) 주석을 단다. 모든 테스트는 실제 PostgreSQL에서 실행한다.

## 10. 주요 결정 요약

| 날짜 | 결정 |
|---|---|
| 2026-11-18 | 스키마(`monti.schema.ts`)와 설정(`monti.config.ts`)은 파일을 분리하고, 폴더 단방향 의존(`rich-text/` → `db/` → `engine/` → `resources/` → `index.ts`)·함수 30줄 제한·TypeScript 6·Stryker 돌연변이 테스트를 적용한다. |
| 2026-11-19 | 모든 입력이 선택인 Operation은 인자 생략 호출을 허용한다. `storage`가 없으면 `media` 리소스 전체를 `BAD_REQUEST`로 거절한다. |
| 2026-11-20 | 컬렉션은 `{ body?, label?, description?, fields }` 한 모양이고 필드는 8종(`text`·`number`·`boolean`·`date`·`select`·`media`·`relation`·`conditional`)이다. 글 입출력은 `data` 중간 껍데기 없이 `{ id, collection, locale, source_locale, folder_id, slug, fields, body?, published_at }`으로 평탄화하고, `media_uses.field_path`도 `_rels.path`(`"<field>"`, `"<field>.<option>.<subfield>"`, `"body"`, `"content"`)와 통일한다. |
| 2026-11-21 | 내보내기·가져오기는 core 밖에서 맡는다. `keys` 암호화 비밀값(`secret`)은 `MontiConfig`(`ctx.config`)에 두지 않고 `startMonti` 옵션으로만 받아 `keys` 리소스 내부에 격리한다. |
| 2026-11-22 | 글은 단일 JSON 테이블 대신 컬렉션별 테이블(`<collection>`, `<collection>_data`, `<collection>_rels`)에 저장한다. 초안과 발행본은 `<collection>_data`의 `status`(`'draft'` \| `'published'`)로 구분하고 조회는 `status`(기본값 `'published'`)로 선택한다. |
| 2026-11-22 | 스키마 변경은 Kysely 위에 직접 구현해 개발 서버(`dev: true`)에서는 시작 시와 `schema.update` 시 DB 테이블을 즉시 맞추고, 운영 서버에서는 마이그레이션 파일만 실행한다. |
| 2026-11-22 | `slug`도 초안(`draft`)에서는 비워 둘 수 있고(`null`) 발행(`publish`)할 때 `required` 필드와 함께 검사한다. `addLocale`은 원문 언어의 `slug`를 기본으로 복사한다. |
| 2026-11-22 | 영구 삭제 시 참조 정리는 DB 외래 키(`ON DELETE SET NULL` / `CASCADE`)가 맡는다. 휴지통 항목 참조는 복원을 위해 DB에 남기되, 발행본(`status: "published"`) 조회에서만 빈칸으로 걸러 돌려주고 초안(`status: "draft"`) 조회에서는 원래 참조 ID를 그대로 돌려준다. 새로 참조를 넣거나(`create`·`addLocale`·`duplicate` 및 `update`의 신규 참조) 발행(`publish`)할 때는 필드나 본문이 휴지통·없는 대상을 가리키면 `BAD_REQUEST`로 거절하되, 초안·템플릿 수정(`update`)에서 이미 들어 있던 휴지통 참조를 그대로 유지한 채 임시저장하는 것은 허용한다. |
| 2026-11-23 | 미디어 안전성을 위해 `media.key`에 DB 고유 제약을 두고, `media.size` 상한을 PostgreSQL `integer` 최대값(`2_147_483_647`)으로 `startUpload`와 `stat` 검증에 통일 적용한다. `dryRun`에서는 저장소 래퍼로 `storage.ticket`·`remove`를 `BAD_REQUEST`로 차단하며, `media` 등록·교체·영구 삭제·`removeLooseFiles`는 키 단위 트랜잭션 잠금(`pg_advisory_xact_lock`)과 `FOR NO KEY UPDATE` 행 잠금으로 경합을 방지한다. `removeLooseFiles`는 `{ removed, failed }`를 반환한다. |
| 2026-11-23 | 기반 계층 보강: 동시 `migrate`·`migrateMonti`·`schema.update`·`config.update` 직렬화 및 원자적 파일 교체(파일 쓰기 실패 시 DB 롤백), `media_uses` 복합 기본 키, `schema.get`·`config.get`·`onEvent` 값 사본 격리, 콜백 안 모든 DB 오류의 트랜잭션·드라이런 실패 보장, 플러그인 이름·기본 메서드 충돌 차단, `planSchemaDiff` 이전 스냅샷 식별자 검증, `current_schema()` 기준 카탈로그 조회, `media.startUpload` 이벤트 미통지를 확정한다. |
| 2026-11-23 | 쓰기는 기본으로 이벤트를 보내고, 비밀값을 돌려주는 쓰기(admin·session·keys·`media.startUpload`)만 제외 목록으로 뺀다 (소유자 승인 2026-11-23) |
| 2026-11-23 | 인증·키·폴더·템플릿 보강: `0001-initial`에 `admin` 단일 행·`api_keys(name)`·활성 `folders` 위치별 이름·`templates(collection, name)` DB 고유 제약을 추가한다. `session.create`는 미등록 이메일에서도 타이밍 노출을 막기 위해 더미 `verifyPassword`를 실행하고, `admin.update`는 `admin` 행 잠금으로 동시 로그인·수정 경합을 차단한다. `keys.check`는 복호화 실패를 비밀값 노출 없이 `BAD_REQUEST`로 변환한다. `folders.update`와 `templates.update`는 행·범위 잠금으로 순환 이동·휴지통 이동·영구 삭제·동시 필드 편집 경합을 막는다. |
| 2026-11-23 | 글·휴지통·번역 상태·리치 텍스트·미디어 보강: `entries`·`trash`·`translationStatus`의 동시 슬러그/언어/복제/참조 교체/필드·다언어 편집/휴지통 이동·복원·영구 삭제 경합을 잠금으로 차단한다. `rich-text`는 블록 최대 중첩 32단계와 내장 `link` 마크 `href` 허용 스킴(`http:`, `https:`, `mailto:`, `/`, `#`)을 강제한다. `media.create`/`update`는 `media.startUpload`로 발급된 티켓 키만 허용하고(교체·삭제 대기 키는 구분해 차단, 이미 등록된 키는 `CONFLICT` 우선, 동일 키 재전달은 성공 유지) 이미지 `width`·`height` 상한을 PostgreSQL `integer` 최대치(`2_147_483_647`)로 제한한다. |
| 2026-11-23 | 서버 플러그인(`ai`) 선행 변경: `monti.transaction`·`monti.dryRun` 콜백은 두 번째 인자로 그 트랜잭션의 DB(`trx`)를 받고, 콜백이 `trx`의 DB 오류를 잡고 정상 반환해도 엔진이 커밋 전에 중단된 트랜잭션을 확인해 실패시키며 이벤트를 통지하지 않는다. `startMonti`는 서버 전용 `monti.withStoredKey`를 더한 새 객체를 돌려주고, 이 메서드는 명세와 플러그인의 `onEvent`가 받는 `monti`에 없다. 플러그인 테이블 타입은 `TTables` 제네릭 없이 Kysely `$extendTables`로 플러그인이 직접 더하며, `public` 스키마는 core와 사용자 컬렉션 전용이고 플러그인은 자기 PostgreSQL 스키마에 테이블을 둔다 (소유자 승인 2026-11-23) |
| 2026-12-06 | `defineEffect`(`kind: "effect"`)와 `sensitive?: true` 도입: DB 롤백으로 되돌릴 수 없는 외부 부수효과 작업은 `defineEffect`로 정의해 트랜잭션 없이 실행하고 `transaction`·`dryRun`에서 타입·런타임 모두 제외한다(성공 뒤 `sensitive`가 아니면 `onEvent` 통지). 하드코딩 `SILENT_RESOURCES`·`SILENT_OPERATIONS`를 Operation 정의의 `sensitive?: true`로 대체하고 `OperationSpec`에 실어 보낸다. `media.startUpload`를 `defineEffect` + `sensitive: true`로 옮기고 예외 처리였던 `dryRunStorage`를 제거하며, 비밀값이 오가는 코어 9개 작업(`admin.create`·`admin.update`·`session.*`·`keys.create`·`keys.update`·`keys.check`·`media.startUpload`)에 `sensitive: true`를 붙인다 (소유자 승인 2026-12-06) |
| 2026-12-11 | 시각·낙관적 잠금·목록 조회 보강: `0001-initial`과 `<collection>_data`에 밀리초 정밀도(`timestamptz(3)`) `created_at`·`updated_at`(`folders`·`api_keys`는 `created_at`)을 추가하고 `fixedDataColumns`에 예약한다. `Entry`에 `created_at`, `updated_at`, 다국어 발행 상태 요약 `locales`(`draft` \| `published` \| `changed`; 공개 `status: "published"` 조회에서는 발행된 언어만 `"published"`로 노출)를 포함한다. 단건 `entries.update`와 `templates.update`에 선택 `expected_updated_at` 충돌 검사(`CONFLICT`)를 추가한다. `entries.list`와 `media.list` 반환을 `{ items, total }`로 통일하고 검색(`search`·`search_in`), 필터(`publication`·`where`·`kind`), 정렬(`sort`·`order`, `NULLS LAST`, `id` 보조 정렬), 페이지네이션(`limit` 기본 50·최대 200, `offset`)을 추가한다 (소유자 승인 2026-12-11) |
| 2026-12-11 | 플러그인 Operation 코어 호출(`ctx.core`): `ReadContext`·`WriteContext`·`EffectContext`에 플러그인을 제외한 코어 기본 리소스 클라이언트 `ctx.core`를 추가해 단방향 호출(플러그인 → 코어)로 순환 참조를 구조적으로 차단한다. `WriteContext.core`는 바깥 쓰기와 같은 트랜잭션·단계·이벤트 큐·미대기/DB오류 검사를 공유하며 `dryRun`에서도 읽기+쓰기를 수행한 뒤 함께 롤백한다. |
| 2026-12-13 | 다국어 글 조회·사본 선택 계약 정리: `entries.get`·`entries.list`의 사본 선택 입력을 `status?: "published" \| "draft"`에서 `draft?: boolean`(기본 `false`, DB `<collection>_data.status` 열 유지)으로 바꿔 `publication` 필터와의 어휘 충돌을 해소한다. `entries.list`에 `fallback?: boolean`과 `publication`의 `"untranslated"` 값을 추가해 특정 언어 조회 시 미번역 글도 원문(`source_locale`) 행으로 함께 조회·검색·정렬·필터할 수 있게 한다(`locale` 없음·미등록 `locale`·`fallback` 없는 `"untranslated"`는 `BAD_REQUEST`, 공개 조회에서 미발행 초안 비노출 유지). `Entry.locales`는 존재하는 언어만 `PublicationState` 3종으로 유지한다 (소유자 승인 2026-12-13) |
| 2026-12-15 | 타입 안정성 강화: `Migration["up"]`의 `Kysely<any>`를 `QueryExecutorProvider` 기반 `MigrationDb`(`schema`·`introspection`·`executeQuery`만 노출)로 교체·export하고, `rich-text`의 deprecated `z.ZodTypeAny`를 `z.ZodType`으로 정리하며, 루트 `biome.json`에서 `suspicious.noExplicitAny`를 `"error"`로 강제한다 (소유자 승인 2026-12-15) |
| 2026-12-21 | 번역 상태의 블록 삭제 처리: 연결한 번역 블록이 번역 본문에서 지워진 원문 블록은 `outdated` 대신 기록이 없는 것처럼 `unseen`으로 돌려준다. 원문 본문에서 지워졌지만 연결한 번역 블록이 남아 있고 지금의 원문 블록이 그 번역 블록을 연결하지 않은 기록은 `translationStatus.get`의 `removed_blocks`(`{ id, link, seen_value }[]`)로 돌려주고 `list`의 `outdated_count`에 더한다. `translationStatus.update`는 그 기록을 `null`로 지울 수 있고(요청 전 기록 기준이라 같은 요청의 연결이 먼저 지워도 거절하지 않는다), 남은 번역 블록을 다른 원문 블록과 연결하면 그 기록을 함께 지운다 (소유자 승인) |
| 2026-12-25 | 휴지통 항목(`TrashItem`) 확장: `trash.list`·`trash.get` 반환을 `kind`별 판별 유니온으로 확장하고 모든 항목에 `scope`(글은 컬렉션 키, 폴더는 `folders.scope`, 미디어는 `"media"`)를 노출한다. 글의 `name`은 원문 언어 작업본의 대표 최상위 `text` 필드(`title` → `name` → 스키마 첫 최상위 `text` 필드, 빈 문자열 `""`은 비어 있음으로 처리)를 우선 쓰고 없으면 `slug`로 폴백한다. 미디어 항목에는 `mime_type`과 `url`(`ctx.storage?.url(key) ?? null`)을 추가한다 (소유자 승인 2026-12-25) |
| 2026-12-27 | `schema` 쓰기 동시성 보호 및 `locales` 서버 검증 강화: `schema.update` 단일 액션에서 부분 수정(`locales?`, `collections?`, 최소 하나 필수)과 선택적 기준 스키마 `expected`(`locales?`, `collections?`, 최소 하나 필수)를 지원해 잠금 획득 직후 최신 스키마와 비교(`CONFLICT`)·병합한다(`WriteContext.setSchema`는 잠금 뒤 `previous`를 받아 다음 스키마를 계산). `locales`는 빈 배열, 빈 문자열·공백 문자, C0/C1 제어 문자, `/`·`\`, 대소문자 무시 중복을 스키마 로드와 `schema.update` 모두에서 `BAD_REQUEST`로 거절하고 유효한 대소문자 표기는 보존한다 (소유자 승인 2026-12-27) |
| 2026-12-27 | `schema.update` 고아 데이터 정리, `"entry"` 예약어, `expected.collections` 키 순서 충돌 감지 확정: 컬렉션 삭제 시 `templates`·`folders`·템플릿 `media_uses`까지 같은 트랜잭션에서 정리하고, 단일 `media`·조건부 하위 `media`·`body: false`·미디어→비미디어/단건↔다건 변경으로 없어진 자리의 `media_uses`(및 대상 변경된 다건 `_rels`)도 정리한다. `"entry"`를 예약 컬렉션 키에 포함해 `_rels.entry_id` 충돌을 스키마 검증 단계에서 차단한다. `text` 필드의 `max` 미지정 시 기본 글자 수 상한은 두지 않고 현행을 유지한다. `expected.collections` 비교는 컬렉션·필드·조건부 분기·하위 필드 키 순서를 보존해 순서 변경도 `CONFLICT`로 감지하고 정의 객체 속성 순서는 무시한다 (소유자 승인 2026-12-27) |
| 2027-01-02 | 키 서비스를 플러그인이 선언하도록 통일: `KeyServiceDefinition`에 `label?`·`description?`을 더하고, 등록된 서비스를 돌려주는 민감 읽기 `keys.services`를 추가한다(`check`는 내놓지 않는다). 빈 `service`와 중복 `service`는 시작할 때 `BAD_REQUEST`·`CONFLICT`로 거절하고, `keys.create`는 등록되지 않은 서비스를 `BAD_REQUEST`로 거절한다. 플러그인을 뺀 뒤 남은 키는 `keys.list`·`update`·`delete`로 계속 다룬다 |
| 2027-01-02 | 키마다 API 주소를 받는 서비스: `KeyServiceDefinition.baseUrl`과 `api_keys.base_url`(아직 배포 전이라 `0001-initial`에 바로 넣음)을 더하고, `keys.create`·`update`·`check`가 `base_url`을 받아 공개 `https:` 주소만 허용한다. `baseUrl: true`가 아닌 서비스의 `base_url`은 거절한다. `check`와 `monti.withStoredKey`의 `use`는 둘째 인자로 주소를 받는다 |
| 2027-01-02 | 저장된 비밀값을 새 주소로 보낼 수 없게 한다: `keys.check({ id })`는 `base_url`을 받지 않고, `keys.update`에서 저장된 것과 다른 `base_url`을 주려면 `secret`도 새로 받아야 한다(`BAD_REQUEST`) |
| 2027-01-02 | `base_url`의 포트 `0`을 거절하고, 길이 제한(2,048자)을 정리한 주소에도 적용해 저장한 주소를 다시 넣으면 언제나 그대로 받아들인다 |
| 2027-01-02 | `keys.update`가 `service`도 받아 저장된 키의 공급자를 바꾼다(소유자 승인). 다른 서비스로 바꾸려면 `secret`도 새로 받아야 하고, 주소는 바뀐 서비스의 규칙을 따르며 주소를 받지 않는 서비스면 비운다 |

## 11. 정하지 않은 것

- **블록 속성 검사를 동기·JSON 값으로 제한할지**: `blocks.md`를 다룰 때 함께 정한다.
- **배포용 npm 빌드 도구**: `exports`는 현재 `./src/index.ts`를 가리키며 배포 단계에서 정한다.
- **표 블록 칸 단위 번역 상태와 컨테이너 블록 자체 속성의 번역 대상 지정**: 블록 정의(`blocks.md`) 단계에서 정한다.
- **`migrateMonti` 및 `planSchemaDiff`(CLI 마이그레이션) 경로에서의 고아 `templates`·`folders`·`media_uses` 정리**: 현재는 `schema.update` 트랜잭션 안에서만 정리한다. 스키마 파일을 직접 고치고 개발 서버를 재기동하거나 운영 마이그레이션을 실행할 때도 같은 정리를 넣을지는 추후 정한다.
- **개발 서버에서 컬렉션 삭제(`schema.update`)와 `templates.create`·`folders.create` 동시 실행 잠금 보호 여부**: 운영에서는 `schema.update`가 막혀 있어 개발 서버 전용 경합이며, 필요할 때 스키마 잠금 도입을 정한다.
- **조건부 필드의 선택된 분기 제거 시 `<field>` 열에 남는 구 분기 값 정리 여부**: 분기가 삭제된 뒤 기존 글의 `<field>` 열 값을 비울지 유지할지 추후 정한다.
