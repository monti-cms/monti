# `index.ts` 시작·마이그레이션 함수 인수 조건

[`docs/refactor/core.md`](../../refactor/core.md) 2절(core가 하는 일), 5절(플러그인과 마이그레이션), 6.2절(스키마 변경과 마이그레이션), 8절(`index.ts`)의 인수 조건이다.

| 함수 / 객체 | 하는 일 | 주요 거절 |
|---|---|---|
| `startMonti` | DB를 변경하지 않고 스키마 검사·코어/플러그인 리소스 조립만 수행해 `monti`를 반환한다(`secret`은 `keys` 내부 격리, `sensitive: true` 코어 작업은 `onEvent` 미통지, 서버 전용 `monti.withStoredKey`는 명세와 플러그인 `onEvent`가 받는 `monti`에 없음) | 잘못된 스키마·예약 출처 플러그인 이름·빈 키 서비스 식별자 `BAD_REQUEST`, 플러그인 이름·작업 경로·엔진 메서드 이름·키 서비스 중복 `CONFLICT`, 중복 마이그레이션 단계 이름 오류 |
| `migrateMonti` | 스키마 검사 → 코어(`"@monti-cms/core"`)·플러그인 내장 마이그레이션 순차 실행 → 개발 서버(`dev: true`)만 현재 DB 스키마의 컬렉션 테이블 동기화(동시 실행 안전) | 잘못된 스키마·예약 출처 플러그인 이름·빈 키 서비스 식별자 `BAD_REQUEST`, 플러그인 이름·작업 경로·엔진 메서드 이름·키 서비스 중복 `CONFLICT`, 중복 마이그레이션 단계 이름 오류 |
| `monti.spec()` · `specOf` | DB 연결 유무와 무관하게 코어 전체 및 플러그인 Operation의 이름·종류·민감 여부·입력 JSON Schema 명세를 돌려준다 | 동일한 플러그인 구조 검사 오류 및 입력 JSON Schema 생성 오류(명세 호출에만 해당) |
| `migrate` · `coreMigrations` | 지정한 출처(`source`)의 마이그레이션 단계를 순서대로 실행해 `migrations` 테이블에 기록하고, 코어 내장 마이그레이션 목록(`coreMigrations`)을 공개한다 | 실패한 단계 롤백, 배열 내 중복 단계 이름 거절 |
| `snapshotOf` · `planSchemaDiff` | 스키마의 DB 테이블·열 스냅샷을 만들고, 이전 스냅샷과 새 스키마의 차이를 개발 서버 동기화와 동일한 PostgreSQL DDL 문장 목록으로 생성한다 | 잘못된 스키마, 쓸 수 없는 SQL 식별자나 예약된 컬렉션 키가 든 이전 스냅샷 `BAD_REQUEST` |

---

## 1. DB 준비 (`migrateMonti`)와 엔진 조립 (`startMonti`)

### 핵심 요구사항

<details>
<summary><strong><code>START-1</code></strong> 코어와 플러그인의 내장 마이그레이션을 코어 먼저 실행한다</summary>

- **전제**: 비어 있는 DB와, 코어 테이블을 참조하는 테이블을 만드는 마이그레이션 단계를 가진 플러그인이 있다
- **행동**: 그 플러그인을 `config.plugins`에 넣고 `migrateMonti({ db, schema, config })`를 실행한다
- **결과**:
  - `START-1.1` `migrations`에 `"@monti-cms/core"` 출처의 단계와 플러그인 이름 출처의 단계가 기록된다
  - `START-1.2` 플러그인 테이블이 만들어져 있다

</details>

<details>
<summary><strong><code>START-2</code></strong> `monti` 객체로 코어 리소스와 플러그인 Operation을 모두 실행할 수 있다</summary>

- **전제**: 마이그레이션이 적용된 DB와 쓰기 Operation 하나를 가진 플러그인이 `config.plugins`에 있다
- **행동**: `startMonti`로 만든 `monti` 객체로 `folders.create`와 플러그인의 쓰기 Operation을 실행한다
- **결과**:
  - `START-2.1` `folders.create`가 폴더를 만든다
  - `START-2.2` 플러그인의 쓰기 Operation이 실행되어 결과가 반환된다

</details>

<details>
<summary><strong><code>START-4</code></strong> 플러그인의 키 서비스가 `keys.check`에 연결된다</summary>

- **전제**: 확인 함수를 가진 키 서비스를 등록한 플러그인이 `config.plugins`에 있다
- **행동**: `startMonti`로 만든 엔진으로 그 서비스 이름과 비밀값으로 `keys.check`를 실행한다
- **결과**:
  - `START-4.1` 플러그인의 확인 함수가 그 비밀값으로 호출된다

</details>

<details>
<summary><strong><code>START-5</code></strong> `monti` 객체의 명세에 코어의 모든 Operation이 들어 있다</summary>

- **전제**: 플러그인 없이 `startMonti`로 만든 `monti` 객체가 있다
- **행동**: 그 `monti` 객체로 `monti.spec()`을 실행한다
- **결과**:
  - `START-5.1` 명세의 이름 목록이 `core.md` 7절 표의 코어 Operation(`리소스.동작`) 전체와 정확히 같고 `withStoredKey`는 들어 있지 않다

</details>

<details>
<summary><strong><code>START-6</code></strong> 개발 서버에서 DB를 준비하면 스키마에 정의된 컬렉션 테이블도 함께 만든다</summary>

- **전제**: 비어 있는 DB와 `posts` 컬렉션이 정의된 스키마, `config.dev: true` 설정이 있다
- **행동**: `migrateMonti({ db, schema, config })`를 실행한다
- **결과**:
  - `START-6.1` DB에 `posts`와 `posts_data` 테이블이 만들어져 있다

</details>

<details>
<summary><strong><code>START-7</code></strong> 운영 서버에서 DB를 준비하면 등록된 마이그레이션만 실행하고 컬렉션 테이블은 자동으로 만들지 않는다</summary>

- **전제**: 비어 있는 DB와 `posts` 컬렉션이 정의된 스키마, `config.dev: false` 설정이 있다
- **행동**: `migrateMonti({ db, schema, config })`를 실행한다
- **결과**:
  - `START-7.1` DB에 `migrations` 테이블은 있고 `posts`와 `posts_data` 테이블은 없다

</details>

<details>
<summary><strong><code>START-14</code></strong> 엔진 조립만 호출하면 개발 설정이어도 DB 테이블을 만들거나 바꾸지 않는다</summary>

- **전제**: 비어 있는 DB와 `posts` 컬렉션이 정의된 스키마, `config.dev: true` 설정이 있다
- **행동**: `startMonti({ db, schema, config, schemaFile, configFile })`를 실행한다
- **결과**:
  - `START-14.1` DB에 `migrations` 테이블이 없다
  - `START-14.2` DB에 `posts` 테이블이 없다

</details>

<details>
<summary><strong><code>START-8</code></strong> 비밀값이 오가는 코어 작업은 이벤트 구독자에게 통지하지 않고 명세에 민감으로 표시된다</summary>

- **전제**: 마이그레이션이 적용된 DB에서 `storage`와 암호화 비밀값(`secret`)을 설정해 `startMonti`로 시작했고 `onEvent` 구독자가 등록되어 있다
- **행동**: `admin.create`, `session.create`, `keys.services`, `keys.create`, `media.startUpload`를 실행하고 `monti.spec()`을 조회한다
- **결과**:
  - `START-8.1` `onEvent` 구독자가 한 번도 호출되지 않는다
  - `START-8.2` `monti.spec()`에서 `admin.create`·`admin.update`·`session.get`·`session.create`·`session.delete`·`keys.services`·`keys.create`·`keys.update`·`keys.check`·`media.startUpload`만 `sensitive: true`이고, `media.startUpload`의 `kind`는 `"effect"`이다

</details>

<details>
<summary><strong><code>START-9</code></strong> DB 연결 없이도 코어와 플러그인의 Operation 명세를 얻을 수 있다</summary>

- **전제**: 쓰기 Operation 하나를 가진 플러그인이 있다
- **행동**: `specOf([plugin])`을 호출한다
- **결과**:
  - `START-9.1` 반환값에 `core.md` 7절의 코어 Operation 전체와 플러그인 Operation이 모두 포함된다
  - `START-9.2` 같은 플러그인으로 `startMonti`해 호출한 `monti.spec()`과 반환값이 같다

</details>

<details>
<summary><strong><code>START-10</code></strong> 공개 마이그레이션 실행기로 프로젝트 출처의 마이그레이션 단계를 실행할 수 있다</summary>

- **전제**: 코어 마이그레이션이 적용된 DB와, 테이블을 만드는 마이그레이션 단계 하나가 있다
- **행동**: 공개 출구에서 불러온 `migrate(db, "project", [step])`을 실행한다
- **결과**:
  - `START-10.1` 단계가 만든 테이블이 DB에 존재한다
  - `START-10.2` `migrations` 테이블에 `("project", step.name)`이 기록된다

</details>

<details>
<summary><strong><code>START-13</code></strong> 공개된 코어 내장 마이그레이션 목록을 단일 롤백 트랜잭션으로 시험 실행하면 DB에 변경을 남기지 않는다</summary>

- **전제**: 비어 있는 DB가 있다
- **행동**: 단일 트랜잭션을 열어 `coreMigrations`의 각 `up(tx)`을 순서대로 실행하고 롤백한다
- **결과**:
  - `START-13.1` 트랜잭션 안에서 코어 고정 테이블(`folders`)이 생성되어 조회할 수 있다
  - `START-13.2` 롤백 후 DB에 `folders`와 `migrations` 테이블이 모두 없다

</details>

<details>
<summary><strong><code>START-11</code></strong> 빈 스냅샷과 새 스키마의 차이를 SQL로 생성해 적용하면 개발 서버 동기화와 같은 테이블과 열이 만들어진다</summary>

- **전제**: 코어 마이그레이션만 적용된 DB와 여러 종류의 필드를 가진 컬렉션 스키마가 있다
- **행동**: 빈 스냅샷과 해당 스키마로 `planSchemaDiff`를 호출해 얻은 SQL을 DB에 실행한다
- **결과**:
  - `START-11.1` `<collection>`, `<collection>_data`, `<collection>_rels` 테이블과 모든 필드 열·외래 키가 생성된다
  - `START-11.2` 조건부 열(`<field>__<option>__<subfield>`)이 들어 있는 `snapshotOf(schema)`와 같은 스키마로 다시 `planSchemaDiff`를 호출하면 오류 없이 빈 배열 `[]`을 돌려준다

</details>

<details>
<summary><strong><code>START-12</code></strong> 스키마 변경 SQL은 열 추가·타입 변환·외래 키 대상 교체·열 삭제·컬렉션 삭제를 실제 DB에서 정상 실행한다</summary>

- **전제**: 여러 종류의 필드와 관계 필드에 데이터가 저장된 컬렉션들이 있는 DB와 그 직전 스냅샷이 있다
- **행동**: 컬렉션 하나를 지우고, 남은 컬렉션의 필드를 추가·삭제하고 필드 종류와 관계 대상을 바꾼 스키마로 `planSchemaDiff` SQL을 생성해 DB에 실행한다
- **결과**:
  - `START-12.1` 지운 컬렉션의 테이블들이 삭제되고 추가한 필드의 열은 생기며 뺀 필드의 열은 삭제된다
  - `START-12.2` 숫자를 글자로 바꾼 필드는 문자열로, 단건 `select`를 다건으로 바꾼 필드는 1개짜리 배열(`text[]`)로 기존 값이 유지된다
  - `START-12.3` 관계 필드를 글자로 바꾸면 외래 키 없는 `text` 열로, 관계 대상을 바꾸면 새 대상의 외래 키 열로 바뀌며 두 경우 모두 기존 값은 `null`로 비워진다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>START-3</code></strong> 스키마에 지원하지 않는 필드 종류가 들어 있으면 마이그레이션 전에 거절한다</summary>

- **전제**: 비어 있는 DB와, 정의된 8종 밖의 `type`을 가진 필드가 있는 스키마가 있다
- **행동**: `migrateMonti({ db, schema, config })`를 실행한다
- **결과**:
  - `START-3.1` `BAD_REQUEST` 오류를 던진다
  - `START-3.2` `migrations` 테이블이 없다

</details>

<details>
<summary><strong><code>START-15</code></strong> 개발 서버를 동시에 두 번 띄워도 컬렉션 테이블 준비가 둘 다 성공한다</summary>

- **전제**: 비어 있는 DB, `posts` 컬렉션이 정의된 스키마, `config.dev: true` 설정이 있다
- **행동**: 같은 DB로 `migrateMonti({ db, schema, config })`를 동시에 두 번 실행한다
- **결과**:
  - `START-15.1` 두 호출 모두 오류 없이 끝난다
  - `START-15.2` DB에 `posts`와 `posts_data` 테이블이 만들어져 있다

</details>

<details>
<summary><strong><code>START-16</code></strong> 이름이 같은 플러그인이 둘 이상 있으면 조립하거나 마이그레이션할 수 없다</summary>

- **전제**: 비어 있는 DB와, 같은 `name`을 가진 플러그인 둘이 들어 있는 설정이 있다
- **행동**: 해당 설정의 플러그인으로 `createMonti`, `startMonti`, `specOf`, `migrateMonti`를 각각 실행한다
- **결과**:
  - `START-16.1` 네 호출 모두 `CONFLICT` 오류를 던진다
  - `START-16.2` DB에 `migrations` 테이블이 만들어지지 않는다

</details>

<details>
<summary><strong><code>START-17</code></strong> 예약된 출처 이름의 플러그인으로는 조립하거나 마이그레이션할 수 없다</summary>

- **전제**: 비어 있는 DB와, 이름이 `"@monti-cms/core"`인 플러그인이 들어 있는 설정, 이름이 `"project"`인 플러그인이 들어 있는 설정이 각각 있다
- **행동**: 각 예약 이름 설정의 플러그인으로 `createMonti`, `startMonti`, `specOf`, `migrateMonti`를 각각 실행한다
- **결과**:
  - `START-17.1` 각 설정의 네 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `START-17.2` DB에 `migrations` 테이블이 만들어지지 않는다

</details>

<details>
<summary><strong><code>START-18</code></strong> 허용되지 않은 식별자가 들어 있는 이전 스냅샷으로는 스키마 변경 SQL을 만들 수 없다</summary>

- **전제**: SQL 식별자로 쓸 수 없는 이름이나 예약된 컬렉션 키(`admin` 같은 고정 테이블 이름, `_data`·`_rels`로 끝나는 키)가 들어 있는 이전 스냅샷이 있다
- **행동**: 그 이전 스냅샷과 정상 새 스키마로 `planSchemaDiff`를 호출한다
- **결과**:
  - `START-18.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>START-19</code></strong> 기본 DB 스키마가 `public`이 아니면 개발 서버 동기화는 그 스키마의 테이블만 바꾼다</summary>

- **전제**: `app` 스키마가 있고 연결의 `search_path`가 `app`이다. `posts` 컬렉션 테이블이 `app`과 `public` 양쪽에 서로 다른 필드로 만들어져 있고, `posts`에 새 필드를 추가한 스키마와 `config.dev: true` 설정이 있다
- **행동**: `migrateMonti({ db, schema, config })`를 실행한다
- **결과**:
  - `START-19.1` `app.posts_data` 테이블에 새 필드 열이 추가된다
  - `START-19.2` `public.posts_data` 테이블의 열은 원래 그대로이다

</details>

<details>
<summary><strong><code>START-23</code></strong> 플러그인의 이벤트 구독에는 저장된 키의 원문을 읽는 기능이 제공되지 않는다</summary>

- **전제**: `secret`과 컬렉션이 하나 있는 스키마로 `startMonti`가 만든 `monti`가 있고, `onEvent`를 가진 플러그인이 `config.plugins`에 있다
- **행동**: 그 컬렉션을 `scope`로 `folders.create`를 실행한다
- **결과**:
  - `START-23.1` 호출이 성공하고 플러그인의 `onEvent`가 호출된다
  - `START-23.2` 플러그인의 `onEvent`가 받은 `monti`에 `withStoredKey`가 없다

</details>

<details>
<summary><strong><code>START-24</code></strong> 언어 목록이 비어 있거나 잘못된 언어 코드가 들어 있는 스키마로는 시작하거나 마이그레이션할 수 없다</summary>

- **전제**: 비어 있는 DB와, `locales`가 비어 있거나 공백·제어 문자·`/`·`\`·대소문자 무시 중복이 들어 있는 스키마가 있다
- **행동**: 각 스키마로 `startMonti`와 `migrateMonti`를 실행한다
- **결과**:
  - `START-24.1` `startMonti`와 `migrateMonti` 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `START-24.2` DB에 `migrations` 테이블이 만들어지지 않는다

</details>

<details>
<summary><strong><code>START-25</code></strong> 서비스 식별자가 빈 키 서비스를 등록한 플러그인으로는 시작하거나 마이그레이션할 수 없다</summary>

- **전제**: 비어 있는 DB와, `service`가 빈 문자열이거나 공백뿐인 `keyServices`를 가진 플러그인이 있다
- **행동**: 그 플러그인으로 `createMonti`, `startMonti`, `specOf`, `migrateMonti`를 각각 실행한다
- **결과**:
  - `START-25.1` 네 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `START-25.2` DB에 `migrations` 테이블이 만들어지지 않는다

</details>

<details>
<summary><strong><code>START-26</code></strong> 같은 키 서비스를 둘 이상 등록한 플러그인으로는 시작하거나 마이그레이션할 수 없다</summary>

- **전제**: 비어 있는 DB와, `service`가 같은 `keyServices` 둘이 한 플러그인 안에, 또는 서로 다른 두 플러그인에 있다
- **행동**: 그 플러그인들로 `createMonti`, `startMonti`, `specOf`, `migrateMonti`를 각각 실행한다
- **결과**:
  - `START-26.1` 한 플러그인 안에서 겹치면 네 호출 모두 `CONFLICT` 오류를 던진다
  - `START-26.2` 서로 다른 플러그인 사이에서 겹쳐도 네 호출 모두 `CONFLICT` 오류를 던진다
  - `START-26.3` DB에 `migrations` 테이블이 만들어지지 않는다

</details>

<details>
<summary><strong><code>START-27</code></strong> 개발 서버 시작 동기화도 마지막으로 적용한 저장 의미를 기준으로 사본 버전을 갱신한다</summary>

- **전제**: 이미 저장 의미를 기록한 DB의 `posts`와 `notes` 컬렉션에 여러 언어의 미발행·발행됨·바뀜 글이 있고 이전 버전을 읽어 두었다.
- **행동**: 독립 실행에서 `posts`의 필드 삭제/재추가, 같은 열인 `text`→`select` 변경, 다건 관계 경로 변경을 스키마 파일에 반영한 뒤 매번 `migrateMonti`(`dev: true`)로 동기화한다. 이후 파괴적 변경 전의 버전으로 저장·발행·취소를 각각 요청한다. 호환 추가·validation-only 변경(`SCH-UPD-45`), 표시 변경·같은 스키마 재동기화도 독립 사례로 실행한다.
- **결과**:
  - `START-27.1` 파괴적 저장 의미 변경 동기화 직후 `posts`의 모든 남은 사본 버전과 날짜는 `SCH-UPD-39`의 세대 변경·날짜 및 발행 상태 보존 계약을 만족한다.
  - `START-27.2` 최신 스키마를 사용하는 클라이언트에서 변경 전 버전을 보내는 유효한 저장·발행·취소 요청이 각각 `CONFLICT`로 거절된다.
  - `START-27.3` 거절 이전의 작업본·발행본·연결 행과 미디어 사용처가 그대로이다.
  - `START-27.4` 다른 컬렉션의 사본 및 표시 변경/동일 의미 동기화 전후의 모든 사본 행은 그대로이다.
  - `START-27.5` DB에 실제 적용된 저장 의미 기록이 현재 동기화한 정의와 일치한다.
  - `START-27.6` 호환 추가·검증 규칙만 바꾼 동기화는 기존 버전·세대·날짜를 유지하고 새 저장 의미 기록을 반영한다.

</details>

<details>
<summary><strong><code>START-28</code></strong> 저장 의미를 알 수 없는 기존 DB에 처음 기준을 기록할 때만 기존 사본 버전을 갱신한다</summary>

- **전제**: 구버전으로 만들어져 컬렉션 테이블과 발행·미발행·바뀜 글 사본이 이미 있으나, 적용된 저장 의미 기록은 없다. 스키마의 물리 구조는 이미 목표와 같다.
- **행동**: 각각 독립적인 DB에서 동일 스키마로 `migrateMonti`(`dev: true`) 또는 개발 엔진의 `schema.update`를 실행해 처음 기준을 기록한다. 그 뒤 새 연결에서도 같은 스키마로 다시 실행한다.
- **결과**:
  - `START-28.1` 최초 실행에서 기존 모든 컬렉션의 저장 세대와 사본별 유효한 버전이 생성된다.
  - `START-28.2` 사본의 필드·본문·연결·작성 시각·수정 시각·발행 시각·발행 상태가 모두 유지된다.
  - `START-28.3` DB에 적용된 저장 의미 기록이 생성된다.
  - `START-28.4` 두 번째 실행 뒤 사본 행과 저장 의미 기록이 최초 성공 직후와 같다.

</details>

<details>
<summary><strong><code>START-29</code></strong> 시작 동기화가 실패하면 그 동기화의 사본·저장 의미 기록이 함께 원복된다</summary>

- **전제**: 내장 마이그레이션이 이미 적용되었고, 저장 의미가 기록된 DB의 기존 글과 그 사본 버전이 있다.
- **행동**: 저장 의미가 바뀐 스키마로 개발 시작 동기화를 실행하면서 해당 동기화 트랜잭션이 DDL/버전 변경 뒤 커밋 전에 실패하게 한다.
- **결과**:
  - `START-29.1` 호출은 오류를 던진다.
  - `START-29.2` 기존 컬렉션 테이블 구조와 사본 행(시각 포함)이 호출 전과 같다.
  - `START-29.3` DB의 적용된 저장 의미 기록과 컬렉션 세대가 호출 전과 같다.

</details>

<details>
<summary><strong><code>START-30</code></strong> 개발 시작 동기화에서 저장 의미가 먼저 바뀌면 잠금을 기다린 이전 요청은 거절된다</summary>

- **전제**: 저장 의미가 기록된 DB의 글과 검토 버전, 실제 값의 저장 의미를 재해석하지만 열 구조를 바꾸지 않는 새 정의(예: text→select), 같은 DB의 독립 연결 두 개가 있다.
- **행동**: 첫 연결의 실제 개발 시작 동기화 트랜잭션이 변경을 한 뒤 커밋 전인 동안 두 번째 연결에서 이전 검토 버전의 저장·발행·취소를 독립적으로 실행해 PostgreSQL의 실제 lock wait를 관측하고 첫 연결을 커밋한다.
- **결과**:
  - `START-30.1` 동기화는 정상 커밋된다.
  - `START-30.2` 대기하던 이전 검토 버전의 요청은 각각 `CONFLICT` 오류를 던진다.
  - `START-30.3` 동기화 직후의 작업본·발행본·연결 행은 거절된 요청으로 바뀌지 않는다.

</details>

<details>
<summary><strong><code>START-31</code></strong> 구버전 DB의 사본과 사용자 필드를 손상하지 않고 버전 저장을 도입한다</summary>

- **전제**: 기존 0001 코어 이력이 적용된 버전 저장 없는 컬렉션에 실제 사용자 필드 `version`, `revision`, `schema_epoch` 및 조건부 분기 하위에 같은 합법 키가 있고, 미발행·발행됨·바뀜·번역·휴지통 글이 저장되어 있다. 별도의 이름 충돌 DB도 준비한다.
- **행동**: 새 버전의 개발 동기화를 두 번 적용하고, 새 DB 초기 설치 및 예약 내부 이름에 잘못된 사용자 DB relation 또는 sequence가 이미 존재하는 경우도 독립 실행한다.
- **결과**:
  - `START-31.1` 기존 사본의 실제 사용자 필드 및 본문·연결이 그대로이다.
  - `START-31.2` 기존 사본의 생성·수정·발행 시각 및 발행 상태는 그대로이다.
  - `START-31.3` 각 사본의 새 유효한 버전이 독립적으로 발급된다.
  - `START-31.4` 기존 0001 마이그레이션 적용 이력은 변하지 않는다.
  - `START-31.5` 두 번째 동기화는 사본 버전과 저장 의미·세대를 변경하지 않는다.
  - `START-31.6` 새 DB에서 정상 사본 조회·쓰기가 성공한다.
  - `START-31.7` 예약 이름 충돌 DB는 기존 객체·사용자 데이터를 변경하지 않고 오류를 던진다.

</details>

<details>
<summary><strong><code>START-32</code></strong> 기존 적용 DB의 글 미디어 사용처를 모든 저장 사본의 참조로 교정한다</summary>

- **전제**: 내장 0002까지 적용되어 컬렉션 저장 의미가 등록된 DB에 작업본과 발행본, 휴지통 글이 있다. 기존 사용처 색인은 발행본에만 존재하는 단건·다건·조건부 미디어 필드 및 중첩 본문 참조를 누락하고 있으며 템플릿과 플러그인 사용처도 있다
- **행동**: 새 내장 마이그레이션을 적용하고 같은 단계를 다시 실행한다
- **결과**:
  - `START-32.1` 글 사용처가 등록된 저장 의미와 실제 사본의 참조 합집합에 맞게 교정되고 동일 글·미디어·경로는 한 번만 기록된다
  - `START-32.2` 템플릿과 플러그인 사용처, 글·미디어·사본·연결의 실제 값 및 날짜·버전·발행 상태·휴지통 상태는 그대로이다
  - `START-32.3` 재실행 뒤 교정된 사용처와 마이그레이션 이력, 사본은 원래대로이다

</details>

<details>
<summary><strong><code>START-33</code></strong> 미디어 사용처 교정은 동시 쓰기와 충돌해도 오래된 사용처나 고아 행을 남기지 않는다</summary>

- **전제**: 이미 등록된 컬렉션의 글과 미디어가 있고, 사용처 교정에 쓰는 저장 절차가 설치되었으며 교정할 사용처 색인이 있다
- **행동**: 먼저 글 발행, 별도로 미디어 영구 삭제가 진행 중인 동안 사용처 교정을 실행한다. 또 별도 트랜잭션이 스키마 변경 잠금을 가진 상태에서 교정을 시도하고 그 잠금이 풀린 뒤 재시도한다
- **결과**:
  - `START-33.1` 먼저 시작한 발행 및 미디어 삭제가 커밋된 뒤 교정도 성공하고 현재 사본의 실제 사용처만 남으며 없는 미디어를 가리키는 행이 없다
  - `START-33.2` 스키마 변경 잠금 경합은 재시도가 필요하다고 알리는 오류로 끝나고 그 교정 단계의 사용처·적용 이력·내용·날짜·버전 변경이 없다
  - `START-33.3` 잠금 해제 후 재시도하면 현재 사본의 사용처가 정확히 교정된다

</details>

<details>
<summary><strong><code>START-34</code></strong> 시작할 수 없는 작업 경로의 충돌은 DB 준비 전에 거절한다</summary>

- **전제**: 비어 있는 DB, 코어 작업과 같은 경로, 서로 다른 플러그인의 같은 작업 경로, 엔진 메서드와 같은 리소스 이름을 가진 플러그인 설정이 각각 있다
- **행동**: 각 설정으로 `startMonti`, `specOf`, `migrateMonti`를 실행한다
- **결과**:
  - `START-34.1` 세 종류의 충돌에 대해 세 호출 모두 `CONFLICT` 오류를 던진다
  - `START-34.2` DB에 `migrations` 테이블이 만들어지지 않는다

</details>

<details>
<summary><strong><code>START-35</code></strong> 중복 마이그레이션 단계 이름을 가진 설정은 단계 실행 전에 거절한다</summary>

- **전제**: 한 플러그인 안에 같은 이름의 마이그레이션 단계 둘이 있다. 비어 있는 DB와 이미 그 이름의 단계가 적용된 DB가 각각 있다
- **행동**: 이 설정으로 `createMonti`, `startMonti`, `specOf`, `migrateMonti`를 호출하고 같은 단계 목록으로 공개 `migrate`도 호출한다
- **결과**:
  - `START-35.1` 모든 호출은 적용 이력 유무와 관계없이 중복 단계 이름을 알리는 같은 오류로 거절된다
  - `START-35.2` 단계가 하나도 실행되지 않고 빈 DB에 `migrations` 테이블이 없으며 기존 DB의 적용 이력과 테이블은 그대로이다

</details>

<details>
<summary><strong><code>START-36</code></strong> 새 컬렉션의 등록과 기존 컬렉션의 늦은 등록에서 사용처 준비 상태를 구분한다</summary>

- **전제**: 내장 0003까지 적용된 DB가 있고, 새 컬렉션을 등록하는 SQL과 기존 글·누락된 발행본 사용처가 있는 컬렉션의 저장 의미를 등록하는 이전 SQL이 있다
- **행동**: 새 빈 컬렉션을 등록하고 일반 글 쓰기와 미디어 사용처 조회를 수행한다. 별도 DB에서 기존 컬렉션의 등록 SQL을 직접 적용한 후 미디어 사용처를 조회하고 추가 적용 단계가 없는 마이그레이션으로 교정한다. 개발 서버 동기화로 기존 컬렉션을 처음 등록하는 과정도 실행한다
- **결과**:
  - `START-36.1` 새 빈 컬렉션을 등록하거나 그 안에 글을 새로 쓰는 것은 사용처 조회를 불필요하게 막지 않는다
  - `START-36.2` 직접 SQL로 기존 컬렉션을 등록한 뒤 아직 교정되지 않았으면 사용처 조회가 명확한 `CONFLICT`로 거절되고, 추가 단계가 없어도 마이그레이션을 다시 실행하면 정확한 사용처가 준비된다
  - `START-36.3` 개발 서버 동기화에서 등록한 기존 컬렉션도 동기화 성공 시 사용처가 이미 교정되어 있으며 실제 내용·날짜·발행 상태와 기존 버전 도입 계약은 그대로이다

</details>
