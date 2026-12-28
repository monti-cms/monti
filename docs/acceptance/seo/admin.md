# `@monti-cms/seo/admin` 관리자 UI 인수 조건

[`docs/refactor/seo.md`](../../refactor/seo.md) 2~3절의 `@monti-cms/seo/admin` 플러그인 인수 조건이다. 순수 계산은 Node `unit` 테스트로, 상태 줄 팝업 화면은 Playwright Chromium 브라우저 테스트(`*.browser.test.tsx`)로 검증한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 플러그인 등록 (`createSeoAdminPlugin`) | `name: "seo"`, 편집기 상태 줄 `SEO` 미리보기 팝업(`statusBar`), 글쓰기 진단(`diagnoseEntry`)을 등록하고 커스텀 `limits`·`follows`를 반영한다 | SEO 필드가 없는 컬렉션이나 편집기 밖 화면에서는 상태 줄 버튼·진단 모두 숨김, 잘못된 `limits` 거절(`code === "BAD_REQUEST"` 브라우저 안전 오류, `@monti-cms/core` 런타임 미의존) |
| 글쓰기 진단 (`diagnoseEntry`) | 제목·설명 권장 길이 초과, 잘못된 `seo_canonical`, `seo_noindex` 활성 상태를 `확인할 일` 진단으로 보고하고 해당 필드로 연결한다 | 프로토타입 상속 값·비문자열 값 안전 무시, 권장 길이 이하·유효 `canonical` 시 오경고 없음 |
| 상태 줄 미리보기 팝업 (`SeoPreview`) | 실제 편집 입력으로 바뀐 저장 전 초안(`context.draft.fields`) 기준으로 검색 결과·공유 카드 미리보기와 `noindex` 배지를 실시간 표시하고, `api.resource("media").get({ id }, { signal })`로 `seo_image`·폴백 `cover` UUID를 불러온다 | 이미지 미지정 시 미디어 조회 생략, ID 변경·해제·팝업 닫기 시 진행 중 `AbortSignal` 중단 및 취소 무시 대역의 늦은 응답 차단, 비이미지/위험 URL `<img>` 미렌더, 조회 실패 시 이전 이미지 제거·원문·비밀값 비노출, `ko`/`en` 전환 |

---

## 1. 플러그인 등록과 글쓰기 진단 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>SEO-ADM-1</code></strong> `createSeoAdminPlugin`은 `name: "seo"` 플러그인을 반환하고, SEO 필드가 있는 컬렉션의 편집 화면에서만 상태 줄 미리보기 단추를 표시하며 잘못된 `limits`를 거절한다</summary>

- **전제**: `seoFields()`를 포함한 `posts` 컬렉션 스키마와 SEO 필드가 없는 `tags` 컬렉션 스키마가 있다
- **행동**: 기본 내보내기 플러그인의 `statusBar[0].when`을 ① `posts` 편집 화면(`screen: "editor"`), ② `posts` 목록 화면(`screen: "list"`), ③ `tags` 편집 화면(`screen: "editor"`) 맥락으로 각각 호출하고, ④ 잘못된 `limits: { title: 0 }`으로 `createSeoAdminPlugin`을 호출한다
- **결과**:
  - `SEO-ADM-1.1` 플러그인의 `name`이 `"seo"`이고 `statusBar` 1개와 `diagnoseEntry`를 가진다
  - `SEO-ADM-1.2` `when`은 `posts` 편집 화면에서만 `true`를 돌려주고 `posts` 목록 화면과 `tags` 편집 화면에서는 `false`를 돌려준다
  - `SEO-ADM-1.3` 잘못된 `limits`로 `createSeoAdminPlugin`을 호출하면 `code === "BAD_REQUEST"` 속성을 가진 `Error`를 던진다(`@monti-cms/core` 런타임 미사용)

</details>

<details>
<summary><strong><code>SEO-ADM-2</code></strong> `diagnoseEntry`는 권장 길이(커스텀 `limits`·`follows` 포함)를 넘긴 제목·설명, 잘못된 `seo_canonical`, 활성화된 `seo_noindex`를 각 필드 대상 진단으로 반환한다</summary>

- **전제**: `seoFields()`가 포함된 컬렉션의 초안에 61자 `seo_title`, 161자 `seo_description`, `"javascript:alert(1)"` `seo_canonical`, `seo_noindex: true`가 들어 있고, 커스텀 `createSeoAdminPlugin({ limits: { title: 20 }, follows: { title: "headline" } })`도 준비되어 있다
- **행동**: 기본 플러그인으로 위 초안과 유효한 초안(`seo_canonical: "https://site.example/post"`, `seo_noindex: false`)을 각각 진단하고, 커스텀 플러그인으로 `headline`이 25자인 초안을 진단한다
- **결과**:
  - `SEO-ADM-2.1` 첫 호출에서 `seo_title`·`seo_description`·`seo_canonical` 경고(`tone: "warning"`) 3건과 `seo_noindex` 안내(`tone: "neutral"`) 1건이 각 필드 `target: { kind: "field", id }`와 함께 반환된다
  - `SEO-ADM-2.2` 유효한 초안 호출에서는 진단 배열이 비어 있다
  - `SEO-ADM-2.3` 커스텀 `limits`·`follows` 플러그인은 `headline` 25자에 대해 `target: { kind: "field", id: "seo_title" }` 경고를 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SEO-ADM-3</code></strong> `diagnoseEntry`는 SEO 필드가 없는 컬렉션·프로토타입 상속 값·비문자열 값에서 예외 없이 안전하게 동작하고, `seo_title`·`seo_description`이 비어 있으면 폴백 필드의 길이도 검사한다</summary>

- **전제**: ① SEO 필드가 없는 `tags` 컬렉션, ② `seo_title`이 비어 있고 폴백 `title`이 65자인 `posts` 컬렉션, ③ 자체 속성이 전혀 없는 `Object.create({ seo_title: "가".repeat(70), seo_canonical: "javascript:bad", seo_noindex: true })` `posts` 컬렉션, ④ 자체 속성에 `seo_canonical: 123`·`seo_noindex: "true"` 등 비정상 타입이 들어 있는 별도 `posts` 컬렉션이 있다
- **행동**: 네 맥락에 `diagnoseEntry`를 호출한다
- **결과**:
  - `SEO-ADM-3.1` `tags` 컬렉션에서는 빈 배열을 반환한다
  - `SEO-ADM-3.2` 폴백 `title`이 65자인 `posts`에서는 `target: { kind: "field", id: "seo_title" }` 경고를 반환한다
  - `SEO-ADM-3.3` 순수 프로토타입 상속 입력(③)과 비정상 타입 자체 속성 입력(④) 모두 예외를 던지지 않고 빈 배열을 반환한다

</details>

---

## 2. 상태 줄 SEO 미리보기 팝업 (`[browser]`)

### 핵심 요구사항

<details>
<summary><strong><code>SEO-ADM-4</code></strong> 상태 줄을 통해 열린 SEO 팝업은 편집 화면의 실시간 입력 변경과 폴백·`noindex` 상태를 검색 결과와 공유 카드로 즉시 반영한다</summary>

- **전제**: 편집 입력(`seo_title`, `seo_description`, `seo_noindex`)과 `StatusBarFloating`(또는 상태 줄 팝업 호스트)이 같은 편집 초안 상태(`title: "폴백 제목"`, `summary: "폴백 요약"`, `seo_title: ""`, `seo_description: ""`, `seo_noindex: false`)를 공유하는 브라우저 하네스와, 커스텀 `createSeoAdminPlugin({ follows: { title: "headline", description: "excerpt" } })` 팝업이 준비되어 있다
- **행동**: ① 기본 플러그인의 상태 줄에서 SEO 팝업을 열어 폴백 표시를 확인한 뒤 실제 사용자 입력으로 `seo_title`에 `"검색 전용 제목"`, `seo_description`에 `"검색 전용 설명"`을 입력하고 `seo_noindex`를 켜고, ② 커스텀 `follows` 플러그인으로 `headline: "커스텀 제목"`, `excerpt: "커스텀 요약"` 초안을 열어 확인한다
- **결과**:
  - `SEO-ADM-4.1` 처음에는 `"폴백 제목"`과 `"폴백 요약"`이 검색 결과·공유 카드 미리보기에 표시되고 `noindex` 안내는 표시되지 않는다
  - `SEO-ADM-4.2` 편집 입력을 바꾸면 열린 팝업에 `"검색 전용 제목"`, `"검색 전용 설명"`과 검색 제외(`noindex`) 안내가 즉시 반영된다
  - `SEO-ADM-4.3` 커스텀 `follows` 플러그인 팝업은 `"커스텀 제목"`과 `"커스텀 요약"`을 폴백으로 표시한다

</details>

<details>
<summary><strong><code>SEO-ADM-5</code></strong> 공유 이미지 UUID(`seo_image` 또는 폴백 `cover`)가 있으면 `api.resource("media").get({ id }, { signal })`로 이미지를 불러와 공유 카드에 표시하고, 없거나 비이미지·위험 URL이면 `<img>`를 그리지 않는다</summary>

- **전제**: 유효한 UUID 둘(`IMG_SEO = "00000000-0000-4000-8000-000000000001"`, `IMG_COVER = "00000000-0000-4000-8000-000000000002"`)과 ① 이미지 없는 초안, ② `seo_image`가 비어 있고 `cover: IMG_COVER`인 초안, ③ `seo_image: IMG_SEO`에 대해 `{ id: IMG_SEO, mime_type: "image/png", url: "https://cdn.example/card.png", filename: "card.png" }`를 돌려주는 대역, ④ `mime_type: "application/pdf"` 또는 위험한 `url`(`"javascript:alert(1)"`, `"https://"`, `"\n/bad.png"`)을 돌려주는 대역이 준비되어 있다
- **행동**: 네 경우를 차례로 열어 `media.get` 호출 인자와 `<img>` 렌더링 여부를 확인한다
- **결과**:
  - `SEO-ADM-5.1` 이미지 UUID가 없으면 `media.get`이 호출되지 않고 `<img>`가 렌더링되지 않는다
  - `SEO-ADM-5.2` `seo_image`가 비어 있으면 폴백 `cover` UUID로, `seo_image`가 있으면 `seo_image` UUID로 `media.get({ id }, { signal })`이 호출되고 유효한 이미지 URL의 `<img>`가 표시된다
  - `SEO-ADM-5.3` 비이미지(`application/pdf`)나 위험한 URL(`javascript:`, `"https://"`, 제어 문자 포함)이면 `<img>`가 렌더링되지 않는다

</details>

<details>
<summary><strong><code>SEO-ADM-7</code></strong> 관리자 표시 언어(`api.language`)가 영어이면 팝업의 라벨과 안내 문구가 영어로 표시된다</summary>

- **전제**: `api.language`가 `"en"`이고 `seo_noindex: true`인 `posts` 편집 맥락이 준비되어 있다
- **행동**: 상태 줄 SEO 팝업을 연다
- **결과**:
  - `SEO-ADM-7.1` 검색·공유 미리보기 제목과 검색 제외 안내가 영어 문구로 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>SEO-ADM-6</code></strong> 공유 이미지가 바뀌거나 해제되거나 팝업이 닫힐 때 이전 요청의 `AbortSignal`을 중단하고 늦은 응답을 무시하며, 조회 실패 시 이전 이미지를 치우고 원문 오류나 비밀값을 노출하지 않는다</summary>

- **전제**: `AbortSignal` 중단을 기록하되 스스로 reject하지 않고 수동 완료할 수 있는 `media.get` 대역이 준비되어 있고, `IMG_OLD`·`IMG_NEW`·`IMG_BAD`·`IMG_PENDING` 유효 UUID 4개가 있다
- **행동**: ① `IMG_OLD` 요청 보류 중 `IMG_NEW`로 바꿔 `new.png`를 먼저 완료한 뒤 `IMG_OLD`(`old.png`)를 뒤늦게 완료하고, ② 이어서 `IMG_BAD`로 바꿔 `"secret-token-xyz"`와 상세 오류를 담은 거부로 실패시키며, ③ `IMG_PENDING` 요청 보류 중 이미지를 비워(`null`) 중단을 확인한 뒤 취소 무시 대역의 `IMG_PENDING`을 수동 완료하고, ④ 다시 `IMG_PENDING` 요청 보류 중 팝업을 닫아(언마운트) 중단을 확인한 뒤 해당 요청도 수동 완료한다
- **결과**:
  - `SEO-ADM-6.1` `IMG_NEW` 전환, 이미지 해제(`null`), 팝업 닫기(언마운트) 세 경우 모두 직전 진행 중 요청에 전달된 `AbortSignal`이 중단된다
  - `SEO-ADM-6.2` 취소 신호를 무시하고 뒤늦게 도착한 `IMG_OLD`(`old.png`) 응답은 버려져 `"https://cdn.example/new.png"`가 유지되고, 이미지 해제(`null`)·팝업 닫기 이후 뒤늦게 도착한 `IMG_PENDING` 응답도 `<img>`를 다시 띄우거나 오류를 내지 않는다
  - `SEO-ADM-6.3` `IMG_BAD` 조회 실패 시 이전에 표시되던 `"new.png"` `<img>`가 사라지고 팝업은 정상 유지되며 DOM 어디에도 `"secret-token-xyz"`나 원문 오류 메시지가 노출되지 않는다

</details>
