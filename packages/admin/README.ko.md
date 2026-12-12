# `@monti-cms/admin`

Monti 관리자 화면. `@monti-cms/ui`와 `@monti-cms/shared-ui`로 그리고, 타입이 붙은 데모 데이터(fixture)를 쓴다. 화면이 받는 값의 타입은 모두 `@monti-cms/core`에서 뽑는다(`src/data/types.ts`: core의 `Monti`에서 뽑은 `Entry`, `MediaDetail`, `TrashItem`, `ApiKey` 등. 복사하지 않는다). 그래서 core가 바뀌면 fixture와 화면에서 컴파일 오류가 난다.

```sh
pnpm --filter @monti-cms/admin dev               # 데모 앱: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # 스토리, 밝게 · 어둡게
pnpm --filter @monti-cms/admin test
```

사이트는 `<MontiAdmin />`(`@monti-cms/admin`)과 `@monti-cms/admin/styles.css`를 놓는다. `@monti-cms/admin/screen-mode`는 첫 그림 전에 화면 모드를 거는 스크립트를 준다.

## 구성

- `src/app/`: 해시 라우터(`#/c/:collection?folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/tools/:tab`, `#/settings/:tab`, `#/sign-in`. 검색 값은 zod로 검사하고 틀린 값은 버린다), 앱 전체 데모 저장소(`demo.tsx`), 화면을 오가도 유지되는 AI 칸 상태(`ai-context.tsx`, ⌘J · Ctrl+J로 여닫는다).
- `src/screens/`: 실제 화면들(`frame.tsx`, `ai-dock.tsx`, `list.tsx`, `editor.tsx`, `editor-proposals.tsx`, `editor-settings.tsx`, `media.tsx`, `tools.tsx`, `trash.tsx`, `settings.tsx`, `sign-in.tsx`). 바깥 틀은 왼쪽 작업 칸과 오른쪽 끝의 `Monti AI` 도킹 칸으로 나뉘며 로그인 화면에서만 숨는다. 개인 설정 `showPet`이 켜져 있고 오른쪽 패널이 닫혀 있으면 오른쪽 아래 구석에 풀 캐릭터 `MontiPet`이 서서 AI 칸을 연다. 글 편집은 사이드바 없이 본문 · 인라인 제안 카드 · 초안/발행본 전환 · 독립 `글 설정` 패널로 선다.
- `src/fixtures/`: 시나리오(`default`, `extreme`, `empty`, 데모 앱은 `?scenario=`)별 데모 데이터와 도우미(`query.ts`, `docs.ts`, `conversation.ts`).
- `src/i18n/`: 한국어 · 영어 말, 날짜 · 크기 서식(`format.ts`), core 실패 코드(`MontiError.code`) 메시지.
- `src/settings/`: 개인 UI 설정. `localStorage`의 `monti.admin.` 아래(관리자 언어, 화면 모드, 목록 보기, 편집기 도구, 최근 모델, Monti 펫)에 두고 읽고 쓸 때 검사한다.
- `src/render/`: `ReadingDoc`. `@monti-cms/render`로 본문을 그리고, 읽기 타이포와 선택형 인라인 편집 문단을 입힌다.

## 인수 조건

아직 `docs/acceptance/admin`이 없어서 `agent-guard/fence.mjs`는 이 패키지를 검사하지 않는다. 테스트는 fixture 도우미, 개인 설정, 말, 읽기 전용 본문, AI 칸 상태, 앱 주요 화면 마운트 · 흐름을 덮는다.
