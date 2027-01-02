# `tools/` 인수 조건

[`docs/refactor/ai.md`](../../refactor/ai.md) 4.2절(도구 노출과 스키마 정규화·승인 게이트)과 5절(`tools/`)의 인수 조건이다.

| 대상 | 하는 일 | 주요 거절 |
|---|---|---|
| `buildTools` | `monti.spec()`에서 `sensitive: true`가 아닌 코어·플러그인 작업을 `<resource>_<action>` AI SDK 도구와 `toolApproval`(`read`는 `"not-applicable"`, `write`·`effect`는 `"user-approval"`)로 변환한다(`exclude` 필터, 최상위 `anyOf`·`oneOf` 객체 정규화, 실행 결과 안전 직렬화, 발행·취소의 명시 언어 및 비교 버전 필수 명세 노출) | `exclude`에 명세에 없는 작업·리소스 지정 시 `BAD_REQUEST`, 변환 도구 이름 충돌 시 `BAD_REQUEST` |

---

## 1. 도구 변환과 실행 (`buildTools`)

### 핵심 요구사항

<details>
<summary><strong><code>AI-TL-1</code></strong> <code>sensitive: true</code>가 아닌 코어·플러그인 작업을 AI 도구로 만들고 종류별 승인 정책을 붙인다</summary>

- **전제**: `read`·`write`·`effect` 작업과 `sensitive: true` 작업을 등록한 플러그인이 포함된 `monti`가 있다
- **행동**: `buildTools(monti)`를 실행한다
- **결과**:
  - `AI-TL-1.1` 반환된 `tools`에 코어와 플러그인의 `sensitive: true`가 아닌 작업이 `<resource>_<action>` 이름으로 모두 들어 있다
  - `AI-TL-1.2` 코어와 플러그인의 `sensitive: true` 작업은 `tools`와 `toolApproval`에 들어 있지 않다
  - `AI-TL-1.3` `read` 작업의 `toolApproval` 값은 `"not-applicable"`이다
  - `AI-TL-1.4` `write` 작업과 `effect` 작업의 `toolApproval` 값은 `"user-approval"`이다

</details>

<details>
<summary><strong><code>AI-TL-2</code></strong> <code>exclude</code>에 적은 개별 작업과 리소스 전체는 도구 목록에서 빠진다</summary>

- **전제**: `startMonti`로 만든 `monti`가 있다
- **행동**: `exclude: ["trash.delete", "templates.*"]`로 `buildTools(monti, { exclude })`를 실행한다
- **결과**:
  - `AI-TL-2.1` `trash_delete`는 `tools`와 `toolApproval`에 들어 있지 않고 `trash_list`는 남아 있다
  - `AI-TL-2.2` `templates_`로 시작하는 도구는 `tools`와 `toolApproval`에 하나도 들어 있지 않다

</details>

<details>
<summary><strong><code>AI-TL-3</code></strong> 최상위가 <code>anyOf</code>·<code>oneOf</code>인 스키마도 모든 공급자가 받는 객체 스키마로 변환한다</summary>

- **전제**: `startMonti`로 만든 `monti`가 있다
- **행동**: `buildTools(monti)`를 실행한다
- **결과**:
  - `AI-TL-3.1` `entries_get`을 포함한 모든 도구의 입력 JSON Schema 최상위 `type`이 `"object"`이고 최상위 `anyOf`·`oneOf`가 없다
  - `AI-TL-3.2` `entries_get`의 입력 스키마 `properties`에 `collection`, `id`, `locale`, `slug`가 모두 들어 있다
  - `AI-TL-3.3` `entries_publish`와 `entries_unpublish` 도구 입력 스키마에서 `id`, `locale`, `expected_version`, `expected_published_version`이 모두 필수이다
  - `AI-TL-3.4` `expected_version`은 코어의 비교 버전 문자열, `expected_published_version`은 같은 형식의 문자열 또는 `null`로 Core 입력 명세와 같다
  - `AI-TL-3.5` 두 도구의 승인 정책은 `user-approval`이다

</details>

<details>
<summary><strong><code>AI-TL-4</code></strong> 도구 실행 결과에 함수나 순환 참조가 섞여 있어도 안전하게 직렬화해 돌려준다</summary>

- **전제**: 일반 값과 함수, 자기 자신을 가리키는 순환 참조가 섞인 객체를 돌려주는 `read` 작업을 등록한 플러그인이 포함된 `monti`에서 `buildTools(monti)`로 도구를 만들었다
- **행동**: 해당 `read` 도구의 `execute`를 호출한다
- **결과**:
  - `AI-TL-4.1` 반환값에 대해 `JSON.stringify`가 오류 없이 성공한다
  - `AI-TL-4.2` 반환값에서 함수와 순환 참조는 제거되고 일반 값은 그대로 유지된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>AI-TL-5</code></strong> <code>exclude</code>에 명세에 없는 작업 이름이나 잘못된 와일드카드를 적으면 거절한다</summary>

- **전제**: `startMonti`로 만든 `monti`가 있다
- **행동**: 없는 작업(`"entries.nonexistent"`), 없는 리소스(`"unknown.*"`), 잘못된 와일드카드(`"entries.*.typo"`)를 각각 `exclude`에 넣어 `buildTools`를 실행한다
- **결과**:
  - `AI-TL-5.1` 없는 작업 지정 호출이 `BAD_REQUEST` 오류를 던진다
  - `AI-TL-5.2` 없는 리소스 와일드카드 지정 호출이 `BAD_REQUEST` 오류를 던진다
  - `AI-TL-5.3` 잘못된 와일드카드 지정 호출이 `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>AI-TL-6</code></strong> 서로 다른 두 작업의 변환된 도구 이름이 겹치면 거절한다</summary>

- **전제**: `foo_bar.baz`와 `foo.bar_baz` 두 작업을 등록한 플러그인이 포함된 `monti`가 있다
- **행동**: `buildTools(monti)`를 실행한다
- **결과**:
  - `AI-TL-6.1` `BAD_REQUEST` 오류를 던진다

</details>
