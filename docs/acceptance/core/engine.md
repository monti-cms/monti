# `engine/` 인수 조건

| 기능 | 하는 일 | 주요 거절 |
|---|---|---|
| 직접 호출 | 읽기는 트랜잭션 없이, 쓰기는 트랜잭션·커밋·`onEvent` 통지 순으로, 외부 효과(`effect`)는 트랜잭션 없이 실행 뒤 `onEvent` 통지 순으로 실행한다 | 입력 스키마 불일치 `BAD_REQUEST` |
| `onEvent` · `flushEvents` | 커밋된 쓰기·성공한 외부 효과 이벤트를 구독자마다 독립된 값으로 비동기 격리 통지하고(해제 가능, `sensitive: true` 작업은 미통지), `flushEvents`로 진행 중인 구독자 완료를 기다린다 | 구독자 오류가 커밋·`flushEvents`를 막지 않음, 이벤트로 보낼 입력·결과를 복사할 수 없으면 저장하지 않고 오류 |
| `transaction` · `dryRun` | 여러 호출을 한 트랜잭션으로 묶거나(`transaction`, 읽기·쓰기만 노출), 쓰기만 시험 실행 후 롤백(`dryRun`)한다. 콜백은 두 번째 인자로 그 트랜잭션의 DB(`trx`)를 받는다 | DB 고유 제약 위반(`23505`) `CONFLICT`, 콜백이 잡아도 쓰기 실행 중 오류 또는 DB 오류면 실패(`trx`로 직접 실행한 쿼리의 오류 포함), 콜백이 기다리지 않은 쓰기가 있으면 실패하고 아무것도 저장하지 않음 |
| `plugins` · `spec` | 플러그인 작업·이벤트를 연결하고 `ctx.core`로 코어 기본 작업을 단방향 호출하게 하며, 모든 Operation의 이름·종류·민감 여부·JSON Schema를 반환한다 | 예약 출처 플러그인 이름·빈 키 서비스 식별자 `BAD_REQUEST`, 플러그인 이름·키 서비스 중복 `CONFLICT`, 중복 마이그레이션 단계 이름 오류, 중복 경로·`monti` 최상위 메서드 이름(`spec`, `transaction`, `dryRun`, `onEvent`, `flushEvents`, `withStoredKey`) 충돌 시 `CONFLICT`, `ctx.core`에서 플러그인 작업·허용되지 않은 종류 제외, 내부 쓰기 실행 중 오류·DB 오류·미대기 호출(직접·트랜잭션 내) 시 전체 롤백, 큐에 넣은 이벤트 사본 격리 |

---

## 1. 직접 호출 (`operations`)

### 핵심 요구사항

<details>
<summary><strong><code>ENG-OP-1</code></strong> 읽기 작업을 직접 호출하면 트랜잭션 없이 실행한다</summary>

- **전제**: DB에서 행을 조회하는 읽기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 유효한 입력으로 읽기 Operation을 호출한다
- **결과**:
  - `ENG-OP-1.1` 트랜잭션 없이(`ctx.db.isTransaction === false`) `run`이 실행된다
  - `ENG-OP-1.2` `run`이 조회한 결과가 반환된다
  - `ENG-OP-1.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-OP-2</code></strong> 쓰기 작업을 직접 호출하면 트랜잭션 안에서 실행하고 커밋 뒤 이벤트를 통지한다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 유효한 입력으로 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-OP-2.1` 트랜잭션 안에서(`ctx.db.isTransaction === true`) `run`이 실행된다
  - `ENG-OP-2.2` DB에 행이 커밋된다
  - `ENG-OP-2.3` `run`의 결과가 반환된다
  - `ENG-OP-2.4` 커밋된 뒤 `onEvent` 구독자가 키 경로(`operation`)와 `{ operation, input, output }`으로 호출된다

</details>

<details>
<summary><strong><code>ENG-OP-5</code></strong> 외부 효과 작업을 직접 호출하면 트랜잭션 없이 실행하고 끝난 뒤 이벤트를 통지한다</summary>

- **전제**: 외부 효과 Operation(`defineEffect`)과 `onEvent` 구독자가 등록되어 있다
- **행동**: 유효한 입력으로 해당 외부 효과 Operation을 호출한다
- **결과**:
  - `ENG-OP-5.1` 트랜잭션 없이(`ctx.db.isTransaction === false`) `run`이 실행된다
  - `ENG-OP-5.2` `run`의 결과가 반환된다
  - `ENG-OP-5.3` 실행이 끝난 뒤 `onEvent` 구독자가 `{ operation, input, output }`으로 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENG-OP-3</code></strong> 입력이 스키마에 맞지 않으면 실행하지 않고 거절한다</summary>

- **전제**: 입력 스키마가 있는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 스키마에 맞지 않는 입력으로 Operation을 호출한다
- **결과**:
  - `ENG-OP-3.1` `code`가 `"BAD_REQUEST"`인 `MontiError`가 던져진다
  - `ENG-OP-3.2` `run`이 실행되지 않는다
  - `ENG-OP-3.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-OP-4</code></strong> 쓰기 작업이 실행 중 실패하면 트랜잭션을 롤백하고 이벤트를 통지하지 않는다</summary>

- **전제**: DB에 행을 추가한 뒤 오류를 던지는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 해당 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-OP-4.1` 오류가 던져진다
  - `ENG-OP-4.2` 추가했던 행이 DB에 남아 있지 않는다
  - `ENG-OP-4.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-OP-6</code></strong> 외부 효과 작업이 실행 중 실패하면 이벤트를 통지하지 않는다</summary>

- **전제**: 실행 중 오류를 던지는 외부 효과 Operation(`defineEffect`)과 `onEvent` 구독자가 등록되어 있다
- **행동**: 해당 외부 효과 Operation을 호출한다
- **결과**:
  - `ENG-OP-6.1` 오류가 던져진다
  - `ENG-OP-6.2` `onEvent` 구독자가 호출되지 않는다

</details>

## 2. 이벤트 구독 (`onEvent`)

### 핵심 요구사항

<details>
<summary><strong><code>ENG-EVT-1</code></strong> 이벤트 구독자의 오류가 쓰기 결과와 다른 구독자의 통지를 막지 않는다</summary>

- **전제**: 동기 예외를 던지는 구독자, 실패하는 Promise를 돌려주는 구독자, 정상 구독자가 순서대로 등록되어 있다
- **행동**: 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-EVT-1.1` `run`의 결과가 반환된다
  - `ENG-EVT-1.2` DB에 행이 커밋된다
  - `ENG-EVT-1.3` 정상 구독자가 이벤트를 받는다

</details>

<details>
<summary><strong><code>ENG-EVT-2</code></strong> 해제한 이벤트 구독자는 통지를 받지 않는다</summary>

- **전제**: `onEvent`로 등록한 구독자를 반환된 함수로 해제했다
- **행동**: 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-EVT-2.1` 해제한 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-EVT-6</code></strong> 민감 작업은 성공해도 이벤트 구독자에게 통지하지 않는다</summary>

- **전제**: `sensitive: true`가 붙은 쓰기 Operation과 외부 효과 Operation, `onEvent` 구독자가 등록되어 있다
- **행동**: 두 작업을 직접 호출하고, 민감 쓰기 Operation은 `monti.transaction` 안에서도 호출한다
- **결과**:
  - `ENG-EVT-6.1` 세 호출 모두 정상 실행되어 결과를 반환한다
  - `ENG-EVT-6.2` `onEvent` 구독자가 한 번도 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-EVT-7</code></strong> 진행 중인 이벤트 구독자와 그 안에서 이어진 이벤트 작업이 모두 끝날 때까지 기다릴 수 있다</summary>

- **전제**: 첫 번째 쓰기 이벤트에서 잠시 대기한 뒤 두 번째 쓰기를 실행하는 비동기 구독자, 두 번째 쓰기 이벤트에서 잠시 대기한 뒤 완료 표시를 남기는 비동기 구독자, 실패하는 Promise를 돌려주는 비동기 구독자가 등록되어 있다
- **행동**: 첫 번째 쓰기 Operation을 호출한 뒤 `monti.flushEvents()`를 실행한다
- **결과**:
  - `ENG-EVT-7.1` 쓰기 호출 자체는 비동기 구독자가 끝나기 전에 먼저 반환한다
  - `ENG-EVT-7.2` `monti.flushEvents()`는 실패하는 구독자가 있어도 오류를 던지지 않고 정상 완료된다
  - `ENG-EVT-7.3` `monti.flushEvents()`가 끝난 시점에 첫 번째 구독자의 후속 쓰기와 두 번째 구독자의 완료 표시가 모두 반영되어 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENG-EVT-3</code></strong> 구독자가 받은 이벤트 값을 고치려 해도 다른 구독자와 호출자의 반환값은 바뀌지 않는다</summary>

- **전제**: 객체를 돌려주는 쓰기 Operation과, 받은 `event.output`의 속성을 바꾸려 하는 첫 번째 구독자, 받은 값을 기록하는 두 번째 구독자가 순서대로 등록되어 있다
- **행동**: 해당 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-EVT-3.1` 호출자가 돌려받은 반환값은 원래 값 그대로이다
  - `ENG-EVT-3.2` 두 번째 구독자가 받은 `event.output`도 원래 값 그대로이다

</details>

<details>
<summary><strong><code>ENG-EVT-5</code></strong> 이벤트로 보낼 값을 복사할 수 없으면 쓰기가 저장되지 않는다</summary>

- **전제**: DB에 행을 추가하고 이벤트를 내는 쓰기 Operation이, 복사할 수 없는 값이 든 유효한 입력을 받거나 복사할 수 없는 값이 든 결과를 돌려준다
- **행동**: 그 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-EVT-5.1` 호출이 오류를 던진다
  - `ENG-EVT-5.2` DB에 행이 남지 않는다

</details>

## 3. 트랜잭션 · 드라이런 (`transaction` · `dryRun`)

### 핵심 요구사항

<details>
<summary><strong><code>ENG-TX-1</code></strong> `transaction` 콜백 안의 호출은 한 트랜잭션을 공유하고 커밋된 뒤 호출 순서대로 이벤트를 통지한다</summary>

- **전제**: DB에 행을 추가하는 쓰기 두 개, 행을 조회하는 읽기, `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.transaction` 안에서 `tx`로 첫 번째 쓰기, 읽기, 두 번째 쓰기를 순서대로 호출한다
- **결과**:
  - `ENG-TX-1.1` 세 호출 모두 같은 트랜잭션(`ctx.db`)을 공유한다
  - `ENG-TX-1.2` 콜백 안의 읽기가 첫 번째 쓰기가 추가한 행을 조회한다
  - `ENG-TX-1.3` 트랜잭션이 커밋되기 전에는 `onEvent` 구독자가 호출되지 않는다
  - `ENG-TX-1.4` 트랜잭션이 커밋된 뒤 `onEvent` 구독자가 두 쓰기의 이벤트만 첫 번째 쓰기, 두 번째 쓰기 순서로 받는다
  - `ENG-TX-1.5` 콜백의 반환값이 `monti.transaction`의 결과로 반환된다

</details>

<details>
<summary><strong><code>ENG-TX-2</code></strong> `transaction` 콜백이 중간에 실패하면 전체를 롤백하고 이벤트를 통지하지 않는다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.transaction` 안에서 쓰기를 실행한 뒤 오류를 던진다
- **결과**:
  - `ENG-TX-2.1` 오류가 던져진다
  - `ENG-TX-2.2` 추가했던 행이 DB에 남아 있지 않는다
  - `ENG-TX-2.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-3</code></strong> `dryRun` 콜백은 쓰기만 노출하고 실행 뒤 롤백하며 이벤트를 통지하지 않는다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation, 읽기 Operation, `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.dryRun` 안에서 쓰기 Operation을 호출하고 그 결과를 반환한다
- **결과**:
  - `ENG-TX-3.1` `tx`에 읽기 Operation이 노출되지 않는다
  - `ENG-TX-3.2` 쓰기 Operation이 실행되어 결과가 `monti.dryRun`의 반환값으로 돌아온다
  - `ENG-TX-3.3` 추가했던 행이 롤백되어 DB에 남아 있지 않는다
  - `ENG-TX-3.4` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-7</code></strong> `transaction` 콜백이 두 번째 인자로 받은 트랜잭션 DB에 직접 쓴 행은 Operation 쓰기와 함께 커밋된다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation이 등록되어 있다
- **행동**: `monti.transaction((tx, trx) => …)` 안에서 `tx`로 쓰기 Operation을 호출하고 `trx`로 다른 행을 직접 추가한 뒤, `trx`로 조회한 행들을 반환한다
- **결과**:
  - `ENG-TX-7.1` 반환값에 쓰기 Operation이 추가한 행과 `trx`로 직접 추가한 행이 모두 들어 있다
  - `ENG-TX-7.2` 두 행 모두 DB에 남아 있다

</details>

<details>
<summary><strong><code>ENG-TX-8</code></strong> `transaction` 콜백이 실패하면 트랜잭션 DB에 직접 쓴 행도 함께 롤백된다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation이 등록되어 있다
- **행동**: `monti.transaction((tx, trx) => …)` 안에서 `tx`로 쓰기 Operation을 호출하고 `trx`로 다른 행을 직접 추가한 뒤 오류를 던진다
- **결과**:
  - `ENG-TX-8.1` 오류가 던져진다
  - `ENG-TX-8.2` 두 행 모두 DB에 남아 있지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-9</code></strong> `dryRun` 콜백도 두 번째 인자로 트랜잭션 DB를 받고, 직접 쓴 행은 실행 뒤 롤백된다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation이 등록되어 있다
- **행동**: `monti.dryRun((tx, trx) => …)` 안에서 `tx`로 쓰기 Operation을 호출하고 `trx`로 다른 행을 직접 추가한 뒤, `trx`로 조회한 행들을 반환한다
- **결과**:
  - `ENG-TX-9.1` 반환값에 쓰기 Operation이 추가한 행과 `trx`로 직접 추가한 행이 모두 들어 있다
  - `ENG-TX-9.2` 두 행 모두 롤백되어 DB에 남아 있지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-12</code></strong> 외부 효과 작업은 트랜잭션과 시험 실행 안에서 부를 수 없다</summary>

- **전제**: 읽기·쓰기·외부 효과 Operation이 각각 하나씩 등록되어 있다
- **행동**: `monti.transaction` 콜백의 `tx`와 `monti.dryRun` 콜백의 `tx`를 확인한다
- **결과**:
  - `ENG-TX-12.1` `transaction`의 `tx`에 외부 효과 Operation이 노출되지 않는다
  - `ENG-TX-12.2` `dryRun`의 `tx`에 외부 효과 Operation이 노출되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENG-TX-4</code></strong> 쓰기 중 DB 고유 제약 위반이 나면 충돌 오류로 바꾸고 롤백한다</summary>

- **전제**: 한 번의 실행 안에서 행 하나를 추가한 뒤 같은 기본 키로 다시 추가하는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 해당 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-TX-4.1` `code`가 `"CONFLICT"`인 `MontiError`가 던져진다
  - `ENG-TX-4.2` 먼저 추가했던 행이 롤백되어 DB에 남아 있지 않는다
  - `ENG-TX-4.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-5</code></strong> 콜백 안에서 DB 고유 제약 위반이 난 뒤 콜백이 그 오류를 무시하고 끝까지 가도 트랜잭션과 드라이런은 실패한다</summary>

- **전제**: ENG-TX-4와 같이 같은 기본 키를 두 번 넣어 `CONFLICT`가 나는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.transaction`·`monti.dryRun` 콜백 안에서 그 쓰기 Operation을 호출해 던져진 오류를 무시하고 콜백을 끝까지 실행한다
- **결과**:
  - `ENG-TX-5.1` `code`가 `"CONFLICT"`인 `MontiError`로 실패하고 성공 값을 돌려주지 않는다
  - `ENG-TX-5.2` 콜백 안에서 먼저 추가했던 행이 롤백되어 DB에 남아 있지 않는다
  - `ENG-TX-5.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-6</code></strong> 콜백 안에서 DB 쓰기가 실패하면 콜백이 그 오류를 잡아도 트랜잭션과 드라이런은 실패한다</summary>

- **전제**: 정상 쓰기 Operation 하나, DB 오류를 내는 쓰기 Operation 하나, `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.transaction`·`monti.dryRun` 콜백에서 정상 쓰기를 먼저 실행한 뒤 DB 오류가 나는 쓰기를 호출해 `try/catch`로 잡고 정상 값을 반환한다
- **결과**:
  - `ENG-TX-6.1` 그 DB 오류를 던지고 성공 값을 돌려주지 않는다
  - `ENG-TX-6.2` 먼저 실행한 정상 쓰기의 행이 롤백되어 DB에 남아 있지 않는다
  - `ENG-TX-6.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-10</code></strong> 콜백이 트랜잭션 DB에 직접 실행한 쿼리의 DB 오류를 잡고 정상 반환해도 트랜잭션과 드라이런은 실패한다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.transaction`·`monti.dryRun` 콜백에서 `tx`로 쓰기 Operation을 먼저 실행한 뒤, `trx`로 직접 실행한 쿼리의 DB 오류를 `try/catch`로 잡고 정상 값을 반환한다
- **결과**:
  - `ENG-TX-10.1` 중단된 트랜잭션 DB 오류(`25P02`)를 던지고 성공 값을 돌려주지 않는다
  - `ENG-TX-10.2` 먼저 실행한 쓰기 Operation의 행이 DB에 남아 있지 않는다
  - `ENG-TX-10.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-11</code></strong> 콜백이 기다리지 않은 쓰기가 있으면 트랜잭션과 드라이런은 실패하고 아무것도 저장하지 않는다</summary>

- **전제**: DB에 행을 추가하는 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.transaction`·`monti.dryRun` 콜백에서 행 하나를 저장한 뒤, 다른 행을 추가하는 작업을 기다리지 않고 반환한다
- **결과**:
  - `ENG-TX-11.1` 오류를 던진다
  - `ENG-TX-11.2` 두 행 모두 DB에 없다
  - `ENG-TX-11.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-13</code></strong> 여러 쓰기 작업 중 하나가 실행 중 실패하면 호출자가 오류를 잡아도 전체를 되돌린다</summary>

- **전제**: 개발 서버에 정상 폴더 추가·설정 이름 변경 쓰기와 `folders`에 행을 추가한 뒤 DB 오류가 아닌 `MontiError`를 던지는 쓰기 및 `onEvent` 구독자가 있다
- **행동**: `monti.transaction((tx, trx) => …)` 안에서 정상 폴더 추가, `trx`의 별도 폴더 추가, `config.update`를 실행한 뒤 실패하는 쓰기를 호출해 오류를 잡고 정상 값을 반환한다
- **결과**:
  - `ENG-TX-13.1` 실패한 쓰기가 던진 최초 오류를 그대로 던진다
  - `ENG-TX-13.2` 이번에 추가한 `folders`의 행이 모두 없다
  - `ENG-TX-13.3` `monti.config.get()`의 사이트 이름이 기존 값이다
  - `ENG-TX-13.4` `monti.config.ts`가 기존 파일 그대로이다
  - `ENG-TX-13.5` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-TX-14</code></strong> 시험 실행에서 쓰기가 실패하면 오류를 잡아도 성공으로 끝나지 않는다</summary>

- **전제**: 정상 폴더 추가와 DB 오류가 아닌 오류를 내기 직전 다른 폴더 행을 추가하는 쓰기 및 `onEvent` 구독자가 있다
- **행동**: `monti.dryRun` 안에서 정상 쓰기 뒤 실패 쓰기를 실행해 오류를 잡고 정상 값을 반환한다
- **결과**:
  - `ENG-TX-14.1` 실패한 쓰기가 던진 최초 오류를 그대로 던진다
  - `ENG-TX-14.2` 추가했던 `folders`의 행이 모두 없다
  - `ENG-TX-14.3` `onEvent` 구독자가 호출되지 않는다

</details>

## 4. 플러그인 (`plugins`)

### 핵심 요구사항

<details>
<summary><strong><code>ENG-PLG-1</code></strong> 플러그인의 작업과 이벤트 구독자를 엔진에 연결한다</summary>

- **전제**: 쓰기 Operation과 `onEvent`를 가진 플러그인이 등록되어 있다
- **행동**: 플러그인이 등록한 쓰기 Operation을 `monti.<resource>.<action>`으로 호출한다
- **결과**:
  - `ENG-PLG-1.1` 플러그인의 쓰기 Operation이 실행되어 결과가 반환된다
  - `ENG-PLG-1.2` 커밋된 뒤 플러그인의 `onEvent(event, { monti })`가 호출된다

</details>

<details>
<summary><strong><code>ENG-PLG-4</code></strong> 플러그인 읽기 작업은 `ctx.core`로 코어 읽기 작업을 호출할 수 있다</summary>

- **전제**: 행을 읽는 코어 읽기 Operation과 내부에서 `ctx.core`로 그 코어 읽기를 호출하는 플러그인 읽기 Operation이 등록되어 있다
- **행동**: 플러그인 읽기 Operation을 직접 호출한다
- **결과**:
  - `ENG-PLG-4.1` 코어 읽기 Operation의 결과가 반환된다

</details>

<details>
<summary><strong><code>ENG-PLG-5</code></strong> 트랜잭션 안에서 부른 플러그인 읽기 작업의 `ctx.core`는 같은 트랜잭션의 미커밋 변경을 본다</summary>

- **전제**: 행을 추가하는 코어 쓰기 Operation, 행을 읽는 코어 읽기 Operation, 그리고 내부에서 `ctx.core`로 그 코어 읽기를 호출하는 플러그인 읽기 Operation이 등록되어 있다
- **행동**: `monti.transaction` 안에서 코어 쓰기 Operation을 실행한 뒤 같은 트랜잭션에서 플러그인 읽기 Operation을 호출한다
- **결과**:
  - `ENG-PLG-5.1` 플러그인 읽기 Operation이 방금 추가한 미커밋 행을 읽어 돌려준다

</details>

<details>
<summary><strong><code>ENG-PLG-6</code></strong> 플러그인 쓰기 작업은 `ctx.core`로 코어 읽기·쓰기 작업을 같은 트랜잭션에서 실행하고 커밋 뒤 완료 순서대로 이벤트를 통지한다</summary>

- **전제**: 코어 읽기·쓰기 Operation과, 내부에서 `ctx.core`로 코어 쓰기·코어 읽기를 차례로 실행하고 반환값을 변이시키는 플러그인 쓰기 Operation, 그리고 `onEvent` 구독자가 등록되어 있다
- **행동**: 플러그인 쓰기 Operation을 직접 호출한다
- **결과**:
  - `ENG-PLG-6.1` 내부 `ctx.core` 읽기가 방금 실행한 내부 `ctx.core` 쓰기의 행을 본다
  - `ENG-PLG-6.2` 커밋 뒤 `onEvent`에 내부 코어 쓰기 이벤트, 그다음 바깥 플러그인 쓰기 이벤트 순서로 통지된다
  - `ENG-PLG-6.3` 내부 코어 쓰기 반환값에 나중에 함수를 덧붙여도 큐에 확정된 내부 이벤트 사본이 손상 없이 통지된다

</details>

<details>
<summary><strong><code>ENG-PLG-7</code></strong> 플러그인 쓰기 작업이 실패하면 내부 `ctx.core` 쓰기와 단계 변경이 함께 롤백되고 이벤트는 통지되지 않는다</summary>

- **전제**: 개발 서버에서 내부 `ctx.core`로 코어 쓰기와 사이트 이름 변경(`config.update`)을 실행한 뒤 오류를 던지는 플러그인 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 플러그인 쓰기 Operation을 직접 호출한다
- **결과**:
  - `ENG-PLG-7.1` 오류가 던져진다
  - `ENG-PLG-7.2` 내부 `ctx.core` 쓰기가 롤백되어 DB에 남지 않고 사이트 이름도 원래 값 그대로이다
  - `ENG-PLG-7.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-PLG-8</code></strong> `monti.dryRun` 안에서 실행한 플러그인 쓰기 작업의 `ctx.core` 읽기·쓰기와 단계 변경은 시험 실행 뒤 함께 롤백된다</summary>

- **전제**: 개발 서버에서 내부 `ctx.core`로 코어 쓰기, 사이트 이름 변경(`config.update`), 코어 읽기를 차례로 실행해 읽은 값을 돌려주는 플러그인 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: `monti.dryRun` 콜백 안에서 그 플러그인 쓰기 Operation을 호출한다
- **결과**:
  - `ENG-PLG-8.1` 플러그인 쓰기 작업이 내부 `ctx.core` 쓰기로 넣은 행과 바뀐 사이트 이름을 확인해 반환한다
  - `ENG-PLG-8.2` 호출이 끝난 뒤 DB에 행이 남아 있지 않고 사이트 이름도 원래 값 그대로이다
  - `ENG-PLG-8.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-PLG-9</code></strong> 플러그인 외부 효과 작업은 `ctx.core`로 코어 읽기·쓰기·외부 효과 작업을 실행할 수 있다</summary>

- **전제**: 코어 읽기·쓰기·외부 효과 Operation과, 내부에서 `ctx.core`로 세 작업을 차례로 호출하는 플러그인 외부 효과 Operation이 등록되어 있다
- **행동**: 플러그인 외부 효과 Operation을 호출한다
- **결과**:
  - `ENG-PLG-9.1` 세 코어 작업이 모두 실행되고 결과가 반환된다
  - `ENG-PLG-9.2` 내부 코어 쓰기가 DB에 커밋되어 남아 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ENG-PLG-2</code></strong> 플러그인의 작업 경로가 기존 경로와 겹치면 엔진 생성을 거절한다</summary>

- **전제**: 이미 존재하는 `<resource>.<action>`과 같은 경로의 Operation을 가진 플러그인이 주어진다
- **행동**: 엔진을 생성한다
- **결과**:
  - `ENG-PLG-2.1` 오류가 던져진다

</details>

<details>
<summary><strong><code>ENG-PLG-3</code></strong> 서버가 이미 쓰는 이름은 플러그인 리소스 이름으로 쓸 수 없다</summary>

- **전제**: 리소스 이름이 `spec`, `transaction`, `dryRun`, `onEvent`, `flushEvents`, `withStoredKey` 중 하나인 Operation을 가진 플러그인이 주어진다
- **행동**: 해당 플러그인으로 `createMonti`와 `specOf`를 각각 호출한다
- **결과**:
  - `ENG-PLG-3.1` 두 호출 모두 `CONFLICT` 오류를 던진다

</details>

<details>
<summary><strong><code>ENG-PLG-10</code></strong> 읽기·쓰기·외부 효과 컨텍스트의 `ctx.core`에는 플러그인 작업과 허용되지 않은 작업 종류가 노출되지 않는다</summary>

- **전제**: 코어 읽기·쓰기·외부 효과 Operation이 있는 리소스에 새 액션을 덧붙이고 별도 리소스도 등록한 플러그인의 읽기·쓰기·외부 효과 Operation이 등록되어 있다
- **행동**: 세 플러그인 Operation을 각각 호출해 `ctx.core`의 키 구성을 반환받는다
- **결과**:
  - `ENG-PLG-10.1` 세 컨텍스트의 `ctx.core` 모두 플러그인 리소스와 기존 코어 리소스에 플러그인이 덧붙인 액션을 포함하지 않는다
  - `ENG-PLG-10.2` 읽기 컨텍스트의 `ctx.core`에는 코어 쓰기·외부 효과 작업이 없다
  - `ENG-PLG-10.3` 쓰기 컨텍스트의 `ctx.core`에는 코어 외부 효과 작업이 없다

</details>

<details>
<summary><strong><code>ENG-PLG-11</code></strong> 플러그인 쓰기 작업이 `ctx.core`의 DB 오류를 잡아도 트랜잭션 전체가 실패하고 롤백된다</summary>

- **전제**: 내부에서 코어 정상 쓰기 뒤 DB 오류가 나는 코어 쓰기를 `try/catch`로 잡고 정상 반환하는 플러그인 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 플러그인 쓰기 Operation을 직접 호출한다
- **결과**:
  - `ENG-PLG-11.1` 그 DB 오류를 던지고 성공 값을 돌려주지 않는다
  - `ENG-PLG-11.2` 먼저 쓴 행이 롤백되어 DB에 남지 않는다
  - `ENG-PLG-11.3` `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-PLG-12</code></strong> 플러그인 쓰기 작업이 `ctx.core` 호출을 기다리지 않고 반환하면 직접 호출과 트랜잭션 안 모두에서 실패하고 롤백된다</summary>

- **전제**: 내부에서 코어 쓰기를 `await` 없이 시작하고 바로 반환하는 플러그인 쓰기 Operation과 `onEvent` 구독자가 등록되어 있다
- **행동**: 그 플러그인 쓰기 Operation을 직접 호출하고, 또 `monti.transaction` 콜백 안에서 호출한 뒤 바깥 콜백이 잠깐 기다렸다가 반환하게 실행한다
- **결과**:
  - `ENG-PLG-12.1` 직접 호출과 `monti.transaction` 호출 모두 오류를 던진다
  - `ENG-PLG-12.2` 두 경우 모두 DB에 행이 남지 않는다
  - `ENG-PLG-12.3` 두 경우 모두 `onEvent` 구독자가 호출되지 않는다

</details>

<details>
<summary><strong><code>ENG-PLG-13</code></strong> 플러그인이 내부 쓰기 오류를 잡아도 앞서 실행한 쓰기까지 모두 되돌린다</summary>

- **전제**: 개발 서버에 `ctx.core`의 폴더 추가·설정 이름 변경 뒤 DB 오류가 아닌 오류를 내기 직전 별도 폴더 행을 추가하는 코어 쓰기를 실행하는 플러그인 쓰기 및 `onEvent` 구독자가 있다
- **행동**: 실패하는 내부 쓰기의 오류를 잡고 정상 값을 반환하도록 만든 플러그인 쓰기를 직접 호출한다
- **결과**:
  - `ENG-PLG-13.1` 내부 쓰기가 던진 최초 오류를 그대로 던진다
  - `ENG-PLG-13.2` 추가했던 `folders`의 행이 모두 없다
  - `ENG-PLG-13.3` `monti.config.get()`의 사이트 이름이 기존 값이다
  - `ENG-PLG-13.4` `monti.config.ts`가 기존 파일 그대로이다
  - `ENG-PLG-13.5` `onEvent` 구독자가 호출되지 않는다

</details>

## 5. 명세 (`spec`)

<details>
<summary><strong><code>ENG-SPEC-1</code></strong> 명세는 엔진의 모든 Operation을 이름, 종류, 민감 여부, 입력 JSON Schema로 나열한다</summary>

- **전제**: 읽기 Operation 하나(입력: 문자열 `id`와 선택 문자열 `locale`), 쓰기 Operation 하나, `sensitive: true`인 외부 효과 Operation 하나를 가진 리소스와, 같은 리소스에 쓰기 Operation을 더하는 플러그인이 등록되어 있다
- **행동**: `monti.spec()`을 실행한다
- **결과**:
  - `ENG-SPEC-1.1` Operation마다 `{ name, kind, input }` 하나씩이고 `name`은 `<resource>.<action>` 키 경로이다
  - `ENG-SPEC-1.2` `kind`가 읽기는 `"read"`, 쓰기는 `"write"`, 외부 효과는 `"effect"`이다
  - `ENG-SPEC-1.3` 읽기 Operation의 `input`이 `id`는 필수 문자열, `locale`은 선택 문자열인 객체의 JSON Schema이다
  - `ENG-SPEC-1.4` 플러그인이 더한 Operation도 포함된다
  - `ENG-SPEC-1.5` `sensitive: true`인 Operation만 명세에 `sensitive: true`가 포함된다

</details>

<details>
<summary><strong><code>ENG-SPEC-2</code></strong> 글을 발행하거나 발행을 취소하는 도구의 명세에는 확인해야 할 글 버전이 필수로 들어 있다</summary>

- **전제**: 코어의 `entries` 리소스가 등록된 `monti`가 있다.
- **행동**: `monti.spec()`을 실행한다.
- **결과**:
  - `ENG-SPEC-2.1` `entries.publish`·`entries.unpublish` 입력 JSON Schema에서 `id`, `locale`, `expected_version`, `expected_published_version`가 모두 필수 속성이다.
  - `ENG-SPEC-2.2` 두 `expected_published_version` 입력은 `null` 또는 공통 계약의 버전 문자열이고 `expected_version`은 버전 문자열이다.

</details>
