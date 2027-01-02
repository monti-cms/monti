# 예제 블로그 시작

| 액션 | 하는 일 | 주요 거절 |
|---|---|---|
| `pnpm dev` | PostgreSQL과 개발 스키마를 준비해 사이트를 시작한다 | DB가 없거나 연결되지 않으면 설정 확인 안내를 내고 실패 종료한다 |

## 1. 개발 서버 시작

### 경계 · 방어 검증

<details>
<summary><strong><code>CLI-EX-1</code></strong> 개발 DB를 준비하지 못하면 실행 방법을 알려 주고 시작하지 않는다</summary>

- **전제**: 예제 블로그의 `DATABASE_URL`에 아직 없는 로컬 예제 DB, 다른 이름의 없는 DB 또는 연결을 거절하는 PostgreSQL 주소가 들어 있다. 접속 비밀번호와 `MONTI_SECRET`도 설정되어 있다.
- **행동**: 각 경우에 예제 폴더에서 `pnpm dev`를 실행한다.
- **결과**:
  - `CLI-EX-1.1` 개발 서버 프로세스가 실패 종료한다.
  - `CLI-EX-1.2` DB 오류 안내는 한 줄로, 로컬 기본 예제 DB가 없을 때만 해당 DB를 만드는 `createdb` 예를 내고 그 밖에는 DB 생성 또는 PostgreSQL 서버 확인과 `DATABASE_URL` 확인을 안내한다.
  - `CLI-EX-1.3` 해당 안내에는 접속 비밀번호·`MONTI_SECRET`·스택 추적이 없다.

</details>
