# 예제 블로그 시작

| 액션 | 하는 일 | 주요 거절 |
|---|---|---|
| `pnpm dev` | PostgreSQL과 개발 스키마를 준비해 사이트를 시작한다 | DB 주소가 없거나 DB·계정·연결을 준비하지 못하면 설정 확인 안내를 내고 실패 종료한다 |

## 1. 개발 서버 시작

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-EX-1</code></strong> 개발 DB를 준비하지 못하면 실행 방법을 알려 주고 시작하지 않는다</summary>

- **전제**: 예제 블로그의 `DATABASE_URL`이 비어 있거나, 아직 없는 로컬 기본 DB(명령에 안전하게 넣을 수 있는 역할과 그렇지 않은 역할 포함), 다른 이름의 없는 DB, 연결을 거절하는 PostgreSQL 주소, 존재하지 않거나 로그인할 수 없는 역할, 비밀번호 인증에 실패하는 주소가 들어 있다. 비밀번호 인증 실패 사례는 실제 PostgreSQL 프로토콜로 전달된 `28P01` 오류를 받도록 검증한다. 이 사례에는 실제 PostgreSQL 또는 독립된 테스트용 PostgreSQL 프로토콜 응답 서버를 사용할 수 있다. 설정된 접속 비밀번호와 `MONTI_SECRET`은 비밀값이다.
- **행동**: 각 경우에 예제 폴더에서 `pnpm dev`를 실행한다.
- **결과**:
  - `CLI-EX-1.1` 개발 서버 프로세스가 실패 종료한다.
  - `CLI-EX-1.2` DB 오류 안내는 한 줄로, 로컬 기본 예제 DB가 없고 접속 사용자 이름을 명령에 안전하게 넣을 수 있으면 해당 호스트·포트·사용자(`-U`)·예제 DB를 지정한 `createdb` 예를 내고, 그 밖에는 원인에 맞춰 DB 생성·PostgreSQL 서버·역할 또는 비밀번호·`DATABASE_URL` 확인을 안내한다.
  - `CLI-EX-1.3` 해당 안내에는 접속 비밀번호·`MONTI_SECRET`·스택 추적이나 명령으로 해석될 수 있는 임의 사용자 입력이 없다.

</details>

## 2. 예제 미디어 업로드 제한

<details>
<summary><strong><code>CLI-EX-2</code></strong> 예제 저장소는 지원하지 않는 파일의 거절 이유와 크기 범위를 돌려준다</summary>

- **전제**: 예제 블로그의 기존 10 MiB 파일 정책과 격리된 파일 저장소, 유효한 테스트 서명 비밀값이 있다.
- **행동**: HEIC·SVG, 0바이트·10 MiB 초과 PNG, 허용 크기 PNG의 업로드 허가를 요청한다.
- **결과**:
  - `CLI-EX-2.1` HEIC·SVG는 `BAD_REQUEST`와 `{ reason: "upload_mime_not_allowed" }`, 0바이트·10 MiB 초과는 `BAD_REQUEST`와 `{ reason: "upload_size_out_of_range", min_bytes: 1, max_bytes: 10485760 }` 상세를 돌려주고 허가는 발급하지 않는다.
  - `CLI-EX-2.2` 허용 크기 PNG에는 기존대로 업로드 허가가 발급된다.

</details>
