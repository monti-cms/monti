# `commands/` 작업 실행 인수 조건

[`docs/refactor/cli.md`](../../refactor/cli.md) 2절(명령 체계), 4절(범용 Operation 실행기·출력·종료 코드), 6절(`commands/`·`index.ts`)의 인수 조건이다.

| 명령 / 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| `--help` · `--version` · `spec` | DB 연결 없이 도움말(인자 없는 실행 포함)·버전·`specOf(plugins)` JSON을 `stdout`에 출력한다 | 알 수 없는 리소스·작업의 `--help` 시 사용법 오류(`2`) |
| `monti <resource> <action>` | 코어·플러그인 작업을 실행해 안전한 JSON(반환값 없으면 `null`)을 `stdout`에 출력하고, 쓰기 `--dry-run`과 대화형 필수 민감 필드 숨김 입력을 처리한다 | 읽기·외부 효과 `--dry-run`·알 수 없는 명령·잘못된 플래그 조합 시 `2`, 비대화형 필수 민감 필드 누락·코어 오류 시 `[코드] 메시지`를 `stderr`에 출력하고 `1` |

> **공통 계약**: 발행·취소의 명시한 언어와 두 비교 입력은 필수이다. 비교 버전 문자열과 발행본이 없을 때의 `expected_published_version: null`을 포함한 전체 JSON은 `--input`으로 전달하며 CLI가 값을 자동으로 조회·채우거나 재시도하지 않는다. 명시적으로 최신 저장본을 발행하는 스크립트는 직전 조회값을 넣는다. 어떤 명령이든 오류 출력(`stderr`)에는 `DATABASE_URL`의 연결 비밀번호와 `MONTI_SECRET` 원문이 나오지 않는다([`commands-tools.md`](commands-tools.md)의 `CLI-TLS-17`).

---

## 1. 도움말 · 버전 · 명세 (`--help` · `--version` · `spec`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-OPS-1</code></strong> 전역 `--help`는 설정 파일과 DB 없이 전체 도움말을 `stdout`에 출력한다</summary>

- **전제**: 설정 파일·스키마 파일·`DATABASE_URL`이 모두 없는 빈 디렉터리 `cwd`와 `io`가 있다
- **행동**: `runCli(["--help"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-1.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-1.2` `stdout`이 `formatGlobalHelp()`와 같다
  - `CLI-OPS-1.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-2</code></strong> 인자 없이 실행하면 전체 도움말을 `stdout`에 출력한다</summary>

- **전제**: 설정 파일·스키마 파일·`DATABASE_URL`이 모두 없는 빈 디렉터리 `cwd`와 `io`가 있다
- **행동**: `runCli([], io)`를 실행한다
- **결과**:
  - `CLI-OPS-2.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-2.2` `stdout`이 `formatGlobalHelp()`와 같다
  - `CLI-OPS-2.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-3</code></strong> 플러그인이 더한 작업도 DB 없이 `--help`로 옵션을 볼 수 있다</summary>

- **전제**: 쓰기 작업(`notes.ping`)을 등록한 플러그인이 포함된 `monti.config.ts`·`monti.schema.ts`와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["notes", "ping", "--help"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-3.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-3.2` `stdout`에 `notes.ping` 입력 속성과 `--input`, `--dry-run` 안내가 들어 있다
  - `CLI-OPS-3.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-4</code></strong> `--version`은 설정 파일과 DB 없이 패키지 버전을 `stdout`에 출력한다</summary>

- **전제**: 빈 디렉터리 `cwd`와 `DATABASE_URL`이 없는 `io`가 있다
- **행동**: `runCli(["--version"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-4.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-4.2` `stdout`이 `packages/cli/package.json`의 `version` 문자열이다
  - `CLI-OPS-4.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-5</code></strong> `spec`은 DB 없이 코어와 플러그인의 작업 명세를 JSON으로 출력한다</summary>

- **전제**: 플러그인이 등록된 `monti.config.ts`·`monti.schema.ts`와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["spec"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-5.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-5.2` `stdout`을 파싱한 JSON이 `specOf(config.plugins)`와 같다
  - `CLI-OPS-5.3` `stderr`가 비어 있다
  - `CLI-OPS-5.4` `spec` JSON의 `entries.publish`·`entries.unpublish` 입력에 `locale`, `expected_version`, `expected_published_version`이 필수 속성으로 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-OPS-6</code></strong> 알 수 없는 리소스나 작업의 `--help`는 사용법 오류로 거절한다</summary>

- **전제**: `monti.config.ts`·`monti.schema.ts`가 있는 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["no_such_resource", "--help"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-6.1` 반환 종료 코드가 `2`이다
  - `CLI-OPS-6.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-OPS-6.3` `stdout`이 비어 있다

</details>

## 2. 범용 Operation 실행 (`monti <resource> <action>`)

### 핵심 요구사항

<details>
<summary><strong><code>CLI-OPS-7</code></strong> 플러그인이 등록한 작업을 실행해 결과를 순수 JSON으로 출력한다</summary>

- **전제**: 쓰기 작업(`notes.ping`)을 등록한 플러그인이 포함된 프로젝트와 실제 PostgreSQL `DATABASE_URL`이 준비되어 있다
- **행동**: `runCli(["notes", "ping", "--text", "hi"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-7.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-7.2` `stdout`을 파싱한 JSON이 플러그인 작업의 반환값과 같다
  - `CLI-OPS-7.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-8</code></strong> 반환값이 없는 작업을 실행하면 변경을 적용하고 `stdout`에 `null`을 출력한다</summary>

- **전제**: API 키 하나(`keyId`)가 저장된 DB와 유효한 프로젝트가 있다
- **행동**: `runCli(["keys", "delete", "--id", keyId], io)`를 실행한다
- **결과**:
  - `CLI-OPS-8.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-8.2` `stdout`을 파싱한 JSON이 `null`이다
  - `CLI-OPS-8.3` DB의 `api_keys` 테이블에서 해당 키가 삭제되어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-9</code></strong> 함수나 순환 참조가 섞인 설정 객체도 비순환 공유 참조와 직렬화 가능한 값을 보존하며 JSON으로 출력한다</summary>

- **전제**: 함수·순환 참조·두 경로가 함께 가리키는 공유 객체를 가진 플러그인을 등록한 프로젝트와 유효한 `DATABASE_URL`이 있다
- **행동**: `runCli(["config", "get"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-9.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-9.2` `stdout`을 파싱한 JSON에 설정의 `name`과 공유 객체 값이 두 경로 모두 보존되어 있다
  - `CLI-OPS-9.3` `stdout`을 파싱한 JSON의 `plugins`에 플러그인 이름이 보존되어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-10</code></strong> 쓰기 작업에 `--dry-run`을 붙이면 개발 설정에서도 테이블 동기화나 저장 없이 결과만 출력한다</summary>

- **전제**: 코어 마이그레이션이 적용된 DB(`posts` 테이블은 없음), `config.dev: true`와 `posts` 컬렉션이 정의된 프로젝트, `DATABASE_URL`이 있다
- **행동**: `runCli(["folders", "create", "--scope", "media", "--name", "시험", "--dry-run"], io)`를 실행한다. 같은 DB에서 새 입출력으로 아직 적용되지 않은 `posts` 범위의 폴더 생성도 `--dry-run`으로 실행한다
- **결과**:
  - `CLI-OPS-10.1` 미디어 폴더 생성의 반환 종료 코드가 `0`이다
  - `CLI-OPS-10.2` 미디어 폴더 생성의 `stdout`을 파싱한 JSON에 `name: "시험"` 폴더가 들어 있다
  - `CLI-OPS-10.3` 두 실행 후 DB의 `folders` 테이블에 시험 폴더가 없고 `posts` 테이블과 컬렉션 버전 기록도 새로 생기지 않는다
  - `CLI-OPS-10.4` 미적용 컬렉션 폴더 생성의 종료 코드는 `1`이고 `stderr`는 `[CONFLICT]`와 마이그레이션 안내를 포함하며 `stdout`은 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-11</code></strong> 대화형 터미널에서 필수 민감 필드가 빠지면 숨김 입력으로 받아 실행한다</summary>

- **전제**: `openai` 키 서비스를 등록한 플러그인이 있는 프로젝트, `DATABASE_URL`·`MONTI_SECRET`이 설정된 환경, `isTTY: true`이고 `promptSecret`이 `"sk-test-9876"`을 돌려주는 `io`가 있다
- **행동**: `secret`을 생략해 `runCli(["keys", "create", "--service", "openai", "--name", "main"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-11.1` `promptSecret`이 `"secret"`으로 1회 호출된다
  - `CLI-OPS-11.2` 반환 종료 코드가 `0`이다
  - `CLI-OPS-11.3` `api_keys`에 새로 생긴 행의 `last4`가 `"9876"`이다

</details>

<details>
<summary><strong><code>CLI-OPS-12</code></strong> 선택 민감 필드는 대화형 터미널에서도 숨김 입력을 묻지 않는다</summary>

- **전제**: API 키 하나(`keyId`)가 저장된 DB, `MONTI_SECRET`이 설정된 환경, `isTTY: true`인 `io`가 있다
- **행동**: `secret`을 생략해 `runCli(["keys", "update", "--id", keyId, "--name", "renamed"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-12.1` `promptSecret`이 호출되지 않는다
  - `CLI-OPS-12.2` 반환 종료 코드가 `0`이다
  - `CLI-OPS-12.3` `api_keys` 테이블에서 해당 키의 `name`이 `"renamed"`로 바뀐다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-OPS-13</code></strong> 비대화형 터미널에서 필수 민감 필드가 빠지면 숨김 입력을 묻지 않고 거절한다</summary>

- **전제**: 유효한 프로젝트, `DATABASE_URL`·`MONTI_SECRET`이 설정된 환경, `isTTY: false`인 `io`가 있다
- **행동**: `secret`을 생략해 `runCli(["keys", "create", "--service", "openai", "--name", "main"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-13.1` `promptSecret`이 호출되지 않는다
  - `CLI-OPS-13.2` 반환 종료 코드가 `1`이다
  - `CLI-OPS-13.3` `stderr`가 `"[BAD_REQUEST] "`로 시작한다

</details>

<details>
<summary><strong><code>CLI-OPS-14</code></strong> 읽기·외부 효과 작업에 `--dry-run`을 붙이면 DB를 열지 않고 사용법 오류로 거절한다</summary>

- **전제**: `posts` 컬렉션이 정의된 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["folders", "list", "--scope", "posts", "--dry-run"], io)`와 `runCli(["media", "startUpload", "--mime_type", "image/png", "--size", "10", "--dry-run"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-14.1` 반환 종료 코드가 `2`이다
  - `CLI-OPS-14.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-OPS-14.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-15</code></strong> 알 수 없는 명령은 사용법 오류로 거절한다</summary>

- **전제**: 유효한 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["unknown-cmd"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-15.1` 반환 종료 코드가 `2`이다
  - `CLI-OPS-15.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-OPS-15.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-16</code></strong> `--input`과 개별 플래그를 함께 주면 사용법 오류로 거절한다</summary>

- **전제**: `posts` 컬렉션이 정의된 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["folders", "list", "--input", '{"scope":"posts"}', "--scope", "posts"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-16.1` 반환 종료 코드가 `2`이다
  - `CLI-OPS-16.2` `stderr`에 오류 메시지가 출력된다
  - `CLI-OPS-16.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-17</code></strong> 작업이 코어 오류로 거절되면 이유를 `[코드] 메시지` 형식으로 `stderr`에 출력한다</summary>

- **전제**: 코어 마이그레이션이 적용된 실제 PostgreSQL `DATABASE_URL`과 유효한 프로젝트가 준비되어 있다
- **행동**: 존재하지 않는 ID로 `runCli(["keys", "delete", "--id", "missing-key-id"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-17.1` 반환 종료 코드가 `1`이다
  - `CLI-OPS-17.2` `stderr`가 `"[NOT_FOUND] "`로 시작하고 뒤에 오류 메시지가 이어진다
  - `CLI-OPS-17.3` `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-18</code></strong> 작업 이름 없이 리소스 이름만 실행하면 그 리소스의 도움말을 `stdout`에 출력한다</summary>

- **전제**: 유효한 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `runCli(["folders"], io)`를 실행한다
- **결과**:
  - `CLI-OPS-18.1` 반환 종료 코드가 `0`이다
  - `CLI-OPS-18.2` `stdout`에 `folders` 리소스의 작업 목록(`list`, `create`, `update`)이 들어 있다
  - `CLI-OPS-18.3` `stderr`가 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-19</code></strong> `anyOf` 분기 중 `id`로 선택된 `keys.check`에서는 대화형 터미널에서도 다른 분기의 `secret`을 묻지 않는다</summary>

- **전제**: 저장된 API 키(`keyId`)와 확인 서비스 플러그인이 있는 프로젝트, `MONTI_SECRET`·`DATABASE_URL`이 설정된 환경, `isTTY: true`인 `io`가 있다
- **행동**: `runCli(["keys", "check", "--id", keyId], io)`를 실행한다
- **결과**:
  - `CLI-OPS-19.1` `promptSecret`이 호출되지 않는다
  - `CLI-OPS-19.2` 반환 종료 코드가 `0`이다

</details>

<details>
<summary><strong><code>CLI-OPS-20</code></strong> `spec --dry-run`이나 오타 옵션을 붙인 작업은 DB를 열지 않고 사용법 오류로 거절한다</summary>

- **전제**: `posts` 컬렉션이 정의된 프로젝트와 `DATABASE_URL`이 비어 있는 `io`가 있다
- **행동**: `spec --dry-run`이나 오타 옵션을 붙인 작업을 `runCli`로 실행한다
- **결과**:
  - `CLI-OPS-20.1` 반환 종료 코드가 `2`이다
  - `CLI-OPS-20.2` `stderr`에 오류 메시지가 출력되고 `stdout`이 비어 있다

</details>

<details>
<summary><strong><code>CLI-OPS-21</code></strong> CLI에서 검토했던 버전과 다른 글을 발행할 수 없다</summary>

- **전제**: 실제 PostgreSQL `DATABASE_URL`과 프로젝트가 있으며 글의 작업본·발행본을 조회한 뒤 다른 편집기에서 공개본만 변경했다.
- **행동**: 최초 조회에서 구성한 두 버전, `id`, `locale`을 JSON 입력으로 `runCli(["entries","publish","--input",JSON문자열], io)`를 실행한다.
- **결과**:
  - `CLI-OPS-21.1` 종료 코드가 `1`이다.
  - `CLI-OPS-21.2` `stderr`가 `[CONFLICT] `로 시작한다.
  - `CLI-OPS-21.3` `stdout`이 비어 있다.
  - `CLI-OPS-21.4` DB의 최신 작업본·발행본이 실행 전 그대로이다.

</details>

<details>
<summary><strong><code>CLI-OPS-22</code></strong> 새 비교 버전이 없거나 이전 날짜 기반 비교 키가 명시된 글 변경 명령은 거절한다</summary>

- **전제**: 실제 PostgreSQL `DATABASE_URL`과 프로젝트에 발행된 활성 글이 있다.
- **행동**: `{id,locale}`만 담거나 이전 날짜 기반 `expected_updated_at`·`expected_published`를 담은(새 비교 입력을 함께 지정한 경우도 포함) `--input`으로 `runCli(["entries","unpublish","--input",JSON문자열], io)`를 실행한다. 이전 `expected_updated_at`이 명시된 단건 `entries.update` 명령도 새 `expected_version`이 함께 있는 경우와 없는 경우 각각 실행한다.
- **결과**:
  - `CLI-OPS-22.1` 종료 코드가 `1`이다.
  - `CLI-OPS-22.2` `stderr`가 `[BAD_REQUEST] `로 시작한다.
  - `CLI-OPS-22.3` `stdout`이 비어 있다.
  - `CLI-OPS-22.4` 작업본과 발행본 행이 실행 전 그대로이다.

</details>


<details>
<summary><strong><code>CLI-OPS-23</code></strong> 공개 화면에 영향을 줄 수 있는 커밋된 코어 작업은 사이트 캐시를 자동으로 재검증하지 않는다고 안내한다</summary>

- **전제**: 실제 PostgreSQL과 발행 가능한 글·폴더가 있는 CLI 프로젝트가 있다.
- **행동**: 발행·취소·글의 폴더 이동(`entries.update`의 `folder_id`), 초안 내용만 수정·읽기·발행 dry-run·버전이 낡은 발행 명령을 각각 실행한다.
- **결과**:
  - `CLI-OPS-23.1` 성공한 발행·취소·글의 폴더 이동 각각은 종료 코드 0과 기존 결과 JSON을 stdout에 출력하고, 실제 변경이 커밋되어 있다.
  - `CLI-OPS-23.2` 위 세 변경 각각은 stderr에 CLI가 실행 중인 사이트의 캐시를 자동으로 재검증하지 않아 캐시된 공개 페이지는 사이트에서 별도로 재검증해야 한다는 안내 한 줄만 출력한다.
  - `CLI-OPS-23.3` 초안 내용만 수정·읽기·발행 dry-run은 종료 코드 0과 기존 결과 JSON을 stdout에 출력하고 stderr에 캐시 안내를 출력하지 않는다. dry-run은 공개본을 변경하지 않는다.
  - `CLI-OPS-23.4` 낡은 버전의 발행은 종료 코드 1, 기존 CONFLICT 오류만 stderr에 출력하고 stdout은 비어 있다. 공개본은 바뀌지 않는다.

</details>

<details>
<summary><strong><code>CLI-OPS-24</code></strong> 플러그인의 커밋된 코어 공개 변경도 같은 안내를 한 번만 출력한다</summary>

- **전제**: 실제 PostgreSQL, 발행 가능한 글 두 개, 코어 발행을 두 번 호출하는 플러그인 쓰기 작업·발행 후 실패하는 플러그인 쓰기 작업·코어 공개 변경을 호출하지 않는 플러그인 쓰기 작업이 있는 프로젝트가 있다.
- **행동**: 각 플러그인 작업을 CLI로 실행한다.
- **결과**:
  - `CLI-OPS-24.1` 두 발행이 커밋되면 종료 코드 0, 플러그인 반환 JSON, 캐시 안내 한 줄이며 두 글이 발행되어 있다.
  - `CLI-OPS-24.2` 발행 후 실패한 작업은 기존 오류·종료 코드 1·빈 stdout을 유지하고 캐시 안내가 없으며 발행도 롤백된다.
  - `CLI-OPS-24.3` 코어 공개 변경을 호출하지 않은 플러그인 작업은 기존 종료 코드 0·반환 JSON·빈 stderr를 유지한다.

</details>
