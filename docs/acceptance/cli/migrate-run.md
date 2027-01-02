# `migrate/runner.ts` 인수 조건

[`docs/refactor/cli.md`](../../refactor/cli.md) 5.3절(운영 마이그레이션 적용과 상태 조회)의 인수 조건이다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| `runMigrations` | 운영 설정(`config.dev !== true`)에서 내장 마이그레이션과 미적용 프로젝트 `.sql` 파일(`source = "project"`)을 이름순으로 실행하고(생성 SQL의 DB 저장 의미·사본 버전 갱신도 같은 파일의 실행과 이력 기록에 원자적으로 반영, 동시 실행 시 각 호출은 자신이 실제 적용한 파일만 반환), `dryRun: true`이면 미적용 내장·프로젝트 단계 전체를 한 트랜잭션으로 시험 실행 후 롤백한다 | `config.dev === true` 시 실행 오류(`exitCode: 1`), 실패한 SQL 파일 롤백·중단 |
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

<details>
<summary><strong><code>CLI-MGR-13</code></strong> 생성한 운영 마이그레이션도 영향받은 컬렉션의 검토 버전을 무효화한다</summary>

- **전제**: 이전 생성 SQL이 이미 적용되어 저장 의미가 기록된 운영 DB와 발행·미발행·바뀜 글, 번역 및 별개 컬렉션 글이 있다. 변경 전 검토 버전을 읽어 두었다.
- **행동**: 독립적인 필드 삭제/재추가, 같은 물리 열의 종류 변경(허용 선택 값에 작은따옴표·세미콜론이 들어 있는 경우 포함), 다건 관계 경로 변경을 `generateMigration`으로 생성하고 `runMigrations`로 적용한 뒤 최신 스키마의 클라이언트로 이전 버전을 사용하는 저장·발행·취소를 각각 요청한다.
- **결과**:
  - `CLI-MGR-13.1` 각 생성 파일의 적용 뒤 영향받은 모든 남은 사본에 `SCH-UPD-39`의 버전 증가와 발행 상태 보존 계약이 적용된다.
  - `CLI-MGR-13.2` 이전 검토 버전의 요청들이 각각 `CONFLICT` 오류를 던진다.
  - `CLI-MGR-13.3` 거절된 요청 직전의 사본·다건 연결 행 및 사용처가 그대로이다.
  - `CLI-MGR-13.4` 다른 컬렉션 사본 행들은 변경 전과 같다.
  - `CLI-MGR-13.5` DB에 적용된 저장 의미가 그 파일의 적용 결과와 같고 그 파일의 프로젝트 이력이 남는다.

</details>

<details>
<summary><strong><code>CLI-MGR-14</code></strong> 저장 의미가 없는 기존 운영 DB의 최초 기준은 한 번만 적용한다</summary>

- **전제**: 이미 글 사본이 있고 적용 이력은 있지만 저장 의미가 없는 운영 DB, 구버전 물리 스냅샷 및 새로 생성한 기준 기록 SQL 파일이 있다.
- **행동**: `runMigrations`로 그 파일을 처음 실행한 뒤 같은 경로로 재실행한다.
- **결과**:
  - `CLI-MGR-14.1` 최초 실행에서 남아 있던 기존 컬렉션의 모든 사본 버전이 각각 이전보다 적어도 1ms 늦다.
  - `CLI-MGR-14.2` 사본의 필드·본문·연결·작성 시각·발행 시각·발행 상태가 그대로이다.
  - `CLI-MGR-14.3` 실제 적용된 저장 의미가 기록된다.
  - `CLI-MGR-14.4` 재실행 뒤 사본 행과 저장 의미가 최초 적용 직후와 같다.
  - `CLI-MGR-14.5` 최초 파일의 프로젝트 적용 이력이 정확히 한 번만 남는다.

</details>

<details>
<summary><strong><code>CLI-MGR-15</code></strong> 운영 마이그레이션의 드라이런과 중간 파일 실패는 각 단계의 사본 버전과 저장 의미도 함께 되돌린다</summary>

- **전제**: 저장 의미와 기존 글 사본이 있는 운영 DB 및 서로 다른 의미 변경을 담은 두 생성 SQL 파일과 후속 파일이 있다. 두 번째 파일은 변경 SQL 뒤 오류가 나도록 되어 있으며 첫 파일이 성공한 시점의 DB 상태와 저장 의미를 확인할 수 있다.
- **행동**: 독립 사례에서 전체 미적용 파일을 드라이런으로 시도하고, 실제 실행 중 두 번째 파일이 실패하게 한 뒤 DB 상태를 조회한다. 드라이런 성공 사례도 같은 저장 의미 변경으로 실행한다.
- **결과**:
  - `CLI-MGR-15.1` 드라이런은 성공하든 실패하든 처음 DB 테이블 구조·사본 행(시각 포함)·저장 의미·마이그레이션 이력에 변경을 남기지 않는다.
  - `CLI-MGR-15.2` 실제 실행에서 두 번째 파일의 오류가 던져진다.
  - `CLI-MGR-15.3` 첫 파일의 테이블 변경·사본 버전·그 단계의 저장 의미 및 적용 이력은 함께 남아 있다.
  - `CLI-MGR-15.4` 두 번째 파일의 변경과 그 파일/후속 파일의 적용 이력은 남지 않는다.

</details>

<details>
<summary><strong><code>CLI-MGR-16</code></strong> 운영 마이그레이션의 저장 의미 갱신이 먼저 커밋되면 잠금을 기다린 이전 요청은 거절된다</summary>

- **전제**: 저장 의미가 기록된 운영 DB와, 그 글의 검토 버전, 열 구조가 같은 의미 변경을 담은 생성 SQL 파일, 독립 연결 두 개가 있다.
- **행동**: 첫 연결의 실제 파일 적용 트랜잭션이 변경 뒤 커밋 전인 동안 두 번째 연결에서 변경 전 검토 버전의 저장·발행·취소 요청을 독립적으로 시작해 PostgreSQL의 lock wait를 관측하고 적용 트랜잭션을 커밋한다.
- **결과**:
  - `CLI-MGR-16.1` 파일의 스키마/저장 의미 변경과 버전 갱신이 정상 커밋된다.
  - `CLI-MGR-16.2` 대기한 이전 버전 요청은 모두 `CONFLICT`로 거절된다.
  - `CLI-MGR-16.3` 파일 적용 직후의 사본·연결 행은 거절된 요청으로 바뀌지 않는다.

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
