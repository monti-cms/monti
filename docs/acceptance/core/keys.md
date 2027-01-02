# `resources/keys/` 인수 조건

[`docs/refactor/core.md`](../../refactor/core.md) 3.2절(`monti.withStoredKey`), 5절(`Plugin.keyServices`), 6절(`api_keys`), 7절(`keys` 리소스)의 인수 조건이다.

| 액션 | 하는 일 | 주요 거절 |
|---|---|---|
| `keys.services` | 플러그인이 등록한 키 서비스의 `service`, `label`, `description`, `plugin`과 API 주소를 받는지(`baseUrl: true`)를 등록 순서대로 돌려준다(확인 함수는 내놓지 않는다) | 없음 |
| `keys.create` | 등록된 키 서비스의 키를 암호화 저장하고 원문 없이 `id`, `service`, `name`, `last4`, `base_url`, `created_at` 반환 | 등록되지 않은 서비스·암호화 `secret` 미설정·빈 문자열·맞지 않는 `base_url` `BAD_REQUEST`, 이름 중복(동시 생성 포함) `CONFLICT` |
| `keys.list` | 원문 `secret`을 제외한 키 목록을 돌려준다(등록한 플러그인이 없어진 서비스의 키도 들어 있다) | 없음 |
| `keys.update` | 키 `name`과 선택 `secret`, `service`, `base_url` 갱신. 저장된 것과 다른 `service`나 `base_url`은 새 `secret`과 함께만 받는다 | 빈 문자열·맞지 않는 `base_url`·등록되지 않은 `service`로 변경·`secret` 없는 `service`나 `base_url` 변경·`secret` 변경 시 암호화 `secret` 미설정 `BAD_REQUEST`, 미존재 `NOT_FOUND`, 이름 중복 `CONFLICT` |
| `keys.delete` | 지정한 키 삭제 | 미존재 `NOT_FOUND` |
| `keys.check` | 입력 `{ service, secret, base_url? }` 또는 저장된 `{ id }`로 플러그인 `keyServices` 연결 확인. 저장된 키는 저장된 주소로만 확인한다 | 확인 실패·맞지 않는 `base_url`·`id`와 함께 준 `base_url`·복호화 `secret` 미설정·복호화 실패 `BAD_REQUEST`, 미등록 서비스·없는 ID `NOT_FOUND` |
| `monti.withStoredKey` | 서버 코드가 저장된 키 `{ id, service }`의 복호화된 원문과 저장된 API 주소를 콜백 `use`로 받아 쓰고 그 결과를 돌려받는다(Operation이 아니다) | 복호화 `secret` 미설정·저장된 `service` 불일치 `BAD_REQUEST`, 없는 ID `NOT_FOUND` |

> **맞는 `base_url`**: 플러그인이 `baseUrl: true`로 등록한 서비스의 키에만 준다. 앞뒤 공백과 끝의 `/`를 뗀 `https:` 주소이고, 자격 증명·쿼리·해시가 없고 포트가 `0`이 아니며, 적은 주소도 정리한 주소도 2,048자를 넘지 않고, 호스트가 공개 IP이거나 로컬 이름이 아닌 이름이다.

---

## 1. 생성 (`create`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-CRT-1</code></strong> 키를 암호화해 저장하고 끝 4자리를 돌려준다</summary>

- **전제**: 키 서비스를 등록한 플러그인이 있고 `api_keys`가 비어 있다
- **행동**: 등록된 `service`와 `name`, `secret`으로 `keys.create`를 실행한다
- **결과**:
  - `KEY-CRT-1.1` 반환값에 `id`, `service`, `name`이 들어 있다
  - `KEY-CRT-1.2` 반환값의 `last4`가 `secret`의 끝 4자리이다
  - `KEY-CRT-1.3` 반환값에 `secret`은 들어 있지 않다
  - `KEY-CRT-1.4` `api_keys`에 해당 `id`의 행이 하나 생긴다
  - `KEY-CRT-1.5` `api_keys`에 저장된 `secret`은 평문 `secret`과 다르다
  - `KEY-CRT-1.6` 반환값의 `created_at`이 실행 전후 시각 사이이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-CRT-2</code></strong> 같은 이름의 키가 이미 있으면 새 키를 만들 수 없다</summary>

- **전제**: 키가 하나 저장되어 있다
- **행동**: 기존 키와 같은 `name`으로 `keys.create`를 실행한다
- **결과**:
  - `KEY-CRT-2.1` `CONFLICT` 오류를 던진다
  - `KEY-CRT-2.2` `api_keys`의 행은 원래 하나 그대로이다

</details>

<details>
<summary><strong><code>KEY-CRT-3</code></strong> 암호화 비밀값이 없으면 키를 저장할 수 없다</summary>

- **전제**: 키 서비스를 등록한 플러그인이 있지만 암호화 비밀값(`secret`)이 설정되지 않은 엔진이고 `api_keys`가 비어 있다
- **행동**: 등록된 `service`와 `name`, `secret`으로 `keys.create`를 실행한다
- **결과**:
  - `KEY-CRT-3.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-CRT-3.2` `api_keys`가 비어 있다

</details>

<details>
<summary><strong><code>KEY-CRT-4</code></strong> 서비스·이름·비밀값 중 하나라도 빈 문자열이면 키를 저장할 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: `service`, `name`, `secret` 중 하나를 빈 문자열(`""`)로 넣어 `keys.create`를 실행한다
- **결과**:
  - `KEY-CRT-4.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-CRT-4.2` `api_keys`가 비어 있다

</details>

<details>
<summary><strong><code>KEY-CRT-5</code></strong> 같은 이름으로 키를 동시에 두 번 만들면 한 건만 성공하고 나머지는 거절된다</summary>

- **전제**: 암호화 비밀값(`secret`)이 설정되어 있고 `api_keys`가 비어 있다
- **행동**: 같은 `name`으로 `keys.create` 두 건을, 서로의 커밋을 보기 전에 겹치도록 동시에 실행한다
- **결과**:
  - `KEY-CRT-5.1` 한 건은 성공하고 나머지 한 건은 `CONFLICT` 오류를 던진다
  - `KEY-CRT-5.2` `api_keys` 테이블에 해당 `name`의 행이 정확히 하나만 남는다

</details>

<details>
<summary><strong><code>KEY-CRT-6</code></strong> 플러그인이 등록하지 않은 서비스의 키는 저장할 수 없다</summary>

- **전제**: 다른 키 서비스를 등록한 플러그인이 있고 `api_keys`가 비어 있다
- **행동**: 등록되지 않은 `service`로 `keys.create`를 실행한다
- **결과**:
  - `KEY-CRT-6.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-CRT-6.2` `api_keys`가 비어 있다

</details>

## 2. 목록 (`list`)

<details>
<summary><strong><code>KEY-LST-1</code></strong> 저장된 키들의 원문 비밀값을 제외한 목록을 돌려준다</summary>

- **전제**: 서로 다른 키 두 개가 저장되어 있다
- **행동**: `keys.list`를 실행한다
- **결과**:
  - `KEY-LST-1.1` 두 키의 `id`, `service`, `name`, `last4`, `base_url`, `created_at` 목록을 돌려준다
  - `KEY-LST-1.2` 반환된 각 항목에 `secret`은 들어 있지 않다

</details>

<details>
<summary><strong><code>KEY-LST-2</code></strong> 서비스를 등록한 플러그인을 빼도 저장된 키를 보고 이름을 바꾸고 지울 수 있다</summary>

- **전제**: 플러그인이 등록한 서비스의 키를 하나 저장한 뒤, 그 플러그인 없이 엔진을 다시 만들었다
- **행동**: `keys.list`, 새 `name`으로 `keys.update`, `keys.delete`를 차례로 실행한다
- **결과**:
  - `KEY-LST-2.1` `keys.list`에 그 키가 들어 있다
  - `KEY-LST-2.2` `keys.update` 반환값의 `name`이 새 `name`이다
  - `KEY-LST-2.3` `api_keys`가 비어 있다

</details>

## 3. 수정 (`update`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-UPD-1</code></strong> 이름과 새 비밀값을 함께 주면 이름과 키를 모두 바꾼다</summary>

- **전제**: 연결 확인 함수를 가진 플러그인이 등록되어 있고, 해당 `service`의 키가 하나 저장되어 있다
- **행동**: 해당 `id`와 새 `name`, 새 `secret`으로 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-1.1` 반환값의 `name`이 새 `name`이다
  - `KEY-UPD-1.2` 반환값의 `last4`가 새 `secret`의 끝 4자리이다
  - `KEY-UPD-1.3` `api_keys`의 `name`과 `last4`가 새 값으로 바뀐다
  - `KEY-UPD-1.4` 해당 `id`로 `keys.check`를 실행하면 연결 확인 함수가 새 `secret`으로 호출된다

</details>

<details>
<summary><strong><code>KEY-UPD-2</code></strong> 비밀값 없이 이름만 주면 이름만 바꾸고 기존 키는 유지한다</summary>

- **전제**: 연결 확인 함수를 가진 플러그인이 등록되어 있고, 해당 `service`의 키가 하나 저장되어 있다
- **행동**: 해당 `id`와 새 `name`만으로 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-2.1` 반환값의 `name`이 새 `name`이다
  - `KEY-UPD-2.2` 반환값의 `last4`는 기존 값 그대로이다
  - `KEY-UPD-2.3` `api_keys`의 `name`이 새 `name`이다
  - `KEY-UPD-2.4` 해당 `id`로 `keys.check`를 실행하면 연결 확인 함수가 기존 원문 `secret`으로 호출된다

</details>

<details>
<summary><strong><code>KEY-UPD-8</code></strong> 새 비밀값과 함께 다른 서비스를 주면 키의 서비스를 바꾼다</summary>

- **전제**: API 주소를 받는 서비스와 받지 않는 서비스가 등록되어 있고, 받지 않는 서비스의 키가 하나 저장되어 있다
- **행동**: 새 `secret`과 `base_url`을 주어 주소를 받는 서비스로 바꾸고, 다시 새 `secret`을 주어 주소를 받지 않는 서비스로 바꾼다. 바꿀 때마다 해당 `id`로 `keys.check`를 실행한다
- **결과**:
  - `KEY-UPD-8.1` 주소를 받는 서비스로 바꾼 키의 `service`, `last4`, `base_url`이 모두 새 값이다
  - `KEY-UPD-8.2` 주소를 받지 않는 서비스로 바꾼 키의 `service`와 `last4`가 새 값이고 `base_url`은 `null`이다
  - `KEY-UPD-8.3` `keys.check`는 바뀐 서비스의 연결 확인 함수만 새 `secret`(주소를 받는 서비스면 새 주소도)으로 부른다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-UPD-3</code></strong> 다른 키와 이름이 겹치면 이름을 바꿀 수 없다</summary>

- **전제**: 서로 다른 이름의 키 두 개가 저장되어 있다
- **행동**: 두 번째 키의 `id`와 첫 번째 키의 `name`으로 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-3.1` `CONFLICT` 오류를 던진다
  - `KEY-UPD-3.2` 두 번째 키의 `name`은 바뀌지 않는다

</details>

<details>
<summary><strong><code>KEY-UPD-4</code></strong> 존재하지 않는 키는 수정할 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: 존재하지 않는 `id`와 새 `name`으로 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-4.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>KEY-UPD-5</code></strong> 암호화 비밀값이 없으면 저장된 키의 비밀값을 바꿀 수 없다</summary>

- **전제**: 키가 하나 저장되어 있고 암호화 비밀값(`secret`)이 설정되지 않은 엔진이다
- **행동**: 저장된 키의 `id`, 새 `name`, 새 `secret`으로 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-5.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-UPD-5.2` `api_keys`에서 해당 키의 `name`, `secret`, `last4`가 원래 그대로이다

</details>

<details>
<summary><strong><code>KEY-UPD-6</code></strong> 이름이나 비밀값을 빈 문자열로 바꿀 수 없다</summary>

- **전제**: 키가 하나 저장되어 있다
- **행동**: 저장된 키의 `id`와 빈 `name: ""` 또는 빈 `secret: ""`로 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-6.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-UPD-6.2` `api_keys`에서 해당 키의 `name`, `secret`, `last4`가 원래 그대로이다

</details>

<details>
<summary><strong><code>KEY-UPD-9</code></strong> 비밀값을 다시 입력하지 않으면 저장된 키의 서비스를 바꿀 수 없다</summary>

- **전제**: 서비스 두 개가 등록되어 있고 한 서비스의 키가 하나 저장되어 있다
- **행동**: 해당 `id`에 `secret` 없이 다른 서비스를 주어 `keys.update`를 실행하고, 이어서 `secret` 없이 저장된 서비스와 새 `name`을 주어 실행한다
- **결과**:
  - `KEY-UPD-9.1` 다른 서비스를 준 요청은 `BAD_REQUEST` 오류를 던진다
  - `KEY-UPD-9.2` 그 요청은 `api_keys`의 행을 바꾸지 않는다
  - `KEY-UPD-9.3` 저장된 서비스를 그대로 준 요청은 이름만 바꾼다

</details>

<details>
<summary><strong><code>KEY-UPD-10</code></strong> 등록되지 않은 서비스나 주소가 맞지 않는 서비스로는 바꿀 수 없다</summary>

- **전제**: API 주소를 받는 서비스와 받지 않는 서비스가 등록되어 있고 키가 하나 저장되어 있다
- **행동**: 새 `secret`과 함께 등록되지 않은 서비스, 주소를 받는 서비스(`base_url` 없이 또는 맞지 않는 `base_url`로), 주소를 받지 않는 서비스(`base_url`과 함께)를 각각 주어 `keys.update`를 실행한다
- **결과**:
  - `KEY-UPD-10.1` 모두 `BAD_REQUEST` 오류를 던진다
  - `KEY-UPD-10.2` `api_keys`의 행은 바뀌지 않는다

</details>

<details>
<summary><strong><code>KEY-UPD-11</code></strong> 서비스와 비밀 키를 함께 바꾸는 중에 옛 서비스로 저장해도 새 비밀 키가 옛 서비스와 짝지어지지 않는다</summary>

- **전제**: 키가 하나 저장되어 있다
- **행동**: 새 `secret`으로 서비스를 바꾸는 `keys.update`를 커밋 직전에 멈춰 두고, 옛 서비스를 그대로 주는 `secret` 없는 `keys.update`를 시작한다
- **결과**:
  - `KEY-UPD-11.1` 앞 수정은 성공하고 뒤 수정은 `BAD_REQUEST` 오류를 던진다
  - `KEY-UPD-11.2` 저장된 키는 앞 수정의 `service`, `name`, `last4`를 가진다

</details>

## 4. 삭제 (`delete`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-DEL-1</code></strong> 지정한 키만 지운다</summary>

- **전제**: 서로 다른 키 두 개가 저장되어 있다
- **행동**: 첫 번째 키의 `id`로 `keys.delete`를 실행한다
- **결과**:
  - `KEY-DEL-1.1` `api_keys`에 두 번째 키 하나만 남아 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-DEL-2</code></strong> 존재하지 않는 키는 지울 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: 존재하지 않는 `id`로 `keys.delete`를 실행한다
- **결과**:
  - `KEY-DEL-2.1` `NOT_FOUND` 오류를 던진다

</details>

## 5. 연결 확인 (`check`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-CHK-1</code></strong> 서비스와 비밀값으로 플러그인의 연결 확인 함수를 실행한다</summary>

- **전제**: 연결 확인 함수가 통과하는 플러그인이 등록되어 있다
- **행동**: 등록된 `service`와 `secret`으로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-1.1` 플러그인의 연결 확인 함수가 해당 `secret`으로 호출된다
  - `KEY-CHK-1.2` `{ ok: true }`를 돌려준다

</details>

<details>
<summary><strong><code>KEY-CHK-2</code></strong> 저장된 키 ID로 실행하면 비밀값을 복호화해 연결 확인 함수를 실행한다</summary>

- **전제**: 연결 확인 함수가 통과하는 플러그인이 등록되어 있고, 해당 `service`의 키가 하나 저장되어 있다
- **행동**: 저장된 키의 `id`로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-2.1` 플러그인의 연결 확인 함수가 복호화된 원문 `secret`으로 호출된다
  - `KEY-CHK-2.2` `{ ok: true }`를 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-CHK-3</code></strong> 연결 확인 함수가 실패하면 연결 확인을 거절한다</summary>

- **전제**: 연결 확인 함수가 거절하는 플러그인이 등록되어 있다
- **행동**: 등록된 `service`와 `secret`으로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-3.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>KEY-CHK-4</code></strong> 등록되지 않은 서비스의 키는 연결을 확인할 수 없다</summary>

- **전제**: 등록된 `keyServices`가 없다
- **행동**: 등록되지 않은 `service`와 `secret`으로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-4.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>KEY-CHK-5</code></strong> 존재하지 않는 키 ID로는 연결을 확인할 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: 존재하지 않는 `id`로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-5.1` `NOT_FOUND` 오류를 던진다

</details>

<details>
<summary><strong><code>KEY-CHK-6</code></strong> 암호화 비밀값이 없으면 저장된 키 ID로 연결을 확인할 수 없다</summary>

- **전제**: 키가 하나 저장되어 있고 암호화 비밀값(`secret`)이 설정되지 않은 엔진이다
- **행동**: 저장된 키의 `id`로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-6.1` `BAD_REQUEST` 오류를 던진다

</details>

<details>
<summary><strong><code>KEY-CHK-7</code></strong> 저장할 때와 다른 암호화 비밀값으로는 저장된 키의 연결을 확인할 수 없다</summary>

- **전제**: 연결 확인 함수를 가진 플러그인이 등록되어 있고, 첫 번째 암호화 비밀값(`secret`)으로 저장한 키가 하나 있으며, 그와 다른 두 번째 암호화 비밀값으로 엔진이 생성되어 있다
- **행동**: 저장된 키의 `id`로 `keys.check`를 실행한다
- **결과**:
  - `KEY-CHK-7.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-CHK-7.2` 플러그인의 연결 확인 함수가 호출되지 않는다
  - `KEY-CHK-7.3` 오류의 `message`와 `details`에 저장한 키 원문과 두 암호화 비밀값이 들어 있지 않다

</details>

## 6. 저장된 키 사용 (`monti.withStoredKey`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-USE-1</code></strong> 서버 코드가 저장된 키의 원문을 받아 쓰고 그 결과를 돌려받는다</summary>

- **전제**: 암호화 비밀값(`secret`)을 주고 `startMonti`로 만든 `monti`로 키를 하나 저장했다
- **행동**: 저장된 키의 `id`와 `service`, 값을 돌려주는 콜백 `use`로 `monti.withStoredKey({ id, service }, use)`를 실행한다
- **결과**:
  - `KEY-USE-1.1` `use`가 복호화된 원문 `secret`과 `{ baseUrl: null }`로 호출된다
  - `KEY-USE-1.2` `use`가 돌려준 값을 돌려준다

</details>

<details>
<summary><strong><code>KEY-USE-5</code></strong> 저장된 키를 받아 쓰는 콜백이 키와 함께 저장된 API 주소도 받는다</summary>

- **전제**: `baseUrl: true`인 키 서비스를 등록한 플러그인이 있고, 그 서비스의 키가 `base_url`과 함께 저장되어 있다
- **행동**: 저장된 키의 `id`와 `service`로 `monti.withStoredKey({ id, service }, use)`를 실행한다
- **결과**:
  - `KEY-USE-5.1` `use`가 복호화된 원문 `secret`과 `{ baseUrl: <저장된 base_url> }`로 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-USE-2</code></strong> 암호화 비밀값이 없으면 저장된 키를 받아 쓸 수 없다</summary>

- **전제**: 키가 하나 저장되어 있고 암호화 비밀값(`secret`)이 설정되지 않은 엔진이다
- **행동**: 저장된 키의 `id`와 `service`로 `monti.withStoredKey({ id, service }, use)`를 실행한다
- **결과**:
  - `KEY-USE-2.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-USE-2.2` `use`가 호출되지 않는다

</details>

<details>
<summary><strong><code>KEY-USE-3</code></strong> 존재하지 않는 키는 받아 쓸 수 없다</summary>

- **전제**: `api_keys`가 비어 있다
- **행동**: 존재하지 않는 `id`로 `monti.withStoredKey({ id, service }, use)`를 실행한다
- **결과**:
  - `KEY-USE-3.1` `NOT_FOUND` 오류를 던진다
  - `KEY-USE-3.2` `use`가 호출되지 않는다

</details>

<details>
<summary><strong><code>KEY-USE-4</code></strong> 다른 서비스의 키로 저장된 키는 받아 쓸 수 없다</summary>

- **전제**: 키가 하나 저장되어 있다
- **행동**: 저장된 키의 `id`와, 저장된 것과 다른 `service`로 `monti.withStoredKey({ id, service }, use)`를 실행한다
- **결과**:
  - `KEY-USE-4.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-USE-4.2` `use`가 호출되지 않는다

</details>

## 7. 키 서비스 목록 (`services`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-SRV-1</code></strong> 플러그인들이 등록한 키 서비스의 이름과 설명, 등록한 플러그인을 등록 순서대로 돌려준다</summary>

- **전제**: `label`과 `description`이 있는 키 서비스를 등록한 플러그인과, 둘 다 없는 키 서비스 둘을 등록한 플러그인이 차례로 등록되어 있다
- **행동**: `keys.services`를 실행한다
- **결과**:
  - `KEY-SRV-1.1` 세 서비스를 등록 순서대로 돌려주며, 각 항목에 `service`, `label`(없으면 `service`), 있는 경우 `description`, 등록한 플러그인의 `name`인 `plugin`이 들어 있다
  - `KEY-SRV-1.2` 어느 항목에도 연결 확인 함수(`check`)가 들어 있지 않다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-SRV-2</code></strong> 표시 이름과 설명이 공백뿐이면 서비스 식별자를 이름으로 쓰고 설명은 넣지 않는다</summary>

- **전제**: `label`과 `description`이 공백 문자뿐인 키 서비스를 등록한 플러그인이 있다
- **행동**: `keys.services`를 실행한다
- **결과**:
  - `KEY-SRV-2.1` `label`이 `service`와 같고 `description`이 없는 항목을 돌려준다

</details>

<details>
<summary><strong><code>KEY-SRV-3</code></strong> 돌려받은 서비스 목록을 고쳐도 등록된 서비스는 바뀌지 않는다</summary>

- **전제**: 키 서비스를 등록한 플러그인이 있고 `keys.services`를 한 번 실행했다
- **행동**: 돌려받은 배열에서 항목을 빼고 남은 항목의 `service`를 바꾼 뒤 `keys.services`를 다시 실행한다
- **결과**:
  - `KEY-SRV-3.1` 두 번째 반환값이 고치기 전과 같다
  - `KEY-SRV-3.2` 원래 `service`로 실행한 `keys.check`가 `{ ok: true }`를 돌려준다

</details>

## 8. 키마다 다른 API 주소 (`base_url`)

### 핵심 요구사항

<details>
<summary><strong><code>KEY-URL-1</code></strong> 키마다 API 주소를 받는 서비스의 키는 주소를 정리해 함께 저장하고 고친다</summary>

- **전제**: `baseUrl: true`인 키 서비스와 그렇지 않은 키 서비스를 등록한 플러그인이 있다
- **행동**: 앞뒤 공백과 끝의 `/`가 붙은 `base_url`로 `keys.create`를, `base_url` 없이 다른 서비스의 `keys.create`를 실행한 뒤, 첫 키에 `keys.update`를 `name`만으로 한 번, `name`과 저장된 것과 같은 `base_url`(끝에 `/`)로 한 번, 새 `base_url`과 새 `secret`으로 한 번 실행하고 `keys.list`를 실행한다
- **결과**:
  - `KEY-URL-1.1` 반환값의 `base_url`이 첫 키는 공백과 끝의 `/`를 뗀 주소이고, 다른 서비스의 키는 `null`이다
  - `KEY-URL-1.2` `secret` 없이 실행한 두 수정은 `name`만 바꾸고 `base_url`과 `last4`는 그대로이다
  - `KEY-URL-1.3` 새 `base_url`과 새 `secret`을 준 키의 `base_url`과 `last4`가 새 값이다
  - `KEY-URL-1.4` `keys.list`에 그 키가 새 주소와 함께 들어 있다

</details>

<details>
<summary><strong><code>KEY-URL-2</code></strong> 연결 확인 함수가 새로 입력한 비밀 키는 입력한 주소와, 저장된 비밀 키는 저장된 주소와 함께 받는다</summary>

- **전제**: `baseUrl: true`인 키 서비스를 등록한 플러그인이 있고 그 서비스의 키가 하나 저장되어 있다
- **행동**: `{ service, secret, base_url }`, `{ id }`로 `keys.check`를 차례로 실행한다
- **결과**:
  - `KEY-URL-2.1` 연결 확인 함수가 차례로 입력한 `secret`과 입력한 주소, 저장된 `secret`과 저장된 주소로 호출된다

</details>

<details>
<summary><strong><code>KEY-URL-3</code></strong> 주소를 받는 서비스만 서비스 목록에서 그렇다고 알린다</summary>

- **전제**: `baseUrl: true`인 키 서비스와 그렇지 않은 키 서비스를 등록한 플러그인이 있다
- **행동**: `keys.services`를 실행한다
- **결과**:
  - `KEY-URL-3.1` 첫 항목에만 `baseUrl: true`가 들어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>KEY-URL-4</code></strong> 주소를 받는 서비스의 키는 주소 없이 만들거나 확인할 수 없다</summary>

- **전제**: `baseUrl: true`인 키 서비스를 등록한 플러그인이 있고 `api_keys`가 비어 있다
- **행동**: `base_url` 없이 `keys.create`와 `keys.check({ service, secret })`를 각각 실행한다
- **결과**:
  - `KEY-URL-4.1` 두 호출 모두 `BAD_REQUEST` 오류를 던진다
  - `KEY-URL-4.2` `api_keys`가 비어 있고 연결 확인 함수가 호출되지 않는다

</details>

<details>
<summary><strong><code>KEY-URL-5</code></strong> 공개 https 주소가 아니면 키를 만들거나 고치거나 확인할 수 없다</summary>

- **전제**: `baseUrl: true`인 키 서비스를 등록한 플러그인이 있고 그 서비스의 키가 하나 저장되어 있다
- **행동**: 빈 문자열, `https:`가 아닌 주소, 자격 증명·쿼리·해시가 있는 주소, 포트가 `0`인 주소, 한글 경로를 `%` 표기로 정리하면 2,048자를 넘는 주소, 루프백·사설망·링크 로컬·CGNAT·멀티캐스트·메타데이터 IP(IPv4를 품은 IPv6 포함)나 `localhost`·`*.localhost`·`*.local`을 가리키는 주소를 각각 `base_url`로 넣어 `keys.create`, 새 `secret`을 함께 준 `keys.update`, `keys.check({ service, secret, base_url })`, `keys.check({ id, base_url })`를 실행한다
- **결과**:
  - `KEY-URL-5.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `KEY-URL-5.2` `api_keys`의 행이 그대로이고 연결 확인 함수가 호출되지 않는다

</details>

<details>
<summary><strong><code>KEY-URL-6</code></strong> 주소를 받지 않는 서비스의 키에는 주소를 줄 수 없다</summary>

- **전제**: `baseUrl`이 없는 키 서비스의 키가 하나 저장되어 있다
- **행동**: 올바른 `base_url`을 넣어 `keys.create`, 새 `secret`을 함께 준 `keys.update`, `keys.check({ service, secret, base_url })`, `keys.check({ id, base_url })`를 실행하고, 플러그인 없이 다시 만든 엔진에서도 `keys.update`를 실행한다
- **결과**:
  - `KEY-URL-6.1` 모든 호출이 `BAD_REQUEST` 오류를 던진다
  - `KEY-URL-6.2` `api_keys`의 행이 그대로이고 연결 확인 함수가 호출되지 않는다

</details>

<details>
<summary><strong><code>KEY-URL-7</code></strong> 비밀 키를 다시 입력하지 않으면 저장된 키의 API 주소를 바꿀 수 없다</summary>

- **전제**: `baseUrl: true`인 키 서비스의 키가 하나 저장되어 있다
- **행동**: 저장된 것과 다른 올바른 `base_url`을 넣고 `secret` 없이 `keys.update`를 실행한다
- **결과**:
  - `KEY-URL-7.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-URL-7.2` `api_keys`의 행이 그대로이다

</details>

<details>
<summary><strong><code>KEY-URL-8</code></strong> 저장된 키를 다른 API 주소로 확인할 수 없다</summary>

- **전제**: `baseUrl: true`인 키 서비스의 키가 하나 저장되어 있다
- **행동**: 저장된 것과 다른 올바른 `base_url`을 넣어 `keys.check({ id, base_url })`를 실행한다
- **결과**:
  - `KEY-URL-8.1` `BAD_REQUEST` 오류를 던진다
  - `KEY-URL-8.2` 연결 확인 함수가 호출되지 않는다

</details>

<details>
<summary><strong><code>KEY-URL-9</code></strong> 주소와 비밀 키를 함께 바꾸는 중에 옛 주소로 저장해도 새 비밀 키가 옛 주소와 짝지어지지 않는다</summary>

- **전제**: `baseUrl: true`인 키 서비스의 키가 하나 저장되어 있다
- **행동**: 새 `base_url`과 새 `secret`을 준 `keys.update`가 커밋되기 전에, 옛 `base_url`을 `secret` 없이 준 `keys.update`를 겹쳐 실행한다
- **결과**:
  - `KEY-URL-9.1` 먼저 시작한 수정은 성공하고 나중 수정은 `BAD_REQUEST` 오류를 던진다
  - `KEY-URL-9.2` `api_keys`의 행에 새 `base_url`과 새 `secret`의 `last4`가 들어 있다

</details>

<details>
<summary><strong><code>KEY-URL-10</code></strong> 서버와 브라우저가 같은 공개 IP 분류 및 키 주소 정리 규칙을 사용한다</summary>

- **전제**: IPv4·IPv6의 허용·거절 대역과 대역 경계 양옆의 주소, 형식이 잘못된 IP 문자열, 정상 및 거절 대상 API 주소가 있다.
- **행동**: 브라우저에서도 가져올 수 있는 `@monti-cms/core/rules`의 `isPublicIpLiteral`과 `normalizeKeyBaseUrl`로 각각 판정한다.
- **결과**:
  - `KEY-URL-10.1` IPv4는 기존 특수 목적·예약 대역을 제외한 주소만, IPv6는 `2000::/3`에서 `2001::/23`, `2001:db8::/32`, `2002::/16`, `3fff::/20`을 제외한 주소만 참이다. 각 대역의 경계 포함 여부도 같다.
  - `KEY-URL-10.2` IP가 아닌 이름·잘못된 숫자·비표준 IPv4 표기·대괄호 또는 scope가 붙은 IP 문자열은 거짓이다. 콜론 압축 및 IPv4를 포함한 45자까지의 올바른 IPv6 표기는 그 실제 IPv6 대역으로 판정한다.
  - `KEY-URL-10.3` 정상 키 주소는 기존처럼 앞뒤 공백과 끝의 `/`를 떼어 정리되며, 다시 정리해도 같은 주소이다.
  - `KEY-URL-10.4` 허용하지 않는 스킴·자격 증명·쿼리·해시·비공개 호스트(`localhost`, `*.localhost`, `*.local` 포함)·포트 0·2,048자 초과 주소는 `undefined`이다.

</details>
