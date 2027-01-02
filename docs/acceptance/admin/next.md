# `next/` (`@monti-cms/admin/next` Next.js 연결) 인수 조건

[`docs/refactor/next.md`](../../refactor/next.md), [`docs/refactor/admin.md`](../../refactor/admin.md) 3~4절, [`docs/acceptance/http/handler.md`](../http/handler.md), [`docs/acceptance/admin/README.md`](README.md)를 바탕으로 정한 `@monti-cms/admin/next` 서브패스의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 라우트 핸들러 · 미리보기 (`adminRoute`) | `GET`·`POST`·`PATCH`·`DELETE` Next.js Route Handler를 반환해 일반 요청은 `@monti-cms/http`의 `createHttpHandler`로 위임하고, `GET <basePath>/preview`에서 `?path=` 직접 진입 또는 `config.preview` 기반 `?id=&locale=` 진입으로 로그인된 관리자 세션 쿠키를 확인해 `draftMode`를 켜고 이동하며, `GET <basePath>/preview/exit`에서 `draftMode`를 끄고 돌아간다 | 세션 쿠키 미존재·만료·조회 오류 시 `draftMode` 미활성화 및 `401`/`500`(토큰·예외 원문 비노출), 쿠키 값 내부 `=` 보존, 교차 사이트 탐색(`Sec-Fetch-Site: cross-site`)의 `403` 차단, 외부 출처·`//`·`/\`·`/.//`·제어 문자 포함 `path`와 잘못된/혼합된 `id`·`locale`·`path` 쿼리의 `400` 거절(`session.get`·`entries.get`·`enable` 미호출), 글 미존재·`preview` 미설정 컬렉션(프로토타입 키 포함)의 `404`, 잘못된 UUID(`BAD_REQUEST`)·슬러그 누락·점 세그먼트(`.`/`..`)·외부 주소·미리보기 자기참조 경로의 `400`, 조회/콜백 예외의 원문 은닉 `500`, 종료 시 안전하지 않거나 `/preview`·`/preview/exit`를 가리키는 `path`·`Referer`의 `/` 폴백, `/preview`·`/preview/exit`에 들어온 래퍼 처리 비-`GET` 메서드(`HEAD`·`POST`·`PATCH`·`DELETE`)의 `405` + `Allow: GET` 거절, `basePath` 빈 루트(`""`)·루트(`"/"`)·끝 슬래시·접두사만 같은 외부 경로(`/api2/preview`) 경계, 모든 미리보기 응답의 `Cache-Control: no-store`, 잘못된 쿠키 옵션 생성 시 거절 |
| 초안 판별 · 미리보기 막대 (`isDraftPreview`, `PreviewBar`) | `isDraftPreview`는 `draftMode`와 관리자 세션 쿠키를 함께 검증해 `entries.get`에 넘길 `draft` 불리언을 돌려준다. `PreviewBar`는 `draftMode`가 켜졌을 때 `@monti-cms/ui/preview-bar` 부품으로 검색 차단 메타 태그와 비프리페치 종료 링크 막대를 그린다 | `draftMode` 비활성 시 `cookies()`·`session.get` 미호출(정적/ISR 캐시 보존), 쿠키 미존재·만료·세션 조회 오류 시 `false` 차단(초안 미노출), `PreviewBar`에 외부 출처·`javascript:`·`//`·`/\`·제어 문자·쿼리/해시 포함 `apiPath` 거절, 링크 클릭 전 종료 요청 미발생 |
| 캐시 재검증 (`refreshSite`, `attachNextRevalidation`) | `refreshSite`는 `revalidatePath("/", "layout")` 즉시 실행과 `after` 지연 정착 재검증을 수행한다. `attachNextRevalidation`은 `monti.onEvent`를 구독해 공개 화면에 영향을 주는 쓰기(발행 글 폴더 이동 포함)와 플러그인 쓰기·비민감 외부 효과에서 캐시를 재검증하고 해제 함수를 돌려준다 | 초안 내용·슬러그만 바꾸는 `entries.update`(`folder_id` 없음)와 관리자 전용 작업 미재검증, `settleMs === 0` 시 지연 생략, 음수·`NaN`·`Infinity` `settleMs` 거절, Next 요청 컨텍스트 밖 `revalidatePath`/`after` 실패 격리 및 커스텀 `refresh` 즉시 폴백, 지연 재검증·동기/비동기 `onError` 예외의 코어 이벤트 흐름 비전파 |
| 관리자 페이지 (`AdminPage`) | Next.js App Router 선택적 catch-all 페이지(`app/admin/[[...path]]/page.tsx`)에 놓을 검색 차단 메타 태그, 첫 그림 전 화면 모드 스크립트(`screenModeScript`), 직렬화 가능한 옵션(`baseUrl`·`basePath`·`credentials`)을 받는 클라이언트 `<MontiAdmin />` 래퍼(기본으로 `@monti-cms/admin/plugins` 자동 플러그인 목록 연결) 또는 클라이언트 `children`(커스텀 주입용)을 렌더링한다 | 함수가 든 `AdminPlugin`을 서버→클라이언트 경계로 넘기지 않고 `@monti-cms/admin/plugins` 별칭 또는 클라이언트 `children`으로 합성, `AdminPage` 자체가 CSS를 암묵 import하지 않아 `route.ts`·공개 페이지에 관리자 스타일 미유입(`.dependency-cruiser.cjs`로 브라우저 번들↔`src/next/` 격리 및 `src/next/`의 `@monti-cms/http` 허용 강제) |
| 플러그인 · 공유 블록 자동 연결 (`@monti-cms/admin/next/config`: `withMonti`, `prepareAdminPlugins`) | Node에서 직접 로드 가능한 순수 ESM 설정 진입점(`@monti-cms/admin/next/config`, React·TSX·`next/*` 미포함)이 `jiti`로 `monti.config.ts`를 읽어 `./admin`·`./admin.css`를 내보내는 패키지를 판별해 `.monti/admin-plugins.ts`·`.monti/admin.css`를 생성하고, 프로젝트 루트에 선택적 `monti.blocks.tsx`(또는 `.ts`)가 있으면 `.monti/admin-blocks.ts`도 함께 생성한다. `withMonti`가 `turbopack.resolveAlias`·`webpack` alias(`@monti-cms/admin/plugins`, `@monti-cms/admin/styles.css`, 블록 파일 존재 시 `@monti-cms/admin/blocks` → `.monti/*`, 내부 기본 스타일은 비별칭 export `@monti-cms/admin/base.css`)와 `transpilePackages`(`serverExternalPackages` 충돌 제외)를 기존 `NextConfig`에 병합하고, `<AdminPage />`의 `<AdminApp />`이 이를 자동 주입한다 | 안전하지 않은 `plugin.name` 코드 인젝션·경로 이탈·미설치·조건부 `null`·`require` 전용 export 차단, 중복 플러그인 1회 정규화, 프로젝트 밖 `outDir`(상대 `..`·외부 절대 경로·존재/미존재 심볼릭 링크 조상·출력 파일 심볼릭 링크) 및 루트 밖을 가리키는 심볼릭 링크 `monti.blocks.tsx`/`.ts` 거절, 블록 파일 미존재 시 `.monti/admin-blocks.ts` 미생성 및 기본 빈 모듈 유지, 무변경 시 재쓰기 생략(HMR 루프 방지)과 동시 실행 시 생성 파일 일관성 보장 |

> **공통 계약**:
> - **번들 격리**: `packages/admin/src/next/`는 Next.js 서버/App Router 전용 서브패스(`@monti-cms/admin/next`)다. 브라우저 관리자 코드(`src/index.ts`, `src/app/`, `src/pages/`, `src/entities/`, `src/shared/`)는 `src/next/`를 import하지 않고, `src/next/`의 서버 모듈(`route.ts`, `preview.ts`, `revalidation.ts`, `preview-bar.tsx`)은 `src/app/`과 `src/styles.css`를 import하지 않는다(`.dependency-cruiser.cjs`로 자동 강제하며, `http-client-only` 규칙에서 `src/next/`의 `@monti-cms/http` 서버 핸들러 import만 예외로 허용한다). `PreviewBar`의 시각 표면은 서버 안전 서브패스 `@monti-cms/ui/preview-bar`가 소유한다.
> - **안전한 내부 경로 (`localPath`)**: `/`로 시작하고 `//`·`/\`로 시작하지 않으며 공백·ASCII 제어 문자(`<= 0x20`, `0x7f`)·`\`가 없고, 기준 출처로 해석한 `URL`의 출처가 동일하며 결과 경로도 `//`로 시작하지 않는 경로만 허용한다. `PreviewBar`의 `apiPath`는 이에 더해 `?`와 `#`도 허용하지 않는다.
> - **설정 기반 미리보기 (`?id=<id>&locale=<locale>`)**: `config.preview`에서 `Object.hasOwn`으로 조회한 컬렉션 설정이 문자열 패턴이면, 토큰 경계가 일치하는 `:slug`, `:locale`, `:id`만 치환한다(`:id_extra` 같은 부분 일치는 치환하지 않는다). 각 치환값은 `$`·`%`가 치환 문법이나 기존 인코딩으로 오해석되지 않도록 함수 치환자에서 `encodeURIComponent`로 인코딩하며, `.`·`..`처럼 경로 세그먼트 정규화를 유발하는 치환값은 거절한다. 문자열 패턴과 함수 결과 모두 `localPath`와 정규화 후 `<basePath>/preview`·`<basePath>/preview/exit` 비참조 검증을 통과해야 초안 모드를 켜고 `307` 이동한다.
> - **미리보기 인증과 CSRF 방어**: 별도 서명 토큰 대신 `@monti-cms/http`와 같은 쿠키 파싱 규칙(`=` 포함 값 보존)으로 세션 쿠키(`cookie.name`, 기본 `"monti_session"`)를 읽어 `monti.session.get({ token })`으로 관리자 세션을 검증한다. `Sec-Fetch-Site` 헤더가 `"cross-site"`인 교차 사이트 요청은 `draftMode`를 변경하지 않고 `403`으로 거절한다. 모든 미리보기 응답(성공·오류 포함)은 `Cache-Control: no-store`를 싣고 토큰 원문·내부 예외 원문을 노출하지 않는다.
> - **재검증 대상과 제외 범위**: 공개 사이트는 발행본 `entries`와 참조된 `media`(`media.update`)를 조회하는 것을 기준으로 한다. 코어에서 민감 작업(`keys.services`·`keys.create`·`keys.update`·`keys.check`·`session.*`·`admin.*`·`media.startUpload`)은 이벤트를 발행하지 않는다. 기본 재검증(`refresh` 미지정)은 방문자에게 보이지 않는 관리자 전용 작업(`entries.create` · `folder_id`가 없는 초안 전용 `entries.update` · `entries.duplicate` · `entries.addLocale` · `folders.create` · `folders.update` · `media.create` · `templates.create` · `templates.update` · `templates.delete` · `translationStatus.update` · `keys.delete`)만 건너뛰고, `folder_id`가 포함된 `entries.update`(단건 루트 이동 `folder_id: null`과 다건 이동 포함), 그 밖의 코어 쓰기(`entries.publish`·`unpublish`·`removeLocale`·`setSourceLocale`·`replaceReferences`, `trash.*`, `media.update`, `schema.update`, `config.update`), 그리고 플러그인의 쓰기·비민감 외부 효과 이벤트를 모두 재검증한다. 반면 커스텀 `refresh` 함수를 지정한 경우에는 `monti.onEvent`가 발행한 모든 이벤트를 사전 필터 없이 `refresh(event)`로 전달해 `folders.*`·`media.create` 등 사이트별 확장이 가능하게 한다.
> - **서버·클라이언트 경계 (`AdminPage`)**: `AdminPage`는 Next.js `app/admin/[[...path]]/page.tsx`에 마운트하는 Server Component로서 직렬화 가능한 `baseUrl`·`basePath`(기본 `"/admin"`)·`credentials`만 기본 클라이언트 래퍼(`AdminApp`)에 전달한다(`app/admin/api/[...path]/route.ts` 같은 정적 API 라우트는 Next.js 라우트 우선순위에 따라 catch-all 페이지보다 먼저 매칭된다). `AdminApp`은 `@monti-cms/admin/plugins`(기본 빈 배열 `[]`)를 `<MontiAdmin plugins={adminPlugins} />`에 넘기며, `withMonti`가 이를 `.monti/admin-plugins.ts`로 연결하므로 사용자는 별도 `"use client"` 래퍼 없이 `<AdminPage />`만으로 `monti.config.ts`의 플러그인 UI를 마운트할 수 있다. 커스텀 플러그인 옵션이나 추가 래핑이 필요하면 여전히 `<AdminPage>{children}</AdminPage>`로 대체할 수 있다.
> - **플러그인 자동 생성 (`@monti-cms/admin/next/config`: `prepareAdminPlugins`, `withMonti`)**: `next.config.mjs`·`next.config.ts`는 Next.js가 앱을 번들링하기 전에 Node에서 직접 실행하므로 `withMonti`와 `prepareAdminPlugins`는 React·TSX·`next/*` 런타임을 전혀 import하지 않는 순수 Node ESM 진입점 `@monti-cms/admin/next/config`(배포된 `node_modules`에서도 Node 타입 스트리핑 없이 로드 가능)으로 제공한다. 내부에서 `jiti`로 `monti.config.ts`를 읽어 `plugins` 배열의 각 `name`이 안전한 npm 패키지 이름(`^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$`, 점 세그먼트·제어 문자·따옴표 불가)이고 프로젝트 기준 `node_modules`에서 해석 가능할 때만 해당 패키지의 `package.json` `exports`를 검사한다(`package.json` 자체가 `exports`에 없어도 정상 판별한다). `./admin`은 번들러 ESM 조건(`["import", "default"]`), `./admin.css`는 Tailwind 조건(`["style", "default"]`)으로 판별하며 조건이 `null`로 막히거나 `require` 전용인 서브패스는 제외한다. `@monti-cms/admin/base.css`는 별칭을 타지 않는 실제 패키지 export로 제공하고, `.monti/admin.css`는 `@import "@monti-cms/admin/base.css";` 뒤에 플러그인의 `@import "<pkg>/admin.css";`를 기록한다. `outDir`은 프로젝트 루트(`cwd`) 내부여야 하며(상대 `..`·외부 절대 경로·심볼릭 링크 조상·출력 파일 자체 심볼릭 링크 모두 거절), 내용이 기존 파일과 바이트 단위로 같으면 다시 쓰지 않고 변경 시에는 동시 실행에서도 `admin-plugins.ts`와 `admin.css` 쌍이 같은 설정 스냅샷을 유지하도록 직렬화·원자적 교체한다. `withMonti`는 객체·동기 함수·비동기 함수 `NextConfig`를 모두 받아 기존 사용자 설정을 보존하고(예약 별칭 2건만 Monti 값으로 덮어쓰고 나머지 사용자 별칭은 유지), `serverExternalPackages`에 이미 있는 패키지는 `transpilePackages`에 추가하지 않는다.

---

## 1. 라우트 핸들러와 미리보기 진입·종료 (`adminRoute`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-NXT-1</code></strong> <code>[unit]</code> 라우트 핸들러 생성 시 네 가지 HTTP 메서드 핸들러를 반환한다</summary>

- **전제**: 유효한 `monti` 인스턴스가 준비되어 있다
- **행동**: `handlers = adminRoute(monti)`를 호출한다
- **결과**:
  - `ADM-NXT-1.1` 반환 객체의 자체 키가 `["GET", "POST", "PATCH", "DELETE"]`이다

</details>

<details>
<summary><strong><code>ADM-NXT-2</code></strong> <code>[unit]</code> 일반 API 요청은 인증 쿠키와 함께 HTTP 핸들러로 위임되어 실제 응답을 돌려준다</summary>

- **전제**: 유효한 관리자 세션과 `{ locales: ["ko"], collections: {} }` 스키마를 돌려주는 `monti`로 `handlers = adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid-token` 헤더를 붙여 `handlers.GET(new Request("https://site.example/api/schema"))`를 호출한다
- **결과**:
  - `ADM-NXT-2.1` 응답 상태가 `200`이다
  - `ADM-NXT-2.2` 응답 JSON 본문이 `{ locales: ["ko"], collections: {} }`이다

</details>

<details>
<summary><strong><code>ADM-NXT-3</code></strong> <code>[unit]</code> 로그인된 관리자가 안전한 경로로 미리보기에 진입하면 초안 모드를 켜고 해당 경로로 임시 이동한다</summary>

- **전제**: 유효한 관리자 세션을 돌려주는 `monti`와 `draftMode` 스파이로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid-token` 헤더를 붙여 `GET https://site.example/api/preview?path=%2Fposts%2F%ED%95%9C%EA%B8%80%3Ftab%3D1`을 호출한다
- **결과**:
  - `ADM-NXT-3.1` `monti.session.get({ token: "valid-token" })`이 호출된다
  - `ADM-NXT-3.2` `draftMode().enable()`이 1회 호출된다
  - `ADM-NXT-3.3` 응답 상태가 `307`이고 `location` 헤더가 `"/posts/%ED%95%9C%EA%B8%80?tab=1"`이다
  - `ADM-NXT-3.4` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-4</code></strong> <code>[unit]</code> 커스텀 경로와 쿠키 이름을 지정하면 그 설정으로 미리보기 진입을 인증한다</summary>

- **전제**: 유효한 관리자 세션을 돌려주는 `monti`로 `adminRoute(monti, { basePath: "/cms/api/", cookie: { name: "custom_sess" } })`를 만들었다
- **행동**: `Cookie: a=1; custom_sess=tok=1=2; b=3` 헤더를 붙여 `GET https://site.example/cms/api/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-4.1` `monti.session.get({ token: "tok=1=2" })`이 호출된다
  - `ADM-NXT-4.2` `draftMode().enable()`이 1회 호출된다
  - `ADM-NXT-4.3` 응답 상태가 `307`이고 `location` 헤더가 `"/posts/a"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-5</code></strong> <code>[unit]</code> 미리보기 종료를 요청하면 초안 모드를 끄고 지정한 경로로 임시 이동한다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: 쿠키 없이 `GET https://site.example/api/preview/exit?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-5.1` `draftMode().disable()`이 1회 호출된다
  - `ADM-NXT-5.2` 응답 상태가 `307`이고 `location` 헤더가 `"/posts/a"`이다
  - `ADM-NXT-5.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-6</code></strong> <code>[unit]</code> 미리보기 종료에 경로가 없으면 같은 출처의 이전 페이지로 돌아간다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Referer: https://site.example/posts/a?page=2` 헤더를 붙여 `GET https://site.example/api/preview/exit`를 호출한다
- **결과**:
  - `ADM-NXT-6.1` `draftMode().disable()`이 호출된다
  - `ADM-NXT-6.2` 응답 상태가 `307`이고 `location` 헤더가 `"/posts/a?page=2"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-7</code></strong> <code>[unit]</code> 미리보기 종료에 경로가 없고 이전 페이지가 다른 출처이면 첫 페이지로 돌아간다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Referer: https://evil.example/phish` 헤더를 붙여 `GET https://site.example/api/preview/exit`를 호출한다
- **결과**:
  - `ADM-NXT-7.1` `draftMode().disable()`이 호출된다
  - `ADM-NXT-7.2` 응답 상태가 `307`이고 `location` 헤더가 `"/"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-65</code></strong> <code>[unit]</code> 로그인된 관리자가 <code>id</code>와 <code>locale</code>로 미리보기에 진입하면 문자열 패턴의 정확한 토큰만 인코딩 치환해 초안 모드를 켜고 이동한다</summary>

- **전제**: 유효한 관리자 세션, `config.preview: { post: "/:locale/posts/:slug/:id_extra/:id" }`, 초안 `{ id: "11111111-1111-4111-8111-111111111111", collection: "post", locale: "en$%20US", slug: "hello-post" }`을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid-token` 헤더로 `GET https://site.example/api/preview?id=11111111-1111-4111-8111-111111111111&locale=en%24%2520US`를 호출한다
- **결과**:
  - `ADM-NXT-65.1` `monti.session.get({ token: "valid-token" })`과 `monti.entries.get({ id: "11111111-1111-4111-8111-111111111111", locale: "en$%20US", draft: true })`가 호출된다
  - `ADM-NXT-65.2` `draftMode().enable()`이 1회 호출된다
  - `ADM-NXT-65.3` 응답 상태가 `307`, `location`이 `"/en%24%2520US/posts/hello-post/:id_extra/11111111-1111-4111-8111-111111111111"`, `cache-control`에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-66</code></strong> <code>[unit]</code> 컬렉션에 <code>preview</code> 함수가 설정된 경우 초안을 넘겨 반환된 경로로 초안 모드를 켜고 이동한다</summary>

- **전제**: 유효한 관리자 세션, `config.preview: { post: (entry) => \`/posts/\${entry.slug}\` }`, 초안 `{ id: "11111111-1111-4111-8111-111111111111", collection: "post", locale: "ko", slug: "hello" }`을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid-token` 헤더로 `GET https://site.example/api/preview?id=11111111-1111-4111-8111-111111111111&locale=ko`를 호출한다
- **결과**:
  - `ADM-NXT-66.1` `config.preview.post` 함수가 조회한 초안 객체로 호출된다
  - `ADM-NXT-66.2` `draftMode().enable()`이 1회 호출된다
  - `ADM-NXT-66.3` 응답 상태가 `307`, `location`이 `"/posts/hello"`, `cache-control`에 `"no-store"`가 포함된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-NXT-8</code></strong> <code>[unit]</code> 세션 쿠키 없이 미리보기 진입을 요청하면 초안 모드를 켜지 않고 거절한다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Cookie` 헤더 없이 `GET https://site.example/api/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-8.1` 응답 상태가 `401`이다
  - `ADM-NXT-8.2` `monti.session.get`이 호출되지 않는다
  - `ADM-NXT-8.3` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-8.4` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-9</code></strong> <code>[unit]</code> 만료된 세션 쿠키로 미리보기 진입을 요청하면 초안 모드를 켜지 않고 거절한다</summary>

- **전제**: `monti.session.get`이 `{ admin: null }`을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=expired-secret-token` 헤더를 붙여 `GET https://site.example/api/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-9.1` 응답 상태가 `401`이다
  - `ADM-NXT-9.2` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-9.3` 응답 본문에 `"expired-secret-token"`이 포함되지 않는다
  - `ADM-NXT-9.4` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-10</code></strong> <code>[unit]</code> 미리보기 진입의 세션 확인 중 오류가 나면 초안 모드를 켜지 않고 비밀과 원문을 숨긴 채 실패한다</summary>

- **전제**: `monti.session.get`이 `new Error("db-secret-dsn")`를 던지는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=live-secret-token` 헤더를 붙여 `GET https://site.example/api/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-10.1` 응답 상태가 `500`이다
  - `ADM-NXT-10.2` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-10.3` 응답 본문에 `"db-secret-dsn"`과 `"live-secret-token"`이 포함되지 않는다
  - `ADM-NXT-10.4` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-11</code></strong> <code>[unit]</code> 교차 사이트 탐색으로 미리보기 진입을 요청하면 초안 모드를 켜지 않고 거절한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid`와 `Sec-Fetch-Site: cross-site` 헤더를 붙여 `GET https://site.example/api/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-11.1` 응답 상태가 `403`이다
  - `ADM-NXT-11.2` `monti.session.get`이 호출되지 않는다
  - `ADM-NXT-11.3` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-11.4` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-12</code></strong> <code>[unit]</code> 교차 사이트 탐색으로 미리보기 종료를 요청하면 초안 모드를 끄지 않고 거절한다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Sec-Fetch-Site: cross-site` 헤더를 붙여 `GET https://site.example/api/preview/exit?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-12.1` 응답 상태가 `403`이다
  - `ADM-NXT-12.2` `draftMode().disable()`이 호출되지 않는다
  - `ADM-NXT-12.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-13</code></strong> <code>[unit]</code> 프로토콜 상대 외부 주소로는 미리보기에 진입할 수 없다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/api/preview?path=//evil.example/a`를 호출한다
- **결과**:
  - `ADM-NXT-13.1` 응답 상태가 `400`이다
  - `ADM-NXT-13.2` `monti.session.get`이 호출되지 않는다
  - `ADM-NXT-13.3` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-13.4` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-14</code></strong> <code>[unit]</code> 정규화 뒤 이중 슬래시가 되는 경로로는 미리보기에 진입할 수 없다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/api/preview?path=/.//evil.example/a`를 호출한다
- **결과**:
  - `ADM-NXT-14.1` 응답 상태가 `400`이다
  - `ADM-NXT-14.2` `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-15</code></strong> <code>[unit]</code> 제어 문자가 포함된 경로로는 미리보기에 진입할 수 없다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/api/preview?path=%2Fposts%2Fa%0D%0ASet-Cookie%3Ax%3D1`을 호출한다
- **결과**:
  - `ADM-NXT-15.1` 응답 상태가 `400`이다
  - `ADM-NXT-15.2` `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-16</code></strong> <code>[unit]</code> 역슬래시가 포함된 경로로는 미리보기에 진입할 수 없다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/api/preview?path=%2F%5Cevil.example%2Fa`를 호출한다
- **결과**:
  - `ADM-NXT-16.1` 응답 상태가 `400`이다
  - `ADM-NXT-16.2` `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-17</code></strong> <code>[unit]</code> 미리보기 종료의 이전 페이지가 미리보기 진입 주소를 가리키면 첫 페이지로 돌아간다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Referer: https://site.example/api/preview?path=/posts/a` 헤더를 붙여 `GET https://site.example/api/preview/exit`를 호출한다
- **결과**:
  - `ADM-NXT-17.1` `draftMode().disable()`이 호출된다
  - `ADM-NXT-17.2` 응답 상태가 `307`이고 `location` 헤더가 `"/"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-18</code></strong> <code>[unit]</code> 미리보기 종료의 명시 경로가 미리보기 종료 주소를 가리키면 첫 페이지로 돌아간다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Referer` 없이 `GET https://site.example/api/preview/exit?path=/api/preview/exit`을 호출한다
- **결과**:
  - `ADM-NXT-18.1` `draftMode().disable()`이 호출된다
  - `ADM-NXT-18.2` 응답 상태가 `307`이고 `location` 헤더가 `"/"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-19</code></strong> <code>[unit]</code> 미리보기 종료의 명시 경로가 외부 주소이면 안전한 이전 페이지가 있어도 첫 페이지로 돌아간다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `Referer: https://site.example/posts/a` 헤더와 함께 `GET https://site.example/api/preview/exit?path=//evil.example/x`를 호출한다
- **결과**:
  - `ADM-NXT-19.1` `draftMode().disable()`이 호출된다
  - `ADM-NXT-19.2` 응답 상태가 `307`이고 `location` 헤더가 `"/"`이다
  - `ADM-NXT-19.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-20</code></strong> <code>[unit]</code> 미리보기 진입 경로에 POST로 요청하면 초안 모드를 켜지 않고 거절한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `handlers.POST(new Request("https://site.example/api/preview?path=/posts/a", { method: "POST" }))`를 호출한다
- **결과**:
  - `ADM-NXT-20.1` 응답 상태가 `405`이고 `allow` 헤더가 `"GET"`이다
  - `ADM-NXT-20.2` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-20.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-21</code></strong> <code>[unit]</code> 미리보기 종료 경로에 POST로 요청하면 초안 모드를 끄지 않고 거절한다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `handlers.POST(new Request("https://site.example/api/preview/exit", { method: "POST" }))`를 호출한다
- **결과**:
  - `ADM-NXT-21.1` 응답 상태가 `405`이고 `allow` 헤더가 `"GET"`이다
  - `ADM-NXT-21.2` `draftMode().disable()`이 호출되지 않는다
  - `ADM-NXT-21.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-22</code></strong> <code>[unit]</code> 미리보기 진입 경로에 PATCH로 요청하면 초안 모드를 켜지 않고 거절한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `handlers.PATCH(new Request("https://site.example/api/preview?path=/posts/a", { method: "PATCH" }))`를 호출한다
- **결과**:
  - `ADM-NXT-22.1` 응답 상태가 `405`이고 `allow` 헤더가 `"GET"`이다
  - `ADM-NXT-22.2` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-22.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-23</code></strong> <code>[unit]</code> 미리보기 종료 경로에 DELETE로 요청하면 초안 모드를 끄지 않고 거절한다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `handlers.DELETE(new Request("https://site.example/api/preview/exit", { method: "DELETE" }))`를 호출한다
- **결과**:
  - `ADM-NXT-23.1` 응답 상태가 `405`이고 `allow` 헤더가 `"GET"`이다
  - `ADM-NXT-23.2` `draftMode().disable()`이 호출되지 않는다
  - `ADM-NXT-23.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-24</code></strong> <code>[unit]</code> 미리보기 진입 경로에 자동 연결된 HEAD 요청이 와도 초안 모드를 켜지 않고 거절한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `handlers.GET(new Request("https://site.example/api/preview?path=/posts/a", { method: "HEAD" }))`를 호출한다
- **결과**:
  - `ADM-NXT-24.1` 응답 상태가 `405`이고 `allow` 헤더가 `"GET"`이다
  - `ADM-NXT-24.2` `draftMode().enable()`이 호출되지 않는다
  - `ADM-NXT-24.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-25</code></strong> <code>[unit]</code> 미리보기 종료 경로에 자동 연결된 HEAD 요청이 와도 초안 모드를 끄지 않고 거절한다</summary>

- **전제**: `adminRoute(monti)`를 만들었다
- **행동**: `handlers.GET(new Request("https://site.example/api/preview/exit", { method: "HEAD" }))`를 호출한다
- **결과**:
  - `ADM-NXT-25.1` 응답 상태가 `405`이고 `allow` 헤더가 `"GET"`이다
  - `ADM-NXT-25.2` `draftMode().disable()`이 호출되지 않는다
  - `ADM-NXT-25.3` 응답 `cache-control` 헤더에 `"no-store"`가 포함된다

</details>

<details>
<summary><strong><code>ADM-NXT-26</code></strong> <code>[unit]</code> 루트 경로 설정과 끝 슬래시가 붙은 미리보기 주소도 정상 처리한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti, { basePath: "/" })`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/preview/?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-26.1` `draftMode().enable()`이 호출된다
  - `ADM-NXT-26.2` 응답 상태가 `307`이고 `location` 헤더가 `"/posts/a"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-27</code></strong> <code>[unit]</code> 빈 문자열 루트 설정으로도 미리보기 진입을 처리한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti, { basePath: "" })`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-27.1` `draftMode().enable()`이 호출된다
  - `ADM-NXT-27.2` 응답 상태가 `307`이고 `location` 헤더가 `"/posts/a"`이다

</details>

<details>
<summary><strong><code>ADM-NXT-28</code></strong> <code>[unit]</code> 접두사만 같은 다른 경로는 미리보기 진입으로 처리하지 않는다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti, { basePath: "/api" })`를 만들었다
- **행동**: `Cookie: monti_session=valid` 헤더로 `GET https://site.example/api2/preview?path=/posts/a`를 호출한다
- **결과**:
  - `ADM-NXT-28.1` 응답 상태가 `404`이다
  - `ADM-NXT-28.2` `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-29</code></strong> <code>[unit]</code> 안전하지 않은 쿠키 옵션으로 라우트 핸들러를 만들면 생성 시 바로 거절한다</summary>

- **전제**: `monti` 인스턴스가 있다
- **행동**: `adminRoute(monti, { cookie: { sameSite: "none", secure: false } })`를 호출한다
- **결과**:
  - `ADM-NXT-29.1` 쿠키 설정 오류가 즉시 던져진다

</details>

<details>
<summary><strong><code>ADM-NXT-67</code></strong> <code>[unit]</code> <code>path</code>와 <code>id</code>·<code>locale</code>을 섞어 보내거나 필수 쿼리가 비어 있으면 세션 조회와 초안 모드 활성화 없이 <code>400</code>으로 거절한다</summary>

- **전제**: 유효한 세션을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다. 유효한 UUID `id = "11111111-1111-4111-8111-111111111111"`을 사용한다
- **행동**: `?path=/posts/a&id=<id>&locale=ko`, `?path=/posts/a&locale=ko`, `?id=<id>`, `?locale=ko`, `?id=&locale=ko`, `?id=<id>&locale=` 여섯 가지 요청을 각각 호출한다
- **결과**:
  - `ADM-NXT-67.1` 여섯 요청 모두 응답 상태가 `400`이고 `cache-control`에 `"no-store"`가 포함된다
  - `ADM-NXT-67.2` `monti.session.get`, `monti.entries.get`, `draftMode().enable()`이 모두 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-68</code></strong> <code>[unit]</code> <code>id</code>와 <code>locale</code> 진입 시 세션이 없거나 유효하지 않으면 글 조회나 초안 모드 활성화 없이 <code>401</code>로 거절한다</summary>

- **전제**: `{ admin: null }`을 돌려주는 `monti`로 `adminRoute(monti)`를 만들었다
- **행동**: 쿠키 없는 요청과 만료 쿠키 요청으로 `GET https://site.example/api/preview?id=11111111-1111-4111-8111-111111111111&locale=ko`를 호출한다
- **결과**:
  - `ADM-NXT-68.1` 두 요청 모두 응답 상태가 `401`이고 `cache-control`에 `"no-store"`가 포함된다
  - `ADM-NXT-68.2` `monti.entries.get`과 `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-69</code></strong> <code>[unit]</code> 글이 없거나 해당 컬렉션에 <code>preview</code>가 설정되지 않았으면 초안 모드를 켜지 않고 <code>404</code>로 거절한다</summary>

- **전제**: 유효한 세션이 있고, ① `entries.get`이 `NOT_FOUND`를 던지는 경우, ② 글 컬렉션이 `preview`에 없는 경우, ③ 글 컬렉션 이름이 `"toString"` 같은 프로토타입 키인 경우를 준비했다
- **행동**: 세 경우 각각 `GET https://site.example/api/preview?id=<id>&locale=ko`를 호출한다
- **결과**:
  - `ADM-NXT-69.1` 세 경우 모두 응답 상태가 `404`이고 `cache-control`에 `"no-store"`가 포함된다
  - `ADM-NXT-69.2` `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-70</code></strong> <code>[unit]</code> 슬러그 누락·점 세그먼트·빈 결과·외부 주소·미리보기 자기참조 경로는 초안 모드를 켜지 않고 <code>400</code>으로 거절한다</summary>

- **전제**: 유효한 세션이 있고, ① `"/posts/:slug"` 패턴에서 초안 `slug`가 `null`인 경우, ② `"/:locale/posts/:slug"` 패턴에서 `locale`이 `".."` 또는 `"."`인 경우, ③ `preview` 함수가 `null`을 반환한 경우, ④ 함수가 `"https://evil.example/x"`를 반환한 경우, ⑤ 함수가 `"/api/preview?path=/"`, `"/api/preview/exit"`, `"/api//preview/exit"`, 또는 정규화 시 `"/api/preview"`가 되는 `"/x/../api/preview"`를 반환한 경우를 준비했다
- **행동**: 각 경우마다 `GET https://site.example/api/preview?id=<id>&locale=<locale>`을 호출한다
- **결과**:
  - `ADM-NXT-70.1` 모든 경우에서 응답 상태가 `400`이고 `cache-control`에 `"no-store"`가 포함된다
  - `ADM-NXT-70.2` `draftMode().enable()`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-71</code></strong> <code>[unit]</code> <code>entries.get</code> 조회 오류나 <code>preview</code> 함수 예외가 나면 알맞은 상태 코드로 응답하고 내부 원문을 숨긴 채 초안 모드를 켜지 않는다</summary>

- **전제**: 유효한 세션이 있고, ① `entries.get`이 잘못된 UUID로 `MontiError("BAD_REQUEST", ...)`를 던지는 경우, ② `entries.get`이 `new Error("secret-db-err")`를 던지는 경우, ③ `config.preview.post`가 `new Error("secret-preview-boom")`을 던지는 경우를 준비했다
- **행동**: 세 경우 각각 `Cookie: monti_session=valid-token` 헤더로 `GET https://site.example/api/preview?id=<id>&locale=ko`를 호출한다
- **결과**:
  - `ADM-NXT-71.1` ①은 응답 상태가 `400`이고 `cache-control`에 `"no-store"`가 포함된다
  - `ADM-NXT-71.2` ②와 ③은 응답 상태가 `500`, 본문에 `"secret-db-err"`·`"secret-preview-boom"`이 포함되지 않으며 `cache-control`에 `"no-store"`가 포함된다
  - `ADM-NXT-71.3` 세 경우 모두 `draftMode().enable()`이 호출되지 않는다

</details>

---

## 2. 초안 미리보기 판별과 미리보기 막대 (`isDraftPreview`, `PreviewBar`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-NXT-30</code></strong> <code>[unit]</code> 초안 모드가 꺼져 있으면 쿠키나 세션을 조회하지 않고 발행본 보기를 돌려준다</summary>

- **전제**: `draftMode().isEnabled`가 `false`이고, 호출 횟수를 기록하는 `cookies()`와 `monti.session.get`이 준비되어 있다
- **행동**: `isDraftPreview(monti)`를 호출한다
- **결과**:
  - `ADM-NXT-30.1` 반환값이 `false`이다
  - `ADM-NXT-30.2` `cookies()`가 호출되지 않는다
  - `ADM-NXT-30.3` `monti.session.get`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-31</code></strong> <code>[unit]</code> 초안 모드가 켜져 있고 유효한 관리자 세션 쿠키가 있으면 초안 보기를 돌려준다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이고, `cookies()`에 `custom_sess=valid-tok`이 들어 있으며 `monti.session.get`이 관리자를 돌려준다
- **행동**: `isDraftPreview(monti, { cookieName: "custom_sess" })`를 호출한다
- **결과**:
  - `ADM-NXT-31.1` `monti.session.get({ token: "valid-tok" })`이 호출된다
  - `ADM-NXT-31.2` 반환값이 `true`이다

</details>

<details>
<summary><strong><code>ADM-NXT-32</code></strong> <code>[unit]</code> 초안 모드가 꺼져 있으면 미리보기 막대는 아무것도 그리지 않고 쿠키를 읽지 않는다</summary>

- **전제**: `draftMode().isEnabled`가 `false`이고, 호출 횟수를 기록하는 `cookies()`가 준비되어 있다
- **행동**: `await PreviewBar()`를 호출한다
- **결과**:
  - `ADM-NXT-32.1` 반환값이 `null`이다
  - `ADM-NXT-32.2` `cookies()`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-33</code></strong> <code>[unit]</code> 초안 모드가 켜져 있으면 미리보기 막대가 검색 차단 메타 태그와 비프리페치 종료 링크를 그린다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이고, 전역 `fetch` 호출 횟수를 기록하고 있다
- **행동**: `await PreviewBar({ apiPath: "/cms/api/", labels: { preview: "초안 미리보기", exit: "미리보기 끝내기" } })`를 호출한다
- **결과**:
  - `ADM-NXT-33.1` 반환 트리에 `name="robots"`, `content="noindex, nofollow"`인 `<meta>` 요소가 포함된다
  - `ADM-NXT-33.2` 반환 트리에 `@monti-cms/ui/preview-bar`의 `PreviewBanner`가 `label="초안 미리보기"`, `exitLabel="미리보기 끝내기"`, `exitHref="/cms/api/preview/exit"`로 포함된다
  - `ADM-NXT-33.3` `PreviewBanner`가 일반 `<a>` 요소(`href="/cms/api/preview/exit"`)를 반환한다
  - `ADM-NXT-33.4` 렌더 중 전역 `fetch`가 호출되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-NXT-34</code></strong> <code>[unit]</code> 초안 모드가 켜져 있어도 세션 쿠키가 없으면 세션을 조회하지 않고 초안 보기를 차단한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이고, `cookies()`에 `monti_session` 쿠키가 없다
- **행동**: `isDraftPreview(monti)`를 호출한다
- **결과**:
  - `ADM-NXT-34.1` 반환값이 `false`이다
  - `ADM-NXT-34.2` `monti.session.get`이 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-35</code></strong> <code>[unit]</code> 초안 모드가 켜져 있어도 세션이 만료되었으면 초안을 보여주지 않는다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이고, 쿠키 `monti_session=expired`가 있으나 `monti.session.get`이 `{ admin: null }`을 돌려준다
- **행동**: `isDraftPreview(monti)`를 호출한다
- **결과**:
  - `ADM-NXT-35.1` 반환값이 `false`이다

</details>

<details>
<summary><strong><code>ADM-NXT-36</code></strong> <code>[unit]</code> 초안 미리보기 판별 중 세션 조회가 실패하면 발행본 보기로 안전하게 차단한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이고, 쿠키 `monti_session=tok`이 있으나 `monti.session.get`이 오류를 던진다
- **행동**: `isDraftPreview(monti)`를 호출한다
- **결과**:
  - `ADM-NXT-36.1` 예외를 던지지 않고 `false`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-NXT-37</code></strong> <code>[unit]</code> 미리보기 막대에 외부 출처 API 경로를 넘기면 거절한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이다
- **행동**: `PreviewBar({ apiPath: "https://evil.example/api" })`를 호출한다
- **결과**:
  - `ADM-NXT-37.1` 안전하지 않은 API 경로 오류로 거절된다

</details>

<details>
<summary><strong><code>ADM-NXT-38</code></strong> <code>[unit]</code> 미리보기 막대에 쿼리 문자열이 붙은 API 경로를 넘기면 거절한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이다
- **행동**: `PreviewBar({ apiPath: "/api?x=1" })`를 호출한다
- **결과**:
  - `ADM-NXT-38.1` 안전하지 않은 API 경로 오류로 거절된다

</details>

<details>
<summary><strong><code>ADM-NXT-39</code></strong> <code>[unit]</code> 미리보기 막대에 프로토콜 상대 API 경로를 넘기면 거절한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이다
- **행동**: `PreviewBar({ apiPath: "//evil.example/api" })`를 호출한다
- **결과**:
  - `ADM-NXT-39.1` 안전하지 않은 API 경로 오류로 거절된다

</details>

<details>
<summary><strong><code>ADM-NXT-40</code></strong> <code>[unit]</code> 미리보기 막대에 해시가 붙은 API 경로를 넘기면 거절한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이다
- **행동**: `PreviewBar({ apiPath: "/api#frag" })`를 호출한다
- **결과**:
  - `ADM-NXT-40.1` 안전하지 않은 API 경로 오류로 거절된다

</details>

<details>
<summary><strong><code>ADM-NXT-41</code></strong> <code>[unit]</code> 미리보기 막대에 역슬래시가 포함된 API 경로를 넘기면 거절한다</summary>

- **전제**: `draftMode().isEnabled`가 `true`이다
- **행동**: `PreviewBar({ apiPath: "/\\evil.example/api" })`를 호출한다
- **결과**:
  - `ADM-NXT-41.1` 안전하지 않은 API 경로 오류로 거절된다

</details>

---

## 3. 캐시 재검증 (`refreshSite`, `attachNextRevalidation`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-NXT-42</code></strong> <code>[unit]</code> 사이트 전체 재검증을 호출하면 즉시 한 번 재검증하고 정착 시간 뒤에 한 번 더 재검증한다</summary>

- **전제**: 가짜 타이머가 켜져 있고 `revalidatePath` 스파이와 예약된 콜백을 보관하는 `after` 스파이가 준비되어 있다
- **행동**: `refreshSite({ settleMs: 2000 })`를 호출한다
- **결과**:
  - `ADM-NXT-42.1` 호출 직후 `revalidatePath("/", "layout")`이 1회 호출된다
  - `ADM-NXT-42.2` `after`에 비동기 작업이 1회 등록된다
  - `ADM-NXT-42.3` 예약된 `after` 콜백을 실행하고 타이머를 `1999ms` 진행시킨 시점에는 `revalidatePath("/", "layout")`이 여전히 1회뿐이다
  - `ADM-NXT-42.4` 나머지 `1ms`를 진행시켜 총 `2000ms`가 지나면 `revalidatePath("/", "layout")`이 총 2회 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-43</code></strong> <code>[unit]</code> 글 발행처럼 공개 화면이 바뀌는 쓰기 이벤트가 오면 사이트 캐시를 재검증한다</summary>

- **전제**: 이벤트 리스너를 등록할 수 있는 `monti`에 `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "entries.publish", input: { id: "e-1" }, output: { id: "e-1" } }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-43.1` `revalidatePath("/", "layout")`이 즉시 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-44</code></strong> <code>[unit]</code> 여러 글의 폴더를 옮기는 수정 이벤트가 오면 사이트 캐시를 재검증한다</summary>

- **전제**: `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "entries.update", input: { ids: ["e-1"], folder_id: "f-1" }, output: [] }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-44.1` `revalidatePath("/", "layout")`이 즉시 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-45</code></strong> <code>[unit]</code> 글 하나를 최상위 폴더로 옮기는 수정 이벤트가 와도 사이트 캐시를 재검증한다</summary>

- **전제**: `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "entries.update", input: { id: "e-1", folder_id: null }, output: { id: "e-1" } }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-45.1` `revalidatePath("/", "layout")`이 즉시 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-46</code></strong> <code>[unit]</code> 커스텀 재검증 함수를 지정하면 응답 이후 작업 안에서 이벤트를 전달한다</summary>

- **전제**: `refresh` 스파이와 `after` 스파이를 준비하고 `attachNextRevalidation(monti, { refresh })`를 연결했다
- **행동**: `{ operation: "entries.publish", input: { id: "e-1" }, output: { id: "e-1" } }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-46.1` 기본 `revalidatePath`는 호출되지 않는다
  - `ADM-NXT-46.2` `after`에 등록된 콜백을 실행하기 전에는 `refresh`가 호출되지 않는다
  - `ADM-NXT-46.3` `after`에 등록된 콜백을 실행하면 `refresh`가 해당 이벤트 객체로 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-47</code></strong> <code>[unit]</code> 커스텀 재검증 함수에는 기본 제외 목록에 있는 폴더 변경 이벤트도 필터 없이 전달한다</summary>

- **전제**: `refresh` 스파이와 `after` 스파이를 준비하고 `attachNextRevalidation(monti, { refresh })`를 연결했다
- **행동**: `{ operation: "folders.update", input: { id: "f-1", name: "새 폴더" }, output: { id: "f-1" } }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-47.1` `after`에 등록된 콜백을 실행하면 `refresh`가 해당 `folders.update` 이벤트 객체로 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-48</code></strong> <code>[unit]</code> 테스트용 플러그인의 쓰기 이벤트가 와도 기본적으로 사이트 캐시를 재검증한다</summary>

- **전제**: 테스트용 플러그인 작업 `"plugin.publishHook"` 이벤트를 받을 수 있도록 `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "plugin.publishHook", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-48.1` `revalidatePath("/", "layout")`이 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-49</code></strong> <code>[unit]</code> 캐시 재검증 구독을 해제하면 이후 쓰기 이벤트에는 반응하지 않는다</summary>

- **전제**: `const unsubscribe = attachNextRevalidation(monti)`로 구독한 뒤 `unsubscribe()`를 호출했다
- **행동**: `{ operation: "entries.publish", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-49.1` `revalidatePath`가 호출되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-NXT-50</code></strong> <code>[unit]</code> 폴더 이동 없이 초안 내용만 바꾸는 글 수정 이벤트는 캐시를 재검증하지 않는다</summary>

- **전제**: `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "entries.update", input: { id: "e-1", fields: { title: "초안" } }, output: { id: "e-1" } }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-50.1` `revalidatePath`가 호출되지 않는다
  - `ADM-NXT-50.2` `after`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-51</code></strong> <code>[unit]</code> 기본 재검증 모드에서는 폴더 수정 이벤트가 와도 캐시를 재검증하지 않는다</summary>

- **전제**: `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "folders.update", input: { id: "f-1", name: "새 폴더" }, output: { id: "f-1" } }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-51.1` `revalidatePath`가 호출되지 않는다
  - `ADM-NXT-51.2` `after`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-52</code></strong> <code>[unit]</code> 기본 재검증 모드에서는 API 키 삭제 이벤트가 와도 캐시를 재검증하지 않는다</summary>

- **전제**: `attachNextRevalidation(monti)`를 연결했다
- **행동**: `{ operation: "keys.delete", input: { id: "k-1" }, output: undefined }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-52.1` `revalidatePath`가 호출되지 않는다
  - `ADM-NXT-52.2` `after`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-79</code></strong> <code>[unit]</code> 기본 재검증 모드에서는 인박스 작업 5종 이벤트가 와도 캐시를 재검증하지 않는다</summary>

- **전제**: `attachNextRevalidation(monti)`를 연결했다
- **행동**: `inbox.create`, `inbox.update`, `inbox.delete`, `inbox.promote`, `inbox.fetchLink` 다섯 이벤트를 각각 발행한다
- **결과**:
  - `ADM-NXT-79.1` 다섯 이벤트 모두 `revalidatePath`가 호출되지 않는다
  - `ADM-NXT-79.2` 다섯 이벤트 모두 `after`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-80</code></strong> <code>[unit]</code> 커스텀 재검증 함수에는 기본 제외 목록에 있는 인박스 작업 5종 이벤트도 필터 없이 전달된다</summary>

- **전제**: `attachNextRevalidation(monti, { refresh })`를 연결했다
- **행동**: `inbox.create`, `inbox.update`, `inbox.delete`, `inbox.promote`, `inbox.fetchLink` 다섯 이벤트를 각각 발행하고 예약된 `after` 콜백을 실행한다
- **결과**:
  - `ADM-NXT-80.1` `revalidatePath`가 호출되지 않는다
  - `ADM-NXT-80.2` 다섯 이벤트가 모두 순서대로 `refresh`에 전달된다

</details>

<details>
<summary><strong><code>ADM-NXT-53</code></strong> <code>[unit]</code> 정착 지연을 0으로 주면 추가 예약을 건너뛰고 즉시 재검증만 실행한다</summary>

- **전제**: `revalidatePath` 스파이와 `after` 스파이가 준비되어 있다
- **행동**: `refreshSite({ settleMs: 0 })`를 호출한다
- **결과**:
  - `ADM-NXT-53.1` `revalidatePath("/", "layout")`이 1회 호출된다
  - `ADM-NXT-53.2` `after`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-54</code></strong> <code>[unit]</code> 정착 지연에 음수를 주면 즉시 거절한다</summary>

- **전제**: 없음
- **행동**: `refreshSite({ settleMs: -1 })`을 호출한다
- **결과**:
  - `ADM-NXT-54.1` 잘못된 `settleMs` 오류가 던져진다
  - `ADM-NXT-54.2` `revalidatePath`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-55</code></strong> <code>[unit]</code> 정착 지연에 유한하지 않은 숫자를 주면 즉시 거절한다</summary>

- **전제**: 없음
- **행동**: `refreshSite({ settleMs: Number.NaN })`을 호출한다
- **결과**:
  - `ADM-NXT-55.1` 잘못된 `settleMs` 오류가 던져진다
  - `ADM-NXT-55.2` `revalidatePath`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-56</code></strong> <code>[unit]</code> 정착 지연에 무한대를 주면 즉시 거절한다</summary>

- **전제**: 없음
- **행동**: `refreshSite({ settleMs: Number.POSITIVE_INFINITY })`를 호출한다
- **결과**:
  - `ADM-NXT-56.1` 잘못된 `settleMs` 오류가 던져진다
  - `ADM-NXT-56.2` `revalidatePath`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-57</code></strong> <code>[unit]</code> 요청 컨텍스트 밖에서 after 예약이 실패해도 즉시 재검증을 유지하고 예외를 던지지 않는다</summary>

- **전제**: `after`가 요청 컨텍스트 없음 오류를 던지도록 설정했다
- **행동**: `refreshSite()`를 호출한다
- **결과**:
  - `ADM-NXT-57.1` 예외를 던지지 않고 정상 반환한다
  - `ADM-NXT-57.2` `revalidatePath("/", "layout")`이 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-58</code></strong> <code>[unit]</code> 요청 컨텍스트 밖에서 기본 재검증 자체가 실패해도 오류 콜백으로 알리고 이벤트 흐름을 깨뜨리지 않는다</summary>

- **전제**: `revalidatePath`가 요청 컨텍스트 없음 오류를 던지도록 설정하고 `attachNextRevalidation(monti, { onError })`를 연결했다
- **행동**: `{ operation: "entries.publish", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-58.1` `onError`가 실패한 오류와 이벤트 객체로 호출된다
  - `ADM-NXT-58.2` 이벤트 리스너가 예외를 던지지 않고 정상 완료된다

</details>

<details>
<summary><strong><code>ADM-NXT-59</code></strong> <code>[unit]</code> 지연 정착 재검증이 실패해도 오류 콜백으로 알리고 처리되지 않은 거부를 남기지 않는다</summary>

- **전제**: 가짜 타이머가 켜져 있고, `revalidatePath`가 첫 호출은 성공하고 두 번째 호출에서 오류를 던지며 `attachNextRevalidation(monti, { settleMs: 2000, onError })`를 연결했다
- **행동**: `{ operation: "entries.publish", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-59.1` `after`에 등록된 콜백을 실행해 `2000ms` 진행시키면 `onError`가 두 번째 호출의 오류와 이벤트 객체로 호출된다
  - `ADM-NXT-59.2` `after` 콜백이 처리되지 않은 거부 없이 정상 완료된다

</details>

<details>
<summary><strong><code>ADM-NXT-60</code></strong> <code>[unit]</code> 요청 컨텍스트 밖에서 커스텀 재검증이 실행되면 after 없이 바로 함수를 호출한다</summary>

- **전제**: `after`가 요청 컨텍스트 없음 오류를 던지도록 설정하고 `attachNextRevalidation(monti, { refresh })`를 연결했다
- **행동**: `{ operation: "entries.publish", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-60.1` `refresh`가 해당 이벤트로 1회 호출된다

</details>

<details>
<summary><strong><code>ADM-NXT-61</code></strong> <code>[unit]</code> 커스텀 재검증과 비동기 오류 콜백이 모두 실패해도 이벤트 구독 흐름을 깨뜨리지 않는다</summary>

- **전제**: `refresh`가 오류를 던지고 `onError`도 거절되는 Promise를 반환하도록 `attachNextRevalidation(monti, { refresh, onError })`를 연결했다
- **행동**: `{ operation: "entries.publish", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-61.1` `after` 콜백을 실행하면 `onError`가 `refresh`의 오류와 이벤트 객체로 호출된다
  - `ADM-NXT-61.2` 리스너와 `after` 콜백이 처리되지 않은 거부 없이 정상 완료된다

</details>

<details>
<summary><strong><code>ADM-NXT-62</code></strong> <code>[unit]</code> 커스텀 재검증 실패 뒤 오류 콜백이 동기 예외를 던져도 이벤트 구독 흐름을 깨뜨리지 않는다</summary>

- **전제**: `refresh`가 오류를 던지고 `onError`도 동기적으로 예외를 던지도록 `attachNextRevalidation(monti, { refresh, onError })`를 연결했다
- **행동**: `{ operation: "entries.publish", input: {}, output: {} }` 이벤트를 발행한다
- **결과**:
  - `ADM-NXT-62.1` `after` 콜백을 실행하면 `onError`가 `refresh`의 오류와 이벤트 객체로 호출된다
  - `ADM-NXT-62.2` 리스너와 `after` 콜백이 예외나 처리되지 않은 거부 없이 정상 완료된다

</details>

---

## 4. 관리자 페이지 컴포넌트 (`AdminPage`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-NXT-63</code></strong> <code>[unit]</code> 관리자 페이지는 검색 차단 메타 태그, 첫 그림 전 화면 모드 스크립트, 직렬화 옵션을 받은 기본 클라이언트 앱을 렌더링한다</summary>

- **전제**: `baseUrl="/cms/api"`, `basePath="/cms"`, `credentials="include"`가 준비되어 있다
- **행동**: `AdminPage({ baseUrl: "/cms/api", basePath: "/cms", credentials: "include" })`를 호출한다
- **결과**:
  - `ADM-NXT-63.1` 반환 트리에 `name="robots"`, `content="noindex, nofollow"`인 `<meta>` 요소가 포함된다
  - `ADM-NXT-63.2` 반환 트리에서 `screenModeScript()`를 담은 `<script>` 요소가 클라이언트 앱보다 먼저 배치된다
  - `ADM-NXT-63.3` 반환 트리의 기본 클라이언트 앱 요소가 `{ baseUrl: "/cms/api", basePath: "/cms", credentials: "include" }` props만 정확히 받는다

</details>

<details>
<summary><strong><code>ADM-NXT-64</code></strong> <code>[unit]</code> 플러그인을 쓰는 사이트가 클라이언트 자식을 넘기면 기본 앱 대신 그 자식을 메타 태그와 스크립트 뒤에 렌더링한다</summary>

- **전제**: 플러그인을 연결한 커스텀 클라이언트 요소 `customAdmin`이 준비되어 있다
- **행동**: `AdminPage({ children: customAdmin })`을 호출한다
- **결과**:
  - `ADM-NXT-64.1` 반환 트리에 `name="robots"`, `content="noindex, nofollow"`인 `<meta>` 요소와 `screenModeScript()` `<script>` 요소가 포함된다
  - `ADM-NXT-64.2` 기본 클라이언트 앱 대신 전달한 `customAdmin`이 스크립트 뒤에 그대로 배치된다

</details>

<details>
<summary><strong><code>ADM-NXT-72</code></strong> <code>[unit]</code> Next.js App Router에서 <code>app/admin/[[...path]]/page.tsx</code>와 <code>app/admin/api/[...path]/route.ts</code>를 함께 두면 화면 URL 직접 요청은 관리자 페이지로, <code>/admin/api/session</code>은 API 핸들러로 매칭된다</summary>

- **전제**: 설치된 Next.js App Router 앱에 `app/admin/[[...path]]/page.tsx`(`AdminPage`)와 `app/admin/api/[...path]/route.ts`(`adminRoute(monti, { basePath: "/admin/api" })`)가 함께 배치되어 있다
- **행동**: `GET /admin`, `GET /admin/media`, `GET /admin/api/session`을 각각 요청한다
- **결과**:
  - `ADM-NXT-72.1` `GET /admin`과 `GET /admin/media`는 `200` HTML 응답으로 관리자 페이지(`noindex, nofollow` 메타 태그와 `screenModeScript()` 포함)를 반환한다
  - `ADM-NXT-72.2` `GET /admin/api/session`은 catch-all 페이지가 아니라 `adminRoute` 핸들러로 매칭되어 `200` JSON 세션 응답을 반환한다

</details>

---

## 5. 플러그인 자동 연결 (`@monti-cms/admin/next/config`: `prepareAdminPlugins` · `withMonti`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-NXT-73</code></strong> <code>[unit]</code> <code>prepareAdminPlugins</code>는 <code>monti.config.ts</code>의 <code>plugins</code>에서 실제로 해석되는 <code>./admin</code>·<code>./admin.css</code>만 등록 순서대로 찾아 <code>.monti/admin-plugins.ts</code>와 <code>.monti/admin.css</code>를 생성하고, 플러그인이 제거되면 생성 파일에서도 제거한다</summary>

- **전제**: 임시 프로젝트의 `node_modules`에 플러그인 패키지 7종(① `./admin`·`./admin.css` 문자열 export이며 `./package.json` 미노출; ② `./admin`만 ESM 조건부 `{ import: "..." }` export; ③ 서버 전용 `./admin` 없음; ④ `./admin`이 최상위 `null`로 차단됨; ⑤ `./admin`이 `{ import: null, default: "..." }`이고 `./admin.css`가 `{ style: null, default: "..." }`로 선택 조건에서 차단됨; ⑥ `./admin`과 `./admin.css`가 모두 `require` 전용 `{ require: "..." }`; ⑦ `./admin`과 `./admin.css`가 각각 `{ import: "..." }`, `{ style: "..." }`인 패키지)이 설치되어 있고, `monti.config.ts`가 7종을 모두 등록(①은 2회 중복)했다
- **행동**: ① 첫 설정으로 `prepareAdminPlugins`를 호출해 생성 파일과 모듈의 `adminPlugins` export 구성을 확인한 뒤, ② `monti.config.ts`에서 ①과 ⑦을 제거하고 `prepareAdminPlugins`를 다시 호출한다
- **결과**:
  - `ADM-NXT-73.1` 첫 실행에서 `.monti/admin-plugins.ts`에 ①·②·⑦의 default import만 등록 순서대로 1회씩 포함되고 ③·④·⑤·⑥은 제외되며, 해당 순서대로 구성된 `adminPlugins` 배열을 named·default export로 내보낸다
  - `ADM-NXT-73.2` 첫 실행에서 `.monti/admin.css`에 `@import "@monti-cms/admin/base.css";` 뒤에 ①·⑦의 `@import "<pkg>/admin.css";`만 포함되고 ⑤·⑥의 CSS는 제외된다
  - `ADM-NXT-73.3` 두 번째 실행에서 ①·⑦이 제거되어 `.monti/admin-plugins.ts`에는 ②만 남고, `.monti/admin.css`에는 `@import "@monti-cms/admin/base.css";`만 남는다

</details>

<details>
<summary><strong><code>ADM-NXT-74</code></strong> <code>[unit]</code> <code>withMonti</code>는 객체·동기 함수·비동기 함수 <code>NextConfig</code>를 보존한 채 <code>.monti</code> 파일을 준비하고 예약 별칭·<code>webpack</code> alias·<code>transpilePackages</code>(<code>serverExternalPackages</code> 제외)를 병합한다</summary>

- **전제**: `./admin`·`./admin.css`를 내보내는 플러그인 2종(`pkg-a`, `pkg-b`)이 등록된 프로젝트와, ① 객체형 `NextConfig`, ② 동기 함수형 `NextConfig`, ③ 기존 `turbopack.resolveAlias`(일반 사용자 별칭과 예약 키 `@monti-cms/admin/plugins` 충돌 포함)·`transpilePackages`·`serverExternalPackages: ["pkg-a"]`(자동 추가 대상인 발견 플러그인)·`webpack` 콜백을 가진 비동기 함수형 `NextConfig`가 준비되어 있다
- **행동**: 세 형태의 `NextConfig` 각각에 `withMonti(userConfig, { cwd })`를 적용해 `await wrapped("phase-development-server", { defaultConfig: {} })`를 호출하고, 비동기 함수형 결과의 `webpack` 훅도 기존 `resolve.alias`가 있는 설정으로 실행한다
- **결과**:
  - `ADM-NXT-74.1` 객체·동기 함수·비동기 함수 `NextConfig` 모두 정상 평가되며 `.monti/admin-plugins.ts`와 `.monti/admin.css`가 생성된다
  - `ADM-NXT-74.2` `turbopack.resolveAlias`에 기존 일반 사용자 별칭은 유지되면서 두 예약 키 `"@monti-cms/admin/plugins": "./.monti/admin-plugins.ts"`와 `"@monti-cms/admin/styles.css": "./.monti/admin.css"`가 Monti 경로로 설정된다
  - `ADM-NXT-74.3` 반환된 `webpack` 훅이 사용자 `webpack` 훅을 먼저 실행한 뒤 기존 `resolve.alias`를 유지하며 두 진입점의 절대 경로 alias를 설정한다
  - `ADM-NXT-74.4` `transpilePackages`에 기존 사용자 항목이 유지되고 `@monti-cms/admin`·`@monti-cms/ui`·`pkg-b`가 중복 없이 포함되되, `serverExternalPackages`에 들어 있는 발견 플러그인 `pkg-a`는 `transpilePackages`에 추가되지 않는다

</details>

<details>
<summary><strong><code>ADM-NXT-76</code></strong> <code>[unit]</code> 실제 Next.js App Router 앱에서 <code>@monti-cms/admin/next/config</code>의 <code>withMonti</code>와 <code>&lt;AdminPage /&gt;</code>만 연결하면 Turbopack과 <code>--webpack</code> 모두에서 수동 래퍼·수동 CSS·수동 <code>transpilePackages</code> 없이 플러그인 UI와 스타일이 렌더링되고, 배포 <code>node_modules</code>에서도 Node가 설정 진입점을 직접 로드한다</summary>

- **전제**: Node에서 직접 실행되는 `next.config.mjs`가 `@monti-cms/admin/next/config`의 `withMonti()`만 적용(수동 `transpilePackages` 없음)하고, `postcss.config.mjs`에 `@tailwindcss/postcss`가 설정되어 있으며, `app/api/[...path]/route.ts`가 인증된 관리자 세션·스키마·설정·목록 응답을 돌려주어 `SessionGuard`를 통과시킨다. `monti.config.ts`에는 `node_modules/`에 격리 설치된 플러그인 패키지(앱 코드나 `@monti-cms/admin` 어디에도 등장하지 않는 고유 텍스트와 고유 Tailwind 유틸리티 클래스를 `./admin` 페이지 또는 상태 줄 팝업 컴포넌트에 담고 `./admin.css`에 `@source ".";`만 선언)가 등록되어 있다. `app/admin/layout.tsx`는 `@monti-cms/admin/styles.css`만 import하고 `app/admin/[[...path]]/page.tsx`는 `<AdminPage />`만 렌더링한다(별도 `admin.tsx`·`admin.css` 없음). 또한 심볼릭 링크가 아닌 실제 `node_modules/@monti-cms/admin` 복사본이 준비되어 있다
- **행동**: ① 기본 Turbopack 서버와 ② `--webpack` 서버에서 각각 실제 브라우저(Playwright Chromium)로 `/admin`에 진입한 뒤 해당 플러그인 페이지로 이동하거나 상태 줄 팝업을 열어 렌더된 DOM과 계산된 CSS 스타일을 확인하고, ③ 별도 Node 자식 프로세스에서 심볼릭 링크가 아닌 실제 `node_modules/@monti-cms/admin` 복사본의 `@monti-cms/admin/next/config` 진입점을 직접 동적 `import`하며 로드된 모듈 목록을 감시한다
- **결과**:
  - `ADM-NXT-76.1` 기본 Turbopack에서 `withMonti`가 `.monti/admin-plugins.ts`·`.monti/admin.css`를 생성하고, 브라우저에서 플러그인 페이지(또는 팝업)를 열었을 때 플러그인 UI 요소가 실제로 렌더링되며 플러그인 `./admin.css`의 `@source`로만 발견되는 유틸리티 스타일이 해당 요소의 `getComputedStyle`에 적용된다
  - `ADM-NXT-76.2` `--webpack` 모드에서도 동일하게 플러그인 UI 요소가 실제로 렌더링되고 플러그인 `./admin.css`의 `@source` 유틸리티 스타일이 해당 요소에 적용된다
  - `ADM-NXT-76.3` 심볼릭 링크가 아닌 실제 `node_modules/@monti-cms/admin`의 `@monti-cms/admin/next/config` 진입점이 Node의 `node_modules` 타입 스트리핑 없이 직접 로드되어 `withMonti`·`prepareAdminPlugins` 함수를 내보내고, `next`·`react`·관리자 화면 모듈을 전혀 로드하지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-NXT-75</code></strong> <code>[unit]</code> <code>prepareAdminPlugins</code>는 안전하지 않은 <code>plugin.name</code> 코드 인젝션을 차단하고, 프로젝트 밖·심볼릭 링크 <code>outDir</code>/출력 파일을 거절하며, 무변경 재쓰기 생략과 별도 프로세스 동시 실행 시 JS·CSS 쌍 일관성을 보장한다</summary>

- **전제**: 정상 플러그인 1개와 인젝션·경로 이탈·미설치 이름(`"../evil"`, `"foo\"; process.exit(1);//"`, `"pkg\n@import 'x'"`, `"inline-local-hook"`)이 섞인 `monti.config.ts`가 있고, 서로 다른 JS(`./admin`)와 서로 다른 CSS(`./admin.css`)를 각각 생성하는 플러그인 A·B를 따로 등록한 두 설정 파일이 준비되어 있다
- **행동**: ① `prepareAdminPlugins`를 실행해 생성 파일의 `mtime`을 과거 시각으로 바꾼 뒤 같은 설정으로 한 번 더 실행하고, ② `outDir`을 상대 이탈(`"../outside"`), 외부 절대 경로, 외부 심볼릭 링크 폴더, 외부 심볼릭 링크를 조상으로 둔 미생성 하위 경로(`"link-out/nested"`), 그리고 내부 출력 파일(`admin-plugins.ts`)이 외부 심볼릭 링크인 상태로 각각 호출하며, ③ 별도 Node 자식 프로세스 둘이 같은 `outDir`에 대해 설정 A와 설정 B로 `prepareAdminPlugins`를 동시에 실행한다
- **결과**:
  - `ADM-NXT-75.1` 생성된 `.monti/admin-plugins.ts`와 `.monti/admin.css`에 인젝션·경로 이탈·미설치 이름이 전혀 포함되지 않고 정상 플러그인만 포함된다
  - `ADM-NXT-75.2` 동일한 설정으로 두 번째 실행했을 때 두 파일의 `mtime`이 바뀌지 않는다
  - `ADM-NXT-75.3` 프로젝트 루트를 벗어나는 `outDir`(상대 이탈·외부 절대 경로·심볼릭 링크 폴더·심볼릭 링크 조상)과 외부 심볼릭 링크 출력 파일 모두 대상 밖에 파일을 쓰지 않고 오류를 던진다
  - `ADM-NXT-75.4` 두 자식 프로세스가 모두 종료 코드 `0`으로 완료되고, 완료 뒤 디스크의 `admin-plugins.ts`와 `admin.css`는 반드시 같은 설정(둘 다 플러그인 A만 또는 둘 다 플러그인 B만)의 쌍으로 일치한다

</details>

<details>
<summary><strong><code>ADM-NXT-77</code></strong> <code>[unit]</code> 프로젝트 루트에 <code>monti.blocks.tsx</code> 또는 <code>monti.blocks.ts</code>가 있으면 <code>prepareAdminPlugins</code>와 <code>withMonti</code>가 <code>.monti/admin-blocks.ts</code>와 <code>@monti-cms/admin/blocks</code> 별칭을 자동 연결하고, 소스 삭제 시 이전 생성물을 정리하며 심볼릭 링크를 거절한다</summary>

- **전제**: ① named export(`blocks`, `marks`, `components`, `editorComponents`, `editorMarks`, `codeEditor`)의 `monti.blocks.tsx`(및 다른 `codeEditor`를 담은 `default` export 포함)와 `monti.blocks.ts`가 모두 있는 프로젝트, ② `default` export 객체(`codeEditor` 포함)만 있는 `monti.blocks.ts` 프로젝트, ③ 블록 파일이 없는 프로젝트, ④ 프로젝트 밖을 가리키는 심볼릭 링크 `monti.blocks.tsx` 프로젝트, ⑤ 출력 파일 `.monti/admin-blocks.ts`가 외부 심볼릭 링크인 프로젝트가 준비되어 있다
- **행동**: 각 프로젝트에서 `prepareAdminPlugins({ cwd })`와 `withMonti({}, { cwd })("phase-development-server", { defaultConfig: {} })`를 실행하고, ①·②에서 생성된 `.monti/admin-blocks.ts`를 동적 `import`해 기본 내보내기를 확인하며, ①에서는 무변경 재실행 `mtime` 확인과 `monti.blocks.tsx`·`.ts` 삭제 후 재실행 정리를 함께 확인한다
- **결과**:
  - `ADM-NXT-77.1` ①에서는 `.tsx`를 우선 선택해 `prepareAdminPlugins`가 `blocks: "monti.blocks.tsx"`를 반환하고, 생성된 `.monti/admin-blocks.ts`의 기본 내보내기가 `blocks`·`marks`·`components`·`editorComponents`·`editorMarks`·`codeEditor`(named 우선)를 모두 전달하며, 무변경 재실행 시 `mtime`이 바뀌지 않는다
  - `ADM-NXT-77.2` ②에서는 `prepareAdminPlugins`가 `blocks: "monti.blocks.ts"`를 반환하고 생성된 `.monti/admin-blocks.ts`의 기본 내보내기가 `codeEditor`를 포함한 모든 항목을 전달하며, ①·②의 `withMonti` 결과에 `turbopack.resolveAlias["@monti-cms/admin/blocks"]`·`webpack` alias와 `transpilePackages`의 `"@monti-cms/blocks"`가 설정된다
  - `ADM-NXT-77.3` ③에서는 `.monti/admin-blocks.ts`를 생성하지 않고 반환 객체에 `blocks` 키가 없으며 `@monti-cms/admin/blocks` 별칭을 추가하지 않는다. ①에서 소스 파일을 삭제한 뒤 다시 실행하면 남아 있던 `.monti/admin-blocks.ts`가 제거된다
  - `ADM-NXT-77.4` ④의 외부 심볼릭 링크 입력과 ⑤의 외부 심볼릭 링크 출력 `.monti/admin-blocks.ts`는 모두 오류를 던져 거절한다

</details>

<details>
<summary><strong><code>ADM-NXT-78</code></strong> <code>[unit]</code> 실제 Next.js 앱에서 <code>monti.blocks.tsx</code>와 <code>&lt;AdminPage /&gt;</code>만 두면 기본 2줄 연결로 코드 블록 편집기·코드 마크·코드 링크 진단이 모두 동작하고, 코드 마크를 제외한 부분 구성에서도 원시 펜스 저장이 안전하게 통과한다</summary>

- **전제**: `withMonti()`와 `<AdminPage />`만 연결된 Next.js App Router 앱에서 ① 기본 2줄 구성(`monti.config.ts`에 `blocks`·`marks`, 루트 `monti.blocks.tsx`에 `export * from "@monti-cms/blocks/admin"` — 본문에 `callout` 블록, `color` 마크, 끊긴 `codeRef`가 걸린 문단, 원시 `@char tooltip` 지시자가 들어 있는 `codeBlock` `"// @char tooltip {6-10} text=\"설명\"\nconst name = 1;"` 포함), ② 부분 마크 구성(양쪽에 `marks: [tooltip, color]`만 등록 — 본문에 `callout` 블록, `color` 마크, 같은 원시 `@char tooltip` `codeBlock`만 포함하고 미등록 `codeRef`는 제외)이 준비되어 있다
- **행동**: Turbopack 개발 서버에서 실제 브라우저(Playwright Chromium)로 `/admin/c/posts/<id>`를 열어 ① 기본 2줄 구성에서 `callout`·`color`·`codeEditor`·끊긴 `codeRef` 진단(`확인할 일`)과 서식 막대 `코드 연결` 액션을 확인하고 해당 원시 펜스 `codeBlock`의 지시자 뒤 `"const"`를 선택해 `bold`를 걸어 저장하며, ② 부분 마크 구성에서 같은 원시 펜스 `codeBlock`에 줄 효과를 적용해 저장한다
- **결과**:
  - `ADM-NXT-78.1` ① 기본 2줄 구성만으로 `<AdminPage />` 본문에 `callout`이 `editorComponents.callout`으로, `color`가 `components.color`로, `codeBlock`이 `codeEditor.Editor`로 그려지고, 끊긴 `codeRef`가 `확인할 일` 경고에 표시되며 서식 막대 `코드 연결` 클릭 시 `CodeLinkBanner`가 열리고, 원시 `@char tooltip` 펜스의 첫 구조화 저장 시 지시자 줄이 제거된 정제 오프셋에 맞춰 `"const"`의 `bold`와 `"name"`의 `codeTip({ text: "설명" })`이 모두 보존되어 서버 검증을 통과해 저장된다
  - `ADM-NXT-78.2` ② 부분 마크 구성(`[tooltip, color]`)에서는 원시 `@char tooltip` 펜스의 첫 구조화 저장 시 미등록 `codeTip` 마크만 안전하게 제외되어 서버 검증을 통과해 저장된다

</details>
