# `pages/editor/` 에디터 인터랙션 (핸들 · 슬래시 · 마크다운 · 서식 · 링크 · 코드 · 되돌리기) 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 1·5절, [`docs/acceptance/admin/README.md`](../../README.md), [`core.md`](core.md) 및 [`blocks.md`](blocks.md)와 함께 본문 에디터의 블록 조작·입력·도구 막대·되돌리기 동작을 정의하는 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 블록 핸들 · 이동 · 전환 · 정렬 · 되돌리기 | 블록(목록 항목 포함) 왼쪽 여백에 `[+]` · `[⋮⋮]` 핸들을 띄워 `+`로 슬래시 메뉴를 열고, `⋮⋮` 메뉴(`전환` · `정렬` · `위로` · `아래로` · `복제` · `지우기`)와 4px 이상 드래그(`DropLine` · `HeldBlock`, Gate 2 확인)로 블록을 조작하며, 상단바 `되돌리기` · `다시 실행` 버튼으로 본문 편집을 되돌리고 다시 실행한다 | 첫 블록 `위로`·끝 블록 `아래로` 미표시, 표·이미지·파일·구분선 `전환` 미표시, 각주·표 다중 셀·발행본 읽기 전용 핸들 미표시, `computeDropTarget` 자기 자신 `null` 반환, 이력 없을 때 `되돌리기`/`다시 실행` 비활성화 |
| `/` 슬래시 메뉴 · 마크다운 입력 | 문단 어디서든 `/`를 치면(줄 처음·공백 뒤·글자 바로 뒤) `기본` · `미디어` · `고급` 묶음과 마크다운 표기(`#`, `##`, `###`, `-`, `1.`, `[]`, `>`, `---`, ```` ``` ````)만 담은 슬래시 메뉴를 열어 띄어쓰기 없이도 검색·삽입하고(인라인 항목은 커서 자리에, 블록 항목은 앞 글자를 남기고 아래 줄에 삽입), 줄 처음 마크다운 입력(`# `~`### `, `[] `)과 인라인 백틱(`` `코드` ``), 제목 맨 앞 `Backspace` 문단 전환, 글 제목 마지막 줄 `↓` 본문 이동을 지원한다 | `#### ` 미변환(H1~H3 제한), 미일치 2글자 초과 자동 닫힘·`Escape` 닫힘(빈 줄 `+`에서 연 경우 `/` 미잔존), `codeBlock`·`footnote`·표 셀 안 `/` 미열림 |
| 서식 막대 · 링크 · 코드 · 이어쓰기 | 서식 막대(왼쪽 블록 전환 드롭다운 없음)를 유지한 채 링크 팝오버로 도메인 자동 `https://` 보완·링크 적용, 선택 텍스트에 URL 붙여넣기 자동 링크, 링크 카드(`열기`·`복사`·`수정`·`링크 빼기`), `서식 지우기`, 코드 블록 도구 막대(언어·`복사`), 문서 끝 비텍스트 블록 아래 빈 공간 클릭 이어쓰기를 제공한다 | 위험 주소(`javascript:`·`data:`·`//host`·제어 문자)·중간 공백·점 없는 단어 거절(앞뒤 공백 trim), 발행본 읽기 전용에서 쓰기 컨트롤 숨김(링크 `열기`·`복사`와 코드 `복사` 유지) |

> **공통 계약**:
> - **커스텀 키보드 단축키 없음**: 소유자 결정에 따라 커스텀 키보드 단축키(`Cmd/Ctrl+S`, `Alt+↑/↓`, `⌘D`, `⌘K`, `⌘\`, `⌘⇧⌫` 등)는 AC와 툴팁에 두지 않는다. 일반 입력·접근성 키(`Enter`, `Backspace`, `Escape`, `↓`, `/`, 마크다운 입력)와 화면의 `되돌리기` · `다시 실행` · `저장` 버튼만 다룬다.
> - **공용 `@monti-cms/ui` 패턴 사용**: `Anchored`, `BlockHandle`, `DropLine`, `HeldBlock`, `CommandList`, `FloatingBar`, `LinkCard`, `BlockBox`, `TableGrip`, `TableAddStrip`, `TableColumnResize`, `FootnoteList`를 그대로 사용한다.
> - **슬래시 메뉴 묶음과 항목 (설명 줄 없음)**:
>   - `기본`: `문단`, `제목 1`(`#`), `제목 2`(`##`), `제목 3`(`###`), `목록`(`-`), `번호 목록`(`1.`), `할 일 목록`(`[]`), `인용`(`>`), `구분선`(`---`)
>   - `미디어`: `이미지`, `파일`
>   - `고급`: `코드 블록`(```` ``` ````), `표`, `각주`
> - **단일 트랜잭션 · 드래그 검증 경계**: 블록 전환·이동·복제·지우기는 단일 ProseMirror 트랜잭션(`ui/engine/block-transforms.ts`)으로 실행해 `되돌리기` 1회로 복구한다. 드래그 중 스크롤 영역 위·아래 가장자리 근처에서는 포인터 방향에 맞춰 자동 스크롤하고 놓일 자리를 함께 갱신한다. 드롭 위치 계산과 가장자리 스크롤 속도는 `[unit]`(`ADM-INT-22`, `ADM-INT-25`)으로, 실제 4px 포인터 드래그·`DropLine`·`Esc` 취소·자동 스크롤 감각은 Gate 2 브라우저 검수와 오너 리뷰에서 확인한다.
> - **확장 슬롯 준비**: `BodyEditor`와 `BlockHandle`은 슬라이스 3(`translation.md`)과 AI 인라인 제안(`SuggestedText` · `SuggestionCard`)이 ProseMirror Decoration·여백 슬롯·메뉴 항목으로 꽂힐 수 있게 구조를 열어 둔다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-INT-1</code></strong> <code>[story]</code> 블록 왼쪽 여백의 더하기 핸들을 누르면 문단 상태에 맞게 슬래시 메뉴를 연다</summary>

- **전제**: 내용 있는 문단(`기존 글`)과 빈 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: `기존 글` 문단의 `+` 핸들을 눌러 새 문단과 슬래시 메뉴가 열리는지 확인하고, 빈 문단의 `+` 핸들을 열어 `Escape`로 닫는다
- **결과**:
  - `ADM-INT-1.1` 내용 있는 문단에서 `+` 클릭 시 아래에 새 문단이 생기고 묶음별 슬래시 메뉴가 열린다
  - `ADM-INT-1.2` 빈 문단에서 `+` 클릭 시 새 줄을 만들지 않고 그 줄에서 슬래시 메뉴가 열리며 `Escape`로 닫아도 `/` 글자가 남지 않는다

</details>

<details>
<summary><strong><code>ADM-INT-2</code></strong> <code>[story]</code> 블록 핸들 메뉴에서 다른 블록으로 전환하고 위아래로 이동한다</summary>

- **전제**: 문단 둘(`첫째`, `둘째`)이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: `첫째` 문단의 `⋮⋮` 핸들 메뉴에서 `전환` → `제목 2`를 선택하고, 이어서 `아래로`를 눌러 저장한다
- **결과**:
  - `ADM-INT-2.1` 핸들 메뉴에 `전환`, `아래로`, `복제`, `지우기`가 표시된다
  - `ADM-INT-2.2` 저장 시 `entries.update`의 `body.blocks` 순서가 `둘째`(문단) → `첫째`(제목 2, 기존 `id` 유지)로 전달된다

</details>

<details>
<summary><strong><code>ADM-INT-3</code></strong> <code>[story]</code> 블록 핸들 메뉴에서 블록을 복제해 새 id로 저장한다</summary>

- **전제**: 문단 하나(`원본`)가 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: `원본` 문단의 `⋮⋮` 핸들 메뉴에서 `복제`를 누르고 저장한다
- **결과**:
  - `ADM-INT-3.1` 저장 시 `entries.update`의 `body.blocks`에 `원본` 문단 2개가 포함되고 둘의 `id`가 서로 다르다

</details>

<details>
<summary><strong><code>ADM-INT-4</code></strong> <code>[story]</code> 블록 핸들 메뉴에서 블록을 지우고 상단바 되돌리기와 다시 실행 버튼으로 복구한다</summary>

- **전제**: 문단 둘(`첫째`, `둘째`)이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: `둘째` 문단을 `⋮⋮` 핸들 메뉴 `지우기`로 제거한 뒤 상단바 `되돌리기` 버튼을 누르고, 이어서 `다시 실행` 버튼을 눌러 저장한다
- **결과**:
  - `ADM-INT-4.1` `지우기` 직후 `둘째`가 사라지고 `되돌리기` 버튼이 활성화된다
  - `ADM-INT-4.2` `되돌리기` 1회 클릭으로 `둘째`가 복구되고 `다시 실행` 버튼이 활성화된다
  - `ADM-INT-4.3` `다시 실행` 클릭 후 저장 시 `entries.update`의 `body.blocks`에 `첫째`만 남는다

</details>

<details>
<summary><strong><code>ADM-INT-5</code></strong> <code>[story]</code> 목록 항목마다 개별 핸들이 붙어 선택한 항목만 이동한다</summary>

- **전제**: 항목 셋(`하나`, `둘`, `셋`)이 담긴 글머리 목록이 있는 `posts` 글이 열려 있다
- **행동**: `셋` 항목의 왼쪽 `⋮⋮` 핸들 메뉴에서 `위로`를 눌러 저장한다
- **결과**:
  - `ADM-INT-5.1` 저장 시 `entries.update`의 목록 항목 순서가 `하나` → `셋` → `둘`로 전달된다

</details>

<details>
<summary><strong><code>ADM-INT-6</code></strong> <code>[story]</code> 문단 안 어디서든 슬래시를 입력하면 묶음별 메뉴가 열리고 인라인·블록을 알맞은 자리에 넣는다</summary>

- **전제**: `소개`가 적힌 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 문단 끝(`소개` 바로 뒤)에서 `/인용`을 입력하고 `Enter`를 누른 뒤 저장한다
- **결과**:
  - `ADM-INT-6.1` `/` 입력 시 `기본`, `미디어`, `고급` 묶음과 마크다운 표기(`#`, `##`, `###`, `-`, `1.`, `[]`, `>`, `---`, ```` ``` ````)가 담긴 슬래시 메뉴가 열린다
  - `ADM-INT-6.2` 선택 후 앞 글자 `소개`는 남고 `/인용` 글자는 사라지며, 저장 시 `entries.update`의 `body`에 앞 문단 아래 `quote` 블록이 포함된다

</details>

<details>
<summary><strong><code>ADM-INT-7</code></strong> <code>[story]</code> 줄 처음 마크다운 입력과 인라인 백틱으로 블록과 코드를 만든다</summary>

- **전제**: 빈 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 첫 줄에 `## 제목`을 입력하고 새 줄에 `[] 할 일`을 입력하고 새 줄에 `` `code` ``를 입력해 저장한다
- **결과**:
  - `ADM-INT-7.1` 저장 시 `heading`(level 2), `checklist`(`할 일`), `code` 마크가 적용된 `code` 텍스트가 모두 포함된다

</details>

<details>
<summary><strong><code>ADM-INT-8</code></strong> <code>[story]</code> 제목 맨 앞에서 Backspace를 누르면 앞 문단과 합치지 않고 문단으로 바꾼다</summary>

- **전제**: `앞 문단` 아래에 `제목 2`(`소제목`) 블록이 있는 `posts` 글이 열려 있다
- **행동**: `소제목` 맨 앞에 커서를 두고 `Backspace`를 누른 뒤 저장한다
- **결과**:
  - `ADM-INT-8.1` `앞 문단`과 합쳐지지 않고 `소제목` 글자를 유지한 일반 `paragraph` 블록으로 저장된다

</details>

<details>
<summary><strong><code>ADM-INT-9</code></strong> <code>[story]</code> 글 제목 마지막 줄에서 아래 화살표를 누르면 본문으로 커서가 이동한다</summary>

- **전제**: 글 제목과 본문 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 글 제목 입력칸 끝에서 `ArrowDown`을 누르고 `본문 입력`을 타이핑한다
- **결과**:
  - `ADM-INT-9.1` 본문 편집기로 포커스가 이동해 `본문 입력`이 본문에 입력된다

</details>

<details>
<summary><strong><code>ADM-INT-10</code></strong> <code>[story]</code> 서식 막대 링크 팝오버와 선택 텍스트 URL 붙여넣기로 링크를 적용한다</summary>

- **전제**: `문서 보기 안내` 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: `문서`를 선택해 서식 막대 `링크` 팝오버에 `example.dev/guide`를 적용하고, 이어서 `안내`를 선택한 채 `https://monti.dev`를 붙여넣어 저장한다
- **결과**:
  - `ADM-INT-10.1` 서식 막대에 블록 전환 드롭다운은 표시되지 않고, `링크`를 누르면 서식 막대가 그 자리에서 링크 입력 창으로 바뀐다
  - `ADM-INT-10.2` 저장 시 `문서`에 `https://example.dev/guide`, `안내`에 `https://monti.dev` `link` 마크가 포함된다

</details>

<details>
<summary><strong><code>ADM-INT-11</code></strong> <code>[story]</code> 본문 링크에 커서를 두면 링크 카드가 열려 주소를 수정하거나 복사·열기할 수 있다</summary>

- **전제**: `https://old.example` 링크가 걸린 `참고` 글자가 담긴 `posts` 글이 열려 있다
- **행동**: `참고` 링크 안에 커서를 두고 링크 카드의 `열기` 링크와 `복사` 버튼을 확인한 뒤 `수정`으로 `https://new.example`로 바꿔 저장한다
- **결과**:
  - `ADM-INT-11.1` 링크 카드에 현재 주소, `새 탭에서 열기` 링크(`href="https://old.example"`), `주소 복사`, `링크 수정`, `링크 빼기`가 표시된다
  - `ADM-INT-11.2` 수정 후 저장 시 `entries.update`의 `body`에 `href: "https://new.example"`가 전달된다

</details>

<details>
<summary><strong><code>ADM-INT-12</code></strong> <code>[story]</code> 링크 카드에서 링크 빼기를 누르면 글자는 남기고 링크 마크만 제거한다</summary>

- **전제**: `https://old.example` 링크가 걸린 `참고` 글자가 담긴 `posts` 글이 열려 있다
- **행동**: `참고` 링크 안에 커서를 두고 링크 카드에서 `링크 빼기`를 눌러 저장한다
- **결과**:
  - `ADM-INT-12.1` 저장 시 `참고` 글자는 남고 `link` 마크는 제거된다

</details>

<details>
<summary><strong><code>ADM-INT-13</code></strong> <code>[story]</code> 서식 막대의 서식 지우기로 글자 서식을 한 번에 제거하되 링크는 유지한다</summary>

- **전제**: `굵게`와 `링크`가 함께 걸린 `강조` 글자가 담긴 `posts` 글이 열려 있다
- **행동**: `강조`를 선택해 서식 막대의 `서식 지우기` 버튼을 누르고 저장한다
- **결과**:
  - `ADM-INT-13.1` 저장 시 `entries.update`의 `body`에서 `bold` 마크는 제거되고 `link` 마크는 유지된다

</details>

<details>
<summary><strong><code>ADM-INT-14</code></strong> <code>[story]</code> 코드 블록 도구 막대에서 언어를 바꾸고 코드를 복사한다</summary>

- **전제**: `const a = 1;` 내용이 담긴 `codeBlock`이 있는 `posts` 글이 열려 있다
- **행동**: 코드 블록에 커서를 두고 도구 막대에서 `복사` 버튼을 누른 뒤 언어를 `ts`로 바꿔 저장한다
- **결과**:
  - `ADM-INT-14.1` `복사` 버튼 클릭 시 클립보드에 `const a = 1;`이 기록되고 복사 완료 피드백이 표시된다
  - `ADM-INT-14.2` 저장 시 `entries.update`의 코드 블록 `attrs.language`가 `"ts"`로 전달된다

</details>

<details>
<summary><strong><code>ADM-INT-15</code></strong> <code>[story]</code> 문서 끝 비텍스트 블록 아래 빈 공간을 누르면 각주 앞에 새 문단이 생겨 이어 쓸 수 있다</summary>

- **전제**: `paragraph` → `image` → 하단 `footnote` 순서로 구성된 `posts` 글이 열려 있다
- **행동**: `image` 아래 빈 캔버스 영역을 클릭하고 `이어 쓰는 문장`을 입력해 저장한다
- **결과**:
  - `ADM-INT-15.1` 저장 시 `entries.update`의 `body.blocks`에서 `이어 쓰는 문장` 문단이 `image` 뒤·`footnote` 앞에 위치한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-INT-16</code></strong> <code>[story]</code> 블록 위치와 종류에 따라 핸들 메뉴 항목과 핸들 표시를 제한한다</summary>

- **전제**: 첫 문단, 중간 `image`, `table`, 끝 문단, 하단 `footnote`가 담긴 `posts` 글이 열려 있다
- **행동**: 첫 문단·끝 문단·`image`의 `⋮⋮` 핸들 메뉴를 확인하고, `table`에서 두 셀 이상을 선택한 상태와 `footnote`를 확인한다
- **결과**:
  - `ADM-INT-16.1` 첫 문단 메뉴엔 `위로`가 없고, 끝 문단 메뉴엔 `아래로`가 없으며, `image`·`table` 메뉴엔 `전환`이 없다
  - `ADM-INT-16.2` `footnote`와 `table` 다중 셀 선택 중에는 블록 핸들이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-INT-17</code></strong> <code>[story]</code> 코드·표 셀·각주 안의 슬래시는 메뉴를 열지 않으며 4단계 제목 입력은 변환하지 않는다</summary>

- **전제**: 일반 문단, `codeBlock`, `table`, `footnote`가 담긴 `posts` 글이 열려 있다
- **행동**: 새 줄에 `#### `을 입력하고, 코드 블록·표 셀·각주 안에 `/`를 입력한다
- **결과**:
  - `ADM-INT-17.1` 코드 블록·표 셀·각주 안에서는 슬래시 메뉴가 열리지 않는다
  - `ADM-INT-17.2` `#### `은 제목 4로 변환되지 않고 일반 문단으로 남는다

</details>

<details>
<summary><strong><code>ADM-INT-18</code></strong> <code>[story]</code> 슬래시 메뉴는 일치 항목 없이 2글자를 넘겨 입력하거나 Escape를 누르면 닫히고 입력한 글자가 남는다</summary>

- **전제**: 빈 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: `/zzz`를 입력해 자동 닫힘을 확인하고, 새 줄에 `/` 입력 후 `Escape`를 누른다
- **결과**:
  - `ADM-INT-18.1` `/zzz` 입력 후 슬래시 메뉴가 닫히고 문단에 `/zzz`가 그대로 남는다
  - `ADM-INT-18.2` `/` 입력 후 `Escape`를 누르면 메뉴가 닫히고 문단에 `/`가 그대로 남는다

</details>

<details>
<summary><strong><code>ADM-INT-26</code></strong> <code>[story]</code> 이미 적혀 있거나 붙여넣은 주소 끝의 <code>/</code>는 슬래시 메뉴를 열지 않고 글자로 남는다</summary>

- **전제**: `https://www.inkandswitch.com/essay/local-first/`로 끝나는 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: ① 문단 끝에서 `Space`, `Backspace`, `Enter`를 차례로 누르고, ② 새 줄에 같은 주소를 붙여넣고 `Enter`를 누른 뒤, ③ 새 줄에 `/`를 친다
- **결과**:
  - `ADM-INT-26.1` ① 슬래시 메뉴가 열리지 않고 주소 끝의 `/`가 남은 채 새 줄이 생긴다
  - `ADM-INT-26.2` ② 슬래시 메뉴가 열리지 않고 붙여넣은 주소 끝의 `/`가 남는다
  - `ADM-INT-26.3` ③ 직접 친 `/`에는 슬래시 메뉴가 열린다

</details>

<details>
<summary><strong><code>ADM-INT-19</code></strong> <code>[story]</code> 발행본 읽기 전용 보기에서는 쓰기 컨트롤을 숨기되 링크 열기·복사와 코드 복사는 유지한다</summary>

- **전제**: **발행본**에 링크가 든 문단과 `codeBlock`이 담긴 `바뀜` 상태의 `posts` 글이 열려 있다
- **행동**: `발행본 보기`로 전환해 상단바, 본문 핸들, 링크 카드, 코드 블록 도구 막대를 확인한다
- **결과**:
  - `ADM-INT-19.1` 상단바 `되돌리기`·`다시 실행`, 왼쪽 블록 핸들, 링크 `수정`·`링크 빼기`, 코드 언어 선택이 표시되지 않는다
  - `ADM-INT-19.2` 링크 카드의 `새 탭에서 열기`·`주소 복사`와 코드 블록의 `복사` 버튼은 계속 표시되고 동작한다

</details>

<details>
<summary><strong><code>ADM-INT-24</code></strong> <code>[story]</code> 문단·제목·인용 블록의 핸들 메뉴에서 왼쪽·가운데·오른쪽 정렬을 적용해 저장한다</summary>

- **전제**: `paragraph`, `heading`, `quote` 블록이 담긴 `posts` 글이 편집 화면에 열려 있다
- **행동**: 문단의 `⋮⋮` 핸들 메뉴에서 `정렬` → `가운데`를, 제목에서 `오른쪽`을, 인용에서 `가운데`를 선택한 뒤 저장한다
- **결과**:
  - `ADM-INT-24.1` `정렬` 하위 메뉴에 `왼쪽`, `가운데`, `오른쪽`이 표시되고 적용된 정렬이 화면에 반영된다
  - `ADM-INT-24.2` 저장 시 `entries.update`의 `body.blocks`에 문단 `attrs.align: "center"`, 제목 `attrs.align: "right"`, 인용 `attrs.align: "center"`가 전달된다

</details>

<details>
<summary><strong><code>ADM-INT-25</code></strong> <code>[unit]</code> 가장자리 자동 스크롤 속도 함수가 위·아래 가장자리 거리와 이동 방향에 따라 속도를 계산한다</summary>

- **전제**: 높이 400px 스크롤 상자(`top: 100, bottom: 500`)와 가장자리 구간 72px이 있다
- **행동**: 위쪽 가장자리 안쪽, 아래쪽 가장자리 안쪽, 가운데 영역, 그리고 끌기 시작 방향과 반대쪽 가장자리 좌표로 `edgeScrollSpeed`를 호출한다
- **결과**:
  - `ADM-INT-25.1` 위쪽 가장자리 안쪽에서는 음수 속도, 아래쪽 가장자리 안쪽에서는 양수 속도를 반환하고 가장자리에 가까울수록 절댓값이 커진다
  - `ADM-INT-25.2` 가운데 영역이거나 끌기 시작 자리에서 반대 방향으로 움직이지 않은 가장자리에서는 `0`을 반환한다

</details>

---

<details>
<summary><strong><code>ADM-INT-27</code></strong> <code>[story]</code> 블록 끌어 옮기기 중 다른 포인터가 끼어도 처음 포인터만 이동을 결정한다</summary>

- **전제**: 문단 블록이 여러 개 있는 편집 화면이 열려 있다
- **행동**: 한 포인터로 블록 손잡이를 끌다가 다른 포인터가 손잡이를 누르고 움직이거나 취소한 후, 처음 포인터를 다른 문단 앞이나 뒤에 놓는다
- **결과**:
  - `ADM-INT-27.1` 다른 포인터의 조작 동안 처음 포인터가 가리킨 놓을 위치가 유지되고 본문은 아직 바뀌지 않는다
  - `ADM-INT-27.2` 처음 포인터를 놓았을 때 끌던 블록만 해당 위치로 이동하고 되돌리기 한 번으로 원래 순서가 복구된다

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-INT-20</code></strong> <code>[unit]</code> 슬래시 항목 필터 함수가 묶음 순서와 띄어쓰기 없는 검색어·단축 표기로 항목을 걸러낸다</summary>

- **전제**: `기본`, `미디어`, `고급` 묶음의 슬래시 항목 목록이 있다
- **행동**: 빈 검색어, `"제목2"`, `"코드블록"`, `"##"`, `"[]"`로 `filterSlashItems`를 호출한다
- **결과**:
  - `ADM-INT-20.1` 빈 검색어는 `기본` → `미디어` → `고급` 순서를 유지해 전체 항목을 돌려준다
  - `ADM-INT-20.2` `"제목2"`와 `"##"`은 `제목 2`를, `"코드블록"`은 `코드 블록`을, `"[]"`은 `할 일 목록`을 포함해 일치 항목만 돌려준다

</details>

<details>
<summary><strong><code>ADM-INT-21</code></strong> <code>[unit]</code> 링크 주소 정규화 함수가 앞뒤 공백을 정리하고 도메인에 https를 보완한다</summary>

- **전제**: `"  example.dev/docs  "`, `"https://example.dev"`, `"mailto:a@b.dev"`, `"/about"`, `"#top"` 입력이 있다
- **행동**: 각 입력에 `normalizeLinkInput`을 호출한다
- **결과**:
  - `ADM-INT-21.1` `"  example.dev/docs  "`는 `"https://example.dev/docs"`를, 나머지 안전한 주소는 그대로 돌려준다

</details>

<details>
<summary><strong><code>ADM-INT-22</code></strong> <code>[unit]</code> 드롭 위치 계산 함수가 포인터 y 좌표와 블록 상자 목록에서 놓일 블록과 앞뒤 방향을 계산한다</summary>

- **전제**: 세로로 놓인 블록 상자 셋(0번: 0~40, 1번: 50~90, 2번: 100~140)이 있다
- **행동**: 2번 블록을 끌면서 `y = 60`(1번 상단 절반), `y = 85`(1번 하단 절반), `y = 120`(자기 자신 위)으로 `computeDropTarget`을 호출한다
- **결과**:
  - `ADM-INT-22.1` `y = 60`은 1번의 `"before"`, `y = 85`는 1번의 `"after"`를 돌려준다
  - `ADM-INT-22.2` 자기 자신(`2번`) 위 `y = 120`에서는 `null`을 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-INT-23</code></strong> <code>[unit]</code> 링크 주소 정규화 함수가 위험 스킴, 제어 문자, 중간 공백, 점 없는 단어를 거절한다</summary>

- **전제**: `"javascript:alert(1)"`, `"data:text/html,x"`, `"//evil.dev"`, `"/\\evil.dev"`, `"/a\tb"`, `"hello world"`, `"guide"`, `""` 입력이 있다
- **행동**: 각 입력에 `normalizeLinkInput`을 호출한다
- **결과**:
  - `ADM-INT-23.1` 모든 위험·비정상 입력에 `null`을 돌려준다

</details>
