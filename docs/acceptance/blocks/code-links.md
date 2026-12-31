# 시각적 코드 링크 · `CodeRefCard` · 발행 전 검사 인수 조건 (3B-2)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §8의 3B-2단계(순수 앵커 할당·정리, 2단계 시각적 `CodeLinkBanner`, `CodeRefCard`·초안 끊긴 링크 표시·`발행본 보기`, 발행 전 끊긴 코드 링크 검사) 인수 조건이다. `@monti-cms/admin` 호스트 계약의 격리·보안 세부 검증은 [`docs/acceptance/admin/pages/editor/custom-blocks.md`](../admin/pages/editor/custom-blocks.md)(`ADM-CBL-29`–`30`)와 [`docs/acceptance/admin/next.md`](../admin/next.md)(`ADM-NXT-78`)가 담당한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 앵커 할당 · 정리 (`BLK-ANC`) | `@monti-cms/blocks/code`의 `nextAnchorId`·`ensureAnchor`·`removeAnchor`가 `c1`/`c2` 앵커를 재사용·할당·제거한다 | 끊긴 `codeRef`가 예약한 ID 건너뛰기(우연 재연결 방지), 동일 `[start, end)` 재사용, 다른 앵커·줄 효과 보존 |
| 2단계 시각적 코드 링크 (`BLK-LNK`) | 본문→코드(`FormattingToolbar` `코드 연결`)와 코드→본문(`LineMenu` `"본문 글자와 연결"`)이 `CodeLinkBanner`를 통해 단일 트랜잭션으로 `anchor`와 `codeRef`를 연결한다 | 키보드 `CodeNumber`·`Shift+Arrow`+`Enter`, IME 조합 무시, `Escape`/`취소` 무변경, 코드 안/교차·빈 클릭 무시, 원시 펜스 전환 1회 되돌리기, 번역 연결·`발행본 보기`·`tr.docChanged` 자동 취소 |
| `CodeRefCard` · 끊긴 링크 · 발행본 (`BLK-CRD`) | 커서 시 `CodeRefCard`로 대상 요약·중첩 숨긴 패널 펼침 이동·다시 연결·연결 해제를 제공하고, 끊긴 링크는 초안 빨간 점선·발행본 일반 글자로 표시한다 | 공유 앵커 보존 vs 마지막 해제 시 미참조 앵커 정리(1회 되돌리기), 같은 블록 내/다른 블록 간 재연결, 닫힌 접기 줄과 중복 블록 ID 분할 화면 격리, 번역 `blockLinks`, 파일명·앵커 HTML 평문 |
| 발행 전 검사 · 설정 (`BLK-PUB`) | 끊긴 코드 링크를 `확인할 일` 경고와 발행 전 `ConfirmDialog`로 알리고, `tools.links: false` 설정을 따른다 | 굵게 분할 단일 런 1건·떨어진 두 링크 2건 집계, `"돌아가서 확인"` 발행 차단+이동, `"그대로 발행"` 완료, 수정 후 즉시 발행, 번역 `blockLinks` 오경고 0건, `tools.links: false` 3곳(줄 메뉴·서식 막대·카드 `다시 연결`) 숨김 |

---

## 1. 앵커 할당 · 정리 (`unit`, `@monti-cms/blocks/code`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-ANC-1</code></strong> <code>ensureAnchor</code>는 정확히 같은 줄 범위에 이미 있는 앵커 ID를 재사용한다</summary>

- **전제**: `[0, 2)`의 `anchor` `"c1"`과 `[0, 1)`의 `highlight`가 들어 있는 `LineEffect[]`가 있다
- **행동**: 같은 범위 `[0, 2)`로 `ensureAnchor(effects, { start: 0, end: 2 })`를 호출한다
- **결과**:
  - `BLK-ANC-1.1` 반환된 `id`가 `"c1"`이고 새 앵커가 추가되지 않는다

</details>

<details>
<summary><strong><code>BLK-ANC-2</code></strong> <code>ensureAnchor</code>와 <code>nextAnchorId</code>는 기존 앵커와 예약된 끊긴 참조 ID를 건너뛰고 가장 작은 <code>cN</code> ID를 부여한다</summary>

- **전제**: `[3, 4)`의 `anchor` `"c3"`이 들어 있는 `LineEffect[]`와, 삭제된 줄의 끊긴 `codeRef`가 여전히 참조하는 예약 ID 목록 `["c1"]`이 있다
- **행동**: 새 범위 `[4, 6)`에 대해 `ensureAnchor(effects, { start: 4, end: 6 }, ["c1"])`을 호출한다
- **결과**:
  - `BLK-ANC-2.1` 예약된 `"c1"`과 기존 `"c3"`을 건너뛰어 `"c2"`를 부여하고 기존 `"c3"`을 보존한 배열을 반환한다

</details>

<details>
<summary><strong><code>BLK-ANC-3</code></strong> <code>removeAnchor</code>는 지정한 ID의 앵커만 제거하고 다른 앵커와 줄 효과를 보존한다</summary>

- **전제**: `[0, 2)`의 `anchor` `"c1"`, `[3, 4)`의 `anchor` `"c3"`, `[0, 1)`의 `highlight`가 들어 있는 `LineEffect[]`가 있다
- **행동**: `removeAnchor(effects, "c1")`을 호출한다
- **결과**:
  - `BLK-ANC-3.1` `"c1"`만 제거되고 `"c3"`과 `highlight`는 그대로 남는다

</details>

---

## 2. 2단계 시각적 코드 링크 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-LNK-1</code></strong> 본문에서 글자를 골라 코드 줄을 드래그하면 자동 <code>c1</code>/<code>c2</code> 앵커가 연결되고 1회 되돌리기로 함께 취소된다</summary>

- **전제**: 문단과 5줄 TypeScript `codeBlock`이 담긴 초안이 `@monti-cms/blocks/admin` 기본 연결 `<MontiAdmin />`에 열려 있다
- **행동**: 문단 첫 단어를 선택해 서식 막대의 `코드 연결`로 코드 블록 2–3번째 줄 번호를 드래그해 연결하고, 이어서 둘째 단어를 5번째 줄 번호 클릭으로 연결해 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-LNK-1.1` 첫 연결은 `anchor` `"c1"`(`[1, 3)`)과 `codeRef`를, 둘째 연결은 `anchor` `"c2"`(`[4, 5)`)와 `codeRef`를 저장한다
  - `BLK-LNK-1.2` 1회 `되돌리기`로 둘째 `codeRef` 마크와 `"c2"` 앵커가 함께 제거되고 `"c1"` 연결은 유지된다

</details>

<details>
<summary><strong><code>BLK-LNK-2</code></strong> 이미 앵커가 있는 같은 코드 줄 범위에 연결하면 기존 앵커 ID를 중복 없이 재사용한다</summary>

- **전제**: 2–3번째 줄에 `"c1"` 앵커가 이미 걸려 있는 `codeBlock`과 문단이 담긴 초안이 열려 있다
- **행동**: 문단 새 단어를 선택해 `코드 연결`로 같은 2–3번째 줄 범위에 연결해 저장한다
- **결과**:
  - `BLK-LNK-2.1` 중복 앵커를 추가하지 않고 기존 `"c1"`을 재사용해 `codeRef({ block, anchor: "c1" })`를 저장한다

</details>

<details>
<summary><strong><code>BLK-LNK-3</code></strong> 새 코드 줄에 연결할 때 끊긴 <code>codeRef</code>가 여전히 참조하는 예약 ID를 재사용하지 않는다</summary>

- **전제**: 1번째 줄에 `"c1"` 앵커가 있고 문단에 삭제된 `"c2"`를 가리키는 끊긴 `codeRef`가 남아 있는 `codeBlock` 초안이 열려 있다
- **행동**: 문단 새 단어를 선택해 `코드 연결`로 5번째 줄에 연결해 저장한다
- **결과**:
  - `BLK-LNK-3.1` 끊긴 참조가 예약한 `"c2"`를 건너뛰고 `"c3"`을 부여해 기존 끊긴 `codeRef`가 새 줄에 우연히 연결되지 않는다

</details>

<details>
<summary><strong><code>BLK-LNK-4</code></strong> 코드 줄 효과 메뉴의 본문 글자와 연결에서 마우스 드래그로 본문 글자에 연결하고 코드 안이나 빈 클릭은 무시한다</summary>

- **전제**: 문단과 4줄 TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 1번째 줄의 `LineMenu`에서 `"본문 글자와 연결"`을 눌러 `CodeLinkBanner`를 띄운 뒤 코드 블록 안 클릭과 문단 빈 클릭을 시도하고, 이어서 문단 첫 단어를 마우스로 드래그해 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-LNK-4.1` 코드 블록 안 클릭과 문단 빈 클릭에서는 연결 모드가 유지되고, 마우스 드래그 뗌으로 첫 단어의 `codeRef`와 1번째 줄 `"c1"` 앵커가 함께 저장된다
  - `BLK-LNK-4.2` 1회 `되돌리기`로 `codeRef`와 `"c1"` 앵커가 함께 복구된다

</details>

<details>
<summary><strong><code>BLK-LNK-5</code></strong> 코드에서 본문 연결 시 키보드 선택과 <code>ModeBar</code> 연결 버튼 또는 <code>Enter</code>로 확정한다</summary>

- **전제**: 문단과 4줄 TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 3번째 줄의 `LineMenu`에서 `"본문 글자와 연결"`을 눌러 `CodeLinkBanner`를 띄운 뒤 키보드 `Shift+ArrowRight`로 문단 단어를 선택하고 IME 조합 중 `Enter`를 거친 다음 `ModeBar`의 `연결` 버튼(또는 일반 `Enter`)으로 확정해 저장한다
- **결과**:
  - `BLK-LNK-5.1` `Shift+ArrowRight` 첫 글자와 IME 조합 중 `Enter`에서는 조기 확정되지 않으며, `연결` 버튼 클릭 시 선택이 유지된 채 해당 단어의 `codeRef`와 3번째 줄 `"c1"` 앵커가 함께 저장된다

</details>

<details>
<summary><strong><code>BLK-LNK-6</code></strong> 키보드 <code>CodeNumber</code> <code>Enter</code>로 코드 줄에 연결하고 <code>Escape</code>와 취소 버튼은 문서를 바꾸지 않고 초점을 돌려준다</summary>

- **전제**: 문단과 TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 문단 단어를 선택해 `코드 연결`을 연 뒤 `Escape`와 `취소` 버튼으로 각각 취소하고, 다시 열어 키보드로 코드 블록 2번째 줄 `CodeNumber`에 초점을 옮겨 `Enter`로 연결해 저장한다
- **결과**:
  - `BLK-LNK-6.1` `Escape`와 `취소` 버튼 모두 문서를 바꾸지 않고 `CodeLinkBanner`를 닫으며 본문 초점을 복구한다
  - `BLK-LNK-6.2` 키보드 `CodeNumber` `Enter`로 `codeRef`와 2번째 줄 `anchor`가 함께 저장된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-LNK-7</code></strong> 원시 펜스 코드 블록에 첫 시각적 코드 링크를 걸면 정제 줄로 구조화되고 1회 되돌리기로 원시 펜스까지 복구된다</summary>

- **전제**: 문단과 `attrs: { language: "ts", meta: "lnum" }`·`"// [!code ++]\nconst x = 1;\nconst y = 2;"` 원시 펜스 `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 문단 단어를 선택해 `코드 연결`로 코드 블록의 `const y = 2;` 줄(원시 3번째 줄)에 연결해 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-LNK-7.1` 주석 줄이 제거되고 기존 `plus`(`0..1`)와 새 `anchor` `"c1"`(`1..2`) 및 `codeRef`가 단일 트랜잭션으로 저장된다
  - `BLK-LNK-7.2` 1회 `되돌리기`로 `codeRef`가 제거되고 원시 펜스 텍스트 `"// [!code ++]\nconst x = 1;\nconst y = 2;"`와 `meta: "lnum"`이 그대로 복구된다

</details>

<details>
<summary><strong><code>BLK-LNK-8</code></strong> 번역 클릭 연결·발행본 보기 전환·진행 중 문서 변경이 발생하면 코드 링크 모드가 즉시 취소된다</summary>

- **전제**: 번역 편집 화면에서 `바뀜` 상태 글이 열려 있고 문단과 `codeBlock`이 들어 있다
- **행동**: `코드 연결` 모드를 연 상태에서 각각 `발행본 보기` 전환, 원문 칸의 번역 클릭 연결 시작, 그리고 본문 키보드 입력을 실행한다
- **결과**:
  - `BLK-LNK-8.1` 세 경우 모두 `CodeLinkBanner`가 즉시 닫히고 의도하지 않은 `codeRef`나 `anchor`가 남지 않는다

</details>

---

## 3. `CodeRefCard` · 끊긴 링크 표시 · `발행본 보기` (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CRD-1</code></strong> 유효한 코드 연결 카드의 코드로 이동이 닫힌 접기·비활성 탭·비활성 파일·닫힌 줄 접기를 모두 펼쳐 대상 줄을 강조한다</summary>

- **전제**: 닫힌 `Collapsible` 안 비활성 `Tabs` 탭 안 `CodeExplorer`의 비활성 파일(`src/util.ts`)에 닫힌 `collapse`(1–4줄) 안 3번째 줄 `anchor` `"c1"`이 있고, 별도의 원시 펜스 `codeBlock`(`"// @line anchor {0-0} id=\"r1\"\nconst raw = 1;"`)을 가리키는 `codeRef`와 함께 문단에 걸린 초안이 열려 있다
- **행동**: 첫 `codeRef`의 `CodeRefCard`에서 `코드로 이동`을 클릭한 뒤, 원시 펜스 `codeRef`의 `CodeRefCard`에서 `코드로 이동`을 클릭한다
- **결과**:
  - `BLK-CRD-1.1` 첫 `CodeRefCard`에 `"src/util.ts"`와 `"3번째 줄"` 요약, `코드로 이동`·`다시 연결`·`연결 해제` 버튼이 표시된다
  - `BLK-CRD-1.2` `코드로 이동` 클릭 시 닫힌 `Collapsible`·비활성 `Tabs` 탭·비활성 `CodeExplorer` 파일·닫힌 `collapse`가 문서를 바꾸지 않고 모두 펼쳐져 대상 3번째 줄이 강조되며, 원시 펜스 `codeRef` 이동 시 지시자 줄(화면 1번째 줄)이 아닌 실제 코드 줄(화면 2번째 줄 `const raw = 1;`)이 강조된다

</details>

<details>
<summary><strong><code>BLK-CRD-2</code></strong> 연결 해제 시 공유 중인 앵커는 보존하고 마지막 참조를 해제할 때만 미참조 앵커를 함께 정리하며 1회 되돌리기로 복구한다</summary>

- **전제**: 문단 두 단어(그중 첫 단어는 중간에 `bold`가 섞인 단일 `codeRef`)가 모두 같은 `codeBlock`의 `"c1"` 앵커를 가리키는 초안이 열려 있다
- **행동**: 첫 단어의 `CodeRefCard`에서 `연결 해제`를 눌러 저장하고, 이어서 둘째 단어의 `CodeRefCard`에서 `연결 해제`를 눌러 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-CRD-2.1` 첫 단어 해제 후에는 첫 단어의 `codeRef` 전체(`bold` 조각 포함)가 제거되되 둘째 단어가 참조하는 `"c1"` 앵커는 `codeBlock`에 그대로 남는다
  - `BLK-CRD-2.2` 둘째 단어 해제 후에는 둘째 `codeRef`와 미참조 `"c1"` 앵커가 함께 제거되고, 1회 `되돌리기`로 둘째 `codeRef`와 `"c1"` 앵커가 함께 복구된다

</details>

<details>
<summary><strong><code>BLK-CRD-3</code></strong> 다시 연결로 같은 코드 블록의 다른 줄이나 다른 코드 블록의 줄로 교체하면 이전 미참조 앵커까지 한 번에 정리된다</summary>

- **전제**: 코드 블록 A의 1번째 줄(`"c1"`)을 가리키는 `codeRef` 1개와 코드 블록 B가 담긴 초안이 열려 있다
- **행동**: `CodeRefCard`의 `다시 연결`로 먼저 같은 코드 블록 A의 3번째 줄로 바꾼 뒤, 이어서 다른 코드 블록 B의 2번째 줄로 바꿔 저장하고 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-CRD-3.1` 같은 블록 A 내 재연결은 이전 미참조 앵커를 제거하고 새 줄 앵커와 `codeRef`를 단일 변경으로 저장한다
  - `BLK-CRD-3.2` A→B 재연결은 A의 미참조 앵커 제거·B의 새 앵커 추가·`codeRef` 교체를 단일 트랜잭션으로 저장하고 1회 `되돌리기`로 A 연결 상태로 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CRD-4</code></strong> 대상 줄 삭제로 끊긴 연결은 초안에서 빨간 점선과 끊김 카드로 표시되고 다시 연결로 복구된다</summary>

- **전제**: 유효한 `codeRef` 1개(2번째 줄 `"c1"`)와 존재하지 않는 블록을 가리키는 끊긴 `codeRef` 1개가 담긴 초안이 열려 있다
- **행동**: 끊긴 `codeRef`의 표시와 `CodeRefCard`를 확인하고 `다시 연결`로 유효 줄에 복구한 뒤, 원래 유효 `codeRef`가 가리키는 2번째 줄을 삭제했다가 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-CRD-4.1` 끊긴 `codeRef`는 `data-code-ref="broken"` 빨간 점선 밑줄과 `"끊긴 코드 연결"` 카드(`코드로 이동` 없음, `다시 연결`·`연결 해제`만)로 표시되고 `다시 연결`로 유효 상태가 된다
  - `BLK-CRD-4.2` 대상 2번째 줄 삭제 즉시 해당 `codeRef`도 `data-code-ref="broken"`으로 전환되고 1회 `되돌리기`로 유효 상태로 복구된다

</details>

<details>
<summary><strong><code>BLK-CRD-5</code></strong> 발행본 보기와 번역 분할 화면에서 닫힌 접기 줄 연결과 중복 블록 ID 격리가 정확히 동작한다</summary>

- **전제**: 닫힌 `collapse` 안 3번째 줄을 가리키는 유효 `codeRef` 1개와 끊긴 `codeRef` 1개가 담긴 번역 `바뀜` 상태 글(원문 칸과 번역 발행본에 같은 블록 ID가 존재하는 구성 포함)이 열려 있다
- **행동**: `발행본 보기`에서 유효 `codeRef`를 클릭해 닫힌 `collapse` 안 대상 줄로 이동하고 끊긴 `codeRef` 표시를 확인한 뒤, 번역 분할 화면에서 각 판의 `CodeRef` 동작이 자기 판의 코드 블록만 대상으로 하는지 확인한다
- **결과**:
  - `BLK-CRD-5.1` `발행본 보기`에서 닫힌 `collapse` 안 줄을 가리키는 `codeRef`가 끊기지 않고 클릭 시 `CodeReader` 접기를 펼쳐 대상 줄을 강조하며, 끊긴 `codeRef`는 버튼 없는 일반 글자로만 표시된다
  - `BLK-CRD-5.2` 원문 칸과 번역 칸에 같은 블록 ID가 있어도 각 판의 `CodeRef`는 `data-code-scope` 안에서 자기 판의 코드 블록만 강조·이동한다

</details>

<details>
<summary><strong><code>BLK-CRD-6</code></strong> 파일명과 앵커 ID의 HTML 특수문자가 평문으로만 표시되고 번역 <code>blockLinks</code> 연결이 유효하게 이동한다</summary>

- **전제**: 파일명이 `"<img src=x onerror=alert(1)>"`이고 앵커 ID가 `"<svg onload=alert(1)>"`인 `codeBlock`과 연결된 `codeRef` 1개, 그리고 원문 코드 블록 ID를 가리키며 `translationStatus`의 `blockLinks`로 번역 `codeBlock`에 이어진 `codeRef` 1개가 담긴 번역 초안이 열려 있다
- **행동**: 두 `codeRef`의 초안 표시와 `CodeRefCard`를 각각 열고 번역 연결의 `코드로 이동`을 클릭한다
- **결과**:
  - `BLK-CRD-6.1` 파일명과 앵커 ID의 HTML 문자열이 `<img>`·`<svg>` 요소 없이 평문으로만 표시된다
  - `BLK-CRD-6.2` 번역 `blockLinks`로 이어진 `codeRef`가 `broken`이 아닌 유효 연결로 표시되고 `코드로 이동` 시 오른쪽 번역 본문의 대응 `codeBlock`으로 이동하며 왼쪽 원문 칸을 건드리지 않는다

</details>

---

## 4. 발행 전 끊긴 코드 링크 검사 · 설정 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-PUB-1</code></strong> 끊긴 코드 연결이 연속 런 단위로 확인할 일에 집계되고 발행 전 확인 대화창의 돌아가서 확인이 발행을 막고 블록으로 이동한다</summary>

- **전제**: 필수 필드가 모두 채워지고, 한 문단 안에 중간에 `bold`가 섞여 조각이 나뉜 연속 끊긴 `codeRef` 1개와 일반 글자를 사이에 두고 떨어져 같은 끊긴 대상을 가리키는 별개 `codeRef` 1개(총 2건)가 들어 있는 초안 글이 `<MontiAdmin />`에 열려 있다
- **행동**: 하단 상태 줄의 `확인할 일`을 열어 `"끊긴 코드 연결"` 항목을 클릭한 뒤, 상단 `발행` 버튼을 눌러 확인 대화창에서 `"돌아가서 확인"`을 클릭한다
- **결과**:
  - `BLK-PUB-1.1` `확인할 일`에 굵게 분할 연속 연결이 1건으로, 떨어진 별개 연결이 별도 1건으로 합계 2건의 `"끊긴 코드 연결"` 경고가 표시되고 클릭 시 해당 문단 블록으로 스크롤된다
  - `BLK-PUB-1.2` `발행` 클릭 시 발행 요청이 전송되지 않고 2건을 알리는 확인 대화창이 열리며, `"돌아가서 확인"` 클릭 시 대화창이 닫히고 문제 블록으로 이동하며 글 상태는 초안으로 유지된다

</details>

<details>
<summary><strong><code>BLK-PUB-2</code></strong> 발행 전 확인 대화창에서 그대로 발행을 선택하면 발행이 완료된다</summary>

- **전제**: 끊긴 `codeRef` 1건이 들어 있는 초안 글이 `<MontiAdmin />`에 열려 있다
- **행동**: `발행`을 눌러 확인 대화창에서 `"그대로 발행"`을 클릭한다
- **결과**:
  - `BLK-PUB-2.1` 발행 요청이 완료되고 글 상태가 발행됨으로 전환된다

</details>

<details>
<summary><strong><code>BLK-PUB-3</code></strong> 끊긴 코드 연결을 모두 해제한 뒤 발행하면 확인 대화창 없이 즉시 발행된다</summary>

- **전제**: 끊긴 `codeRef` 1건이 들어 있는 발행됨 초안 글(`변경` 대상)이 `<MontiAdmin />`에 열려 있다
- **행동**: 끊긴 `codeRef`의 `CodeRefCard`에서 `연결 해제`를 누른 뒤 `발행`(또는 `변경 발행`)을 클릭한다
- **결과**:
  - `BLK-PUB-3.1` 확인 대화창 없이 즉시 발행 요청이 완료된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-PUB-4</code></strong> 번역 글의 유효 <code>blockLinks</code> 연결은 오경고 없이 즉시 발행된다</summary>

- **전제**: 원문 코드 블록 ID를 가리키고 `translationStatus.blocks`로 번역 `codeBlock`에 이어진 `codeRef`가 있는 번역 초안 글이 열려 있다
- **행동**: `확인할 일`을 확인한 뒤 `발행`을 누른다
- **결과**:
  - `BLK-PUB-4.1` `"끊긴 코드 연결"` 경고가 0건이고 `발행` 시 확인 대화창 없이 즉시 발행된다

</details>

<details>
<summary><strong><code>BLK-PUB-5</code></strong> <code>createCodeEditor({ tools: { links: false } })</code> 설정은 줄 메뉴·서식 막대·카드 다시 연결에서 코드 링크 생성을 모두 숨긴다</summary>

- **전제**: `createCodeEditor({ tools: { links: false } })`가 연결된 초안 글에 기존 `codeRef`가 걸린 문단과 `codeBlock`이 열려 있다
- **행동**: `codeBlock`의 줄 번호를 눌러 `LineMenu`를 열고, 일반 문단 단어를 선택해 `FormattingToolbar`를 확인하며, 기존 `codeRef`에 커서를 두어 `CodeRefCard`를 연다
- **결과**:
  - `BLK-PUB-5.1` `LineMenu`에 `"본문 글자와 연결"`, `FormattingToolbar`에 `코드 연결`, `CodeRefCard`에 `다시 연결`이 모두 표시되지 않고 `CodeRefCard`의 `코드로 이동`·`연결 해제`만 남는다

</details>
