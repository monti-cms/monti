# `@monti-cms/admin`

Monti 관리자 화면. `@monti-cms/shared-ui`로 그리고, 데모 데이터(fixture)를 받는다. 화면이 받는 값의 타입은 모두 `@monti-cms/core`에서 뽑는다(`src/data/types.ts`: core의 `Monti`에서 뽑은 `Entry`, `MediaDetail`, `TrashItem`, `ApiKey` 등. 복사하지 않는다). 그래서 core가 바뀌면 fixture와 화면에서 컴파일 오류가 난다.

```sh
pnpm --filter @monti-cms/admin dev               # 데모 앱: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # 화면 스토리, 밝게 · 어둡게
pnpm --filter @monti-cms/admin test
```

사이트는 `<MontiAdmin />`(`@monti-cms/admin`)과 `@monti-cms/admin/styles.css`를 놓는다. `@monti-cms/admin/screen-mode`는 첫 그림 전에 화면 모드를 거는 스크립트를 준다.

## 구성

- `src/app/`: 해시 라우터(`#/c/:collection?status&locale&folder&q&in&scope&page&sort&order&date&rel`, `#/c/:collection/:id?locale`, `#/media?folder&file`, `#/trash`, `#/settings/:tab`, `#/tools/keys`, `#/sign-in`. 검색 값은 zod로 검사하고 틀린 값은 버린다), 틀(fixture로 채운 사이드바, 연 컬렉션의 폴더), 데모 컨테이너(`list-demo.tsx`가 fixture를 목록의 props로 바꾸고, `demo.tsx`가 목록의 쓰기가 바꾸는 데모 사본을 쥐어 사이드바의 수가 따라온다).
- `src/screens/<name>/view.tsx`: 화면(view)은 타입이 붙은 props만 받는다. 얇은 데모 컨테이너(또는 스토리)가 fixture를 넘긴다. 아직 그리지 않은 화면은 페이지 머리와 빈 상태만 보인다.
- `src/fixtures/`: 시나리오(`default`, `extreme`, `empty`)마다의 데모 데이터(데모 앱은 `?scenario=`, 스토리는 `scenario` 컨트롤)와 작은 도우미(거르기, 찾을 곳이 있는 찾기, 하위 폴더, 정렬, 한 쪽 자르기, 세기).
- `src/i18n/`: 한국어 · 영어 말과, core 실패 코드(`MontiError.code`)의 말.
- `src/settings/`: 개인 UI 설정. `localStorage`의 `monti.admin.` 아래(관리자 언어, 화면 모드, 목록 보기, 컬렉션마다의 목록 열, 편집기 도구, 최근 모델)에 두고, 읽고 쓸 때 검사한다.
- `src/format/`: 모든 화면이 쓰는 날짜 꼴(`10. 26`, `25. 10. 26`, `2026. 11. 14 16:54`).
- `src/render/`: `ReadingDoc`. 읽기 전용 본문을 `@monti-cms/render`로 그리고, 관리자 components 맵과 토큰의 읽기 타이포를 입힌다.
- `src/slots/`: 디자인이 나중에 오는 조각의 자리(어시스턴트 채팅, 도구 승인 카드, 충돌 비교, 여백 제안). 지금은 아무것도 그리지 않는다.

## 데모 데이터가 들어가는 곳

| 화면 | props | fixture |
| --- | --- | --- |
| 틀(사이드바) | `siteName`, `collections`(`name`, `label`, `count`), `trashCount` | `src/fixtures/scenarios.ts`: `siteName`, `schema.collections`, `entries`(컬렉션마다 센다), `trash` |
| 로그인 | `siteName`, `error`, `locked`, `pending`, `onSubmit` | `siteName`. 상태는 스토리 args |
| 읽기 전용 본문 | `doc`, `media`, `idPrefix` | `entries[n].body`, `media`(`src/fixtures/docs.ts`) |
| 글 목록(`#/c/:collection`) | `entries`(한 쪽), `total`, `collectionTotal`, `path`, `folders`, `state`(주소), `columns`, `relationOptions`, `names`, `locales`, `folderTree`, `templates`, `onMove` / `onPublish` / `onUnpublish` / `onTrash` / `onTrashFolder` | `src/fixtures/query.ts`가 거르고 정렬하고 자른 `entries`(`entries.list`의 자리), `folders`(scope = 컬렉션), `schema`, `templates`. 쓰기는 `src/app/demo.tsx`의 데모 사본을 바꾼다 |
| 자리(글, 미디어, 휴지통, 설정, API 키) | `title`, `note` | `schema.collections[name].label`, `src/i18n` |

## 인수 조건

아직 `docs/acceptance/admin`이 없어서 `agent-guard/fence.mjs`는 이 패키지를 검사하지 않는다. 테스트는 fixture 도우미, 개인 설정, 주소 검색 값, 실패 말, 읽기 전용 본문을 덮는다.
