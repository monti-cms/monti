# `migrate/files.ts` 인수 조건

[`docs/refactor/cli.md`](../../refactor/cli.md) 5.1~5.2절(스냅샷 기반 운영 마이그레이션 파일 생성)의 인수 조건이다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| `generateMigration` | `migrations/_snapshot.json`과 현재 스키마의 차이를 `core`의 `planSchemaDiff`로 계산해 다음 4자리 번호 `.sql` 파일을 만들고 `_snapshot.json`을 원자적으로 갱신한다(같은 변경을 동시에 생성해도 새 SQL 파일 하나만 추가되고 스냅샷은 그 변경에 맞춰 갱신, `--dry-run`이면 디스크에 쓰지 않고 SQL만 반환) | 잘못된 스키마·이전 스냅샷의 허용되지 않은 식별자 시 `BAD_REQUEST`(파일 유지) |
| `listMigrationFiles` | `migrations/*.sql` 파일 목록을 파일명 오름차순으로 돌려준다(폴더가 없으면 빈 배열) | 없음 |

---

## 1. 마이그레이션 파일 생성 (`generateMigration`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-MGF-1</code></strong> 처음 마이그레이션을 만들면 `0001_<이름>.sql` 파일과 `_snapshot.json`을 저장한다</summary>

- **전제**: 빈 임시 디렉터리와 `posts` 컬렉션이 정의된 스키마가 있다
- **행동**: 이름 `"init posts"`로 `generateMigration`을 실행한다
- **결과**:
  - `CLI-MGF-1.1` 반환된 파일 이름이 `"0001_init_posts.sql"`이고 `sql` 문자열이 비어 있지 않다
  - `CLI-MGF-1.2` 디렉터리에 `0001_init_posts.sql` 파일이 생성되고 `posts` 테이블 생성 SQL이 들어 있다
  - `CLI-MGF-1.3` 디렉터리에 `_snapshot.json` 파일이 생성되고 `snapshotOf(schema)`와 같은 JSON이 들어 있다

</details>

<details>
<summary><strong><code>CLI-MGF-2</code></strong> 기존 마이그레이션이 있으면 다음 4자리 번호로 변경분 SQL 파일을 추가하고 `_snapshot.json`을 갱신한다</summary>

- **전제**: `0001_init_posts.sql`과 직전 `_snapshot.json`이 있는 디렉터리에서, `posts` 컬렉션에 새 `text` 필드 `subtitle`을 추가한 스키마가 있다
- **행동**: 이름을 생략해 `generateMigration`을 실행한다
- **결과**:
  - `CLI-MGF-2.1` 반환된 파일 이름이 `"0002_schema_update.sql"`이다
  - `CLI-MGF-2.2` `0002_schema_update.sql`에서 물리 테이블·열 변경 SQL은 `subtitle` 열 추가만 있고 `posts` 테이블 생성 SQL은 다시 들어 있지 않으며, 적용 저장 의미 기록은 갱신된다
  - `CLI-MGF-2.3` `_snapshot.json`이 `subtitle`이 포함된 최신 `snapshotOf(schema)`로 갱신된다

</details>

<details>
<summary><strong><code>CLI-MGF-3</code></strong> 스키마가 직전 `_snapshot.json`과 같으면 새 `.sql` 파일을 만들지 않는다</summary>

- **전제**: `0001_init_posts.sql`과 같은 스키마의 `_snapshot.json`이 이미 저장되어 있다
- **행동**: 같은 스키마로 `generateMigration`을 실행한다
- **결과**:
  - `CLI-MGF-3.1` 반환값이 변경 없음(`null`)이다
  - `CLI-MGF-3.2` 디렉터리에 `0001_init_posts.sql` 외의 새 `.sql` 파일이 생기지 않는다

</details>

<details>
<summary><strong><code>CLI-MGF-4</code></strong> `--dry-run`으로 마이그레이션을 만들면 파일을 쓰지 않고 생성될 SQL만 돌려준다</summary>

- **전제**: 빈 임시 디렉터리와 `posts` 컬렉션이 정의된 스키마가 있다
- **행동**: `dryRun: true` 옵션으로 `generateMigration`을 실행한다
- **결과**:
  - `CLI-MGF-4.1` 반환값에 생성될 `sql` 문자열이 들어 있다
  - `CLI-MGF-4.2` 디렉터리에 `.sql` 파일과 `_snapshot.json`이 모두 생성되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-MGF-5</code></strong> 번호가 없는 `.sql` 파일이 섞여 있어도 숫자 접두사 파일만 기준으로 다음 번호를 매기고 기존 파일을 덮어쓰지 않는다</summary>

- **전제**: `manual.sql`, `0001_init.sql`과 직전 `_snapshot.json`이 있는 디렉터리에서, `posts`에 새 필드 `subtitle`을 추가한 스키마가 있다
- **행동**: 이름 `"add subtitle"`로 `generateMigration`을 실행한다
- **결과**:
  - `CLI-MGF-5.1` 반환된 파일 이름이 `"0002_add_subtitle.sql"`이다
  - `CLI-MGF-5.2` 기존 `manual.sql`과 `0001_init.sql` 내용이 그대로 유지된다

</details>

<details>
<summary><strong><code>CLI-MGF-6</code></strong> 허용되지 않은 식별자나 고정 열이 섞인 `_snapshot.json`으로는 마이그레이션 파일을 만들 수 없다</summary>

- **전제**: 컬렉션 키에 `"`가 있는 경우와, 컬렉션의 사용자 열 목록에 해당 테이블의 고정 열 이름(`_data`의 `created_at`·`translation_seen`·내부 버전 열, `_rels`의 `path`·`position` 등)이 들어 있는 경우의 `_snapshot.json`이 각각 디렉터리에 저장되어 있다. 서로 다른 현재 선언 컬렉션의 고정 열 오류, 현재 스키마에 없는 임의 컬렉션 키와 제어 문자가 섞인 식별자, 유효하지만 기록에 안전하지 않은 컬렉션 키도 준비한다.
- **행동**: 정상 스키마로 각 `generateMigration`과 `dryRun: true`를 실행한다
- **결과**:
  - `CLI-MGF-6.1` `BAD_REQUEST` 오류를 던진다
  - `CLI-MGF-6.2` 디렉터리에 새 `.sql` 파일이 생기지 않는다
  - `CLI-MGF-6.3` 기존 `_snapshot.json` 내용이 원래 그대로이다
  - `CLI-MGF-6.4` 오류는 `_snapshot.json` 확인을 안내한다. 고정 열 오류라면 해당 테이블 종류(`_data` 또는 `_rels`)와 코어가 정의한 고정·예약 열 이름을 표시하고, 컬렉션 키는 현재 검증된 스키마에 선언되어 있고 표시하기 안전한 식별자일 때만 함께 표시한다. 그 밖의 임의 스냅샷 키·식별자·파일 내용·경로는 표시하지 않는다.

</details>

<details>
<summary><strong><code>CLI-MGF-7</code></strong> 같은 변경을 동시에 생성해도 새 SQL 파일 하나가 추가되고 스냅샷은 그 변경에 맞춰 갱신된다</summary>

- **전제**: 기존 `0001_init.sql`과 `_snapshot.json`이 있고, 새 `.sql`이 생기도록 스키마가 바뀌어 있다
- **행동**: 같은 디렉터리와 그 스키마로 `generateMigration` 두 건을 동시에 실행한다
- **결과**:
  - `CLI-MGF-7.2` 디렉터리에 새 `0002_*.sql` 파일이 정확히 하나 있고 그 내용이 그 변경의 SQL과 같다
  - `CLI-MGF-7.3` `_snapshot.json`이 새 스키마의 스냅샷과 같고 임시(`.tmp`) 파일이 남아 있지 않다

</details>

<details>
<summary><strong><code>CLI-MGF-8</code></strong> 물리 열이 같아도 저장 의미가 바뀌면 마이그레이션을 만들고 표시 정보만 바뀌면 만들지 않는다</summary>

- **전제**: 물리 및 저장 의미가 기록된 `_snapshot.json`과 이전에 생성한 SQL 파일이 있다.
- **행동**: 동일한 물리 열을 쓰는 `text`→`select` 또는 동일한 대상 열을 공유하는 다건 관계 경로 변경, 호환 가능한 필드 추가 및 required/max 검증 규칙 변경을 각각 생성한다. 새 스냅샷과 의미가 같은 스키마 및 표시 순서·설명만 바꾼 스키마로 다시 생성한다.
- **결과**:
  - `CLI-MGF-8.1` 각 저장 의미 변경 시 새 SQL 파일 하나가 생성되고 파괴적 저장 의미 변경이면 컬렉션 세대, 모든 저장 의미 변경이면 새 정의 기록 내용이 SQL 파일에 담긴다.
  - `CLI-MGF-8.2` 새 SQL 파일에는 바뀌지 않은 테이블·열의 생성/변경 SQL이 없다.
  - `CLI-MGF-8.3` `_snapshot.json`이 그 단계의 물리 및 저장 의미를 나타내는 `snapshotOf(schema)`와 같다.
  - `CLI-MGF-8.4` 동일 의미 또는 표시 정보만 변경한 뒤 생성은 `null`이고 새 SQL 파일이 없다.
  - `CLI-MGF-8.5` 호환 추가·검증 규칙 변경 SQL은 기존 컬렉션 세대·사본 버전·날짜를 갱신하지 않는다.

</details>

<details>
<summary><strong><code>CLI-MGF-9</code></strong> 이전 물리 스냅샷에 저장 의미가 없으면 최초 기준을 기록할 SQL을 한 번 생성한다</summary>

- **전제**: 구버전의 물리 정보만 든 `_snapshot.json`과 기존 SQL 파일들이 있고, 새 스키마의 물리 구조는 스냅샷과 같다.
- **행동**: 같은 스키마로 생성 드라이런·실제 생성·실제 재생성을 차례로 실행한다.
- **결과**:
  - `CLI-MGF-9.1` 드라이런은 최초 저장 의미·세대 기록 및 기존 사본의 내부 버전 백필(기존 날짜·발행 상태 보존)을 적용할 SQL을 반환한다.
  - `CLI-MGF-9.2` 드라이런 뒤 기존 SQL 파일들과 `_snapshot.json`이 그대로이다.
  - `CLI-MGF-9.3` 첫 실제 생성은 다음 번호 SQL 파일 하나를 추가하고 물리 및 저장 의미를 포함한 스냅샷으로 바꾼다.
  - `CLI-MGF-9.4` 두 번째 실제 생성은 `null`이고 추가 SQL 파일이 없다.

</details>
