# `commands/` 도구 명령 · `bin.mjs` 인수 조건

[`docs/refactor/cli.md`](../../refactor/cli.md) 2절(명령 체계), 5절(`monti migrate`), 6절(`commands/`·`bin.mjs`)의 인수 조건이다. 대화형 TTY 숨김 프롬프트의 터미널 에코 차단은 가상 터미널(PTY) 제약으로 수동 확인 대상이다.

| 명령 / 파일 | 하는 일 | 주요 거절 |
|---|---|---|
| `monti migrate generate` | DB 연결 없이 스냅샷과 스키마 차이로 SQL 파일을 생성하고, `--dry-run` 시 `{ sql }` JSON을, 변경 없음 시 `stdout` `null`과 `stderr` 안내를 출력한다 | 잘못된 스키마 시 실행 오류(`1`) |
| `monti migrate up` · `status` | `up`은 대상 DB 정보(비밀번호 제외)를 `stderr`에 출력한 뒤 미적용 SQL을 적용(`--dry-run`은 빈 DB에도 무변경), `status`는 `migrations` 테이블 생성 없이 상태 JSON을 출력하며 `migrate --help`는 전체 도움말을 출력한다 | 개발 설정 `up`·SQL 오류 시 `1` |
| `monti clean-files` | 만료된 임시 파일을 저장소와 DB에서 제거하고 `stdout`에 `null`을 출력한다 | `storage` 미설정·일부 삭제 실패 시 `1`, `--dry-run` 시 `2` |
| `monti prepare` | DB 연결 없이 `monti.config.ts`의 플러그인에서 `./admin`·`./admin.css`를 판별해 `.monti/admin-plugins.ts`·`.monti/admin.css`를 생성하고 결과 JSON을 출력한다 | 프로젝트 밖 `--out`·설정 파일 누락 시 `1`, `--dry-run`·값 없는 `--out`·남는 인자 시 `2` |
| `bin.mjs` | 실제 프로세스 진입점에서 `.env.local`·`.env` 값을 `process.env`에 채우고 단일 `jiti` 로더와 표준 입력(`--input -`) 파이프를 연결해 명령을 실행한다 | 오류 시 `process.exitCode` 반영 |

> **공통 계약**: 어떤 명령이든 오류 출력(`stderr`)에는 `DATABASE_URL`의 연결 비밀번호와 `MONTI_SECRET` 원문이 나오지 않는다(`CLI-TLS-17`). DB에 연결하는 명령은 최초 연결에서 DB가 없거나 연결이 거절되면 안전한 확인 안내와 `1`로 끝난다(`CLI-TLS-21`).

---

## 1. 마이그레이션 명령 (`migrate generate` · `up` · `status`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-TLS-1</code></strong> `migrate generate`는 DB 없이 SQL 파일과 스냅샷을 만들고 결과를 JSON으로 출력한다</summary>

- **전제**: `posts` 컬렉션이 정의된 `monti.config.ts`·`monti.schema.ts`와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["migrate", "generate", "init"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-1.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-1.2` `migrations/0001_init.sql`과 `migrations/_snapshot.json`이 생성된다
  - `CLI-TLS-1.3` `stdout`을 파싱한 JSON에 `filename: "0001_init.sql"`과 비어 있지 않은 `sql` 문자열이 들어 있다

</details>

<details>
<summary><strong><code>CLI-TLS-2</code></strong> `migrate generate --dry-run`은 파일을 쓰지 않고 `{ sql }` JSON만 출력한다</summary>

- **전제**: `posts` 컬렉션이 정의된 `monti.config.ts`·`monti.schema.ts`, `migrations` 폴더가 없는 `cwd`, `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["migrate", "generate", "--dry-run"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-2.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-2.2` `stdout`을 파싱한 JSON의 키가 `["sql"]`뿐이고 `sql` 문자열이 비어 있지 않다
  - `CLI-TLS-2.3` `migrations` 폴더에 `.sql` 파일과 `_snapshot.json`이 생기지 않는다

</details>

<details>
<summary><strong><code>CLI-TLS-3</code></strong> 스키마 변경이 없을 때 `migrate generate`는 `stdout`에 `null`, `stderr`에 변경 없음 안내를 출력한다</summary>

- **전제**: 현재 `monti.schema.ts`와 같은 스냅샷이 `migrations/_snapshot.json`에 이미 저장되어 있다
- **행동**: `runCli(["migrate", "generate"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-3.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-3.2` `stdout`을 파싱한 JSON이 `null`이다
  - `CLI-TLS-3.3` `stderr`에 변경 사항이 없다는 안내가 출력된다

</details>

<details>
<summary><strong><code>CLI-TLS-4</code></strong> `migrate up`은 비밀번호를 가린 대상 DB 정보를 `stderr`에 출력하고 미적용 SQL을 적용한다</summary>

- **전제**: 운영 설정(`config.dev: false`) 프로젝트, 호스트와 가짜 비밀번호가 담긴 `DATABASE_URL`, 미적용 `0001_init.sql`이 있다
- **행동**: `runCli(["migrate", "up"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-4.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-4.2` `stderr`에 대상 DB 호스트와 이름이 출력된다
  - `CLI-TLS-4.3` `stderr`에 비밀번호 문자열이 포함되지 않는다
  - `CLI-TLS-4.4` `stdout`을 파싱한 JSON이 `["0001_init.sql"]`이다
  - `CLI-TLS-4.5` DB에 `posts` 테이블이 생성된다

</details>

<details>
<summary><strong><code>CLI-TLS-5</code></strong> `migrate up --dry-run`은 시험 실행 결과를 JSON으로 출력하되 빈 DB에도 변경을 남기지 않는다</summary>

- **전제**: 비어 있는 DB, 운영 설정(`config.dev: false`) 프로젝트, 코어 `folders(id)`를 참조하는 미적용 `0001_init.sql`이 있다
- **행동**: `runCli(["migrate", "up", "--dry-run"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-5.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-5.2` `stdout`을 파싱한 JSON이 `["0001_init.sql"]`이다
  - `CLI-TLS-5.3` DB에 `posts`와 `migrations` 테이블이 모두 없다

</details>

<details>
<summary><strong><code>CLI-TLS-6</code></strong> `migrate status`는 `migrations` 테이블을 만들지 않고 파일별 적용 여부를 JSON으로 출력한다</summary>

- **전제**: 비어 있는 DB, 유효한 프로젝트, `0001_init.sql`이 있는 디렉터리가 있다
- **행동**: `runCli(["migrate", "status"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-6.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-6.2` `stdout`을 파싱한 JSON이 `[{ name: "0001_init.sql", applied: false }]`이다
  - `CLI-TLS-6.3` DB에 `migrations` 테이블이 없다

</details>

<details>
<summary><strong><code>CLI-TLS-7</code></strong> `migrate --help`는 전체 도움말을 `stdout`에 출력한다</summary>

- **전제**: 빈 디렉터리 `cwd`와 `DATABASE_URL`이 없는 `io`가 있다
- **행동**: `runCli(["migrate", "--help"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-7.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-7.2` `stdout`이 `formatGlobalHelp()`와 같다
  - `CLI-TLS-7.3` `stderr`가 비어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-TLS-8</code></strong> 개발 서버 설정으로 `migrate up`을 실행하면 DB를 건드리지 않고 거절한다</summary>

- **전제**: 비어 있는 DB, `posts` 컬렉션이 정의된 `config.dev: true` 설정 프로젝트, 미적용 `0001_init.sql`, 실제 PostgreSQL `DATABASE_URL`이 있다
- **행동**: `runCli(["migrate", "up"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-8.1` 반환 종료 코드가 `1`이다
  - `CLI-TLS-8.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-TLS-8.3` `stdout`이 비어 있다
  - `CLI-TLS-8.4` DB에 `migrations`와 `posts` 테이블이 모두 없다

</details>

<details>
<summary><strong><code>CLI-TLS-9</code></strong> `migrate up` 중 일반 SQL 오류가 나면 코어 코드 접두 없이 `stderr`에 출력하고 실행 오류로 끝난다</summary>

- **전제**: 운영 설정(`config.dev: false`) 프로젝트와 SQL 문법 오류가 담긴 `0001_bad.sql`, 실제 PostgreSQL `DATABASE_URL`이 있다
- **행동**: `runCli(["migrate", "up"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-9.1` 반환 종료 코드가 `1`이다
  - `CLI-TLS-9.2` `stderr`가 비어 있지 않고 `"[42601]"` 같은 DB 오류 코드 접두를 붙이지 않는다
  - `CLI-TLS-9.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-TLS-17</code></strong> 명령이 실패해도 DB 비밀번호와 서비스 비밀값이 표준 오류에 나오지 않는다</summary>

- **전제**: 비밀번호가 든 `DATABASE_URL`과 `MONTI_SECRET`이 설정되어 있고, 실행 중 일반 진단 문구와 함께 그 비밀번호·`MONTI_SECRET` 원문이 섞인 오류가 던져진다
- **행동**: 실패하는 명령을 `runCli(argv, io)`로 실행한다
- **결과**:
  - `CLI-TLS-17.1` 종료 코드가 `1`이다
  - `CLI-TLS-17.2` `stdout`이 비어 있고 `stderr`에 일반 진단 문구는 출력된다
  - `CLI-TLS-17.3` `stderr`에 DB 비밀번호가 없다
  - `CLI-TLS-17.4` `stderr`에 `MONTI_SECRET` 원문이 없다

</details>


<details>
<summary><strong><code>CLI-TLS-20</code></strong> 운영 마이그레이션 적용을 마쳤어도 컬렉션의 버전 기록이 없으면 사용 전에 확인하도록 안내한다</summary>

- **전제**: 스냅샷 없는 수동 SQL 프로젝트에 버전 기록이 없는 선언 컬렉션이 있다. 모든 선언 컬렉션의 버전 기록이 준비되는 생성 프로젝트 및 선언 컬렉션이 없는 수동 프로젝트도 독립 준비한다.
- **행동**: 각 프로젝트에서 `monti migrate up`을 실행한다.
- **결과**:
  - `CLI-TLS-20.1` 세 실행 모두 종료 코드 `0`이고 `stdout` JSON은 실제 적용한 SQL 파일 이름 배열이다.
  - `CLI-TLS-20.2` 버전 기록이 없는 선언 컬렉션이 있는 경우에만 `stderr`에 그 컬렉션 이름과 운영 SQL 마이그레이션 확인 안내가 있다. 스냅샷 없는 기존 테이블에 초기 SQL을 자동 생성·적용하라는 안내는 하지 않는다.
  - `CLI-TLS-20.3` 모든 선언 컬렉션이 기록됐거나 선언 컬렉션이 없는 경우 그 경고는 없다.

</details>

<details>
<summary><strong><code>CLI-TLS-21</code></strong> DB에 연결하지 못하면 명령 실행 전에 무엇을 확인할지 알려 준다</summary>

- **전제**: 운영 설정 및 저장소 어댑터를 갖춘 프로젝트의 `DATABASE_URL`에 아직 없는 DB 또는 연결을 거절하는 PostgreSQL 주소가 들어 있다. 접속 비밀번호와 `MONTI_SECRET`도 설정되어 있다.
- **행동**: 각 경우에 DB 연결이 필요한 `monti migrate up`, `monti migrate status`, `monti entries list`, `monti clean-files`를 독립 실행한다.
- **결과**:
  - `CLI-TLS-21.1` 종료 코드는 `1`이며 `stdout`은 비어 있다.
  - `CLI-TLS-21.2` `stderr`는 DB 생성 또는 PostgreSQL 서버 확인과 `DATABASE_URL` 확인 안내를 한 줄로 출력한다.
  - `CLI-TLS-21.3` 안내에 접속 비밀번호·`MONTI_SECRET`·스택 추적·임의의 DB 이름을 끼워 넣은 실행 명령을 포함하지 않는다.

</details>

## 2. 임시 파일 정리 (`clean-files`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-TLS-10</code></strong> `clean-files`는 만료된 임시 파일을 저장소와 DB에서 제거하고 `stdout`에 `null`을 출력한다</summary>

- **전제**: `storage` 어댑터가 설정된 프로젝트와 만료된 `loose_files` 행이 저장된 DB가 있다
- **행동**: `runCli(["clean-files"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-10.1` 반환 종료 코드가 `0`이다
  - `CLI-TLS-10.2` `stdout`을 파싱한 JSON이 `null`이다
  - `CLI-TLS-10.3` 저장소 어댑터의 `remove`가 해당 키로 호출되고 DB에서 만료 행이 삭제된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-TLS-11</code></strong> `storage`가 설정되지 않았으면 `clean-files`를 거절한다</summary>

- **전제**: `storage`가 없는 프로젝트와 실제 PostgreSQL `DATABASE_URL`이 있다
- **행동**: `runCli(["clean-files"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-11.1` 반환 종료 코드가 `1`이다
  - `CLI-TLS-11.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-TLS-11.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-TLS-12</code></strong> `--dry-run`을 지원하지 않는 `clean-files`에 `--dry-run`을 붙이면 DB를 열지 않고 사용법 오류로 거절한다</summary>

- **전제**: 유효한 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["clean-files", "--dry-run"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-12.1` 반환 종료 코드가 `2`이다
  - `CLI-TLS-12.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-TLS-12.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-TLS-16</code></strong> `clean-files` 중 일부 임시 파일 삭제가 실패하면 지울 수 있었던 파일은 정리하고 오류 종료한다</summary>

- **전제**: 만료된 `loose_files` 행이 둘 있고 그중 한 키에서만 오류를 던지는 `storage` 어댑터가 설정된 프로젝트와 실제 PostgreSQL `DATABASE_URL`이 있다
- **행동**: `runCli(["clean-files"], io)`를 실행한다
- **결과**:
  - `CLI-TLS-16.1` 반환 종료 코드가 `1`이고 `stderr`에 실패 키와 오류 이유가 포함된 메시지가 출력되며 `stdout`이 비어 있다
  - `CLI-TLS-16.2` 성공한 키는 `loose_files`에서 삭제되고 실패한 키는 `loose_files`에 그대로 남는다

</details>

## 3. 실행 파일 진입점 (`bin.mjs`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-TLS-13</code></strong> `bin.mjs`는 표준 입력(`--input -`)으로 전달된 JSON을 읽어 명령을 실행하고 결과를 `stdout`에 출력한다</summary>

- **전제**: `posts` 컬렉션이 정의된 프로젝트(`monti.config.ts`·`monti.schema.ts`가 공통 모듈을 함께 import)와 `posts` 컬렉션 저장 구조가 등록된 실제 PostgreSQL `DATABASE_URL`이 있다
- **행동**: 자식 프로세스로 `node packages/cli/src/bin.mjs folders create --input -`를 실행하며 표준 입력에 `{"scope":"posts","name":"파이프"}`를 전달한다
- **결과**:
  - `CLI-TLS-13.1` 자식 프로세스 종료 코드가 `0`이다
  - `CLI-TLS-13.2` `stdout`을 파싱한 JSON에 `name: "파이프"` 폴더가 들어 있다
  - `CLI-TLS-13.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-TLS-14</code></strong> `bin.mjs`는 작업 디렉터리의 `.env` 값을 `process.env`에 채워 설정 파일에서도 읽히게 한다</summary>

- **전제**: `.env`에 `SITE_NAME="env-blog"`가 적혀 있고, `monti.config.ts`가 `name: process.env.SITE_NAME ?? "fallback"`을 내보내는 프로젝트와 실제 PostgreSQL `DATABASE_URL`이 있다
- **행동**: 자식 프로세스로 `node packages/cli/src/bin.mjs config get`을 실행한다
- **결과**:
  - `CLI-TLS-14.1` 자식 프로세스 종료 코드가 `0`이다
  - `CLI-TLS-14.2` `stdout`을 파싱한 JSON의 `name`이 `"env-blog"`이다

</details>

<details>
<summary><strong><code>CLI-TLS-15</code></strong> `migrate`·`clean-files`에 오타 옵션·남는 인자나 `migrate status --dry-run`을 주면 DB를 열지 않고 사용법 오류로 거절한다</summary>

- **전제**: 유효한 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `migrate`·`clean-files`에 오타 옵션이나 남는 인자를 붙이거나 `migrate status`에 `--dry-run`을 붙여 `runCli`로 실행한다
- **결과**:
  - `CLI-TLS-15.1` 반환 종료 코드가 `2`이다
  - `CLI-TLS-15.2` `stderr`에 오류 메시지가 출력되고 `stdout`이 비어 있다

</details>

---

## 4. 플러그인 자동 준비 (`prepare`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-TLS-18</code></strong> `monti prepare`는 `DATABASE_URL`이 설정되어 있고 스키마 파일이 없어도 DB를 열지 않고 `monti.config.ts`의 플러그인에서 `.monti/admin-plugins.ts`와 `.monti/admin.css`를 생성해 결과를 JSON으로 출력하며, `next`·React·관리자 화면 모듈을 로드하지 않는다</summary>

- **전제**: `./admin`·`./admin.css`를 내보내는 플러그인과 서버 전용 플러그인이 함께 등록된 `monti.config.ts`만 있고 `monti.schema.ts`는 없는 프로젝트이며, `io.env.DATABASE_URL`에 접속 불가능한 DB 주소가 설정되어 있다
- **행동**: ① `runCli(["prepare"], io)`와 `runCli(["prepare", "--out", ".custom-monti"], io)`를 각각 실행하고, ② 별도 Node 자식 프로세스로 실제 진입점 `packages/cli/src/bin.mjs prepare`를 실행하며 로드되는 모듈 목록을 감시한다
- **결과**:
  - `CLI-TLS-18.1` 두 실행 모두 DB 연결을 시도하지 않고 종료 코드 `0`과 빈 `stderr`로 완료된다
  - `CLI-TLS-18.2` 기본 실행이 `.monti/admin-plugins.ts`와 `.monti/admin.css`를 생성하고 `stdout` JSON에 `outDir`, `plugins`, `css` 목록이 정확히 담긴다
  - `CLI-TLS-18.3` `--out .custom-monti` 실행이 `.custom-monti/admin-plugins.ts`와 `.custom-monti/admin.css`를 생성한다
  - `CLI-TLS-18.4` 실제 CLI 진입점(`bin.mjs prepare`) 실행이 `0`으로 완료되고 `next`, `react`, `@monti-cms/admin` 화면 모듈을 전혀 로드하지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-TLS-19</code></strong> `monti prepare`는 잘못된 인자를 설정 로드 전에 거절하고, 프로젝트 밖 `--out`·설정 로드 예외에서는 기존 생성 파일을 보존하며 비밀값을 노출하지 않고, 안전하지 않은 `plugin.name`을 생성 파일에 넣지 않는다</summary>

- **전제**: 기존 `.monti/admin-plugins.ts`·`.monti/admin.css`와 안전하지 않은 `plugin.name`(`"../evil"`, `"foo\"; exit//"`)이 섞인 프로젝트, `monti.config.ts`가 없는 폴더, 그리고 설정 로드 중 `DATABASE_URL` 비밀번호와 `MONTI_SECRET`이 섞인 예외를 던지는 로더가 준비되어 있다
- **행동**: ① 감시 로더를 끼우고 `prepare --dry-run`, `prepare --out`, `prepare --unknown x`, `prepare extra`를 실행하고, ② `prepare --out ../outside`, 외부 절대 경로, 외부 심볼릭 링크 `--out`을 실행하며, ③ 설정 파일이 없는 폴더와 비밀값이 섞인 예외를 던지는 로더에서 `prepare`를 실행하고, ④ 안전하지 않은 이름이 섞인 프로젝트에서 `prepare`를 실행한다
- **결과**:
  - `CLI-TLS-19.1` `--dry-run`, 값 없는 `--out`, 오타 옵션, 남는 인자는 설정 로더를 호출하지 않고 종료 코드 `2`와 빈 `stdout`으로 거절되며 기존 `.monti` 파일이 그대로 보존된다
  - `CLI-TLS-19.2` 프로젝트 밖 `--out`(상대 이탈·외부 절대 경로·외부 심볼릭 링크), 설정 파일 누락, 설정 로드 예외는 종료 코드 `1`과 빈 `stdout`으로 거절되며 대상 폴더 밖에 파일을 쓰지 않고 기존 `.monti` 파일이 보존되며 `stderr`에 DB 비밀번호와 `MONTI_SECRET` 원문이 노출되지 않는다
  - `CLI-TLS-19.3` 안전하지 않은 `plugin.name`은 생성된 `admin-plugins.ts`와 `admin.css`에 포함되지 않는다

</details>
