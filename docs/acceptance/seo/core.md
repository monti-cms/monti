# `@monti-cms/seo` 코어·메타데이터 인수 조건

[`docs/refactor/seo.md`](../../refactor/seo.md) 1~2절의 루트 엔트리(`@monti-cms/seo`) 인수 조건이다. 모든 조건은 Node `unit` 테스트로 검증한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 필드 프리셋 (`seoFields`) | 일반 코어 `FieldSchema` 5종(`seo_title`, `seo_description`, `seo_image`, `seo_canonical`, `seo_noindex`)을 한국어·영어로 생성하고 `snapshotOf` 스키마 검증을 통과한다 | `<= 0`·비정수·`NaN`·`Infinity` 권장 길이 거절(`MontiError("BAD_REQUEST")`), 저장 차단 `max` 미설정 |
| SEO 값 읽기 (`seoOf`) | `entry.fields`의 SEO 값을 읽고 비어 있으면 `follows`(`title`·`summary`·`cover`)로 폴백하며 단일 미디어 UUID로 공유 이미지를 해석한다 | 위험 URL(`javascript:`·`data:`·`//`·불완전 `https://`·제어 문자·탭/개행·내부 공백·`\`) 제외, 프로토타입 상속 유효 문자열/불리언 무시, 비불리언 `seo_noindex`의 엄격한 `false` |
| 메타데이터 (`pageMetadata`) | Next.js `Metadata`에 대입 가능한 객체(`title`, `description`, `alternates`, `robots`, `openGraph`, `twitter`)를 생성한다 | 비정규(`canonical` 덮어쓰기)·`noindex`·자체 경로 없음·필터링 후 유효 번역 0건 시 `languages` 생략, 위험 URL 및 금지 로케일 키(`__proto__`·`constructor`·`prototype`·`Object.prototype` 속성명) 차단 |
| 서버 플러그인 (`seo`) | `monti.config.ts`의 `plugins`에 등록할 `name: "@monti-cms/seo"` 마커 플러그인을 반환하며 `prepareAdminPlugins`가 `./admin`·`./admin.css`를 자동 연결한다 | DB 마이그레이션·임의 서버 작업 미등록 |

> **공통 계약**:
> - **안전한 URL (`canonical`, `path`, 번역 `path`, 이미지 `src` 공통)**:
>   - 원문에 ASCII 제어 문자(`<= 0x1f`, `0x7f` — `\t`, `\r`, `\n` 포함)나 `\`가 하나라도 있으면 앞뒤에 있더라도 거절한다.
>   - 앞뒤 일반 공백(`" "`)만 제거한 뒤 빈 문자열이거나 내부에 일반 공백(`" "`)이 남아 있으면 거절한다.
>   - 허용 형식은 ① `/`로 시작하되 `//`로 시작하지 않고 기준 출처로 해석한 `URL`의 출처가 동일한 내부 경로, 또는 ② `new URL(...)`로 정상 파싱되고 프로토콜이 `http:`·`https:`이며 호스트명이 비어 있지 않은 절대 URL뿐이다(`"https://"`, `"javascript:..."`, `"data:..."`, `"//evil.example/x"` 등 거절).
> - **프로토타입·로케일 키 격리**: `entry.fields`는 `Object.hasOwn`으로 자체 속성만 읽는다(프로토타입에 상속된 유효 문자열이나 `seo_noindex: true`도 무시). `pageMetadata`의 `locale`과 `translations[].locale`은 제어 문자 없는 비어 있지 않은 문자열이며 `"__proto__"`, `"constructor"`, `"prototype"` 및 `Object.prototype` 속성명(`"toString"`, `"valueOf"` 등)이 아닌 키만 허용하고, `alternates.languages` 생성 시 `Object.prototype`을 오염시키지 않는다.

---

## 1. 필드 프리셋과 서버 마커 (`seoFields` · `seo`)

### 핵심 요구사항

<details>
<summary><strong><code>SEO-1</code></strong> `seoFields`는 코어 `snapshotOf` 검증을 통과하는 일반 스키마 필드 5종을 한국어·영어와 사용자 `limits`·`follows`에 맞춰 생성한다</summary>

- **전제**: 기본 옵션(`seoFields()`)과 커스텀 옵션(`seoFields({ language: "en", limits: { title: 50, description: 140 }, follows: { description: "excerpt", image: "hero" } })`)이 준비되어 있다
- **행동**: 두 옵션으로 각각 `seoFields`를 호출하고, 반환 필드를 `posts` 컬렉션 `fields`에 펼쳐 `@monti-cms/core`의 `snapshotOf`에 통과시킨다
- **결과**:
  - `SEO-1.1` 기본 호출이 `seo_title`(`text`), `seo_description`(`text`), `seo_image`(단건 `media`, `many` 미설정), `seo_canonical`(`text`), `seo_noindex`(`boolean`) 5개 필드를 한국어 라벨과 함께 반환한다
  - `SEO-1.2` `seo_title`과 `seo_description`에는 저장을 막는 `max` 제약이 없고, `snapshotOf`가 오류 없이 `seo_image` 단건 미디어 열과 `seo_noindex` 불리언 열을 포함한 스냅샷을 생성한다
  - `SEO-1.3` 커스텀 호출은 영어 라벨과 함께 설명에 커스텀 길이(`50`, `140`)와 폴백 필드 이름(`excerpt`, `hero`)을 반영한다

</details>

<details>
<summary><strong><code>SEO-8</code></strong> `seo()`는 `name: "@monti-cms/seo"` 마커 플러그인을 반환하고 `prepareAdminPlugins`가 실제 패키지의 `./admin`과 `./admin.css`를 자동 연결한다</summary>

- **전제**: `plugins: [seo()]`를 등록한 임시 프로젝트 설정과 `@monti-cms/seo` 실제 패키지가 준비되어 있다
- **행동**: `seo()`의 반환 객체를 확인한 뒤, `@monti-cms/admin/next/prepare`의 `prepareAdminPlugins`를 해당 프로젝트에 실행한다
- **결과**:
  - `SEO-8.1` `seo()` 반환 객체의 `name`이 `"@monti-cms/seo"`이며 별도 DB 마이그레이션이나 서버 작업을 추가하지 않는다
  - `SEO-8.2` `prepareAdminPlugins`가 생성한 `.monti/admin-plugins.ts`에 `"@monti-cms/seo/admin"`이, `.monti/admin.css`에 `"@monti-cms/seo/admin.css"`가 포함된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SEO-2</code></strong> `seoFields`는 0 이하·비정수·`NaN`·`Infinity` 권장 길이를 `BAD_REQUEST` 오류로 거절한다</summary>

- **전제**: 잘못된 `limits` 후보(`{ title: 0 }`, `{ title: -10 }`, `{ title: 12.5 }`, `{ description: Number.NaN }`, `{ description: Number.POSITIVE_INFINITY }`)가 있다
- **행동**: 각 후보로 `seoFields({ limits })`를 호출한다
- **결과**:
  - `SEO-2.1` 모든 잘못된 `limits` 호출이 `code === "BAD_REQUEST"`인 `MontiError`를 던진다

</details>

---

## 2. 엔트리 SEO 읽기 (`seoOf`)

### 핵심 요구사항

<details>
<summary><strong><code>SEO-3</code></strong> `seoOf`는 명시적 SEO 필드를 우선 읽고 비어 있으면 `follows` 필드로 폴백하며 단일 미디어 UUID로 공유 이미지를 해석한다</summary>

- **전제**: 유효한 미디어 UUID 셋(`MEDIA_SEO`, `MEDIA_COVER`, `MEDIA_HERO`)과 ① 명시적 SEO 값(`seo_title`, `seo_description`, `seo_image: MEDIA_SEO`, `seo_canonical: " https://origin.example/p "`, `seo_noindex: true`)과 서로 다른 폴백 값(`title: "폴백 제목"`, `summary: "폴백 요약"`, `cover: MEDIA_COVER`)이 함께 들어 있는 글, ② SEO 필드는 비어 있고 기본 폴백 필드(`title`, `summary`, `cover: MEDIA_COVER`)만 채워진 글, ③ 커스텀 `follows: { title: "headline", description: "excerpt", image: "hero" }` 대상 필드(`headline`, `excerpt`, `hero: MEDIA_HERO`)만 채워진 글, ④ UUID를 `{ src, width, height, alt }`로 바꾸는 `media` 해석기가 준비되어 있다
- **행동**: 세 글에 각각 `seoOf`를 호출한다(③은 커스텀 `follows` 옵션 전달, ②는 `media` 미전달·`null` 반환도 함께 확인)
- **결과**:
  - `SEO-3.1` 첫 글에서는 폴백 값(`title`·`summary`·`cover`)이 아니라 앞뒤 일반 공백이 정리된 명시적 `seo_title`·`seo_description`·`seo_canonical`, `imageId: MEDIA_SEO`, 해석된 `image`, `noindex: true`를 우선 반환한다
  - `SEO-3.2` 둘째 글에서는 기본 폴백 필드(`title`·`summary`·`cover`)의 값이, 셋째 글에서는 커스텀 `follows`(`headline`·`excerpt`·`hero`)의 `title`·`description`·`imageId: MEDIA_HERO`·해석된 `image`와 `noindex: false`가 반환되고 빈 `canonical`은 생략된다
  - `SEO-3.3` `media` 옵션을 넘기지 않거나 해석기가 `null`을 반환해도 `imageId`는 유지되고 `image`는 생략된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SEO-4</code></strong> `seoOf`는 위험한 `canonical`·이미지 URL과 프로토타입 상속 속성·비불리언 `seo_noindex`를 안전하게 차단한다</summary>

- **전제**: ① `seo_image: MEDIA_SEO`(유효 UUID)와 `seo_canonical`에 잘못된 값들(`"javascript:alert(1)"`, `"//evil.example/x"`, `"data:text/html,x"`, `"https://"`, `"\t/posts/a"`, `"/ok\nSet-Cookie: a=1"`, `"https://exa mple.com/a"`)이 들어 있고 `media`가 위험 `src`(`"javascript:alert(1)"`, `"https://"`, `"\n/img.png"`)를 돌려주는 글, ② 자체 속성이 전혀 없는 `Object.create({ title: "상속 제목", seo_title: "상속 SEO 제목", seo_description: "상속 설명", seo_image: MEDIA_COVER, seo_noindex: true })` 글, ③ 자체 속성에 비불리언 `seo_noindex: "noindex"`·`1`이 들어 있는 별도 글이 있다
- **행동**: 세 글에 각각 `seoOf`를 호출한다
- **결과**:
  - `SEO-4.1` 첫 글에서 `media` 조회기가 `MEDIA_SEO`로 호출되더라도 잘못된 `canonical`과 잘못된 `image.src`는 모두 `undefined`로 제외된다
  - `SEO-4.2` 둘째 글(자체 속성 없음)에서 프로토타입 상속 `title`·`seo_title`·`seo_description`·`seo_image`·`seo_noindex`가 모두 무시되어 `title: ""`, `description: undefined`, `imageId: undefined`, `noindex: false`가 된다
  - `SEO-4.3` 셋째 글에서 불리언 `true`가 아닌 자체 `seo_noindex` 값(`"noindex"`, `1`)은 `noindex: false`로 처리된다

</details>

---

## 3. 페이지 메타데이터 생성 (`pageMetadata`)

### 핵심 요구사항

<details>
<summary><strong><code>SEO-5</code></strong> `pageMetadata`는 Next.js `Metadata`에 대입 가능한 제목·설명·대표 주소·다국어 `hreflang`·OpenGraph·Twitter 카드 메타데이터를 생성한다</summary>

- **전제**: ① `locale: "ko"`, `path: "/posts/hello"`, `translations: [{ locale: "en", path: "/en/posts/hello" }]`, 이미지(`src`, `width`, `height`, `alt`)와 설명이 포함된 글과 ② 이미지가 없고 author `canonical: "https://origin.example/hello"`가 지정된 글이 있다
- **행동**: 두 글에 `pageMetadata`를 호출하고 반환형을 Next.js `Metadata` 타입에 대입해 확인한다
- **결과**:
  - `SEO-5.1` 첫 글은 최상위 `title`·`description`, `alternates: { canonical: "/posts/hello", languages: { ko: "/posts/hello", en: "/en/posts/hello" } }`, `openGraph`(`title`, `description`, `url: "/posts/hello"`, `images: [{ url, width, height, alt }]`), `twitter`(`card: "summary_large_image"`, `title`, `description`, `images: [{ url, width, height, alt }]`)가 입력 값과 일치하고 `robots`는 생략된다
  - `SEO-5.2` 둘째 글은 최상위 `title`·`description`이 입력값을 그대로 유지하고, `alternates.canonical`과 `openGraph.url`에는 `"https://origin.example/hello"`가 들어가며, 이미지가 없으므로 `openGraph.images`·`twitter.images`가 생략되고 `twitter`에 `card: "summary"`와 `title`·`description`을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SEO-6</code></strong> `pageMetadata`는 비정규(`canonical` 덮어쓰기)·`noindex`·자체 경로 없음·유효 번역 없음 상태에서는 `alternates.languages`를 생략하고 `noindex` 시 `robots: { index: false }`를 설정한다</summary>

- **전제**: 각 사례는 검증할 생략 사유 한 가지만 빼고 나머지 `languages` 생성 조건(`locale: "ko"`, 유효 자체 `path: "/posts/a"`, `noindex: false`, 유효 번역 `[{ locale: "en", path: "/en/posts/a" }]`)을 모두 충족한다 — ① 별도 유효 `canonical: "https://origin.example/a"` 지정, ② `noindex: true`, ③ `path` 없음(`null`·`undefined`), ④ `translations: []`
- **행동**: 네 경우 각각에 `pageMetadata`를 호출한다
- **결과**:
  - `SEO-6.1` 네 경우 모두 `alternates.languages`가 포함되지 않는다
  - `SEO-6.2` `noindex: true`인 경우에만 `robots: { index: false }`가 포함된다

</details>

<details>
<summary><strong><code>SEO-7</code></strong> `pageMetadata`는 위험한 주소·이미지 URL과 금지 로케일 키를 제외하고, 잘못된 `canonical`은 무시해 유효한 자체 `path`로 폴백하며, 필터링 뒤 유효 번역이 0건이면 `languages`를 생략한다</summary>

- **전제**: ① `path: "//evil.example/p"`, `canonical: "javascript:alert(1)"`, `image: { src: "data:image/svg+xml,<svg/>" }`인 입력, ② `locale: "ko"`, `path: "/posts/a"`, 잘못된 `canonical: "https://"`, 안전한 번역(`en: "/en/posts/a"`)과 위험 번역(`ja: "\t/ja/a"`, `fr: "javascript:x"`)·금지 로케일 키(`__proto__`, `constructor`, `prototype`, `toString`)가 섞인 입력, ③ 유효한 자체 `path: "/posts/a"`·`noindex: false`·정상 번역(`en: "/en/posts/a"`)을 두고 자체 `locale`만 금지 키 4종(`__proto__`, `constructor`, `prototype`, `toString`) 각각인 입력 4건과, ④ 유효한 자체 `locale: "ko"`·유효한 자체 `path: "/posts/a"`·`noindex: false`에 모든 번역이 위험 경로·금지 키로 걸러져 유효 번역이 0건이 되는 입력이 있다
- **행동**: 모든 입력에 `pageMetadata`를 호출한다
- **결과**:
  - `SEO-7.1` 첫 입력에서는 `alternates`, `openGraph.url`, `openGraph.images`, `twitter.images`가 모두 생략되고 `twitter.card`가 `"summary"`가 된다
  - `SEO-7.2` 둘째 입력에서는 잘못된 `canonical`이 무시되어 `alternates.canonical`과 `openGraph.url`이 `"/posts/a"`로 폴백하고, `alternates.languages`에 안전한 `ko`·`en`만 남으며 금지 로케일 키는 제외되고 `Object.prototype`이 오염되지 않는다
  - `SEO-7.3` 셋째 입력 4건(금지 자체 `locale` 4종 각각, 정상 번역 있음)과 넷째 입력(유효 `locale: "ko"`, 필터링 뒤 유효 번역 0건) 모두에서 `alternates.languages`가 생략된다

</details>
