# `@monti-cms/admin`

Monti 관리자 화면. `@monti-cms/ui`로 그리고, 사이트의 HTTP API(`@monti-cms/http`)에 붙는다. 화면이 받는 값의 타입은 모두 `@monti-cms/core`에서 뽑는다(`src/data/types.ts`: core의 `Monti`에서 뽑은 `Entry`, `MediaDetail`, `TrashItem`, `ApiKey` 등. 복사하지 않는다). 그래서 core가 바뀌면 화면과 데모 데이터(fixture)에서 컴파일 오류가 난다.

```sh
pnpm --filter @monti-cms/admin dev               # 서버 없이 데모 데이터로 도는 앱: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # 스토리, 밝게 · 어둡게
pnpm --filter @monti-cms/admin test
```

사이트는 `<MontiAdmin />`(`@monti-cms/admin`)과 `@monti-cms/admin/styles.css`를 놓는다. `@monti-cms/admin/screen-mode`는 첫 그림 전에 화면 모드를 거는 스크립트를 준다.

## 서버에 연결하기

`<MontiAdmin />`은 따로 정하지 않으면 `/api`의 HTTP API와 통신하고, 파일은 발급받은 업로드 주소로 `PUT`해서 보낸다.

```tsx
import { MontiAdmin } from "@monti-cms/admin";
import "@monti-cms/admin/styles.css";

export const Admin = () => <MontiAdmin baseUrl="/cms/api" />;
```

| Prop | 기본값 | |
|---|---|---|
| `baseUrl` | `"/api"` | API의 주소. `?`와 `#`는 넣을 수 없다 |
| `credentials` | `"same-origin"` | 모든 요청의 쿠키 정책 |
| `headers` | 없음 | 모든 요청에 붙일 헤더, 또는 헤더를 만드는 함수(비동기 가능) |
| `fetch` | 브라우저의 `fetch` | 요청을 보내는 방법을 바꾼다 |
| `transport` | `putFile` | 업로드 주소로 파일 바이트를 보내는 방법을 바꾼다 |
| `plugins` | 없음 | 화면 확장 플러그인(`defineAdminPlugin`) |

`fetch`, `headers`, `transport`, `plugins`를 새로 넘기면 다시 로그인하거나 화면을 초기화하지 않고 다음 요청부터 쓴다. `baseUrl`이나 `credentials`가 바뀌면 다른 서버로 보고, 이전 화면과 캐시를 버린 뒤 세션부터 다시 확인한다.

`createHttpAdminClient(options)`는 같은 클라이언트를 화면 밖에서 쓰게 해 준다. 실패하면 `AdminClientError`로 거절하고, 예상하지 못한 오류의 원문은 메시지에 싣지 않는다. `AbortSignal`로 취소한 호출은 `AdminClientError`로 감싸지 않고 원래 취소 사유 그대로 거절한다.

데모 앱(`pnpm dev`)과 카탈로그 스토리는 서버 대신 메모리의 데모 데이터로 돈다(`MontiAdminDemo`). 데모 앱에 `?api=<경로>`를 붙이면 같은 출처의 서버에 연결한다. 그 밖의 값은 무시한다.

## 구성

- `src/app/`: 해시 라우터(`#/c/:collection?folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/tools/:tab`, `#/settings/:tab`, `#/sign-in`. 검색 값은 zod로 검사하고 틀린 값은 버린다), React Query 기반 최소 사이드바 틀(`AdminFrame`), 그리고 HTTP 클라이언트 · 쿼리 캐시 · 말 · 툴팁을 잇는 `MontiAdmin`. `MontiAdminDemo`는 메모리 클라이언트를 대신 잇는다(`?scenario=`, `?delay=<ms>`, `?signedOut=1`, `?dev=0`). 공개 진입점은 데모와 fixture에 닿지 않는다(`.dependency-cruiser.cjs`의 `public-entry-no-demo-code`).
- `src/pages/`: `docs/acceptance/admin/pages/<name>.md` 승인 후 백지에서 차례로 구현하는 화면 슬라이스(레거시 `src/screens/`는 제거 완료).
- `src/fixtures/`: 시나리오(`default`, `extreme`, `empty`, 데모 앱은 `?scenario=`)별 데모 데이터와 도우미(`query.ts`, `docs.ts`).
- `src/shared/`: 도메인을 모르는 0층. `api/`는 비동기 `AdminClient` 계약(core의 `Monti`에서 뽑는다), HTTP 어댑터(`createHttpAdminClient`), 파일 전송기(`putFile`), 메모리 픽스처 클라이언트(`createMemoryClient`, `scenario` · `delayMs` · `failOn`), 그리고 `AdminClientProvider`다. `i18n/`은 한국어 · 영어 말, 서식(`format.ts`, `localeName`), core 실패 코드 메시지다. `settings/`는 `localStorage`의 `monti.admin.` 아래 개인 UI 설정이고 읽고 쓸 때 검사한다. `ui/`는 `ReadingDoc`(`@monti-cms/render`로 본문을 그리고 읽기 타이포를 입힌다)이다.
- `src/entities/`: 1층 도메인 슬라이스(`entry`, `folder`, `media`, `plugin`, `schema`, `session`, `trash`). `model/`은 순수 TypeScript(글 제목 · 상태 · 발행 검증, 블록 트리 편집, 폴더 트리, 미디어 사용처)이고, `api/`는 `@tanstack/react-query` 키 · `queryOptions`다.

## 인수 조건

`docs/acceptance/admin/`이 `packages/admin/src/`의 FSD 슬라이스와 1:1로 매핑된다(`agent-guard/fence.mjs`). AC 문서가 있는 슬라이스마다 `[unit]`(`*.test.ts`)과 `[story]`(`*.stories.tsx`)의 1:1 매칭 및 억제 주석 금지를 기계적으로 검사한다.
