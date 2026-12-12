# `@monti-cms/admin`

Monti 관리자 화면. `@monti-cms/ui`와 `@monti-cms/shared-ui`로 그리고, 데모 데이터(fixture)를 받는다. 화면이 받는 값의 타입은 모두 `@monti-cms/core`에서 뽑는다(`src/data/types.ts`: core의 `Monti`에서 뽑은 `Entry`, `MediaDetail`, `TrashItem`, `ApiKey` 등. 복사하지 않는다). 그래서 core가 바뀌면 fixture와 화면에서 컴파일 오류가 난다.

```sh
pnpm --filter @monti-cms/admin dev               # 데모 앱: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # 화면 스토리, 밝게 · 어둡게
pnpm --filter @monti-cms/admin test
```

사이트는 `<MontiAdmin />`(`@monti-cms/admin`)과 `@monti-cms/admin/styles.css`를 놓는다. `@monti-cms/admin/screen-mode`는 첫 그림 전에 화면 모드를 거는 스크립트를 준다.

## 구성

- `src/app/`: 해시 라우터(`#/c/:collection?status&locale&folder&q&page`, `#/c/:collection/:id?locale&template`, `#/media?folder&file`, `#/trash`, `#/settings/:tab`, `#/tools/keys`, `#/sign-in`. 검색 값은 zod로 검사하고 틀린 값은 버린다), 틀(fixture로 채운 떠 있는 사이드바), 데모 컨테이너. 바깥 틀은 언제나 왼쪽 작업 칸과, 열려 있으면 오른쪽 끝의 Monti AI 칸이다(`ai-context.tsx`, `ai-dock.tsx`, ⌘J · Ctrl+J로 여닫는다). AI 칸은 라우터 위에 서므로 목록 · 편집 · 설정을 오가도 대화가 남고, 로그인 화면에서는 서지 않는다. 개인 설정 `showPet`을 켜면 AI 칸이 닫힌 동안 오른쪽 아래 구석에 몸 전체의 Monti 펫이 서서 칸을 연다. 미디어 · 휴지통 · API 키 · 설정은 앱 한 벌의 데모 데이터(`FixturesProvider`)를 바꾸므로 사이드바의 개수와 사이트 이름도 따라 바뀐다. 글 편집은 사이드바 없이 작업 칸을 다 쓴다.
- `src/screens/<name>/view.tsx`: 화면(view)은 타입이 붙은 props만 받는다. 얇은 데모 컨테이너(또는 스토리)가 fixture를 넘긴다. `src/screens/page.tsx`는 틀 안 화면들이 함께 쓰는 것(제목 · 개수 · 버튼 · Monti AI가 서는 페이지 머리, Monti가 선 빈 상태, 개수가 붙은 거르기, 토스트)을 둔다.
- `src/fixtures/`: 시나리오(`default`, `extreme`, `empty`)마다의 데모 데이터(데모 앱은 `?scenario=`, 스토리는 `scenario` 컨트롤)와 작은 도우미(거르기, 제목 찾기, 한 쪽 자르기, 세기).
- `src/i18n/`: 한국어 · 영어 말과, core 실패 코드(`MontiError.code`)의 말.
- `src/settings/`: 개인 UI 설정. `localStorage`의 `monti.admin.` 아래(관리자 언어, 화면 모드, 목록 보기, 편집기 도구, 최근 모델, Monti 펫)에 두고, 읽고 쓸 때 검사한다.
- `src/render/`: `ReadingDoc`. 읽기 전용 본문을 `@monti-cms/render`로 그리고, 관리자 components 맵과 토큰의 읽기 타이포를 입힌다.
- `src/slots/`: 아무것도 그리지 않는 예전 자리. 어시스턴트 채팅 · 도구 승인 · 여백 제안 · 충돌 비교는 이제 AI 칸과 글 편집 화면이 그리고, 날짜 열 자리만 아직 짓지 않았다.

## 데모 데이터가 들어가는 곳

| 화면 | props | fixture |
| --- | --- | --- |
| 틀(사이드바) | `siteName`, `collections`(`name`, `label`, `icon`, `count`, `folders`), `mediaCount`, `trashCount`, `onNavigate` | `src/fixtures/scenarios.ts`: `siteName`, `schema.collections`, `entries`(컬렉션마다 센다), `folders`, `media`, `trash` |
| 로그인 | `siteName`, `error`, `locked`, `pending`, `onSubmit` | `siteName`. 상태는 스토리 args |
| 컬렉션 목록 | `title`, `total`, `query`, `status`, `statusCounts`, `path`, `folders`, `columns`, `rows`, `templates`, `moveTargets`, `range`, `page`, `pageSize`, `headerEnd` | `entries`, `folders`, `templates`(`src/app/list-route.tsx`) |
| 글 편집 | `title`, `status`, `locales`, `blocks`, `preview`, `media`, `settings`, `suggestion`, `conflict`, `headerEnd` | `entries[n]`, `media`, `folders`, `people`(`src/app/editor-route.tsx`) |
| Monti AI 칸 | (앱 상태) | `src/fixtures/conversation.ts` |
| 읽기 전용 본문 | `doc`, `media`, `idPrefix` | `entries[n].body`, `media`(`src/fixtures/docs.ts`) |
| 미디어 | `items`, `total`, `folders`, `counts`, `folder`, `query`, `layout`, `selected`, `uses`, `toast`, `headerEnd` | `media`, `folders`(`scope: "media"`), 쓰는 글을 위한 `entries`(`src/app/media-route.tsx`) |
| 설정 | `tab`, `site`, `locales`, `addable`, `collections`, `dirty`, `prefs`, `toast`, `headerEnd` | `siteName`, `siteRules`, `schema`(`src/app/settings-route.tsx`). `prefs`는 `localStorage` |
| API 키 | `keys`, `toast`, `headerEnd` | `keys`(`src/app/keys-route.tsx`) |
| 휴지통 | `items`, `selected`, `toast`, `headerEnd` | `trash`(`src/app/trash-route.tsx`) |

## 인수 조건

아직 `docs/acceptance/admin`이 없어서 `agent-guard/fence.mjs`는 이 패키지를 검사하지 않는다. 테스트는 fixture 도우미, 개인 설정, 주소 검색 값, 말, 읽기 전용 본문, AI 칸의 상태, 미디어 거르기, 설정의 변경 수를 덮는다.
