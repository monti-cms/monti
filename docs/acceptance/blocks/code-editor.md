# 어드민 GUI 코드 블록 편집기 인수 조건 (3B-1)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §7의 3B-1단계(`@monti-cms/ui` `CodeEditorFrame`, `@monti-cms/admin` `codeEditor` 호스트 계약 연동, `@monti-cms/blocks/admin` GUI 코드 블록 편집기) 인수 조건이다. `@monti-cms/admin` 호스트 계약의 격리·보안 세부 검증은 [`docs/acceptance/admin/pages/editor/custom-blocks.md`](../admin/pages/editor/custom-blocks.md) (`ADM-CBL-25` · `ADM-CBL-26`)가 담당한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 진입점 · 본체 · 언어/파일명 (`BLK-CED-1`–`4`) | `codeEditor`가 초안·발행본 보기에 `CodeEditorFrame`과 실시간 Shiki를 그리고, `FloatingBar`로 언어 검색·파일명·줄 번호·복사를 제어한다 | 목록 밖 언어 안전 표시, IME 조합 가드, `CodeExplorer` 안 중복 파일명 숨김, `readOnly` 쓰기 차단 |
| 줄 번호 선택 · 줄 효과 · 접기 · 이동 (`BLK-CED-5`–`7`) | 줄 번호 클릭·드래그·`Shift+클릭`·우클릭으로 `LineMenu`를 열어 6종 줄 효과·접기·`처음부터 펼치기`를 제어하고 편집 시 효과를 추적한다 | 부분 선택(`1/2`) 토글, 교차·동일 시작 접기 비활성화, 닫힌 접기 커서 자동 펼침(로컬), 1회 되돌리기 원자 복구 |
| 코드 안 글자 효과 · 정규식 규칙 (`BLK-CED-8`–`10`) | 코드 안 허용 서식과 `codeTip`·`codeFold`를 편집하고, `RulesCard`로 정규식 규칙을 추가·수정·삭제한다 | 문단 막대 `codeTip`/`codeFold` 숨김, 빈 패턴·문법 오류·ReDoS·빈 툴팁 거절, HTML 평문 렌더링 |

---

## 1. 진입점 · 본체 · 언어/파일명 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CED-1</code></strong> 관리자 진입점이 코드 블록 편집기와 코드 전용 마크 설정을 내보내고 초안에 실시간 Shiki 문법 색을 그린다</summary>

- **전제**: TypeScript `codeBlock`이 담긴 초안 문서와 `@monti-cms/blocks/admin`의 `blocks`·`marks`·`codeMarks`·`components`·`editorComponents`·`editorMarks`·`codeEditor`가 연결된 `<MontiAdmin />`이 열려 있다
- **행동**: 초안 편집기에서 `codeBlock`의 렌더링과 문법 색 로드 결과를 확인한다
- **결과**:
  - `BLK-CED-1.1` `@monti-cms/blocks/admin`이 `codeEditor`와 `scope: "code"`인 `editorMarks.codeTip`·`editorMarks.codeFold`를 내보낸다
  - `BLK-CED-1.2` 초안 `codeBlock`이 `@monti-cms/ui` `CodeEditorFrame` 안에서 언어 이름과 `--shiki-light`·`--shiki-dark` 실시간 문법 색 토큰을 그린다

</details>

<details>
<summary><strong><code>BLK-CED-2</code></strong> 도구 행의 검색 가능 언어 선택기로 언어를 바꾸면 실시간 문법 색과 헤더 표시가 갱신되고 저장된다</summary>

- **전제**: 언어가 없는 `codeBlock`과 목록에 없는 언어 `"zig-custom"`이 지정된 `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 첫 번째 코드 블록의 도구 행에서 언어 선택기를 열어 `"python"`을 검색·선택한 뒤 저장하고, 두 번째 코드 블록의 헤더와 선택기 표시를 확인한다
- **결과**:
  - `BLK-CED-2.1` 첫 번째 코드 블록의 헤더가 `"Python"`으로 바뀌고 Python 문법 색 토큰이 적용되며 저장된 `attrs.language`가 `"python"`이다
  - `BLK-CED-2.2` 목록 밖 언어 `"zig-custom"` 코드 블록이 오류 없이 `"zig-custom"`으로 표시되고 선택기에서도 현재 언어로 확인된다

</details>

<details>
<summary><strong><code>BLK-CED-3</code></strong> 도구 행의 파일 이름·줄 번호·복사가 동작하고 코드 탐색기 안에서는 중복 파일명 컨트롤을 숨긴다</summary>

- **전제**: 최상위 `codeBlock` 1개와 `codeExplorer` 안의 자식 `codeBlock` 1개가 담긴 초안이 열려 있다
- **행동**: 최상위 `codeBlock`에서 파일 이름을 `"src/app.ts"`로 입력(`Enter`)하고 줄 번호를 켠 뒤 저장하며 복사 버튼을 누르고, `codeExplorer` 안의 `codeBlock` 헤더와 도구 행을 확인한다
- **결과**:
  - `BLK-CED-3.1` 최상위 `codeBlock` 헤더에 `"src/app.ts"`와 줄 번호가 표시되고 저장된 문서에 `title: "src/app.ts"`와 `lineNumbers: true`가 기록된다
  - `BLK-CED-3.2` 복사 버튼을 누르면 지시자와 UI 기호가 빠진 순수 코드만 클립보드에 기록된다
  - `BLK-CED-3.3` `codeExplorer` 안의 `codeBlock`은 중복 파일명 헤더와 `파일 이름` 도구 버튼을 표시하지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CED-4</code></strong> 발행본 보기에서는 편집 도구 없이 문법 색·제목·줄 번호·줄 효과·접기 열닫기와 복사만 동작한다</summary>

- **전제**: `title`, `lineNumbers: true`, `highlight`, 닫힌 `collapse`가 들어 있는 TypeScript `codeBlock`이 발행본으로 준비되어 `<MontiAdmin />`의 `발행본 보기`가 열려 있다
- **행동**: `발행본 보기`에서 코드 블록의 표시 요소와 접기 클릭·복사 버튼을 확인한다
- **결과**:
  - `BLK-CED-4.1` `FloatingBar`·`LineMenu`·`RulesCard` 등 쓰기 컨트롤이 나타나지 않고 문법 색·제목·줄 번호·줄 효과가 표시된다
  - `BLK-CED-4.2` 닫힌 접기의 `"접힌 N줄"` 또는 화살표를 클릭하면 숨겨진 줄이 펼쳐지고 복사 버튼으로 순수 코드를 복사할 수 있다

</details>

---

## 2. 줄 번호 선택 · 줄 효과 · 접기 · 편집 추적 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CED-5</code></strong> 줄 번호 선택과 우클릭·도구 행으로 줄 효과 메뉴를 열어 6종 줄 효과를 부분 선택 포함해 토글하고 저장한다</summary>

- **전제**: 5줄 코드의 2번째 줄에만 `plus`가 걸려 있는 `codeBlock`이 초안에 열려 있다
- **행동**: 2–3번째 줄 번호를 드래그(`Shift+클릭` 포함)해 `LineMenu`를 열어 `plus`의 부분 적용 상태(`1/2`)를 확인하고 `highlight`와 `warning`을 건 뒤 저장한다
- **결과**:
  - `BLK-CED-5.1` 2–3번째 줄 선택 시 `LineMenu`에 `"2–3번째 줄 효과"`와 `plus`의 부분 선택 상태가 표시된다
  - `BLK-CED-5.2` `highlight`와 `warning`을 토글해 저장하면 `attrs.lines`에 `[1, 3)` 범위의 `highlight`·`warning`이 기록되고 화면에 강조·물결 밑줄이 표시된다

</details>

<details>
<summary><strong><code>BLK-CED-6</code></strong> 줄 효과 메뉴로 여러 줄을 접고 처음부터 펼치기·해제를 제어하며 닫힌 접기 안에 커서가 들어가면 자동으로 펼쳐진다</summary>

- **전제**: 6줄 `codeBlock`이 초안에 열려 있다
- **행동**: 2–4번째 줄을 선택해 `LineMenu`에서 `"이 줄들 접기"`를 누른 뒤, 접기 버튼을 눌러 닫아 `"접힌 2줄"` 표시를 확인하고 커서를 접힌 줄로 이동한 다음, 다시 `LineMenu`에서 `"처음부터 펼치기"`를 켜고 저장한다
- **결과**:
  - `BLK-CED-6.1` 접기를 걸면 2–4번째 줄 번호 옆에 접기 화살표와 세로선(`mid`·`end`)이 표시되고, 닫으면 `"접힌 2줄"`이 보이며 닫힌 줄로 커서가 이동하면 문서를 바꾸지 않고 임시로 펼쳐진다
  - `BLK-CED-6.2` `"처음부터 펼치기"`를 켜고 저장하면 `attrs.lines`의 `collapse`에 `attrs: { open: true }`가 기록된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CED-7</code></strong> 겹치는 접기는 메뉴에서 비활성화되고 코드 줄 삽입·삭제 시 줄 효과와 한 줄 규칙이 같은 트랜잭션으로 이동하며 1회 되돌리기로 복구된다</summary>

- **전제**: 6줄 코드에 `1..4` 접기와 5번째 줄(`index 4`)의 `highlight`·한 줄 규칙이 걸려 있는 `codeBlock`이 초안에 열려 있다
- **행동**: 3–5번째 줄을 선택해 `LineMenu`의 접기 항목을 확인한 뒤, 첫 줄 앞에 새 줄을 입력해 저장하고 이어서 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-CED-7.1` 기존 `1..4` 접기와 교차하는 3–5번째 줄 선택 시 `LineMenu`의 `"이 줄들 접기"`가 비활성화되고 `"다른 접기와 겹침"` 안내가 표시된다
  - `BLK-CED-7.2` 첫 줄 앞에 새 줄을 넣으면 접기·`highlight`·한 줄 규칙이 모두 한 줄 아래로 이동하고 1회 `되돌리기`로 텍스트와 줄 효과·규칙이 함께 원래 위치로 복구된다

</details>

---

## 3. 코드 안 글자 효과 · 정규식 규칙 카드 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CED-8</code></strong> 코드 안에서 글자를 선택해 툴팁과 글자 접기를 걸고 지워 저장하며 문단 서식 막대에서는 코드 전용 마크가 숨겨진다</summary>

- **전제**: 문단 1개와 3줄 TypeScript `codeBlock`이 담긴 초안에 `marks`와 `codeMarks`, `editorMarks`, `codeEditor`가 연결되어 있다
- **행동**: 문단 글자를 선택해 서식 막대를 확인한 뒤, `codeBlock` 안의 `"options"`를 선택해 도구 행의 `툴팁`으로 `"옵션 설명"`을 걸고, 이어서 `"queue"`를 선택해 `글자 접기`와 `"처음부터 펼치기"`를 켜고 저장한다
- **결과**:
  - `BLK-CED-8.1` 문단 서식 막대에는 `codeTip`·`codeFold` 버튼이 보이지 않는다
  - `BLK-CED-8.2` 저장된 `codeBlock.content`에 `"options"`의 `codeTip({ text: "옵션 설명" })`과 `"queue"`의 `codeFold({ open: true })`가 보존되고 편집기 화면에 점선 밑줄·점선 테두리가 표시된다

</details>

<details>
<summary><strong><code>BLK-CED-9</code></strong> 정규식 규칙 카드에서 기본 효과 글자 접기로 새 규칙을 추가하고 효과·옵션·범위를 편집·삭제해 저장한다</summary>

- **전제**: `"const a = className;\nconst b = className;"` 코드가 담긴 `codeBlock`이 초안에 열려 있다
- **행동**: `"className"`을 선택한 상태로 도구 행의 `정규식 규칙` → `"+ 규칙 추가"`를 눌러 기본 효과와 실시간 적용 수를 확인한 뒤 `"처음부터 펼치기"`를 켜고 저장하고, 이어서 규칙 목록에서 해당 규칙을 열어 `툴팁`으로 바꾸어 `"클래스"`를 입력해 저장한 뒤 `"규칙 지우기"`로 삭제해 저장한다
- **결과**:
  - `BLK-CED-9.1` `"+ 규칙 추가"` 시 선택한 `"className"`이 패턴에 채워지고 기본 효과가 `"글자 접기"`이며 `"2곳에 적용"`이 표시되고 저장 시 `codeFold` 규칙(`attrs: { open: true }`)이 기록된다
  - `BLK-CED-9.2` `툴팁`으로 수정해 저장하면 `codeTip` 규칙(`attrs: { text: "클래스" }`)으로 갱신되고 `"규칙 지우기"` 후 저장하면 `attrs.rules`에서 제거된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CED-10</code></strong> 정규식 규칙 카드가 빈 패턴·문법 오류·ReDoS 위험 패턴·빈 툴팁을 차단하고 툴팁·파일명의 HTML 문자열을 평문으로만 그린다</summary>

- **전제**: TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: `RulesCard`에 문법 오류 `"("`, ReDoS 패턴 `"(a+)+b"`, 빈 툴팁 글 `""`을 각각 입력해 적용을 시도하고, 이어서 파일명과 `codeTip` 툴팁 글에 `"<img src=x onerror=alert(1)>"`을 저장해 DOM을 확인한다
- **결과**:
  - `BLK-CED-10.1` 문법 오류·ReDoS 패턴·빈 툴팁 글에서 오류 안내(`role="alert"`)가 표시되고 저장된 문서의 `attrs.rules`에 잘못된 규칙이 추가되지 않는다
  - `BLK-CED-10.2` 파일명과 툴팁 어디에도 `<img>` 요소가 생성되지 않고 원문 문자열이 평문으로만 표시된다

</details>
