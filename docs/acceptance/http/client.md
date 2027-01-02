# `client/` 인수 조건

[`docs/refactor/http.md`](../../refactor/http.md) 6절(`@monti-cms/http/client` 공개 API·요청 매핑·직렬화·오류 규약)의 인수 조건이다. 단위 조건은 커스텀 `fetch`로 요청·응답 계약을 검증하고, 종단간 조건은 실제 PostgreSQL + `startMonti` + `createHttpHandler`로 검증한다.

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 요청 매핑과 직렬화 (`request`) | `list`·`get`·`create`·`update`·`delete`, 고유 액션(`<action>`), `dryRun`을 REST 메서드·경로(`/:id`)·쿼리·JSON 본문으로 바꿔 요청한다. 실수로 `await client`나 `JSON.stringify(client.entries)`를 해도 요청을 보내지 않는다 | 빈 `id`·`.`·`..`, 서버가 복원 못 하는 쿼리 배열(빈 배열·`null`/객체/중첩 배열), `.` 포함 키·`dryRun` 키·금지 키(`__proto__` 등)·순환 참조, JSON으로 못 만드는 본문 시 요청 전 `BAD_REQUEST` |
| 옵션과 응답 처리 (`client`) | `baseUrl` 정리, 쿠키 전송 설정(기본 `"same-origin"`), 기본·호출별 헤더 병합, 동시 요청 격리, JSON 성공 응답과 빈 응답(`204`) 처리, 서버 오류 JSON의 `HttpClientError` 변환을 수행한다 | `?`·`#`가 붙은 `baseUrl` 생성 거절, 취소·네트워크 오류 그대로 전파(재시도 없음), 비표준·HTML 오류의 상태별 코드 변환(원문·비밀번호 비노출), 깨진 `200` JSON 시 `INVALID_RESPONSE` |
| 서버 핸들러 종단간 연결 (`integration`) | 실제 `createHttpHandler(monti)`에 메모리 `fetch`로 연결해 쿠키 로그인·로그아웃, 중첩 필터 목록, `dryRun` 수정, 플러그인 고유 액션, 서버 도메인 오류 전달을 검증한다 | 미인증 `401`, 중복 슬러그 `409` 등 서버 오류가 같은 상태와 코드의 `HttpClientError`로 전달, 발행·취소의 검토 버전 누락/형식 오류 `400 BAD_REQUEST` 및 불일치 `409 CONFLICT` 그대로 전달 |

> **공통 계약**: `client/`가 `@monti-cms/core` 런타임 값·`routing/`·`handler/`를 import하지 않는 규칙은 `.dependency-cruiser.cjs`로 자동 검증한다. 실패 시 클라이언트는 요청을 자동으로 다시 보내지 않는다.

---

## 1. 요청 매핑과 직렬화 (`request`)

### 핵심 요구사항

<details>
<summary><strong><code>HTTP-CLI-1</code></strong> 목록을 조회하면 필터·페이지 조건을 쿼리 문자열로 붙여 GET 요청한다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ collection: "posts", folder_id: null, limit: 20, publication: ["draft", "changed"], where: { views: { from: 10 }, featured: { eq: true } }, search: undefined }` 입력으로 `entries.list`를 호출한다
- **결과**:
  - `HTTP-CLI-1.1` 요청 메서드가 `"GET"`이다
  - `HTTP-CLI-1.2` 요청 경로가 `"/api/entries"`이다
  - `HTTP-CLI-1.3` 요청 본문과 `content-type` 헤더가 없다
  - `HTTP-CLI-1.4` 스칼라와 중첩 객체가 `collection=posts`, `folder_id=null`, `limit=20`, `where.views.from=10`, `where.featured.eq=true`로 직렬화된다
  - `HTTP-CLI-1.5` 배열 `publication`이 같은 키 반복(`["draft", "changed"]`)으로 직렬화된다
  - `HTTP-CLI-1.6` 값이 `undefined`인 `search` 키는 쿼리에 포함되지 않는다

</details>

<details>
<summary><strong><code>HTTP-CLI-2</code></strong> <code>schema</code>·<code>config</code>처럼 하나뿐인 리소스는 <code>id</code> 없이 <code>GET /api/&lt;리소스&gt;</code>로 조회한다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: 입력 없이 `schema.get()`을 호출한다
- **결과**:
  - `HTTP-CLI-2.1` 요청 메서드가 `"GET"`이다
  - `HTTP-CLI-2.2` 요청 URL이 쿼리 없는 `"/api/schema"`이다
  - `HTTP-CLI-2.3` 요청 본문과 `content-type` 헤더가 없다

</details>

<details>
<summary><strong><code>HTTP-CLI-3</code></strong> <code>id</code>로 항목 하나를 조회하면 <code>GET /api/&lt;리소스&gt;/&lt;id&gt;</code>로 보내고 나머지 옵션만 쿼리로 붙인다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ id: "a/b c", locale: "ko" }`로 `entries.get`을 호출한다
- **결과**:
  - `HTTP-CLI-3.1` 요청 메서드가 `"GET"`이다
  - `HTTP-CLI-3.2` 요청 경로가 `"/api/entries/a%2Fb%20c"`이다
  - `HTTP-CLI-3.3` 쿼리에 `locale=ko`만 들어 있고 `id`는 없다

</details>

<details>
<summary><strong><code>HTTP-CLI-4</code></strong> <code>id</code>로 항목 하나를 수정하면 <code>PATCH /api/&lt;리소스&gt;/&lt;id&gt;</code>로 보내고 바꿀 내용만 본문에 담는다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ id: "a/b c", fields: { title: "새 제목" } }`로 `entries.update`를 호출한다
- **결과**:
  - `HTTP-CLI-4.1` 요청 메서드가 `"PATCH"`이다
  - `HTTP-CLI-4.2` 요청 URL이 `"/api/entries/a%2Fb%20c"`이다
  - `HTTP-CLI-4.3` `content-type` 헤더가 `"application/json"`이다
  - `HTTP-CLI-4.4` 요청 본문 JSON이 `{ fields: { title: "새 제목" } }`이고 `id` 키가 없다

</details>

<details>
<summary><strong><code>HTTP-CLI-5</code></strong> <code>id</code>로 항목 하나를 삭제하면 <code>DELETE /api/&lt;리소스&gt;/&lt;id&gt;</code>로 본문 없이 보낸다</summary>

- **전제**: 요청을 기록하고 `204` 빈 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ id: "a/b c" }`로 `templates.delete`를 호출한다
- **결과**:
  - `HTTP-CLI-5.1` 요청 메서드가 `"DELETE"`이다
  - `HTTP-CLI-5.2` 요청 URL이 `"/api/templates/a%2Fb%20c"`이다
  - `HTTP-CLI-5.3` 요청 본문과 `content-type` 헤더가 없다

</details>

<details>
<summary><strong><code>HTTP-CLI-6</code></strong> 새 항목을 만들면 입력에 <code>id</code>가 있어도 경로로 빼지 않고 <code>POST /api/&lt;리소스&gt;</code> 본문 그대로 보낸다</summary>

- **전제**: 요청을 기록하고 `201` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ id: "custom-id", collection: "posts", locale: "ko" }`로 `entries.create`를 호출한다
- **결과**:
  - `HTTP-CLI-6.1` 요청 메서드가 `"POST"`이다
  - `HTTP-CLI-6.2` 요청 URL이 `"/api/entries"`이다
  - `HTTP-CLI-6.3` `content-type` 헤더가 `"application/json"`이다
  - `HTTP-CLI-6.4` 요청 본문 JSON에 `id`를 포함한 전체 입력이 그대로 담긴다

</details>

<details>
<summary><strong><code>HTTP-CLI-7</code></strong> 여러 항목을 한 번에 수정하거나 단일 설정을 수정할 때는 <code>PATCH /api/&lt;리소스&gt;</code> 본문으로 보낸다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ ids: ["id-1", "id-2"], folder_id: null }`로 `entries.update`를 호출한다
- **결과**:
  - `HTTP-CLI-7.1` 요청 메서드가 `"PATCH"`이다
  - `HTTP-CLI-7.2` 요청 URL이 `"/api/entries"`이다
  - `HTTP-CLI-7.3` `content-type` 헤더가 `"application/json"`이다
  - `HTTP-CLI-7.4` 요청 본문 JSON이 `{ ids: ["id-1", "id-2"], folder_id: null }`이다

</details>

<details>
<summary><strong><code>HTTP-CLI-8</code></strong> 조건을 지정해 여러 항목을 삭제할 때는 <code>DELETE /api/&lt;리소스&gt;</code> 본문으로 보낸다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ all: true }`로 `trash.delete`를 호출한다
- **결과**:
  - `HTTP-CLI-8.1` 요청 메서드가 `"DELETE"`이다
  - `HTTP-CLI-8.2` 요청 URL이 `"/api/trash"`이다
  - `HTTP-CLI-8.3` `content-type` 헤더가 `"application/json"`이다
  - `HTTP-CLI-8.4` 요청 본문 JSON이 `{ all: true }`이다

</details>

<details>
<summary><strong><code>HTTP-CLI-9</code></strong> 로그아웃처럼 입력 없이 삭제할 때는 <code>DELETE /api/&lt;리소스&gt;</code>로 본문 없이 보낸다</summary>

- **전제**: 요청을 기록하고 `204` 빈 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: 입력 없이 `session.delete()`를 호출한다
- **결과**:
  - `HTTP-CLI-9.1` 요청 메서드가 `"DELETE"`이다
  - `HTTP-CLI-9.2` 요청 URL이 `"/api/session"`이다
  - `HTTP-CLI-9.3` 요청 본문과 `content-type` 헤더가 없다

</details>

<details>
<summary><strong><code>HTTP-CLI-10</code></strong> 발행(<code>publish</code>) 같은 고유 액션은 입력에 <code>id</code>가 있어도 <code>POST /api/&lt;리소스&gt;/&lt;액션&gt;</code> 본문으로 보낸다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ id: "entry-1", locale: "ko", expected_version: "v1:1:1", expected_published_version: null }`로 `entries.publish`를 호출한다
- **결과**:
  - `HTTP-CLI-10.1` 요청 메서드가 `"POST"`이다
  - `HTTP-CLI-10.2` 요청 URL이 `"/api/entries/publish"`이다
  - `HTTP-CLI-10.3` `content-type` 헤더가 `"application/json"`이다
  - `HTTP-CLI-10.4` 요청 본문 JSON이 `{ id: "entry-1", locale: "ko", expected_version: "v1:1:1", expected_published_version: null }`이다

</details>

<details>
<summary><strong><code>HTTP-CLI-11</code></strong> <code>client.dryRun</code>으로 쓰기 작업을 부르면 <code>?dryRun=true</code>를 붙여 보낸다</summary>

- **전제**: 요청을 기록하고 `200` JSON 응답을 돌려주는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `{ id: "entry-1", fields: { title: "미리보기" } }`로 `client.dryRun.entries.update`를 호출한다
- **결과**:
  - `HTTP-CLI-11.1` 요청 메서드가 `"PATCH"`이다
  - `HTTP-CLI-11.2` 요청 URL이 `"/api/entries/entry-1?dryRun=true"`이다
  - `HTTP-CLI-11.3` 요청 본문 JSON이 `{ fields: { title: "미리보기" } }`이고 `dryRun` 키가 없다

</details>

<details>
<summary><strong><code>HTTP-CLI-12</code></strong> 실수로 <code>await client</code>를 해도 요청을 보내지 않고 그대로 통과한다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `await client`, `await client.entries`, `await client.dryRun`을 실행하고 `Reflect.get(client, Symbol.toStringTag)`를 읽는다
- **결과**:
  - `HTTP-CLI-12.1` `await client`가 `client` 자신으로 풀린다
  - `HTTP-CLI-12.2` `await client.entries`와 `await client.dryRun`이 각각 원래 리소스·시험 실행 객체로 풀린다
  - `HTTP-CLI-12.3` `Symbol.toStringTag` 접근이 `undefined`를 돌려준다
  - `HTTP-CLI-12.4` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>HTTP-CLI-13</code></strong> <code>id</code>가 빈 문자열이거나 <code>.</code>·<code>..</code>이면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `id`가 `""`, `"."`, `".."`인 입력으로 `entries.get`을 각각 호출한다
- **결과**:
  - `HTTP-CLI-13.1` 모두 `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `HttpClientError`로 거절된다
  - `HTTP-CLI-13.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>HTTP-CLI-37</code></strong> 식별자가 필요한 코어 <code>get</code>은 문자열 <code>id</code> 없이 호출하면 요청 전에 거절한다</summary>

- **전제**: 실제 PostgreSQL과 `startMonti`·`createHttpHandler`를 호출 횟수를 세는 메모리 `fetch`로 연결하고 로그인했다. 서로 다른 발행 글 두 개, 번역 하나, 활성 미디어·템플릿·휴지통 항목 각 하나와 단일 조회 플러그인이 있다
- **행동**: JavaScript에서 `entries.get`·`media.get`·`templates.get`·`trash.get`·`translationStatus.get`을 각각 인자 없이, 빈 객체, 숫자 또는 `null`인 `id`로 호출하고, `entries.get({ collection, locale, slug })`도 호출한다. 이어서 각 리소스의 정상 ID 조회·목록 조회와 `schema.get()`·`config.get()`·`session.get()`·플러그인의 단일 조회를 실행한다
- **결과**:
  - `HTTP-CLI-37.1` 잘못된 입력은 모두 `status: 400`, `code: "BAD_REQUEST"`인 `HttpClientError`로 거절된다
  - `HTTP-CLI-37.2` 잘못된 호출 동안 `fetch`는 한 번도 호출되지 않는다
  - `HTTP-CLI-37.3` 각 정상 ID 조회는 지정한 항목, 목록 조회는 해당 리소스의 목록을 돌려주고, 코어와 플러그인의 단일 조회는 정상 값을 그대로 돌려준다

</details>

<details>
<summary><strong><code>HTTP-CLI-14</code></strong> 목록 조회 조건에 빈 배열이나 객체·<code>null</code>이 섞인 배열이 있으면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: 빈 배열(`[]`), `null`이 든 배열(`[null]`), 객체가 든 배열(`[{ a: 1 }]`), 중첩 배열(`[["a"]]`)을 넣은 입력으로 `entries.list`를 각각 호출한다
- **결과**:
  - `HTTP-CLI-14.1` 모두 `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `HttpClientError`로 거절된다
  - `HTTP-CLI-14.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>HTTP-CLI-15</code></strong> 목록 조회 조건에 점(<code>.</code>)이 든 키나 <code>dryRun</code>·금지 키·순환 참조가 있으면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: 점(`.`)이 든 키(`where: { "a.b": { eq: "x" } }`), 최상위 예약 키(`dryRun: true`), `Object.create(null)` 위의 `"__proto__"`·`"constructor"`·`"prototype"` 키, 자기 자신을 가리키는 순환 참조 객체를 넣어 `entries.list`를 각각 호출한다
- **결과**:
  - `HTTP-CLI-15.1` 모두 `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `HttpClientError`로 거절된다
  - `HTTP-CLI-15.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>HTTP-CLI-16</code></strong> 보낼 본문에 순환 참조가 있어 JSON으로 만들 수 없으면 요청을 보내기 전에 막는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: 자기 자신을 가리키는 순환 참조 객체를 `entries.create`에 넘긴다
- **결과**:
  - `HTTP-CLI-16.1` `status`가 `400`이고 `code`가 `"BAD_REQUEST"`인 `HttpClientError`로 거절된다
  - `HTTP-CLI-16.2` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>HTTP-CLI-34</code></strong> 클라이언트를 <code>JSON.stringify</code>나 문자열 변환에 넘겨도 요청을 보내지 않는다</summary>

- **전제**: 호출 횟수를 세는 커스텀 `fetch`로 `createHttpClient()`를 만들었다
- **행동**: `JSON.stringify(client)`·`JSON.stringify(client.entries)`를 실행하고, `Reflect.get`으로 `client`와 `client.entries`의 `toJSON`·`toString`·`valueOf`를 읽는다
- **결과**:
  - `HTTP-CLI-34.1` `JSON.stringify(client)`와 `JSON.stringify(client.entries)`가 모두 `"{}"`를 돌려준다
  - `HTTP-CLI-34.2` `client`와 `client.entries`의 `toJSON`·`toString`·`valueOf` 접근이 모두 `undefined`를 돌려준다
  - `HTTP-CLI-34.3` 커스텀 `fetch`가 한 번도 호출되지 않는다

</details>

---

## 2. 옵션과 응답 처리 (`client`)

### 핵심 요구사항

<details>
<summary><strong><code>HTTP-CLI-17</code></strong> <code>baseUrl</code>에 끝 슬래시나 절대 주소를 넣어도 요청 경로가 깔끔하게 합쳐진다</summary>

- **전제**: 요청 URL을 기록하는 커스텀 `fetch`로 `baseUrl`을 생략한 클라이언트와 `""`, `"/"`, `"/cms/api/"`, `"https://cms.example.com/api"`, `"https://cms.example.com/api/"`를 지정한 클라이언트가 각각 있다
- **행동**: 각 클라이언트로 `templates.list()`를 호출한다
- **결과**:
  - `HTTP-CLI-17.1` 생략 시 `"/api/templates"`, `""`와 `"/"`는 `"/templates"`, `"/cms/api/"`는 `"/cms/api/templates"`로 요청한다
  - `HTTP-CLI-17.2` 끝 슬래시가 없는 절대 URL과 있는 절대 URL 모두 `"https://cms.example.com/api/templates"`로 요청한다

</details>

<details>
<summary><strong><code>HTTP-CLI-18</code></strong> 쿠키는 기본적으로 같은 출처에만 보내고 옵션으로 바꿀 수 있다</summary>

- **전제**: `fetch`의 `init.credentials`를 기록하는 커스텀 `fetch`로 기본 클라이언트와 `credentials: "include"` 클라이언트를 만들었다
- **행동**: 두 클라이언트로 `templates.list()`를 각각 호출한다
- **결과**:
  - `HTTP-CLI-18.1` 기본 클라이언트의 `credentials`가 `"same-origin"`이다
  - `HTTP-CLI-18.2` 지정한 클라이언트의 `credentials`가 `"include"`이다

</details>

<details>
<summary><strong><code>HTTP-CLI-19</code></strong> 기본 헤더 위에 호출별 헤더를 덮어쓰고 JSON 본문 요청에서는 <code>Content-Type</code>을 유지한다</summary>

- **전제**: 비동기 함수 `headers: async () => ({ "X-App": "monti", "X-Req": "default", "Content-Type": "text/plain" })`를 가진 클라이언트가 있다
- **행동**: `{ headers: { "x-req": "override" } }`를 두 번째 인자로 넘겨 `entries.create({ collection: "posts", locale: "ko" })`를 호출한다
- **결과**:
  - `HTTP-CLI-19.1` 요청 헤더 `"x-app"`이 `"monti"`이다
  - `HTTP-CLI-19.2` 요청 헤더 `"x-req"`이 `"override"`로 덮어써진다
  - `HTTP-CLI-19.3` JSON 본문이 있는 요청의 `"content-type"` 헤더가 `"application/json"`으로 유지된다

</details>

<details>
<summary><strong><code>HTTP-CLI-20</code></strong> 서버가 JSON을 돌려주면 파싱한 객체를 그대로 반환한다</summary>

- **전제**: `{ id: "tpl-1", name: "기본" }` JSON을 `201` 상태로 돌려주는 커스텀 `fetch`로 클라이언트를 만들었다
- **행동**: `templates.create`를 호출한다
- **결과**:
  - `HTTP-CLI-20.1` 반환값이 `{ id: "tpl-1", name: "기본" }`이다

</details>

<details>
<summary><strong><code>HTTP-CLI-21</code></strong> 서버가 빈 응답(<code>204</code>)을 주면 본문을 읽지 않고 값 없이 끝난다</summary>

- **전제**: `204` 상태의 빈 응답을 돌려주며 `text()`·`json()` 호출 여부를 기록하는 커스텀 `fetch`로 클라이언트를 만들었다
- **행동**: `templates.delete({ id: "tpl-1" })`를 호출한다
- **결과**:
  - `HTTP-CLI-21.1` 반환값이 `undefined`이다
  - `HTTP-CLI-21.2` 응답의 본문 파싱 메서드가 호출되지 않는다

</details>

<details>
<summary><strong><code>HTTP-CLI-22</code></strong> 서버가 오류 JSON을 돌려주면 상태·코드·메시지·상세를 담은 오류를 던진다</summary>

- **전제**: `400`(`BAD_REQUEST` + `details`), `401`(`UNAUTHORIZED`), `403`(`FORBIDDEN`), `404`(`NOT_FOUND`), `405`(`METHOD_NOT_ALLOWED`), `409`(`CONFLICT`), `413`(`PAYLOAD_TOO_LARGE`), `500`(`INTERNAL_ERROR`)의 표준 오류 JSON을 돌려주는 커스텀 `fetch`가 있다
- **행동**: 각 오류 응답을 돌려받도록 작업을 호출한다
- **결과**:
  - `HTTP-CLI-22.1` 모두 `HttpClientError` 인스턴스로 거절된다
  - `HTTP-CLI-22.2` 각 오류의 `status`, `code`, `message`가 서버 응답과 일치한다
  - `HTTP-CLI-22.3` `details`가 있는 오류는 그 값을 그대로 담고, `details`가 없는 오류는 `details`가 `undefined`이다
  - `HTTP-CLI-22.4` 실패 시 `fetch`가 1회만 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>HTTP-CLI-23</code></strong> <code>baseUrl</code>에 <code>?</code>나 <code>#</code>가 붙어 있으면 클라이언트를 만들 때 바로 거절한다</summary>

- **전제**: 쿼리가 붙은 `"/api?foo=1"`과 해시가 붙은 `"/api#bar"`가 있다
- **행동**: 각 문자열을 `baseUrl`로 넣어 `createHttpClient`를 호출한다
- **결과**:
  - `HTTP-CLI-23.1` 모두 생성 시점에 즉시 오류를 던진다

</details>

<details>
<summary><strong><code>HTTP-CLI-24</code></strong> 여러 요청을 동시에 보내도 각 요청의 헤더와 취소 신호가 섞이지 않는다</summary>

- **전제**: 두 요청의 `headers`와 `signal`을 기록하는 커스텀 `fetch`로 기본 헤더가 있는 클라이언트를 만들었다
- **행동**: 서로 다른 `headers`와 `AbortController`의 `signal`을 넘겨 `Promise.all`로 `templates.list` 두 건을 동시에 호출한다
- **결과**:
  - `HTTP-CLI-24.1` 각 요청에 전달된 커스텀 헤더가 상대 요청의 값과 섞이지 않는다
  - `HTTP-CLI-24.2` 각 요청에 전달된 `signal`이 자신이 넘긴 `AbortController.signal`과 일치한다

</details>

<details>
<summary><strong><code>HTTP-CLI-25</code></strong> 요청을 취소하면 취소 오류가 그대로 나오고 재시도하지 않는다</summary>

- **전제**: `signal`이 이미 취소되어 있으면 `DOMException("aborted", "AbortError")`로 실패하는 커스텀 `fetch`, 이미 `abort()`된 `AbortController`, 그리고 `200` 응답 본문 스트림이 `AbortError`로 중단되는 커스텀 `fetch`가 있다
- **행동**: 취소된 `signal`로 `templates.list({}, { signal })`을 호출하고, 스트림이 중단되는 커스텀 `fetch`로도 `templates.list()`를 호출한다
- **결과**:
  - `HTTP-CLI-25.1` `fetch`가 던진 취소 오류가 감싸지지 않고 그대로 전파된다
  - `HTTP-CLI-25.2` 커스텀 `fetch`가 1회만 호출된다
  - `HTTP-CLI-25.3` `200` 응답 본문을 읽는 도중 발생한 `AbortError`도 `INVALID_RESPONSE`로 바뀌지 않고 그대로 전파되며 1회만 호출된다

</details>

<details>
<summary><strong><code>HTTP-CLI-26</code></strong> 네트워크 연결이 실패하면 오류가 그대로 나오고 재시도하지 않는다</summary>

- **전제**: `TypeError("Failed to fetch")`로 실패하고 호출 횟수를 세는 커스텀 `fetch`로 클라이언트를 만들었다
- **행동**: `entries.create({ collection: "posts", locale: "ko" })`를 호출한다
- **결과**:
  - `HTTP-CLI-26.1` `fetch`가 던진 `TypeError`가 그대로 전파된다
  - `HTTP-CLI-26.2` 커스텀 `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>HTTP-CLI-27</code></strong> 프록시 HTML 오류처럼 비표준 실패 응답이 와도 원문이나 비밀번호가 새지 않게 막아 오류를 던진다</summary>

- **전제**: HTML 본문의 `502` 응답, 빈 본문의 `404` 응답, 비표준 JSON(`{"error":"raw"}`)의 `409` 응답을 돌려주는 커스텀 `fetch`와 민감한 요청 헤더(`Authorization: Bearer secret-hdr`)를 가진 클라이언트가 있다
- **행동**: 비밀번호(`"super-secret-pw"`)를 담아 `session.create`를 각 응답에 대해 호출한다
- **결과**:
  - `HTTP-CLI-27.1` `502`, `404`, `409` 응답이 각각 `code` `"INTERNAL_ERROR"`, `"NOT_FOUND"`, `"CONFLICT"`와 해당 `status`를 가진 `HttpClientError`로 거절된다
  - `HTTP-CLI-27.2` 오류의 `message`와 `details`에 HTML 원문, 요청 비밀번호(`"super-secret-pw"`), 요청 헤더 값(`"secret-hdr"`)이 포함되지 않는다
  - `HTTP-CLI-27.3` 각 호출마다 `fetch`가 1회만 호출된다

</details>

<details>
<summary><strong><code>HTTP-CLI-28</code></strong> 성공 응답인데 JSON이 깨져 있으면 잘못된 응답 오류를 던진다</summary>

- **전제**: `200` 상태로 깨진 JSON 문자열(`"{broken"`)을 돌려주고 호출 횟수를 세는 커스텀 `fetch`로 클라이언트를 만들었다
- **행동**: `templates.list()`를 호출한다
- **결과**:
  - `HTTP-CLI-28.1` `status`가 `200`이고 `code`가 `"INVALID_RESPONSE"`인 `HttpClientError`로 거절된다
  - `HTTP-CLI-28.2` 커스텀 `fetch`가 1회만 호출된다

</details>

---

## 3. 서버 핸들러 종단간 연결 (`integration`)

### 핵심 요구사항

<details>
<summary><strong><code>HTTP-CLI-29</code></strong> 실제 서버와 붙였을 때 관리자 생성·로그인 쿠키 유지·로그아웃이 그대로 동작한다</summary>

- **전제**: 관리자가 없는 실제 PostgreSQL + `startMonti`로 `createHttpHandler(monti)`를 만들고, `set-cookie`를 다음 요청의 `cookie`에 실어 핸들러를 호출하는 메모리 `fetch`로 `createHttpClient`를 연결했다
- **행동**: `admin.create`로 최초 관리자를 만든 뒤 `session.get()`, `templates.list()`, `session.delete()`, 다시 `templates.list()`를 순서대로 호출한다
- **결과**:
  - `HTTP-CLI-29.1` `admin.create`가 `token` 없이 `{ id, email }`을 돌려준다
  - `HTTP-CLI-29.2` `session.get()`이 `{ admin: { id, email } }`을 돌려주고 이어진 `templates.list()`가 성공한다
  - `HTTP-CLI-29.3` `session.delete()`가 `undefined`를 돌려주고 이후 `templates.list()`는 `status: 401`, `code: "UNAUTHORIZED"` `HttpClientError`로 거절된다

</details>

<details>
<summary><strong><code>HTTP-CLI-30</code></strong> 실제 서버와 붙였을 때 중첩 필터와 배열 조건으로 글 목록을 걸러 받을 수 있다</summary>

- **전제**: 로그인된 메모리 `fetch` 클라이언트가 있고, 실제 PostgreSQL에 조회수(`views`)와 발행 상태가 서로 다른 글 3건이 저장되어 있다
- **행동**: `{ collection: "posts", draft: true, publication: ["draft", "changed"], where: { views: { from: 10, to: 100 } } }`로 `entries.list`를 호출한다
- **결과**:
  - `HTTP-CLI-30.1` 조건에 맞는 글만 반환되고 `total`이 일치한다

</details>

<details>
<summary><strong><code>HTTP-CLI-31</code></strong> 실제 서버와 붙였을 때 <code>dryRun</code> 수정은 결과만 미리 보여주고 DB는 바꾸지 않는다</summary>

- **전제**: 로그인된 메모리 `fetch` 클라이언트가 있고, 실제 PostgreSQL에 원 제목을 가진 글 1건이 저장되어 있다
- **행동**: `client.dryRun.entries.update`로 제목을 바꾼 뒤 `entries.get`으로 같은 글을 다시 조회한다
- **결과**:
  - `HTTP-CLI-31.1` `dryRun` 호출이 바뀐 제목을 담은 글을 돌려준다
  - `HTTP-CLI-31.2` 이어진 `entries.get`은 원래 제목 그대로 돌려준다

</details>

<details>
<summary><strong><code>HTTP-CLI-32</code></strong> 실제 서버와 붙였을 때 플러그인이 추가한 고유 액션도 그대로 호출된다</summary>

- **전제**: 고유 액션 `tools.ping`을 등록한 플러그인과 로그인된 메모리 `fetch` 클라이언트가 있다
- **행동**: `client.tools.ping({ note: "hello" })`를 호출한다
- **결과**:
  - `HTTP-CLI-32.1` 플러그인 작업이 실행되어 반환한 결과가 그대로 돌아온다

</details>

<details>
<summary><strong><code>HTTP-CLI-33</code></strong> 실제 서버가 중복 슬러그 등으로 거절하면 같은 상태와 코드의 오류로 돌아온다</summary>

- **전제**: 로그인된 메모리 `fetch` 클라이언트가 있고, 실제 PostgreSQL에 슬러그가 `"hello"`인 글이 이미 저장되어 있다
- **행동**: 같은 컬렉션과 언어에 슬러그 `"hello"`로 `entries.create`를 호출한다
- **결과**:
  - `HTTP-CLI-33.1` `status`가 `409`이고 `code`가 `"CONFLICT"`인 `HttpClientError`로 거절된다

</details>

<details>
<summary><strong><code>HTTP-CLI-36</code></strong> HTTP 클라이언트도 조회했던 공개본의 버전이 바뀌면 취소할 수 없다</summary>

- **전제**: 로그인된 메모리 `fetch`와 실제 PostgreSQL `startMonti`+`createHttpHandler`를 연결했다. 클라이언트가 `entries.get({ id, locale, draft: true })`로 발행 글을 조회한 뒤 다른 편집기가 발행일만 변경했다.
- **행동**: 첫 조회의 `version`·`published_version`으로 구성한 입력으로 클라이언트의 `entries.unpublish`를 호출한다.
- **결과**:
  - `HTTP-CLI-36.1` `POST /api/entries/unpublish` JSON 본문에 최초 조회한 두 비교 버전 문자열과 명시적 `id`·`locale`가 그대로 전달된다.
  - `HTTP-CLI-36.2` `HttpClientError`의 `status`는 `409`, `code`는 `CONFLICT`이다.
  - `HTTP-CLI-36.3` 취소 재시도 요청이 없다.
  - `HTTP-CLI-36.4` 실제 DB의 최신 발행본과 작업본이 그대로이다.

</details>
