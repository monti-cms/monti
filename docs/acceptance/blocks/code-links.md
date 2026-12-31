# 시각적 코드 링크 · `CodeRefCard` · 발행 전 검사 인수 조건 (3B-2)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §8의 3B-2단계(순수 앵커 할당·정리, 2단계 시각적 `CodeLinkBanner`, `CodeRefCard`·초안 끊긴 링크 표시·`발행본 보기`, 발행 전 끊긴 코드 링크 검사) 인수 조건이다. `@monti-cms/admin` 호스트 계약의 격리·보안 세부 검증은 [`docs/acceptance/admin/pages/editor/custom-blocks.md`](../admin/pages/editor/custom-blocks.md)(`ADM-CBL-29`–`30`)와 [`docs/acceptance/admin/next.md`](../admin/next.md)(`ADM-NXT-78`)가 담당한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 앵커 할당 · 정리 (`BLK-ANC`) | `nextAnchorId`·`ensureAnchor`·`removeAnchor`가 `c1`/`c2` 앵커를 할당·재사용·제거한다 | 기존 앵커 ID 건너뛰기, 동일 `[start, end)` 재사용, 다른 앵커·줄 효과 보존 |
| 2단계 시각적 코드 링크 (`BLK-LNK`) | 본문→코드(`FormattingToolbar` `코드 연결`)와 코드→본문(`LineMenu` `"본문 글자와 연결"`)이 `CodeLinkBanner`를 통해 단일 트랜잭션으로 `anchor`와 `codeRef`를 연결한다 | 키보드 `CodeNumber`·`Shift+Arrow`+`Enter`, `Escape`/`취소` 무변경, 코드 안·빈 클릭 무시, 원시 펜스 전환 1회 되돌리기, 번역 연결·`발행본 보기` 상호 배타 |
| `CodeRefCard` · 끊긴 링크 · 발행본 (`BLK-CRD`) | 커서 시 `CodeRefCard`로 대상 요약·숨긴 패널 펼침 이동·다시 연결·연결 해제를 제공하고, 끊긴 링크는 초안 빨간 점선·발행본 일반 글자로 표시한다 | 다른 `codeRef` 공유 앵커 보존 vs 마지막 해제 시 미참조 앵커 정리(1회 되돌리기), 번역 `blockLinks` 유효 인식, HTML 특수문자 평문 표시 |
| 발행 전 검사 · 설정 (`BLK-PUB`) | 끊긴 코드 링크를 `확인할 일` 경고와 발행 전 `ConfirmDialog`로 알리고, `tools.links: false` 설정을 따른다 | `"돌아가서 확인"` 발행 차단 + 이동, `"그대로 발행"` 완료, 수정 후 즉시 발행, 번역 `blockLinks` 오경고 0건 |

---

## 1. 앵커 할당 · 정리 (`unit`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-ANC-1</code></strong> <code>ensureAnchor</code>가 동일 범위 앵커는 재사용하고 새 범위에는 비어 있는 가장 작은 <code>cN</code> ID를 부여한다</summary>

- **전제**: `[0, 2)`의 `anchor` `"c1"`, `[3, 4)`의 `anchor` `"c3"`, `[0, 1)`의 `highlight`가 들어 있는 `LineEffect[]`가 있다
- **행동**: 동일 범위 `[0, 2)`와 새 범위 `[4, 6)`에 대해 `ensureAnchor`를 각각 호출하고, `"c1"`에 대해 `removeAnchor`를 호출한다
- **결과**:
  - `BLK-ANC-1.1` 동일 범위 `[0, 2)` 호출은 기존 `"c1"`을 그대로 재사용하고 새 앵커를 추가하지 않는다
  - `BLK-ANC-1.2` 새 범위 `[4, 6)` 호출은 비어 있는 가장 작은 `"c2"`를 부여해 기존 효과를 보존한 배열을 반환한다
  - `BLK-ANC-1.3` `removeAnchor`로 `"c1"`을 지우면 `"c3"`과 `highlight`는 그대로 남는다

</details>

---

## 2. 2단계 시각적 코드 링크 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-LNK-1</code></strong> 본문에서 글자를 골라 코드 줄을 클릭·드래그하면 자동 <code>c1</code>/<code>c2</code> 앵커로 연결되고 1회 되돌리기로 함께 취소된다</summary>

- **전제**: 문단과 5줄 TypeScript `codeBlock`이 담긴 초안이 `@monti-cms/blocks/admin` 기본 연결 `<MontiAdmin />`에 열려 있다
- **행동**: 문단 첫 단어를 선택해 서식 막대의 `코드 연결`을 눌러 `CodeLinkBanner`를 띄운 뒤 코드 블록 2–3번째 줄 번호를 드래그해 연결하고, 두 번째 단어를 선택해 같은 2–3번째 줄에 다시 연결하며, 세 번째 단어를 선택해 5번째 줄에 연결해 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-LNK-1.1` 첫 연결은 `anchor` `"c1"`(`[1, 3)`)과 `codeRef({ block, anchor: "c1" })`를, 두 번째 연결은 동일 `"c1"`을 재사용해 중복 앵커 없이, 세 번째 연결은 새 `"c2"`(`[4, 5)`)를 저장한다
  - `BLK-LNK-1.2` 세 번째 연결 직후 1회 `되돌리기`를 실행하면 세 번째 `codeRef` 마크와 `"c2"` 앵커가 함께 제거되고 `"c1"` 연결은 유지된다

</details>

<details>
<summary><strong><code>BLK-LNK-2</code></strong> 코드 줄 효과 메뉴의 본문 글자와 연결에서 마우스 드래그와 키보드 선택으로 본문 글자에 연결한다</summary>

- **전제**: 문단과 4줄 TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 1번째 줄의 `LineMenu`에서 `"본문 글자와 연결"`을 눌러 `CodeLinkBanner`를 띄운 뒤 코드 블록 안 클릭과 문단 빈 클릭이 무시됨을 확인하고 문단 첫 단어를 마우스로 드래그해 연결하며, 이어서 3번째 줄에서 `"본문 글자와 연결"`을 눌러 문단 둘째 단어를 키보드 `Shift+ArrowRight`로 선택한 뒤 `ModeBar`의 `연결` 버튼(또는 `Enter`)으로 확정해 저장하고 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-LNK-2.1` 코드 블록 안 클릭·문단 빈 클릭에서는 연결 모드가 유지되고, 마우스 드래그 뗌으로 첫 단어에 `codeRef`와 1번째 줄 `"c1"` 앵커가 함께 저장된다
  - `BLK-LNK-2.2` 키보드 선택 중 첫 글자에서 조기 확정되지 않으며 `Enter` 또는 `연결` 버튼으로 둘째 단어에 `codeRef`와 3번째 줄 `"c2"` 앵커가 함께 저장되고, 1회 `되돌리기`로 둘 다 함께 복구된다

</details>

<details>
<summary><strong><code>BLK-LNK-3</code></strong> 키보드만으로 본문에서 코드 줄을 골라 연결하고 <code>Escape</code>와 취소 버튼은 문서를 바꾸지 않고 초점을 돌려준다</summary>

- **전제**: 문단과 TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 문단 단어를 선택해 `코드 연결`을 연 뒤 `Escape`로 취소하고, 다시 열어 `CodeLinkBanner`의 `취소` 버튼으로 취소한 다음, 세 번째로 열어 키보드로 코드 블록의 `CodeNumber`에 초점을 옮겨 `Enter`로 2번째 줄에 연결해 저장한다
- **결과**:
  - `BLK-LNK-3.1` `Escape`와 `취소` 버튼 모두 문서를 바꾸지 않고 `CodeLinkBanner`를 닫으며 본문 초점을 복구한다
  - `BLK-LNK-3.2` 키보드 `CodeNumber` `Enter`로 `codeRef`와 2번째 줄 `anchor`가 함께 저장된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-LNK-4</code></strong> 원시 펜스 코드 블록에 첫 시각적 코드 링크를 걸면 정제 줄로 구조화되고 1회 되돌리기로 원시 펜스까지 복구된다</summary>

- **전제**: 문단과 `attrs: { language: "ts", meta: "lnum" }`·`"// [!code ++]\nconst x = 1;\nconst y = 2;"` 원시 펜스 `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 문단 단어를 선택해 `코드 연결`로 코드 블록의 `const y = 2;` 줄(원시 3번째 줄)에 연결해 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-LNK-4.1` 주석 줄이 제거되고 기존 `plus`(`0..1`)와 새 `anchor` `"c1"`(`1..2`) 및 `codeRef`가 단일 트랜잭션으로 저장된다
  - `BLK-LNK-4.2` 1회 `되돌리기`로 `codeRef`가 제거되고 원시 펜스 텍스트 `"// [!code ++]\nconst x = 1;\nconst y = 2;"`와 `meta: "lnum"`이 그대로 복구된다

</details>

<details>
<summary><strong><code>BLK-LNK-5</code></strong> 번역 클릭 연결이나 발행본 보기로 전환하면 진행 중이던 코드 링크 모드가 즉시 취소된다</summary>

- **전제**: 번역 편집 화면에서 `바뀜` 상태 글이 열려 있고 문단과 `codeBlock`이 들어 있다
- **행동**: 문단 단어로 `코드 연결`을 열어 `CodeLinkBanner`가 떠 있는 상태에서 `발행본 보기`로 전환했다가 돌아오고, 다시 `코드 연결`을 연 상태에서 원문 칸의 번역 클릭 연결을 시작한다
- **결과**:
  - `BLK-LNK-5.1` `발행본 보기` 전환과 번역 클릭 연결 시작 모두에서 `CodeLinkBanner`가 즉시 닫히고 문서에 잘못된 마크나 앵커가 남지 않는다

</details>

---

## 3. `CodeRefCard` · 끊긴 링크 표시 · `발행본 보기` (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CRD-1</code></strong> 유효한 코드 연결에 커서를 두면 대상 요약 카드가 뜨고 코드로 이동이 숨긴 패널과 닫힌 접기를 펼쳐 대상 줄을 강조한다</summary>

- **전제**: 비활성 `Tabs` 탭 안 `CodeExplorer`의 비활성 파일(`src/util.ts`)에 닫힌 `collapse`(1–4줄) 안 3번째 줄 `anchor` `"c1"`이 있고, 문단에 그 앵커를 가리키는 `codeRef`가 걸린 초안이 열려 있다
- **행동**: 문단의 `codeRef` 글자에 커서를 두어 `CodeRefCard`를 연 뒤 `코드로 이동` 버튼을 클릭한다
- **결과**:
  - `BLK-CRD-1.1` `CodeRefCard`에 `"src/util.ts"`와 `"3번째 줄"` 요약, `코드로 이동`·`다시 연결`·`연결 해제` 버튼이 표시된다
  - `BLK-CRD-1.2` `코드로 이동` 클릭 시 비활성 탭·`CodeExplorer` 파일·닫힌 `collapse`가 문서를 바꾸지 않고 펼쳐지며 대상 3번째 줄이 화면에 보이고 강조된다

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
<summary><strong><code>BLK-CRD-3</code></strong> 카드의 다시 연결로 기존 연결이나 끊긴 연결을 새 코드 줄로 교체하면 이전 미참조 앵커까지 한 번에 정리된다</summary>

- **전제**: 코드 블록 A(`"c1"`)를 가리키는 `codeRef` 1개와 존재하지 않는 블록을 가리키는 끊긴 `codeRef` 1개, 그리고 코드 블록 B가 담긴 초안이 열려 있다
- **행동**: 첫 `codeRef`의 `CodeRefCard`에서 `다시 연결`을 눌러 코드 블록 B의 2번째 줄을 선택해 저장하고 1회 `되돌리기`를 확인한 뒤, 끊긴 `codeRef`의 `CodeRefCard`에서 `다시 연결`을 눌러 코드 블록 B의 1번째 줄에 연결해 저장한다
- **결과**:
  - `BLK-CRD-3.1` 코드 블록 A→B `다시 연결` 시 A의 미참조 `"c1"` 제거·B의 새 `"c1"` 추가·`codeRef` 교체가 단일 트랜잭션으로 저장되고 1회 `되돌리기`로 원복된다
  - `BLK-CRD-3.2` 끊긴 `codeRef`를 코드 블록 B에 `다시 연결`하면 빨간 점선 표시가 사라지고 유효 연결로 저장된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CRD-4</code></strong> 대상 줄 삭제로 끊긴 연결은 초안에서 빨간 점선과 끊김 카드로 표시되고 발행본 보기에서는 블로그 코드 연결 동작과 평문 폴백을 따른다</summary>

- **전제**: 유효한 `codeRef` 1개(2번째 줄 `"c1"`)와 끊긴 `codeRef` 1개가 담긴 `바뀜` 상태 글이 열려 있다
- **행동**: 초안에서 끊긴 `codeRef`의 스타일과 `CodeRefCard`를 확인하고, 유효 `codeRef`가 가리키는 2번째 줄을 삭제한 뒤 스타일 변화를 확인하고 되돌린 다음, `발행본 보기`로 전환해 유효 `codeRef` 클릭 이동과 끊긴 `codeRef`의 표시를 확인한다
- **결과**:
  - `BLK-CRD-4.1` 초안에서 끊긴 `codeRef`는 `data-code-ref="broken"` 빨간 점선 밑줄과 `"끊긴 코드 연결"` 카드(`코드로 이동` 없음, `다시 연결`·`연결 해제`만)로 표시되며, 대상 줄 삭제 즉시 유효 링크도 `broken`으로 전환되고 1회 `되돌리기`로 복구된다
  - `BLK-CRD-4.2` `발행본 보기`에서는 유효 `codeRef`가 `CodeReader`의 대상 줄을 강조·이동하고 끊긴 `codeRef`는 버튼 없는 일반 글자로만 표시된다

</details>

<details>
<summary><strong><code>BLK-CRD-5</code></strong> 파일명·앵커의 HTML 특수문자가 평문으로만 표시되고 번역 글의 <code>blockLinks</code> 코드 블록 연결이 유효하게 인식된다</summary>

- **전제**: 파일명이 `"<img src=x onerror=alert(1)>"`인 `codeBlock`과 연결된 `codeRef` 1개, 그리고 원문 코드 블록 ID를 가리키며 `translationStatus`의 `blockLinks`로 번역 `codeBlock`에 이어진 `codeRef` 1개가 담긴 번역 초안이 열려 있다
- **행동**: 두 `codeRef`의 초안 표시와 `CodeRefCard`를 각각 열고 번역 연결의 `코드로 이동`을 클릭한다
- **결과**:
  - `BLK-CRD-5.1` 파일명 특수문자가 `<img>` 요소 없이 평문으로만 표시된다
  - `BLK-CRD-5.2` 번역 `blockLinks`로 이어진 `codeRef`가 `broken`이 아닌 유효 연결로 표시되고 `코드로 이동` 시 오른쪽 번역 본문의 대응 `codeBlock`으로 이동하며 왼쪽 원문 칸을 건드리지 않는다

</details>

---

## 4. 발행 전 끊긴 코드 링크 검사 · 설정 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-PUB-1</code></strong> 끊긴 코드 연결이 확인할 일에 경고로 나타나고 발행 시 확인 대화창에서 돌아가서 확인을 누르면 발행을 막고 해당 블록으로 이동한다</summary>

- **전제**: 필수 필드가 모두 채워지고 끊긴 `codeRef` 2건이 들어 있는 초안 글이 `<MontiAdmin />`에 열려 있다
- **행동**: 하단 상태 줄의 `확인할 일`을 열어 `"끊긴 코드 연결"` 항목을 클릭한 뒤, 상단 `발행` 버튼을 눌러 확인 대화창에서 `"돌아가서 확인"`을 클릭한다
- **결과**:
  - `BLK-PUB-1.1` `확인할 일`에 `"끊긴 코드 연결"` 경고 항목이 표시되고 클릭 시 해당 문단 블록으로 스크롤된다
  - `BLK-PUB-1.2` `발행` 클릭 시 발행 요청이 전송되지 않고 끊긴 연결 건수를 알리는 확인 대화창이 열리며, `"돌아가서 확인"` 클릭 시 대화창이 닫히고 첫 끊긴 링크 블록으로 이동하며 글 상태는 초안으로 유지된다

</details>

<details>
<summary><strong><code>BLK-PUB-2</code></strong> 발행 전 확인 대화창에서 그대로 발행을 선택하면 발행되고 끊긴 연결을 모두 정리한 뒤에는 확인 대화창 없이 즉시 발행된다</summary>

- **전제**: 끊긴 `codeRef` 1건이 들어 있는 초안 글이 `<MontiAdmin />`에 열려 있다
- **행동**: `발행`을 눌러 확인 대화창에서 `"그대로 발행"`을 선택해 발행을 완료한 뒤, 해당 끊긴 `codeRef`를 `연결 해제`하고 `변경 발행`을 누른다
- **결과**:
  - `BLK-PUB-2.1` `"그대로 발행"` 클릭 시 발행 요청이 완료되고 글 상태가 발행됨으로 전환된다
  - `BLK-PUB-2.2` 끊긴 `codeRef`를 해제한 뒤 `변경 발행`을 누르면 확인 대화창 없이 즉시 발행된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-PUB-3</code></strong> 번역 글의 유효 <code>blockLinks</code> 연결은 오경고 없이 즉시 발행된다</summary>

- **전제**: 원문 코드 블록 ID를 가리키고 `translationStatus.blocks`로 번역 `codeBlock`에 이어진 `codeRef`가 있는 번역 초안 글이 열려 있다
- **행동**: `확인할 일`을 확인한 뒤 `발행`을 누른다
- **결과**:
  - `BLK-PUB-3.1` `"끊긴 코드 연결"` 경고가 0건이고 `발행` 시 확인 대화창 없이 즉시 발행된다

</details>

<details>
<summary><strong><code>BLK-PUB-4</code></strong> <code>createCodeEditor({ tools: { links: false } })</code> 설정은 코드 링크 도구를 숨긴다</summary>

- **전제**: `createCodeEditor({ tools: { links: false } })`가 연결된 초안 글에 `codeBlock`이 열려 있다
- **행동**: `codeBlock`의 줄 번호를 눌러 `LineMenu`를 연다
- **결과**:
  - `BLK-PUB-4.1` `LineMenu`에 `"본문 글자와 연결"` 항목이 표시되지 않는다

</details>
