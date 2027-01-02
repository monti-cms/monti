# `migrate/runner.ts` 인수 조건

[`docs/refactor/cli.md`](../../refactor/cli.md) 5.3절(운영 마이그레이션 적용과 상태 조회)의 인수 조건이다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| `runMigrations` | 운영 설정(`config.dev !== true`)에서 같은 프로젝트 사전 검사와 코어 공용 실행기로 내장 마이그레이션과 미적용 프로젝트 `.sql` 파일(`source = "project"`)을 이름순으로 실행하고(동시 실행 시 각 호출은 자신이 실제 적용한 파일만 반환), `dryRun: true`이면 미적용 내장·프로젝트 단계 전체를 한 트랜잭션으로 시험 실행 후 롤백한다 | `config.dev === true` 또는 버전 도입 전 구형 생성 스냅샷 적용 시 실행 오류(`exitCode: 1`), 실패한 SQL 파일 롤백·중단 |
| `getMigrationStatus` | DB를 변경하지 않고 `migrations` 테이블의 `source = "project"` 이력과 디렉터리의 `.sql` 파일을 대조해 적용 여부를 돌려준다 | 없음 |

---

## 1. 운영 마이그레이션 적용 (`runMigrations`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-MGR-1</code></strong> 내장 마이그레이션 뒤에 아직 적용하지 않은 프로젝트 SQL 파일을 이름 순서대로 적용한다</summary>

- **전제**: 비어 있는 DB, 코어 테이블을 참조하는 테이블을 만드는 플러그인, `config.dev`가 생략된 설정, 플러그인 테이블과 코어 `folders(id)`를 참조하는 `0001_init.sql`과 `posts_data`에 `subtitle` 열을 추가하는 `0002_add_subtitle.sql`이 있다
- **행동**: `runMigrations({ db, project, dir })`를 실행한다
- **결과**:
  - `CLI-MGR-1.1` 반환값이 `["0001_init.sql", "0002_add_subtitle.sql"]`이다
  - `CLI-MGR-1.2` `migrations` 테이블에 `("@monti-cms/core", "0001-initial")`, 플러그인 단계, `("project", "0001_init.sql")`, `("project", "0002_add_subtitle.sql")`이 모두 기록된다
  - `CLI-MGR-1.3` DB에 `posts` 테이블과 `posts_data.subtitle` 열이 존재한다

</details>

<details>
<summary><strong><code>CLI-MGR-2</code></strong> 이미 적용된 SQL 파일은 건너뛰고 새로 추가된 파일만 적용한다</summary>

- **전제**: `0001_init.sql`까지 적용된 DB와 `0001_init.sql`, `0002_add_subtitle.sql`이 있는 디렉터리 `dir`이 있다
- **행동**: `runMigrations({ db, project, dir })`를 실행한다
- **결과**:
  - `CLI-MGR-2.1` 반환값이 `["0002_add_subtitle.sql"]`이다
  - `CLI-MGR-2.2` `posts_data.subtitle` 열이 추가되어 있다
  - `CLI-MGR-2.3` `migrations` 테이블에 `("project", "0002_add_subtitle.sql")`이 기록된다

</details>

<details>
<summary><strong><code>CLI-MGR-3</code></strong> `--dry-run`은 빈 DB에서도 내장·프로젝트 마이그레이션을 시험 실행만 하고 변경을 남기지 않는다</summary>

- **전제**: 비어 있는 DB와, 코어 `folders(id)`를 참조해 `posts` 테이블을 만드는 `0001_init.sql` 및 그 테이블에 열을 추가하는 `0002_add_subtitle.sql`이 있다
- **행동**: `runMigrations({ db, project, dir, dryRun: true })`를 실행한다
- **결과**:
  - `CLI-MGR-3.1` 반환값이 `["0001_init.sql", "0002_add_subtitle.sql"]`이다
  - `CLI-MGR-3.2` DB에 `posts` 테이블이 없다
  - `CLI-MGR-3.3` DB에 `folders`와 `migrations` 테이블도 없다

</details>

<details>
<summary><strong><code>CLI-MGR-9</code></strong> 이미 일부 마이그레이션이 적용된 DB에서 `--dry-run`을 실행하면 이미 적용된 단계는 건너뛰고 새 파일만 시험 실행한 뒤 롤백한다</summary>

- **전제**: 코어 마이그레이션과 `0001_init.sql`까지 이미 적용된 DB와 `0001_init.sql`, `0002_add_subtitle.sql`이 있는 디렉터리 `dir`이 있다
- **행동**: `runMigrations({ db, project, dir, dryRun: true })`를 실행한다
- **결과**:
  - `CLI-MGR-9.1` 반환값이 `["0002_add_subtitle.sql"]`이다
  - `CLI-MGR-9.2` `posts_data` 테이블에 `subtitle` 열이 추가되지 않는다
  - `CLI-MGR-9.3` `migrations` 테이블에 `("project", "0002_add_subtitle.sql")`이 기록되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-MGR-4</code></strong> `--dry-run` 중 실행 오류가 나면 오류를 던지고 앞선 변경을 모두 롤백한다</summary>

- **전제**: 비어 있는 DB와 테이블을 만든 뒤 실행 오류(`SELECT 1 / 0`)가 이어지는 `.sql` 파일이 있다
- **행동**: `runMigrations({ db, project, dir, dryRun: true })`를 실행한다
- **결과**:
  - `CLI-MGR-4.1` 오류가 던져진다
  - `CLI-MGR-4.2` 그 SQL 파일이 만든 테이블과 `migrations` 테이블이 모두 없다

</details>

<details>
<summary><strong><code>CLI-MGR-5</code></strong> 중간 SQL 파일이 실패하면 해당 파일만 롤백하고 뒤 파일은 실행하지 않는다</summary>

- **전제**: 첫 번째 파일은 `step_one` 테이블을 만들고, 두 번째 파일은 `step_two` 테이블을 만든 뒤 SQL 오류로 실패하며, 세 번째 파일은 독립적으로 `step_three` 테이블을 만든다
- **행동**: `runMigrations({ db, project, dir })`를 실행한다
- **결과**:
  - `CLI-MGR-5.1` 오류가 던져진다
  - `CLI-MGR-5.2` `step_one` 테이블이 존재하고 `migrations`에 첫 번째 파일이 기록되어 있다
  - `CLI-MGR-5.3` `step_two`와 `step_three` 테이블이 없다
  - `CLI-MGR-5.4` `migrations`에 두 번째와 세 번째 파일이 기록되지 않는다

</details>

<details>
<summary><strong><code>CLI-MGR-6</code></strong> 개발 서버 설정으로는 운영 마이그레이션을 적용할 수 없다</summary>

- **전제**: 비어 있는 DB, `posts` 컬렉션이 정의된 스키마, `config.dev: true` 설정과 미적용 SQL 파일이 있다
- **행동**: `runMigrations({ db, project, dir })`를 실행한다
- **결과**:
  - `CLI-MGR-6.1` 실행 오류(`exitCode: 1`)를 던진다
  - `CLI-MGR-6.2` DB에 `posts` 테이블이 없다
  - `CLI-MGR-6.3` DB에 `migrations` 테이블이 없다

</details>

<details>
<summary><strong><code>CLI-MGR-12</code></strong> 같은 DB에 운영 마이그레이션을 동시에 두 번 실행해도 각 파일은 한 번만 적용되고 자신이 적용한 파일만 돌려준다</summary>

- **전제**: 내장 마이그레이션 적용이 끝난 DB, `0001_init.sql`, 그 DB에 대한 독립 연결 둘이 있다
- **행동**: 두 연결로 `runMigrations({ db, project, dir })`를, 첫 호출이 잠금을 잡고 적용하는 동안 두 번째 호출이 진입하도록 동시에 실행한다
- **결과**:
  - `CLI-MGR-12.1` 두 호출 모두 오류 없이 끝난다
  - `CLI-MGR-12.2` 두 호출의 반환 목록을 정렬하면 `[[], ["0001_init.sql"]]`이다
  - `CLI-MGR-12.3` `migrations` 테이블에 `("project", "0001_init.sql")`이 정확히 한 행만 기록된다

</details>

## 2. 마이그레이션 상태 조회 (`getMigrationStatus`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-MGR-7</code></strong> 아무것도 적용하지 않은 DB의 상태를 조회하면 테이블을 만들지 않고 모두 미적용으로 돌려준다</summary>

- **전제**: `migrations` 테이블이 없는 빈 DB와 `0001_init.sql`, `0002_add_subtitle.sql`이 있는 디렉터리 `dir`이 있다
- **행동**: `getMigrationStatus({ db, dir })`를 실행한다
- **결과**:
  - `CLI-MGR-7.1` 반환값이 `[{ name: "0001_init.sql", applied: false }, { name: "0002_add_subtitle.sql", applied: false }]`이다
  - `CLI-MGR-7.2` DB에 `migrations` 테이블이 생기지 않는다

</details>

<details>
<summary><strong><code>CLI-MGR-8</code></strong> 일부만 적용된 DB의 상태를 조회하면 프로젝트 출처의 적용 이력만 반영해 돌려준다</summary>

- **전제**: `("project", "0001_init.sql")`과 다른 출처 `("other-plugin", "0002_add_subtitle.sql")`이 `migrations`에 기록된 DB와 두 파일이 있는 디렉터리 `dir`이 있다
- **행동**: `getMigrationStatus({ db, dir })`를 실행한다
- **결과**:
  - `CLI-MGR-8.1` 반환값이 `[{ name: "0001_init.sql", applied: true }, { name: "0002_add_subtitle.sql", applied: false }]`이다

</details>

<details>
<summary><strong><code>CLI-MGR-13</code></strong> 생성한 운영 마이그레이션도 영향받은 컬렉션의 검토 버전을 무효화한다</summary>

- **전제**: 이전 생성 SQL이 이미 적용되어 저장 의미가 기록된 운영 DB와 발행·미발행·바뀜 글, 번역 및 별개 컬렉션 글이 있다. 변경 전 검토 버전을 읽어 두었다.
- **행동**: 독립적인 필드 삭제/재추가, 같은 물리 열의 종류 변경(허용 선택 값에 작은따옴표·세미콜론이 들어 있는 경우 포함), 다건 관계 경로 변경을 `generateMigration`으로 생성하고 `runMigrations`로 적용한 뒤 최신 스키마의 클라이언트로 이전 버전을 사용하는 저장·발행·취소를 각각 요청한다.
- **결과**:
  - `CLI-MGR-13.1` 각 생성 파일의 적용 뒤 영향받은 모든 남은 사본에 `SCH-UPD-39`의 새 세대·버전 및 기존 날짜·발행 상태 보존 계약이 적용된다.
  - `CLI-MGR-13.2` 이전 검토 버전의 요청들이 각각 `CONFLICT` 오류를 던진다.
  - `CLI-MGR-13.3` 거절된 요청 직전의 사본·다건 연결 행 및 사용처가 그대로이다.
  - `CLI-MGR-13.4` 다른 컬렉션 사본 행들은 변경 전과 같다.
  - `CLI-MGR-13.5` DB에 적용된 저장 의미가 그 파일의 적용 결과와 같고 그 파일의 프로젝트 이력이 남는다.

</details>

<details>
<summary><strong><code>CLI-MGR-14</code></strong> 이미 적용된 구형 프로젝트와 새 DB 모두에서 버전 저장을 안전하게 도입한다</summary>

- **전제**: 구형 프로젝트의 이미 존재하는 0001 SQL·스냅샷과 새로 생성한 버전 도입 SQL이 있고, 0001이 실제 적용된 기존 DB 및 아직 비어 있는 새 DB를 독립 준비한다. 기존 DB에 합법 version/revision/schema_epoch 필드와 조건부 하위 필드·여러 사본이 있다.
- **행동**: 양쪽에서 `migrate up`을 실행하고 정상 글 조회·수정·발행을 수행한 뒤 다시 적용한다. 별도 실패 유도 단계 및 `--dry-run`을 실행한다.
- **결과**:
  - `CLI-MGR-14.1` 적용된 기존 0001 SQL 파일과 기존 적용 이력은 그대로이다.
  - `CLI-MGR-14.2` 기존 사본 데이터·연결 및 생성·수정·발행 시각과 발행 상태가 업그레이드 직후 그대로이다.
  - `CLI-MGR-14.3` 두 DB에 실제 버전 저장이 준비되고 모든 기존 사본의 조회 버전이 유효하다.
  - `CLI-MGR-14.4` 두 DB에서 현재의 검토 버전을 이용한 수정·발행이 성공한다.
  - `CLI-MGR-14.5` 다시 적용해도 적용할 파일이 없고 기존 사본 버전과 저장 의미 기록은 변하지 않는다.
  - `CLI-MGR-14.6` 실패 또는 드라이런으로 롤백한 단계의 사본·연결·저장 의미 기록·세대·이력이 실행 전과 같다.

</details>

<details>
<summary><strong><code>CLI-MGR-15</code></strong> 버전 도입 SQL을 만들기 전에는 기존 및 빈 DB에 구형 생성 프로젝트를 적용하지 않는다</summary>

- **전제**: 컬렉션이 기록된 구형 물리 스냅샷(`_snapshot.json`에 `versionStorage: 1` 없음)과 구형 SQL 파일들만 있고, 버전 도입 SQL을 아직 생성하지 않았다. 기존 SQL이 적용된 사본·연결이 있는 DB와 빈 DB를 독립 준비한다.
- **행동**: 각 DB에서 `migrate up --dry-run`과 `migrate up`을 실행한다.
- **결과**:
  - `CLI-MGR-15.1` 네 요청 모두 실행 오류(`exitCode: 1`)이며 `monti migrate generate --dry-run`으로 확인한 뒤 `monti migrate generate`로 버전 도입 SQL을 생성하라는 안내가 있다.
  - `CLI-MGR-15.2` 두 DB의 테이블·열·인덱스·시퀀스·사본·연결·저장 의미·적용 이력 및 프로젝트 SQL·스냅샷 파일이 실행 전과 같다.

</details>

<details>
<summary><strong><code>CLI-MGR-16</code></strong> 버전 저장이 도입되기 전의 DB도 컬렉션 등록 후 기존 글 미디어 사용처가 교정된다</summary>

- **전제**: 기존 0001이 실제 적용되었으나 컬렉션 저장 의미가 등록되지 않은 구형 운영 DB와 기존의 버전 도입 SQL 파일이 있다. 기존 글의 발행본에만 있는 미디어 참조가 사용처에 빠져 있다
- **행동**: 내장 단계를 먼저 적용하는 `migrate up`을 실행하여 기존 버전 도입 SQL의 컬렉션 등록까지 진행한다. 별도 DB에서 등록에 필요한 범위 잠금을 다른 트랜잭션이 가진 동안 같은 적용을 시도하고 잠금 해제 후 재시도한다
- **결과**:
  - `CLI-MGR-16.1` 기존 SQL 파일을 바꾸지 않아도 등록 후 기존 글의 모든 사본 사용처가 교정되고 글의 실제 내용·날짜·발행 상태는 그대로이다
  - `CLI-MGR-16.2` 등록 잠금 충돌은 재시도가 필요하다고 알리는 오류로 끝나고 실패한 프로젝트 단계의 등록·사용처·적용 이력이 남지 않는다
  - `CLI-MGR-16.3` 잠금을 푼 뒤 다시 적용하면 등록과 사용처가 모두 정확하며 재실행해도 같은 상태이다

</details>

<details>
<summary><strong><code>CLI-MGR-17</code></strong> 운영 적용과 시험 실행은 같은 프로젝트 사전 검사를 수행한다</summary>

- **전제**: 비어 있는 DB와 정상 생성한 프로젝트 SQL 파일이 있다. 잘못된 스키마·로케일, 중복·예약 플러그인 이름, 충돌한 작업 경로·엔진 메서드 이름, 빈·중복 키 서비스, 중복 마이그레이션 단계 이름의 설정이 각각 있다. 이미 중복 이름의 단계가 적용된 DB도 있다. 별도로 실행 가능한 입력 검사이지만 JSON Schema로 변환할 수 없는 플러그인 Operation을 가진 정상 설정이 있다
- **행동**: 각 설정으로 `runMigrations`의 실제 적용과 `dryRun`을 각각 실행한다
- **결과**:
  - `CLI-MGR-17.1` 잘못된 프로젝트는 실제 적용과 시험 실행에서 시작 검사와 같은 `BAD_REQUEST`·`CONFLICT` 또는 중복 단계 이름 오류로 거절된다
  - `CLI-MGR-17.2` 실패한 설정에서 내장·플러그인·프로젝트 단계가 실행되지 않고 빈 DB와 프로젝트 파일은 바뀌지 않는다
  - `CLI-MGR-17.3` 이미 적용된 이름이 중복된 설정도 두 호출 모두 거절하며 기존 적용 이력과 DB는 그대로이다
  - `CLI-MGR-17.4` JSON Schema로 표현되지 않는 입력을 가진 정상 설정도 실제 적용과 시험 실행이 같은 파일 목록으로 성공하며 시험 실행은 변경을 남기지 않는다

</details>

<details>
<summary><strong><code>CLI-MGR-18</code></strong> 실제 적용과 시험 실행이 겹치면 적용된 단계를 두 번 실행하지 않는다</summary>

- **전제**: 내장 단계가 적용된 DB, 미적용 플러그인 단계와 그 단계의 테이블을 쓰는 미적용 프로젝트 SQL 파일, 같은 DB의 독립 연결 둘이 있다
- **행동**: 실제 적용이 플러그인 단계의 실행과 기록을 마치기 전에 시험 실행이 진입하도록 겹쳐 실행한다
- **결과**:
  - `CLI-MGR-18.1` 실제 적용이 완료된 뒤 시험 실행도 성공한다. 실제 적용은 그 파일 이름을, 시험 실행은 빈 목록을 반환한다
  - `CLI-MGR-18.2` 플러그인·프로젝트 단계는 각각 한 번만 실제 실행되고 DB에 그 변경과 적용 이력만 남는다

</details>
