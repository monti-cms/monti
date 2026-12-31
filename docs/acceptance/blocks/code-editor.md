# 어드민 GUI 코드 블록 편집기 인수 조건 (3B-1)

[`docs/refactor/blocks.md`](../../refactor/blocks.md) §7의 3B-1단계(`@monti-cms/ui` `CodeEditorFrame`, `@monti-cms/admin` `codeEditor` 호스트 계약 연동, `@monti-cms/blocks/admin` GUI 코드 블록 편집기) 인수 조건이다. `@monti-cms/admin` 호스트 계약의 격리·보안 세부 검증은 [`docs/acceptance/admin/pages/editor/custom-blocks.md`](../admin/pages/editor/custom-blocks.md)(`ADM-CBL-25`–`28`)와 [`docs/acceptance/admin/next.md`](../admin/next.md)(`ADM-NXT-77`–`78`)가 담당한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 진입점 · 본체 · 언어/파일명 · 원시 펜스 (`BLK-CED`) | `codeEditor`·`createCodeEditor`가 초안·발행본 보기에 `CodeEditorFrame`과 실시간 Shiki를 그리고, `FloatingBar`로 언어 검색·파일명·줄 번호·복사 및 원시 펜스 전환을 제어한다 | 긴 줄·빈 줄·접힌 줄 24px 정렬, 목록 밖 언어·사이트 언어, IME 가드, `CodeExplorer` 직계 자식만 중복 파일명·이중 테두리 숨김, 원시 펜스 열기 보존 및 첫 GUI 편집 1회 되돌리기, `readOnly` 쓰기 차단 |
| 줄 번호 선택 · 줄 효과 · 접기 · 편집 추적 (`BLK-CLN`) | 줄 번호 클릭·드래그·`Shift+클릭`·우클릭과 키보드 `줄 효과` 버튼으로 `LineMenu`를 열어 6종 줄 효과·접기·`처음부터 펼치기`·해제를 제어하고 편집 시 효과를 추적한다 | 부분 선택(`1/2`) 토글, 교차·동일 시작 접기 비활성화, 닫힌 접기 커서 자동 펼침(로컬), 다중 줄 붙여넣기·삭제 1회 되돌리기·다시 실행, `Escape` 초점 복귀 |
| 코드 안 글자 효과 · 정규식 규칙 (`BLK-CMR`) | 코드 안 허용 서식과 `codeTip`·`codeFold`를 편집하고, `RulesCard`로 기본 효과 `글자 접기` 규칙을 추가·수정·삭제한다 | 문단 막대 `codeTip`/`codeFold` 숨김, 사이트 마크 공존 시 규칙 저장 보존, `규칙 지우기` 1회 되돌리기, 빈 패턴·문법 오류·ReDoS·빈 툴팁 `role="alert"` 거절, HTML 평문 렌더링 |

---

## 1. 진입점 · 본체 · 언어/파일명 · 원시 펜스 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CED-1</code></strong> 관리자 진입점이 코드 블록 편집기·설정 팩토리·코드 전용 마크 설정을 내보내고 초안에 24px 정렬과 실시간 Shiki 문법 색을 그린다</summary>

- **전제**: 200자 긴 한 줄·빈 줄·닫힌 `collapse`가 들어 있는 TypeScript `codeBlock`이 담긴 초안 문서와 `@monti-cms/blocks/admin`의 `blocks`·`marks`·`codeMarks`·`components`·`editorComponents`·`editorMarks`·`codeEditor`가 연결된 `<MontiAdmin />`이 열려 있다
- **행동**: `@monti-cms/blocks/admin`의 내보내기와 초안 편집기 `codeBlock`의 렌더링 및 각 보이는 줄의 높이와 위치를 확인한다
- **결과**:
  - `BLK-CED-1.1` `@monti-cms/blocks/admin`이 `codeEditor`, `createCodeEditor`, 그리고 `scope: "code"`인 `editorMarks.codeTip`·`editorMarks.codeFold`를 내보낸다
  - `BLK-CED-1.2` 초안 `codeBlock`이 `@monti-cms/ui` `CodeEditorFrame` 안에서 `"TypeScript"` 헤더와 `--shiki-light`·`--shiki-dark` 실시간 문법 색 토큰을 그리고(라이트·다크 모든 줄 바탕 위 4.5:1 이상 대비), 긴 한 줄(줄바꿈 없이 가로 스크롤)·빈 줄·접힌 줄에서도 `CodeNumber`·`CodeGround`·코드 줄이 24px 단위로 어긋나지 않고 맞는다

</details>

<details>
<summary><strong><code>BLK-CED-2</code></strong> 검색 가능 언어 선택기로 사이트 언어를 골라 저장하고 목록 밖 언어도 안전하게 표시한다</summary>

- **전제**: `createCodeEditor({ languages: ["ts", "python", "rust"] })`가 연결된 초안에 언어가 없는 `codeBlock` 1개와 목록 밖 언어 `"zig-custom"`이 지정된 `codeBlock` 1개가 열려 있다
- **행동**: 첫 번째 코드 블록의 도구 행에서 언어 선택기를 열어 `"python"`을 검색·선택해 저장하고, 두 번째 코드 블록의 헤더와 선택기를 연 뒤 `Escape`로 닫는다
- **결과**:
  - `BLK-CED-2.1` 첫 번째 코드 블록의 헤더가 `"Python"`으로 바뀌고 Python 문법 색 토큰이 적용되며 저장된 `attrs.language`가 `"python"`이다
  - `BLK-CED-2.2` 목록 밖 언어 `"zig-custom"`은 오류 없이 헤더와 선택기에 현재 언어로 표시되고 `Escape`로 닫으면 초점이 언어 버튼으로 돌아온다

</details>

<details>
<summary><strong><code>BLK-CED-3</code></strong> 도구 행의 파일 이름 카드가 IME 조합을 지키며 파일 이름을 저장한다</summary>

- **전제**: `codeBlock` 1개가 담긴 초안이 열려 있다
- **행동**: 도구 행의 `파일 이름` 카드를 열어 한글 IME 조합 중 `Enter`를 누른 뒤 조합 완료 상태에서 `"src/app.ts"`를 입력해 `Enter`로 확정하고 저장한다
- **결과**:
  - `BLK-CED-3.1` IME 조합 중 `Enter`에서는 카드가 닫히거나 조기 커밋되지 않고, 확정 후 헤더에 `"src/app.ts"`가 표시되며 저장된 문서에 `title: "src/app.ts"`가 기록된다

</details>

<details>
<summary><strong><code>BLK-CED-4</code></strong> 도구 행의 줄 번호 토글이 화면과 저장 문서에 반영된다</summary>

- **전제**: `codeBlock` 1개가 담긴 초안이 열려 있다
- **행동**: 도구 행에서 `줄 번호` 토글을 켜서 저장한다
- **결과**:
  - `BLK-CED-4.1` 화면에 줄 번호가 표시되고 저장된 문서에 `lineNumbers: true`가 기록된다

</details>

<details>
<summary><strong><code>BLK-CED-5</code></strong> 도구 행의 복사 버튼이 UI 기호가 빠진 순수 코드만 클립보드에 복사한다</summary>

- **전제**: `codeFold`와 `codeTip` 마크가 들어 있는 `codeBlock` 1개가 담긴 초안이 열려 있다
- **행동**: 도구 행의 복사 버튼을 누른다
- **결과**:
  - `BLK-CED-5.1` 클립보드에 UI 기호가 빠진 순수 코드 문자열만 기록된다

</details>

<details>
<summary><strong><code>BLK-CED-6</code></strong> 코드 탐색기 직계 자식 코드 블록만 중복 파일명과 이중 테두리를 숨기고 다른 컨테이너 안에서는 파일명 컨트롤을 유지한다</summary>

- **전제**: `codeExplorer` 직계 자식 `codeBlock`(`title: "src/run.ts"`) 1개와 `callout` 안의 `codeBlock`(`title: "src/note.ts"`) 1개가 담긴 초안이 열려 있다
- **행동**: 두 코드 블록의 헤더·도구 행과 테두리 스타일을 확인한다
- **결과**:
  - `BLK-CED-6.1` `codeExplorer` 직계 자식 `codeBlock`은 중복 파일명 헤더·`파일 이름` 버튼·이중 테두리가 숨겨지고 도구 행은 탐색기 밖으로 잘리지 않고 열린다
  - `BLK-CED-6.2` `callout` 안의 `codeBlock`은 파일명 헤더(`"src/note.ts"`)와 도구 행의 `파일 이름` 버튼을 그대로 유지한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CED-7</code></strong> 원시 펜스 주석이 든 코드 블록은 열기만 하면 원문을 보존하고 첫 구조화 편집 시 단일 이력으로 전환하며 1회 되돌리기로 복구한다</summary>

- **전제**: `attrs: { language: "ts", meta: "lnum" }`와 본문 `"// [!code ++]\nconst a = 1;"`만 가진 원시 펜스 `codeBlock` 2개가 초안에 열려 있다
- **행동**: 첫 번째 블록을 수정 없이 저장·복사한 뒤, 코드 줄(`const a = 1;`)에 `warning` 효과 1건만 적용해 저장하고 즉시 1회 `되돌리기`를 실행한다. 이어서 두 번째 블록에서 `줄 번호` 토글만 꺼서 저장한다
- **결과**:
  - `BLK-CED-7.1` 열기만 하고 저장하면 원문 주석과 `meta: "lnum"`이 그대로 보존되며, 복사 버튼은 지시자가 빠진 `"const a = 1;"`만 복사한다
  - `BLK-CED-7.2` 첫 번째 블록에 `warning` 적용 시 주석 줄이 제거되고 기존 `plus`와 새 `warning`이 정제된 1번째 줄(`[0, 1)`)에 함께 보존되며 `meta`의 `lnum`이 정리되고, 직후 1회 `되돌리기`로 원문 주석과 `meta: "lnum"`이 그대로 복구된다
  - `BLK-CED-7.3` 두 번째 블록에서 `줄 번호`를 끄면 `meta`의 `lnum`이 제거되고 `lineNumbers`가 꺼진 상태로 저장된다

</details>

<details>
<summary><strong><code>BLK-CED-8</code></strong> 발행본 보기에서는 쓰기 컨트롤 없이 구조화 블록과 원시 펜스 블록의 문법 색·줄 효과·접기·글자 효과 확인과 복사만 동작한다</summary>

- **전제**: `title`, `lineNumbers: true`, `highlight`, 닫힌 `collapse`, `codeFold`, `codeTip`이 들어 있는 구조화 `codeBlock` 1개와 `meta: "lnum"`·`"// [!code ++]\nconst raw = 1;"` 원시 펜스 `codeBlock` 1개가 발행본으로 준비되어 `<MontiAdmin />`의 `발행본 보기`가 열려 있다
- **행동**: `발행본 보기`에서 두 코드 블록의 표시와 쓰기 컨트롤 부재를 확인하고, 구조화 블록의 닫힌 줄 접기(`"접힌 N줄"`), 접힌 글자(`codeFold`), `codeTip` 툴팁, 복사 버튼을 각각 조작한다
- **결과**:
  - `BLK-CED-8.1` 두 블록 모두 `FloatingBar`·`LineMenu`·`RulesCard`가 렌더링되지 않고 문법 색과 줄 효과가 표시되며, 원시 펜스 블록에서는 `// [!code ++]` 주석 줄이 숨겨지고 `plus`와 줄 번호가 표시된다
  - `BLK-CED-8.2` 닫힌 줄 접기와 `codeFold`를 클릭해 펼칠 수 있고 `codeTip` 툴팁이 표시되며 복사 버튼이 지시자 없는 순수 코드를 복사한다

</details>

---

## 2. 줄 번호 선택 · 줄 효과 · 접기 · 편집 추적 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CLN-1</code></strong> 줄 번호 선택과 우클릭·키보드 도구 행으로 줄 효과 메뉴를 열어 6종 줄 효과를 부분 선택 포함해 토글하고 저장한다</summary>

- **전제**: 5줄 코드의 2번째 줄에만 `plus`가 걸려 있는 `codeBlock`이 초안에 열려 있다
- **행동**: 2–3번째 줄 번호를 드래그(`Shift+클릭`·우클릭 포함)해 `LineMenu`를 열어 `plus`의 부분 적용(`1/2`)을 확인하고 `highlight`·`warning`을 걸어 저장한 뒤, 키보드로 4–5번째 줄 텍스트를 선택해 도구 행의 `줄 효과` 버튼으로 `LineMenu`를 열어 `error`를 걸고 `Escape`로 닫는다
- **결과**:
  - `BLK-CLN-1.1` 2–3번째 줄 선택 시 `LineMenu`에 `"2–3번째 줄 효과"`와 `plus` 부분 선택(`1/2`)이 표시되고, 저장 후 `[1, 3)`에 `highlight`·`warning`이 기록된다
  - `BLK-CLN-1.2` 키보드 선택 후 `줄 효과` 버튼으로 연 `LineMenu`가 `"4–5번째 줄 효과"`를 제어해 `error`를 반영하고 `Escape`로 닫으면 초점이 복귀한다

</details>

<details>
<summary><strong><code>BLK-CLN-2</code></strong> 줄 효과 메뉴로 여러 줄을 접고 처음부터 펼치기·접기 해제를 제어하며 닫힌 접기 안에 커서가 들어가면 임시로 펼쳐진다</summary>

- **전제**: 6줄 `codeBlock`이 초안에 열려 있다
- **행동**: 2–4번째 줄을 선택해 `LineMenu`에서 `"이 줄들 접기"`를 누른 뒤 접기 버튼을 눌러 닫고 커서를 닫힌 줄로 이동한 다음, `LineMenu`에서 `"처음부터 펼치기"`를 켜 저장하고 이어서 `"접기 해제"`를 눌러 저장한다
- **결과**:
  - `BLK-CLN-2.1` 접기 설정 시 2–4번째 줄 번호 옆에 화살표와 세로선(`mid`·`end`)이 표시되고, 닫으면 `"접힌 2줄"`이 보이며 닫힌 줄로 커서가 들어가면 문서를 바꾸지 않고 임시로 펼쳐진다
  - `BLK-CLN-2.2` `"처음부터 펼치기"` 저장 시 `collapse`에 `attrs: { open: true }`가 기록되고 `"접기 해제"` 저장 시 `attrs.lines`에서 해당 `collapse`가 제거된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CLN-3</code></strong> 기존 접기와 교차하거나 시작 줄이 같은 범위는 줄 효과 메뉴에서 접기가 비활성화된다</summary>

- **전제**: 6줄 코드에 `1..4` 접기가 걸려 있는 `codeBlock`이 초안에 열려 있다
- **행동**: 교차 범위(3–5번째 줄)와 동일 시작 범위(2–5번째 줄)를 각각 선택해 `LineMenu`를 연다
- **결과**:
  - `BLK-CLN-3.1` 두 범위 모두 `LineMenu`의 `"이 줄들 접기"`가 비활성화되고 `"다른 접기와 겹침"` 안내가 표시된다

</details>

<details>
<summary><strong><code>BLK-CLN-4</code></strong> 중첩 코드 블록에서 여러 줄을 붙여넣거나 삭제하면 줄 효과와 한 줄 규칙이 따라 움직이고 1회 되돌리기·다시 실행으로 함께 복구된다</summary>

- **전제**: `codeExplorer` 안에 중첩된 6줄 `codeBlock`에 `1..4` 접기와 5번째 줄(`index 4`)의 `highlight`·한 줄 규칙이 걸려 있다
- **행동**: 첫 줄 앞에 2줄을 붙여넣어 저장하고 1회 `되돌리기`·1회 `다시 실행`을 확인한 뒤, 이어서 앞 2줄을 삭제해 저장하고 1회 `되돌리기`·1회 `다시 실행`을 확인한다
- **결과**:
  - `BLK-CLN-4.1` 2줄 붙여넣기 후 접기(`3..6`), `highlight`(`6..7`), 한 줄 규칙(`line: 6`)이 2줄 아래로 이동해 저장되고 1회 `되돌리기`·`다시 실행`으로 텍스트와 함께 복구·복원된다
  - `BLK-CLN-4.2` 앞 2줄 삭제 후 접기(`1..4`), `highlight`(`4..5`), 한 줄 규칙(`line: 4`)이 2줄 위로 이동해 저장되고 1회 `되돌리기`·`다시 실행`으로 텍스트와 함께 복구·복원된다

</details>

---

## 3. 코드 안 글자 효과 · 정규식 규칙 카드 (`browser`, `<MontiAdmin />`)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-CMR-1</code></strong> 코드 안에서 허용 서식과 툴팁·글자 접기를 걸고 지워 저장하며 문단 서식 막대에서는 코드 전용 마크가 숨겨진다</summary>

- **전제**: 문단 1개와 3줄 TypeScript `codeBlock`이 담긴 초안에 `blocks`, `marks: [...marks, ...codeMarks]`, `editorMarks`, `codeEditor`가 연결되어 있다
- **행동**: 문단 글자 선택 시 서식 막대를 확인한 뒤, `codeBlock` 안에서 `"options"`에 `bold`와 `툴팁`(`"옵션 설명"`)을 걸고 `"queue"`에 `글자 접기`·`"처음부터 펼치기"`를 켜 저장하며, 이어서 `"options"`의 `툴팁` 입력을 비워 `Enter`로 제거해 저장한다
- **결과**:
  - `BLK-CMR-1.1` 문단 서식 막대에는 `codeTip`·`codeFold`가 보이지 않고, 첫 저장 후 `codeBlock.content`에 `"options"`의 `bold`·`codeTip({ text: "옵션 설명" })`과 `"queue"`의 `codeFold({ open: true })`가 보존되며 점선 밑줄·점선 테두리가 표시된다
  - `BLK-CMR-1.2` `툴팁` 입력을 비워 `Enter`로 제출하고 저장하면 `"options"`의 `codeTip` 마크만 제거되고 `bold`와 `"queue"`의 `codeFold`는 유지된다

</details>

<details>
<summary><strong><code>BLK-CMR-2</code></strong> 정규식 규칙 카드에서 선택한 글자로 기본 효과 글자 접기 새 규칙을 추가하고 기존 사이트 마크와 리터럴 주석을 보존한 채 저장한다</summary>

- **전제**: `"// [!code ++]\nconst a = className;\nconst b = className;"` 코드의 `"const"`에 `scope: "both"` 커스텀 사이트 마크가 걸려 있는 `codeBlock`이 초안에 열려 있다
- **행동**: 규칙 추가 전 표시를 확인한 뒤 `"className"`을 선택한 상태로 도구 행의 `정규식 규칙` → `"+ 규칙 추가"`를 누르고 `"처음부터 펼치기"`를 켜서 저장한다
- **결과**:
  - `BLK-CMR-2.1` `"+ 규칙 추가"` 직후 패턴에 `"className"`이 채워지고 기본 효과가 `"글자 접기"`이며 `"2곳에 적용"`이 표시된다
  - `BLK-CMR-2.2` 저장된 `attrs.rules`에 `scope: "document"`, `name: "codeFold"`, `pattern: "className"`, `attrs: { open: true }` 규칙이 기록되고, 규칙 추가 전후와 `발행본 보기` 모두에서 `"const"`의 기존 사이트 마크와 리터럴 `"// [!code ++]"` 줄이 동일하게 보존된다

</details>

<details>
<summary><strong><code>BLK-CMR-3</code></strong> 정규식 규칙 카드에서 기존 규칙의 효과·한 줄 범위·플래그를 수정해 저장한다</summary>

- **전제**: `"const a = foo;\nconst b = FOO;"` 코드와 문서 전체 `codeFold` 규칙(`/foo/`) 1개가 담긴 `codeBlock`이 초안에 열려 있다
- **행동**: `RulesCard` 목록에서 규칙을 열어 효과를 `툴팁`(`"변수 설명"`), 플래그 `"i"`, 찾는 곳을 `한 줄`(2번째 줄)로 바꿔 저장한다
- **결과**:
  - `BLK-CMR-3.1` 수정 저장 후 `attrs.rules`가 `scope: "line"`, `line: 1`, `name: "codeTip"`, `flags: "i"`, `attrs: { text: "변수 설명" }`으로 갱신되고 `"1곳에 적용"`이 표시된다

</details>

<details>
<summary><strong><code>BLK-CMR-4</code></strong> 정규식 규칙 카드에서 규칙을 지워 저장하고 1회 되돌리기로 복구한다</summary>

- **전제**: `codeTip` 규칙 1개가 담긴 `codeBlock`이 초안에 열려 있다
- **행동**: `RulesCard`에서 해당 규칙을 열어 `"규칙 지우기"`를 눌러 저장한 뒤 1회 `되돌리기`를 실행한다
- **결과**:
  - `BLK-CMR-4.1` `"규칙 지우기"` 후 저장된 문서에서 `attrs.rules`가 비워지고 1회 `되돌리기`로 직전 `codeTip` 규칙이 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-CMR-5</code></strong> 정규식 규칙 카드가 빈 패턴·문법 오류·ReDoS 위험 패턴·빈 툴팁을 오류 안내와 함께 차단한다</summary>

- **전제**: TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: `RulesCard`에 빈 패턴 `""`, 문법 오류 `"("`, ReDoS 패턴 `"(a+)+b"`, 그리고 `툴팁` 효과의 공백 전용 툴팁 글 `"   "`을 각각 입력해 적용을 시도한다
- **결과**:
  - `BLK-CMR-5.1` 4가지 무효 입력 모두 오류 안내(`role="alert"`)가 표시되고 저장된 문서의 `attrs.rules`에 잘못된 규칙이 추가되지 않는다

</details>

<details>
<summary><strong><code>BLK-CMR-6</code></strong> 파일명과 코드 툴팁에 HTML 문자열이 들어 있어도 태그가 실행되지 않고 평문으로만 표시된다</summary>

- **전제**: TypeScript `codeBlock`이 담긴 초안이 열려 있다
- **행동**: 파일명과 `codeTip` 툴팁 글에 `"<img src=x onerror=alert(1)>"`을 저장해 편집기 DOM을 확인한다
- **결과**:
  - `BLK-CMR-6.1` 파일명과 툴팁 어디에도 `<img>` 요소가 생성되지 않고 원문 문자열이 평문으로만 표시된다

</details>
