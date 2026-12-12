# `@monti-cms/admin`

Monti 관리자 화면. `@monti-cms/ui`로 그리고, 타입이 붙은 데모 데이터(fixture)를 쓴다. 화면이 받는 값의 타입은 모두 `@monti-cms/core`에서 뽑는다(`src/data/types.ts`: core의 `Monti`에서 뽑은 `Entry`, `MediaDetail`, `TrashItem`, `ApiKey` 등. 복사하지 않는다). 그래서 core가 바뀌면 fixture와 화면에서 컴파일 오류가 난다.

```sh
pnpm --filter @monti-cms/admin dev               # 데모 앱: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # 스토리, 밝게 · 어둡게
pnpm --filter @monti-cms/admin test
```

사이트는 `<MontiAdmin />`(`@monti-cms/admin`)과 `@monti-cms/admin/styles.css`를 놓는다. `@monti-cms/admin/screen-mode`는 첫 그림 전에 화면 모드를 거는 스크립트를 준다.

## 구성

- `src/app/`: 해시 라우터(`#/c/:collection?folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/tools/:tab`, `#/settings/:tab`, `#/sign-in`. 검색 값은 zod로 검사하고 틀린 값은 버린다), React Query 기반 최소 사이드바 틀(`AdminFrame`), 그리고 쿼리 캐시 · 데이터 클라이언트(데모 앱은 `?scenario=`, `?delay=<ms>`) · AI 칸 상태 · 말 · 툴팁을 잇는 `MontiAdmin`.
- `src/pages/`: `docs/acceptance/admin/pages/<name>.md` 승인 후 백지에서 차례로 구현하는 화면 슬라이스(레거시 `src/screens/`는 제거 완료).
- `src/fixtures/`: 시나리오(`default`, `extreme`, `empty`, 데모 앱은 `?scenario=`)별 데모 데이터와 도우미(`query.ts`, `docs.ts`, `conversation.ts`).
- `src/shared/`: 도메인을 모르는 0층. `api/`는 비동기 `AdminClient` 계약(core의 `Monti`에서 뽑는다), 메모리 픽스처 클라이언트(`createMemoryClient`, `scenario` · `delayMs` · `failOn`), 그리고 `AdminClientProvider`다. `i18n/`은 한국어 · 영어 말, 서식(`format.ts`, `localeName`), core 실패 코드 메시지다. `settings/`는 `localStorage`의 `monti.admin.` 아래 개인 UI 설정이고 읽고 쓸 때 검사한다. `ui/`는 `ReadingDoc`(`@monti-cms/render`로 본문을 그리고 읽기 타이포를 입힌다)이다.
- `src/entities/`: 1층 도메인 슬라이스(`entry`, `folder`, `media`, `schema`, `ai`). `model/`은 순수 TypeScript(글 제목 · 상태 · 발행 검증, 블록 트리 편집, 폴더 트리, 미디어 사용처, AI 칸 상태 전이)이고, `api/`는 `@tanstack/react-query` 키 · `queryOptions`와 `AiDockProvider`(⌘J · Ctrl+J로 여닫는다)다.

## 인수 조건

`docs/acceptance/admin/`이 `packages/admin/src/`의 FSD 슬라이스와 1:1로 매핑된다(`agent-guard/fence.mjs`). AC 문서가 있는 슬라이스마다 `[unit]`(`*.test.ts`)과 `[story]`(`*.stories.tsx`)의 1:1 매칭 및 억제 주석 금지를 기계적으로 검사한다.
