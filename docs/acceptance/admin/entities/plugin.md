# `entities/plugin/` 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 4절과 [`docs/design/admin/design-components.md`](../../../design/admin/design-components.md) 상태 줄 절을 바탕으로 정한 화면 확장 플러그인(`AdminPlugin`)과 공통 상태 줄의 인수 조건이다.

| 기능 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 상태 줄 단추 · 팝업 · 드래그 정렬 | 등록한 플러그인의 상태 줄 단추를 세우고, 좌우 드래그 앤 드롭으로 바꾼 순서를 `localStorage`(`monti.admin.statusBarTools`)에 기억하며, 단추를 누르면 우하단 팝업(`FloatingPanel surface="floating"`)을 열어 화면 맥락이 바뀌어도 열린 팝업의 입력 상태와 새 맥락을 유지한다 | 한 번에 팝업 하나만 열림(다른 상태 줄 단추·`Monti` 클릭 시 기존 팝업 닫힘), 닫기 단추·`Escape`로 닫힘, `when(context)`가 거짓이 되면 단추 숨김 및 열린 팝업 자동 닫힘 |
| 순수 항목 해석 · 순서 계산 · 글쓰기 진단 수집 | `resolveStatusBarItems`로 저장된 순서와 화면 조건을 합쳐 표시할 상태 줄 항목을 추리고, `reorderStatusBarKeys`로 드래그 이동 후의 새 키 순서를 계산하며, `collectPluginDiagnostics`로 각 플러그인의 `diagnoseEntry` 결과를 등록 순서대로 수집한다 | 사라진 플러그인 저장 키 자동 제외 및 새 플러그인 뒤쪽 추가, 같은 위치·없는 키 이동 시 기존 순서 유지, `when` · `label` · `badgeCount` · `diagnoseEntry` 예외 격리, 중복 플러그인 이름·중복 항목 `id` 선행 항목 우선 유지 |

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-PLG-1</code></strong> <code>[story]</code> 상태 줄에 등록한 플러그인 단추를 누르면 우하단에 해당 팝업을 연다</summary>

- **전제**: 상태 줄에 `배포`(배지 `2`)와 `SEO` 단추를 순서대로 등록한 두 플러그인이 있다
- **행동**: 상태 줄의 `배포` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-1.1` 상태 줄 오른쪽(`Monti` 앞)에 `배포` 단추(배지 `2`)와 `SEO` 단추가 등록 순서대로 표시된다
  - `ADM-PLG-1.2` `배포` 단추의 `aria-pressed`가 `"true"`가 된다
  - `ADM-PLG-1.3` 우하단에 `배포` 팝업이 열린다

</details>

<details>
<summary><strong><code>ADM-PLG-2</code></strong> <code>[story]</code> 다른 상태 줄 단추를 누르면 열려 있던 팝업을 닫고 새 팝업만 연다</summary>

- **전제**: 상태 줄에 `배포` 플러그인 단추와 `Monti` 단추가 있고 `배포` 팝업이 열려 있다
- **행동**: 상태 줄의 `Monti` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-2.1` `배포` 팝업이 닫힌다
  - `ADM-PLG-2.2` `배포` 단추의 `aria-pressed`가 `"false"`가 된다
  - `ADM-PLG-2.3` `Monti` 창이 열린다

</details>

<details>
<summary><strong><code>ADM-PLG-3</code></strong> <code>[story]</code> 화면 맥락이 바뀌어도 열려 있는 플러그인 팝업의 입력 상태는 유지되고 새 맥락이 전달된다</summary>

- **전제**: 메모 입력칸과 현재 `context.collection` 표시를 둔 `배포` 팝업이 `collection: "posts"` 맥락에서 열려 있고 메모 입력칸에 `"1차 배포"`가 입력되어 있다
- **행동**: 화면 맥락을 `collection: "tags"`로 바꾼다
- **결과**:
  - `ADM-PLG-3.1` `배포` 팝업 안 메모 입력칸의 값이 `"1차 배포"`로 유지된다
  - `ADM-PLG-3.2` `배포` 팝업에 표시된 컬렉션이 `"tags"`로 바뀐다

</details>

<details>
<summary><strong><code>ADM-PLG-4</code></strong> <code>[story]</code> 열린 플러그인 팝업의 닫기 단추를 누르면 팝업이 닫힌다</summary>

- **전제**: `배포` 플러그인 팝업이 열려 있다
- **행동**: 팝업 헤더의 `닫기` 단추를 클릭한다
- **결과**:
  - `ADM-PLG-4.1` `배포` 팝업이 화면에서 사라진다
  - `ADM-PLG-4.2` `배포` 단추의 `aria-pressed`가 `"false"`가 된다

</details>

<details>
<summary><strong><code>ADM-PLG-12</code></strong> <code>[story]</code> 상태 줄의 플러그인 단추를 끌어 놓으면 순서가 바뀌고 브라우저에 저장된다</summary>

- **전제**: 상태 줄에 `배포`(`deploy:main`)와 `SEO`(`seo:main`) 단추를 순서대로 등록한 두 플러그인이 있다
- **행동**: 상태 줄의 `SEO` 단추를 `배포` 단추 앞으로 끌어 놓는다
- **결과**:
  - `ADM-PLG-12.1` 상태 줄에서 `SEO` 단추가 `배포` 단추보다 앞에 표시된다
  - `ADM-PLG-12.2` `localStorage`의 `monti.admin.statusBarTools`에 `order`가 `["seo:main", "deploy:main"]`으로 저장된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-PLG-5</code></strong> <code>[story]</code> 열린 플러그인 팝업에서 Escape 키를 누르면 팝업이 닫힌다</summary>

- **전제**: `배포` 플러그인 팝업이 열려 있다
- **행동**: `Escape` 키를 누른다
- **결과**:
  - `ADM-PLG-5.1` `배포` 팝업이 화면에서 사라진다
  - `ADM-PLG-5.2` `배포` 단추의 `aria-pressed`가 `"false"`가 된다

</details>

<details>
<summary><strong><code>ADM-PLG-6</code></strong> <code>[story]</code> 플러그인의 표시 조건이 거짓이 되면 단추를 숨기고 열려 있던 팝업도 닫는다</summary>

- **전제**: `when: (ctx) => ctx.screen === "editor"` 조건을 가진 `MDX` 플러그인의 팝업이 `screen: "editor"` 맥락에서 열려 있다
- **행동**: 화면 맥락을 `screen: "list"`로 바꾼다
- **결과**:
  - `ADM-PLG-6.1` 상태 줄에서 `MDX` 단추가 사라진다
  - `ADM-PLG-6.2` 열려 있던 `MDX` 팝업이 닫힌다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-PLG-7</code></strong> <code>[unit]</code> 저장된 순서와 화면 조건을 합쳐 표시할 상태 줄 항목을 순서대로 추린다</summary>

- **전제**: `배포`(`deploy:main`), `MDX`(`mdx:main`, `when`이 `false` 반환), `SEO`(`seo:main`), 새로 추가된 `통계`(`stats:main`)가 순서대로 등록되어 있고, 저장된 순서 배열 `["seo:main", "removed:old", "deploy:main"]`이 주어진다
- **행동**: `resolveStatusBarItems(plugins, context, savedOrder)`를 호출한다
- **결과**:
  - `ADM-PLG-7.1` 사라진 `"removed:old"`와 `when`이 `false`인 `"mdx:main"`은 결과에서 제외된다
  - `ADM-PLG-7.2` 저장된 순서를 따른 `"seo:main"` → `"deploy:main"` 뒤에 새 항목 `"stats:main"`이 붙어 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-8</code></strong> <code>[unit]</code> 등록된 플러그인들의 글쓰기 진단을 등록 순서대로 수집한다</summary>

- **전제**: 진단 항목을 1개씩 반환하는 두 플러그인 `seo`와 `style`이 순서대로 등록되어 있다
- **행동**: 현재 초안 맥락으로 `collectPluginDiagnostics(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-8.1` 고유 키 `"seo:<id>"`, `"style:<id>"`가 붙은 진단 항목 2개가 등록 순서대로 반환된다

</details>

<details>
<summary><strong><code>ADM-PLG-13</code></strong> <code>[unit]</code> 상태 줄 단추를 다른 단추 자리로 옮기면 바뀐 키 순서를 계산한다</summary>

- **전제**: 현재 키 순서 `["deploy:main", "seo:main", "stats:main"]`이 있다
- **행동**: `"stats:main"`을 `"deploy:main"` 자리로 옮겨 `reorderStatusBarKeys(keys, "stats:main", "deploy:main")`을 호출한다
- **결과**:
  - `ADM-PLG-13.1` `["stats:main", "deploy:main", "seo:main"]`이 반환된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-PLG-9</code></strong> <code>[unit]</code> 상태 줄 항목의 조건이나 라벨·배지 계산에서 오류가 나면 그 항목만 건너뛴다</summary>

- **전제**: `when`에서 오류를 던지는 항목, `label` 함수에서 오류를 던지는 항목, `badgeCount` 함수에서 오류를 던지는 항목, 정상 항목 1개가 함께 등록되어 있다
- **행동**: `resolveStatusBarItems(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-9.1` 예외를 던지지 않고 정상 항목 1개만 반환한다

</details>

<details>
<summary><strong><code>ADM-PLG-10</code></strong> <code>[unit]</code> 글쓰기 진단 함수에서 오류가 나면 그 플러그인만 건너뛴다</summary>

- **전제**: `diagnoseEntry`에서 오류를 던지는 플러그인과 정상 진단 1개를 반환하는 플러그인이 함께 등록되어 있다
- **행동**: `collectPluginDiagnostics(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-10.1` 예외를 던지지 않고 정상 플러그인의 진단 1개만 반환한다

</details>

<details>
<summary><strong><code>ADM-PLG-11</code></strong> <code>[unit]</code> 플러그인 이름이나 항목 id가 겹치면 먼저 등록한 항목만 남긴다</summary>

- **전제**: 같은 항목 `id: "dup"`을 두 번 가진 첫 번째 `"alpha"` 플러그인과, 같은 이름 `"alpha"`로 등록된 두 번째 플러그인이 있다
- **행동**: `resolveStatusBarItems(plugins, context)`를 호출한다
- **결과**:
  - `ADM-PLG-11.1` 첫 번째 `"alpha"` 플러그인의 첫 `"alpha:dup"` 항목 하나만 반환된다

</details>
