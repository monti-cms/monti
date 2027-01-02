# `pages/editor/` 슬라이스 2 (미디어 피커 · 확장 블록 · 각주) 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 1·5절, [`docs/refactor/render.md`](../../../../refactor/render.md) 3·4절, [`docs/acceptance/core/rich-text.md`](../../../core/rich-text.md), [`docs/acceptance/core/media.md`](../../../core/media.md), [`docs/acceptance/admin/README.md`](../../README.md), [`core.md`](core.md)를 바탕으로 정한 미디어 피커 · 확장 블록 · 각주 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 미디어 피커 · 스키마 필드 | `글 설정` 패널의 단건·다건(`many`) `media` 필드에서 공용 미디어 피커(`Dialog size="lg"`, 제목 줄 브레드크럼·검색·올리기·닫기, `FolderShelf` + `TileGrid` + 중앙 `EmptyState` + 스크롤 선제 이어 불러오기 + 푸터 `취소`·`선택`)로 미디어를 선택·교체·추가·업로드한다 | 취소·`Escape`·`닫기` 시 변경 없음, 다건 중복 ID 방지, 피커 조회 실패 재시도, 업로드 중 중복 클릭 차단, 업로드 실패 시 오류 표시 및 피커 유지, 이미지 전용 피커 비이미지 업로드 거절 |
| 이미지 · 파일 · 체크리스트 · 표 | 플로팅 `FloatingBar`·팝오버로 이미지(정렬·모서리 크기 조절·`이미지 설정`(`대체 텍스트`·`장식 이미지`)·인라인 캡션·`바꾸기`·`지우기`), 파일(`파일 설정`(`표시 이름`)·`바꾸기`·`지우기`), 붙여넣기/드롭 직접 업로드(XHR `%` 진행률·`올리기 취소`·실패 `다시 시도`), 체크리스트 토글, 표(`TableGrip`·`TableAddStrip`·`TableColumnResize` 열 폭·`머리글 행`·`지우기`)를 편집한다 | 업로드 중 자동 저장에 빈 블록 미포함, 표 셀·코드·각주 안 파일 드롭/붙여넣기 차단, 붙여넣은 HTML 위험 이미지 URL 차단, `media.get` `NOT_FOUND` 없음 안내 및 교체 복구, 비정상 표 원형 보존, 1행/1열 남을 때 지우기 숨김, 발행본 읽기 전용 쓰기 차단(대체 텍스트·파일명 읽기 유지) |
| 위첨자 · 아래첨자 · 각주 | 서식 막대 `위첨자`·`아래첨자` 토글과 서식 막대 `각주` 또는 `/각주`로 각주를 넣어 본문 첫 참조 순 번호·번호순 하단 목록·양방향 이동·연동 삭제(하단 `지우기` 또는 본문 마지막 참조 삭제 시 동시 삭제, `되돌리기` 1회 복구)를 수행한다 | 각주 본문 안 중첩 각주 버튼 숨김 및 변환 시 제거, 코드·각주·미등록 블록 안 참조 무시, 다중 참조 시 모든 참조 동시 정리 |

> **공통 계약**:
> - **범위 (다국어 · AI · 커스텀 블록 · 커스텀 단축키 제외)**: 이 문서는 공용 미디어 피커, 스키마 `media` 필드, 내장 확장 블록(`image` · `file` · `checklist` · `table` · `footnote`), 내장 인라인/마크(`footnoteRef` · `sup` · `sub`)와 본문 파일 직접 업로드를 다룬다. 커스텀 키보드 단축키는 두지 않으며, 되돌리기·다시 실행은 상단바 버튼으로 다룬다. 전체 블록 핸들·드래그·슬래시·서식·링크·코드·되돌리기는 `interaction.md`에서, 다국어 번역은 `translation.md`에서 다룬다.
> - **미디어 조회 · 업로드 (`media.get`, XHR `onProgress`)**:
>   - 본문 블록과 스키마 `media` 필드의 `mediaId`가 목록(200건)에 없으면 `media.get({ id })`로 확인한다. `media.get`이 `NOT_FOUND`를 돌려줄 때만 미디어를 찾을 수 없음으로 판정한다.
>   - 피커에서 선택·업로드하거나 본문에 직접 올린 항목은 재조회 없이 즉시 표시한다.
>   - `entities/media/api/upload.ts`의 전송기는 선택적 `onProgress(percent: number)` 콜백을 지원하며 기본 HTTP 전송은 `XMLHttpRequest.upload.onprogress`로 진행률을 보고한다.
>   - 본문에 이미지/파일을 붙여넣거나 끌어 놓으면 최상위 폴더(`folder_id: null`)로 올리며, 진행 중 임시 노드는 `tiptapToDoc`과 자동 저장에서 제외되어 빈 블록이 저장되지 않는다. `codeBlock`·`table` 셀·`footnote` 안에서는 파일 붙여넣기·끌어넣기를 받지 않는다.
>   - `body: false` 컬렉션의 상세 패널(`EntrySideEditor`)도 동일한 `media` 필드 피커 동작을 제공한다.
> - **내장 블록 속성 계약 (`docs/refactor/render.md` 일치)**:
>   - `image`: `attrs: { mediaId?, src?, alt?, decorative?, caption?, align?, width?, widthPercent? }`. 피커·직접 업로드 시 `mediaId`를 저장한다. `decorative: true`이면 `대체 텍스트` 입력칸을 숨기고 장식 이미지로 저장한다. 모서리 크기 조절은 `widthPercent`(`1..100`)로 저장한다. 이미지를 넣으면 커서가 다음 문단으로 이동한다(다음 문단이 없으면 새로 만든다). 이미지 선택 중 `Escape`는 선택 해제, `Backspace`는 블록 지우기다.
>   - `file`: `attrs: { mediaId?, url?, label? }`. 표시 문구는 비어 있지 않은 `attrs.label` → `media.filename` → 안전한 `attrs.url` 순이다.
>   - `checklist`: 각 `listItem`의 `attrs.checked`(`boolean`, 미지정 시 `false`)로 완료 여부를 저장한다.
>   - `table`: `attrs: { header?: boolean, colWidths?: number[], rows: Inline[][][] }`. `/표` 삽입 시 기본 **2행 2열, `header: true`**로 만들고 첫 셀에 커서를 둔다. 사용자가 머리글 행을 끌 때만 `header`를 생략하고, 이미 저장된 `header: false`는 보존한다. 열 폭을 조절하면 합이 100인 양수 비율 배열 `colWidths`를 저장한다. 셀 안 `Enter`는 줄바꿈(`hardBreak`)이며, 행이나 열이 1개만 남으면 `행 지우기`·`열 지우기`를 표시하지 않는다. 비정상 표(`rows: []`, 비배열 행·셀, 불균일 열 수)는 `montiRawBlock`으로 원형을 보존한다.
>   - `footnote` · `footnoteRef`: 서식 막대 `각주` 버튼 또는 슬래시 `/각주`로 넣는다. 삽입 시 하단 각주 입력칸으로 포커스가 이동한다. 번호는 본문·인용·목록·표 셀(`codeBlock`·`footnote` 본문·미등록 블록 제외)의 첫 참조 순서대로 `1`부터 매기며, 하단 각주 영역은 이 번호순으로 표시한다. 각주 안 `Enter`는 줄바꿈(`hardBreak`)이다. 하단 `지우기` 버튼 또는 본문에서 해당 각주의 마지막 참조를 지우면 같은 단일 트랜잭션에서 하단 각주와 모든 참조를 함께 제거해 상단바 `되돌리기` 1회로 복구한다.
> - **공용 미디어 피커 (`MediaPickerDialog`)**:
>   - `Dialog size="lg"`를 사용하며 제목 줄에 폴더 브레드크럼(`HeaderCrumbButton`)·검색창·`올리기`·닫기(`×`), 본문에 공용 `FolderShelf`(이름순 전체 노출)·`TileGrid`·중앙 `EmptyState`와 `60`개 묶음(`limit: 60`) 스크롤 선제 이어 불러오기를 두고, 푸터에 `취소`·`선택`을 둔다(별도 `Pager`와 쪽당 개수 선택은 두지 않는다).
>   - `image` 블록에서는 이미지 전용 모드(`kind: "image"`, 비이미지 업로드 거절), `file` 블록과 스키마 `media` 필드에서는 전체 미디어 및 종류 필터를 제공한다.
>   - 피커 안에서 올린 파일은 현재 폴더에 등록하고 자동 선택한다.
> - **보안 · 경계 계약**:
>   - `resolveMediaUrl`은 `isSafeHref` 기준으로 안전한 주소만 허용한다(`media.url`이 위험해도 직접 `attrs.src`/`attrs.url`이 안전하면 직접 주소를 사용하며, 앞뒤 공백·제어 문자 trim 없이 원본 검사).
>   - 붙여넣은 HTML의 `data:`·`javascript:` 이미지 주소는 이미지 블록으로 변환하지 않는다.
>   - 표 셀·각주 본문 안 `link.href`는 `ADM-EDT-36`과 동일하게 안전한 주소만 허용한다.
>   - `발행본` 읽기 전용 보기에서는 쓰기 컨트롤(피커 열기·정렬·크기 조절·바꾸기·지우기·그립)을 숨기되, 이미지 미리보기·`이미지 설정` 읽기 전용(`alt`/`장식 이미지` 확인)·파일 이름·각주 번호 클릭 이동은 유지한다.
>   - 용어는 `지우기`(`이미지 지우기`, `파일 지우기`, `행 지우기`, `열 지우기`, `표 지우기`)로 통일한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-BLK-1</code></strong> <code>[story]</code> 글 설정 패널에서 단건 미디어 필드의 미디어를 선택하고 다른 미디어로 바꾼다</summary>

- **전제**: 단건 `media` 타입 `cover` 필드가 비어 있는 `posts` 글과 활성 이미지 미디어 둘(`cover-1.png`, `cover-2.png`)이 있다
- **행동**: `글 설정` 패널에서 `cover` 필드의 `미디어 선택`을 눌러 `cover-1.png`를 선택한 뒤, `바꾸기`로 `cover-2.png`로 교체하고 저장한다
- **결과**:
  - `ADM-BLK-1.1` 첫 선택 후 `글 설정` 패널에 `cover-1.png` 미리보기와 파일명이 표시된다
  - `ADM-BLK-1.2` 교체 후 저장 시 `entries.update`의 `fields.cover`에 `cover-2.png`의 `id`가 전달된다

</details>

<details>
<summary><strong><code>ADM-BLK-2</code></strong> <code>[story]</code> 다건 미디어 필드에서 여러 미디어를 추가하고 중복 없이 저장한다</summary>

- **전제**: 다건 `media`(`many: true`) 타입 `gallery` 필드에 `photo-1.png`가 이미 연결된 `posts` 글과 `photo-2.png`가 있다
- **행동**: `글 설정` 패널에서 `gallery` 필드의 `추가`를 눌러 빈 선택 상태로 열린 미디어 피커에서 `photo-1.png`와 `photo-2.png`를 함께 골라 확정한 뒤 저장한다
- **결과**:
  - `ADM-BLK-2.1` `글 설정` 패널에 `photo-1.png`와 `photo-2.png`가 중복 없이 2건 표시된다
  - `ADM-BLK-2.2` 저장 시 `entries.update`의 `fields.gallery`에 `[photo-1 id, photo-2 id]`가 전달된다

</details>

<details>
<summary><strong><code>ADM-BLK-3</code></strong> <code>[story]</code> 미디어 피커에서 이어 불러오기, 폴더 이동, 종류 필터, 검색과 빈 상태를 확인한다</summary>

- **전제**: 최상위에 60개를 넘는 미디어 파일(65개)이 있고, 하위 폴더 `배너` 안에 이미지 `hero-banner.png`와 PDF `hero-guide.pdf`가 있으며 `cover` 필드가 비어 있는 `posts` 글이 열려 있다
- **행동**: 미디어 피커 목록을 끝까지 스크롤해 다음 묶음을 이어 불러온 뒤 `배너` 폴더로 이동해 종류 필터 `이미지`와 검색어 `없는파일`의 빈 상태를 확인하고, 검색어를 `hero`로 바꿔 `hero-banner.png`를 선택 확정한다
- **결과**:
  - `ADM-BLK-3.1` 스크롤 시 `media.list`가 `limit: 60`, `offset: 60`으로 호출된다
  - `ADM-BLK-3.2` 나머지 파일이 이어 붙어 전체 65개 파일이 표시되고 이어 불러오기 영역이 사라진다
  - `ADM-BLK-3.3` `배너` 폴더 진입 시 제목 브레드크럼에 `배너`가 표시되고, `없는파일` 검색 시 빈 상태 안내가 표시된다
  - `ADM-BLK-3.4` `hero` 검색 후 `hero-banner.png` 선택 확정 시 `글 설정` 패널에 반영된다

</details>

<details>
<summary><strong><code>ADM-BLK-4</code></strong> <code>[story]</code> 미디어 피커에서 새 파일을 바로 올려 현재 폴더에 등록하고 선택한다</summary>

- **전제**: 하위 폴더 `배너`가 있는 미디어 라이브러리와 `cover` 필드가 비어 있는 `posts` 글이 열려 있다
- **행동**: 미디어 피커에서 `배너` 폴더로 이동해 `new-shot.png` 파일을 올리고 확정해 저장한다
- **결과**:
  - `ADM-BLK-4.1` `media.startUpload` 호출 뒤 `media.create`가 `folder_id: <배너 id>`, `filename: "new-shot.png"`로 호출된다
  - `ADM-BLK-4.2` 업로드된 `new-shot.png`가 피커에 나타나 자동 선택되고, 확정 저장 시 `fields.cover`에 새 `id`가 전달된다

</details>

<details>
<summary><strong><code>ADM-BLK-5</code></strong> <code>[story]</code> 슬래시 메뉴로 이미지를 넣고 정렬, 설정 팝오버, 캡션, 이미지 바꾸기를 적용한다</summary>

- **전제**: 빈 문단이 있는 `posts` 글과 이미지 미디어 둘(`shot-1.png`, `shot-2.png`)이 있다
- **행동**: 본문에서 `/이미지`로 이미지 전용 피커를 열어 `shot-1.png`를 넣고 삽입 직후 커서 위치를 확인한 뒤, 이미지를 선택해 `오른쪽 정렬`을 누르고 `이미지 설정` 팝오버에서 `대체 텍스트` `표지 사진` 입력과 `장식 이미지` 전환을 확인한 뒤 `장식 이미지`를 끄고 캡션 `첫 화면`과 `이미지 바꾸기`(`shot-2.png`)를 적용해 저장한다
- **결과**:
  - `ADM-BLK-5.1` `/이미지` 실행 시 `media.list`가 `kind: "image"`로 호출되고, 삽입 직후 커서가 아래 새 문단으로 이동한다
  - `ADM-BLK-5.2` `장식 이미지`를 켜면 `대체 텍스트` 입력칸이 숨겨지고 끄면 다시 표시된다
  - `ADM-BLK-5.3` 저장 시 `entries.update`의 `body`에 `type: "image"`, `attrs: { mediaId: <shot-2 id>, alt: "표지 사진", caption: "첫 화면", align: "right" }` 블록이 포함된다

</details>

<details>
<summary><strong><code>ADM-BLK-6</code></strong> <code>[story]</code> 선택한 이미지의 모서리 크기 조절로 이미지 너비를 바꿔 저장한다</summary>

- **전제**: `image` 블록이 담긴 `posts` 글이 편집 화면에 열려 있다
- **행동**: 이미지를 선택해 모서리 크기 조절 슬라이더를 키보드 화살표(`ArrowLeft`)로 줄인 뒤 저장한다
- **결과**:
  - `ADM-BLK-6.1` 이미지 선택 시 모서리 크기 조절 핸들이 표시되고 조작 시 크기가 줄어든다
  - `ADM-BLK-6.2` 저장 시 `entries.update`의 `image` 블록 `attrs`에 변경된 `widthPercent`가 전달된다

</details>

<details>
<summary><strong><code>ADM-BLK-7</code></strong> <code>[story]</code> 슬래시 메뉴로 파일 블록을 넣고 파일 설정에서 표시 이름을 고치거나 파일을 바꾼다</summary>

- **전제**: 빈 문단이 있는 `posts` 글과 PDF 파일 미디어 둘(`guide.pdf`, `manual.pdf`)이 있다
- **행동**: 본문에서 `/파일`을 선택해 `guide.pdf`를 넣은 뒤 파일 블록을 선택해 `파일 설정` 팝오버에 표시 이름 `안내서 내려받기`를 입력하고 `파일 바꾸기`로 `manual.pdf`로 교체해 저장한다
- **결과**:
  - `ADM-BLK-7.1` 삽입된 파일 블록에 파일 이름과 크기가 표시된다
  - `ADM-BLK-7.2` 저장 시 `entries.update`의 `body`에 `type: "file"`, `attrs: { mediaId: <manual.pdf id>, label: "안내서 내려받기" }` 블록이 포함된다

</details>

<details>
<summary><strong><code>ADM-BLK-8</code></strong> <code>[story]</code> 본문에 이미지를 붙여넣거나 파일을 끌어 놓으면 피커 없이 그 자리에 올라간다</summary>

- **전제**: 문단이 있는 `posts` 글이 편집 화면에 열려 있고 업로드 전송기가 진행률을 보고한다
- **행동**: 본문에 이미지 파일(`paste.png`)을 붙여넣고, 이어서 PDF 파일(`spec.pdf`)을 본문에 끌어 놓아 업로드 완료 후 저장한다
- **결과**:
  - `ADM-BLK-8.1` 미디어 피커가 열리지 않고 업로드 중 진행 상태(`UploadingImage` / 파일 업로드 중)가 표시된다
  - `ADM-BLK-8.2` `media.create`가 최상위 폴더(`folder_id: null`)로 호출되고 저장 시 `body`에 새 `mediaId`의 `image`와 `file` 블록이 포함된다

</details>

<details>
<summary><strong><code>ADM-BLK-9</code></strong> <code>[story]</code> 슬래시 메뉴로 체크리스트를 넣고 항목의 완료 여부를 전환한다</summary>

- **전제**: 빈 문단이 있는 `posts` 글이 열려 있다
- **행동**: 본문에서 `/할 일 목록`을 선택해 `초안 검토`를 입력하고 체크박스를 눌러 완료 표시한 뒤 저장한다
- **결과**:
  - `ADM-BLK-9.1` 체크리스트 항목의 체크박스가 선택 상태로 바뀐다
  - `ADM-BLK-9.2` 저장 시 `entries.update`의 `body`에 `type: "checklist"` 블록과 `attrs: { checked: true }`를 가진 `listItem` 자식이 포함된다

</details>

<details>
<summary><strong><code>ADM-BLK-10</code></strong> <code>[story]</code> 슬래시 메뉴로 표를 넣고 추가 띠로 행과 열을 늘려 저장한다</summary>

- **전제**: 빈 문단이 있는 `posts` 글이 열려 있다
- **행동**: 본문에서 `/표`를 선택해 첫 셀에 `항목`을 입력하고, 하단 `+` 띠로 행을 추가하고 우측 `+` 띠로 열을 추가한 뒤 저장한다
- **결과**:
  - `ADM-BLK-10.1` `/표` 삽입 직후 첫 셀에 커서가 놓이고 표에 열·행 그립(`TableGrip`)과 `+` 추가 띠(`TableAddStrip`)가 표시된다
  - `ADM-BLK-10.2` 저장 시 `entries.update`의 `body`에 `type: "table"`, `attrs.header: true`, 3행 3열이며 첫째 셀에 `항목`이 담긴 `rows`가 포함된다

</details>

<details>
<summary><strong><code>ADM-BLK-11</code></strong> <code>[story]</code> 표의 행·열 그립 메뉴로 지정한 행과 열을 지우고 셀 안 줄바꿈을 입력한다</summary>

- **전제**: 3행 3열(`r1`, `r2`, `r3` 행과 `c1`, `c2`, `c3` 열) 표가 담긴 `posts` 글이 열려 있다
- **행동**: 2행 2열 셀에 커서를 두고 `Enter`로 줄바꿈을 넣은 뒤, 행 그립 메뉴에서 `행 지우기`, 열 그립 메뉴에서 `열 지우기`를 실행해 저장한다
- **결과**:
  - `ADM-BLK-11.1` 저장 시 `entries.update`의 `table` 블록이 2행 2열이 되고 2행(`r2`)과 2열(`c2`)이 제거된다
  - `ADM-BLK-11.2` 셀 안 `Enter`가 새 문단 분할 대신 `hardBreak` 인라인으로 저장된다

</details>

<details>
<summary><strong><code>ADM-BLK-12</code></strong> <code>[story]</code> 표 블록 핸들 메뉴로 머리글 행을 전환하고 열 경계 조절로 열 폭 비율을 저장한다</summary>

- **전제**: `header: true`인 2행 2열 표가 담긴 `posts` 글이 열려 있다
- **행동**: 표의 왼쪽 블록 핸들 메뉴에서 `머리글 행`을 끄고, 열 경계 크기 조절 핸들을 키보드 화살표로 움직여 열 폭을 바꾼 뒤 저장한다
- **결과**:
  - `ADM-BLK-12.1` 저장 시 `entries.update`의 `table` 블록에서 `attrs.header`가 생략된다
  - `ADM-BLK-12.2` 저장 시 `entries.update`의 `table` 블록 `attrs.colWidths`에 합이 100인 변경된 양수 비율 배열이 전달된다

</details>

<details>
<summary><strong><code>ADM-BLK-13</code></strong> <code>[story]</code> 본문의 이미지·파일·표 블록을 지우기 액션으로 제거해 저장한다</summary>

- **전제**: `paragraph`, `image`, `file`, `table` 블록이 담긴 `posts` 글이 열려 있다
- **행동**: `image`와 `file` 블록의 도구 막대 `지우기`, `table` 블록의 왼쪽 블록 핸들 메뉴 `지우기`를 차례로 실행해 저장한다
- **결과**:
  - `ADM-BLK-13.1` 본문에서 이미지, 파일, 표 블록이 모두 사라진다
  - `ADM-BLK-13.2` 저장 시 `entries.update`의 `body.blocks`에 `image`, `file`, `table` 블록이 포함되지 않는다

</details>

<details>
<summary><strong><code>ADM-BLK-14</code></strong> <code>[story]</code> 선택 서식 막대에서 위첨자와 아래첨자를 적용하고 해제한다</summary>

- **전제**: 본문에 `H2O 제곱 취소` 문단이 있는 `posts` 글이 열려 있다
- **행동**: `2`에 `아래첨자`를 적용하고, `제곱`에 `위첨자`를 적용하고, `취소`에 `위첨자`를 적용해 눌림 상태를 확인한 뒤 한 번 더 눌러 해제하고 저장한다
- **결과**:
  - `ADM-BLK-14.1` `취소`에 `위첨자`를 처음 눌렀을 때 버튼이 눌림 상태(`aria-pressed="true"`)가 되고 다시 누르면 해제된다
  - `ADM-BLK-14.2` 저장 시 `entries.update`의 `body`에 `2`는 `{ type: "sub" }`, `제곱`은 `{ type: "sup" }`, `취소`는 위첨자 마크 없는 일반 텍스트로 전달된다

</details>

<details>
<summary><strong><code>ADM-BLK-15</code></strong> <code>[story]</code> 서식 막대나 슬래시 각주로 각주를 넣고 번호순 하단 각주와 양방향 이동을 사용한다</summary>

- **전제**: 두 문단(`첫 문단`, `둘째 문단`)이 있는 `posts` 글이 열려 있다
- **행동**: 먼저 `둘째 문단` 끝에서 `/각주`로 각주를 넣어 `둘째 출처`를 적고, 이어서 `첫 문단` 단어를 선택해 서식 막대 `각주` 버튼으로 각주를 넣어 `첫 출처`를 적은 뒤 본문 `1`번 배지와 하단 `1`번 번호를 차례로 눌러 저장한다
- **결과**:
  - `ADM-BLK-15.1` 각주를 넣을 때마다 하단 각주 입력칸으로 포커스가 이동하고, 하단 목록은 본문 참조 순서대로 `1. 첫 출처`, `2. 둘째 출처` 순으로 표시된다
  - `ADM-BLK-15.2` 본문 `1`번 배지 클릭 시 하단 `1`번 각주로, 하단 `1`번 번호 클릭 시 본문 참조 위치로 이동한다
  - `ADM-BLK-15.3` 저장 시 `entries.update`의 `body`에 두 `footnoteRef`와 대응 `footnote` 블록이 포함된다

</details>

<details>
<summary><strong><code>ADM-BLK-16</code></strong> <code>[story]</code> 하단 각주 지우기나 본문 마지막 참조 삭제로 각주와 참조를 함께 지우고 되돌리기로 복구한다</summary>

- **전제**: 본문 문단·인용·표 셀에 `fn-1` 참조가 여러 개 있고, 다른 문단에 `fn-2` 참조가 1개 있으며 하단에 `fn-1`·`fn-2` 각주가 있는 `posts` 글이 열려 있다
- **행동**: 하단 `fn-1`의 `지우기` 버튼을 눌러 모든 `fn-1` 참조가 사라진 것을 확인한 뒤, `fn-2`의 본문 참조를 Backspace로 지워 하단 `fn-2`가 같이 사라진 것을 확인하고 상단바 `되돌리기` 버튼을 한 번 눌러 저장한다
- **결과**:
  - `ADM-BLK-16.1` 하단 `fn-1` `지우기` 시 본문·인용·표 셀의 모든 `fn-1` 참조와 하단 각주가 함께 사라진다
  - `ADM-BLK-16.2` 본문 `fn-2` 참조 삭제 시 하단 `fn-2` 각주도 같이 사라지고, 상단바 `되돌리기` 1회 클릭으로 본문 `fn-2` 참조와 하단 `fn-2` 각주 내용이 함께 복구되어 저장된다

</details>

<details>
<summary><strong><code>ADM-BLK-35</code></strong> <code>[story]</code> 본문에 올리는 파일을 전송 중에 취소하면 글과 미디어에 남지 않는다</summary>

- **전제**: `posts` 글의 본문에서 이미지 하나를 전송하고 있고, 그다음 파일이 차례를 기다리고 있다
- **행동**: 전송 중인 이미지의 `올리기 취소` 버튼을 누른다
- **결과**:
  - `ADM-BLK-35.1` 본문에서 취소한 이미지의 업로드 표시가 사라진다
  - `ADM-BLK-35.2` 취소한 이미지로 `media.create`가 호출되지 않는다
  - `ADM-BLK-35.3` 기다리던 파일이 이어서 올라가 본문에 `file` 블록으로 들어간다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-BLK-17</code></strong> <code>[story]</code> 본문 이미지 피커를 취소로 닫으면 빈 이미지 블록과 미저장 상태를 남기지 않는다</summary>

- **전제**: 빈 문단이 있는 `posts` 글이 열려 있다
- **행동**: 본문에서 `/이미지`로 피커를 열었다가 `취소` 버튼을 눌러 닫는다
- **결과**:
  - `ADM-BLK-17.1` 본문에 `image` 블록이 추가되지 않고 문단이 비어 있다
  - `ADM-BLK-17.2` 상단바 저장 상태가 `저장됨`이다

</details>

<details>
<summary><strong><code>ADM-BLK-18</code></strong> <code>[story]</code> 글 설정 패널의 미디어 피커를 Escape나 닫기 버튼으로 닫으면 필드가 바뀌지 않는다</summary>

- **전제**: `cover` 필드가 비어 있는 `posts` 글이 열려 있다
- **행동**: 미디어 피커를 열어 항목을 고른 뒤 `Escape`로 닫고, 다시 열어 닫기(`×`) 버튼으로 닫는다
- **결과**:
  - `ADM-BLK-18.1` 두 경우 모두 피커가 닫히고 `cover` 필드가 비어 있으며 상태가 `저장됨`으로 유지된다

</details>

<details>
<summary><strong><code>ADM-BLK-19</code></strong> <code>[story]</code> 미디어 피커 목록 조회가 실패하면 오류 안내에서 다시 시도할 수 있다</summary>

- **전제**: 피커가 여는 첫 `media.list` 호출이 실패하도록 설정된 `posts` 글이 열려 있다
- 앞서 읽은 미디어 목록과 폴더가 있는 열린 피커에서 파일을 하나 고른 상태와, 아직 다음 묶음이 남은 목록을 각각 준비한다.
- **행동**: 미디어 피커를 열어 오류 안내의 `다시 시도` 버튼을 누른다
- 피커 전체 재조회에서 `media.list`와 `folders.list`를 각각 단독 실패시킨 뒤 다시 시도한다. 목록 자체에 실패하고 다음 묶음이 남은 경우에는 목록 끝까지 스크롤해 이어 불러오기 자리의 다시 시도를 누른다.
- **결과**:
  - `ADM-BLK-19.1` 피커 안에 오류 안내와 `다시 시도` 버튼이 표시되고 클릭 후 목록이 정상 표시된다
  - `ADM-BLK-19.2` 각 재조회 실패 시 이전 파일 목록, 폴더 위치 및 현재 고른 파일을 유지하며 초기 조회 오류 로딩 화면으로 덮이지 않고 이전 목록임을 알리는 안내와 다시 시도가 표시된다.
  - `ADM-BLK-19.3` 다시 시도는 실패한 조회만 호출하며 정상 응답이 반영되면 안내가 사라진다. 다음 묶음이 남은 목록 자체가 재조회 실패한 경우에는 목록 끝의 이어 불러오기 자리에서도 실패한 목록을 다시 시도할 수 있고, 그 조회가 성공할 때까지 다음 묶음 요청은 시작되지 않는다. 성공 뒤에만 이어 불러오기를 재개한다.

</details>

<details>
<summary><strong><code>ADM-BLK-20</code></strong> <code>[story]</code> 미디어 피커에서 업로드 진행 중 버튼을 잠그고 실패 시 오류를 알리며 이미지 전용 피커는 비이미지를 거절한다</summary>

- **전제**: 업로드 지연 상태, 업로드 실패 상태, `/이미지` 전용 피커 상태가 주어진다
- **행동**: 지연 중 버튼 상태를 확인하고, 실패 시 피커 상태를 확인하며, 이미지 전용 피커에 `spec.pdf`를 올린다
- **결과**:
  - `ADM-BLK-20.1` 업로드 진행 중 `올리기`와 `선택` 버튼이 비활성화되고 완료 후 1건만 등록된다
  - `ADM-BLK-20.2` 업로드 실패 시 피커 안에 오류 알림(`role="alert"`)이 뜨고 피커가 닫히지 않는다
  - `ADM-BLK-20.3` 이미지 전용 피커에 `spec.pdf`를 올리면 `media.startUpload`가 호출되지 않고 오류 알림이 표시된다

</details>

<details>
<summary><strong><code>ADM-BLK-21</code></strong> <code>[story]</code> 본문 직접 업로드 중 저장해도 빈 블록이 저장되지 않고 실패 시 다시 시도로 복구한다</summary>

- **전제**: 본문 업로드 전송기가 첫 시도에서 지연 후 실패하고 두 번째 시도에서 성공하도록 설정된 `posts` 글이 열려 있다
- **행동**: 본문에 이미지(`drop.png`)를 붙여넣고 업로드 진행 중에 제목을 고쳐 `저장` 버튼을 누른 뒤, 업로드 실패 카드에서 `다시 시도`를 눌러 완료 후 저장한다
- **결과**:
  - `ADM-BLK-21.1` 업로드 중 호출된 `entries.update`의 `body.blocks`에 빈 `image` 블록이 포함되지 않는다
  - `ADM-BLK-21.2` 업로드 실패 시 오류 상태와 `다시 시도` 버튼이 표시되고, `다시 시도` 후 완료되면 새 `mediaId`의 `image` 블록이 저장된다

</details>

<details>
<summary><strong><code>ADM-BLK-22</code></strong> <code>[story]</code> 표 셀, 코드 블록, 각주 본문 안에서는 파일 붙여넣기나 끌어넣기를 받지 않는다</summary>

- **전제**: `codeBlock`, `table`, `footnote`가 담긴 `posts` 글이 열려 있다
- **행동**: 각 블록 안에 커서를 두고 이미지 파일을 붙여넣는다
- **결과**:
  - `ADM-BLK-22.1` 세 곳 모두에서 `media.startUpload`가 호출되지 않고 `image` 블록이 생기지 않는다

</details>

<details>
<summary><strong><code>ADM-BLK-23</code></strong> <code>[story]</code> 행이나 열이 하나만 남은 표에서는 지우기 메뉴 항목을 표시하지 않는다</summary>

- **전제**: 1행 1열 표가 담긴 `posts` 글이 열려 있다
- **행동**: 셀에 커서를 두고 행 그립 메뉴와 열 그립 메뉴를 차례로 연다
- **결과**:
  - `ADM-BLK-23.1` 행 그립 메뉴에 `행 지우기`가, 열 그립 메뉴에 `열 지우기`가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-BLK-24</code></strong> <code>[story]</code> 휴지통에 있거나 사라진 미디어를 가리키는 블록과 필드를 열면 깨지지 않고 교체할 수 있다</summary>

- **전제**: `media.get`이 `NOT_FOUND`를 돌려주는 `mediaId`를 가리키는 `image` 블록·`file` 블록·`cover` 필드를 가진 `posts` 글과 활성 미디어(`recovery.png`)가 있다
- **행동**: 글을 열어 세 곳의 없음 안내를 확인한 뒤 `image` 블록의 `이미지 바꾸기`로 `recovery.png`를 골라 저장한다
- **결과**:
  - `ADM-BLK-24.1` `image` 블록은 빈 `<img>` 없이 없음 안내를, `file` 블록과 `cover` 필드는 raw UUID 대신 없음 안내를 표시한다
  - `ADM-BLK-24.2` 교체 저장 시 `entries.update`의 `image` 블록 `attrs.mediaId`가 `recovery.png`의 `id`로 갱신된다

</details>

<details>
<summary><strong><code>ADM-BLK-25</code></strong> <code>[story]</code> 발행본 읽기 전용 보기에서는 쓰기 컨트롤을 숨기되 대체 텍스트 읽기와 각주 이동은 유지한다</summary>

- **전제**: **발행본**에 `cover` 미디어 필드와 `checklist`·`image`(`alt: "강가"`)·`file`·`table`·`footnote`가 담긴 `바뀜` 상태의 `posts` 글이 열려 있다
- **행동**: `발행본 보기`로 전환해 `글 설정`, 체크리스트, 이미지 `이미지 설정` 팝오버, 표, 각주 이동을 확인한다
- **결과**:
  - `ADM-BLK-25.1` `글 설정` 미디어 변경 버튼, 체크리스트 편집, 이미지 정렬·크기·바꾸기·지우기, 표 그립·띠, 각주 지우기가 차단·숨김된다
  - `ADM-BLK-25.2` 발행본 이미지에서 읽기 전용 `이미지 설정` 팝오버로 `대체 텍스트` `"강가"`를 읽을 수 있고, 본문 각주 번호 클릭 시 하단 각주로 이동한다

</details>

<details>
<summary><strong><code>ADM-BLK-26</code></strong> <code>[story]</code> 각주 본문 안에서는 중첩 각주를 넣을 수 없다</summary>

- **전제**: 각주(`fn-1`)가 하나 있는 `posts` 글이 열려 있다
- **행동**: 하단 각주 본문 안의 글자를 선택해 선택 서식 막대를 확인한다
- **결과**:
  - `ADM-BLK-26.1` 각주 본문 안에서 연 서식 막대에는 `각주` 버튼이 표시되지 않는다

</details>

---

<details>
<summary><strong><code>ADM-BLK-36</code></strong> <code>[story]</code> 이미지 크기 조절을 취소하면 원래 크기와 글이 그대로 남는다</summary>

- **전제**: 너비를 따로 저장하지 않은 이미지가 있고 아직 수정하지 않은 글이 열려 있다
- **행동**: 이미지 모서리를 끌어 크기를 바꿔 보다가 ① Escape를 누르거나 ② 포인터 캡처가 끊기거나 ③ 이미지 선택이 풀려 조절 손잡이가 사라져 조작을 취소한다
- **결과**:
  - `ADM-BLK-36.1` 이미지 크기가 조작 전과 같아지고 다시 선택해도 원래 크기로 보인다
  - `ADM-BLK-36.2` 본문과 수정 이력이 그대로이며 저장할 변경이 없다

</details>

<details>
<summary><strong><code>ADM-BLK-37</code></strong> <code>[story]</code> 표 열 너비 조절을 취소하면 원래 너비와 글이 그대로 남는다</summary>

- **전제**: 열 너비를 따로 저장하지 않은 표가 있고 아직 수정하지 않은 글이 열려 있다
- **행동**: 표의 열 경계를 끌어 너비를 바꿔 보다가 ① Escape를 누르거나 ② 포인터 캡처가 끊기거나 ③ 표에서 초점이 옮겨져 열 경계 조절 손잡이가 사라져 조작을 취소한다
- **결과**:
  - `ADM-BLK-37.1` 표의 열 너비가 조작 전과 같아지고 다시 표를 편집해도 원래 너비로 보인다
  - `ADM-BLK-37.2` 본문과 수정 이력이 그대로이며 저장할 변경이 없다

</details>

<details>
<summary><strong><code>ADM-BLK-38</code></strong> <code>[story]</code> 이미지 크기 조절 중 다른 포인터가 끼어도 처음 포인터만 크기를 결정한다</summary>

- **전제**: 아직 수정하지 않은 글에서 이미지를 선택했다
- **행동**: 한 포인터로 이미지 모서리를 끌다가 다른 포인터가 같은 조절 손잡이를 누르고 움직여 놓고, 처음 포인터를 더 움직여 놓는다
- **결과**:
  - `ADM-BLK-38.1` 다른 포인터의 조작 동안 처음 포인터가 정한 크기가 유지되고 본문은 아직 바뀌지 않는다
  - `ADM-BLK-38.2` 처음 포인터를 놓았을 때 그 크기만 반영되고 되돌리기 한 번으로 원래 본문이 복구된다

</details>

<details>
<summary><strong><code>ADM-BLK-39</code></strong> <code>[story]</code> 미디어 피커도 파일별 업로드 거절 이유를 알리고 성공한 파일을 유지한다</summary>

- **전제**: 다건 미디어 피커를 열고 정상 파일과 형식·크기·일반 실패 파일이 한 묶음에 있다.
- **행동**: 함께 올리고 오류 안내를 확인한다.
- **결과**:
  - `ADM-BLK-39.1` 피커가 닫히지 않고 성공 파일이 한 번만 등록되어 선택에 남는다.
  - `ADM-BLK-39.2` 실패 파일명마다 같은 안전한 현지화 이유를 하나의 오류 안내에서 확인하고 발급이 거절된 파일은 전송·등록·자동 재시도하지 않는다.

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-BLK-27</code></strong> <code>[unit]</code> 확장 블록 5종이 편집용 TipTap 노드로 변환되고 새 속성(align·decorative·widthPercent·colWidths)과 기존 id를 유지한다</summary>

- **전제**: `checklist`(checked 미지정 항목 포함), `image`(`mediaId`·`alt`·`decorative`·`caption`·`align`·`widthPercent`·추가 속성), `file`(`mediaId`·`label`), `table`(`header: false` 보존·`colWidths: [40, 60]`·서식 및 `footnoteRef` 포함 셀), `footnote`, 그리고 미등록 `callout` 블록이 담긴 Monti `Doc`이 있다
- **행동**: `docToTiptap`으로 변환한 뒤 `tiptapToDoc`으로 되돌린다
- **결과**:
  - `ADM-BLK-27.1` 확장 블록 5종은 편집용 TipTap 노드로 변환되고 미등록 `callout`만 `montiRawBlock`으로 유지된다
  - `ADM-BLK-27.2` `tiptapToDoc` 변환 뒤 `image`의 `align`·`decorative`·`widthPercent`, `table`의 `header: false`·`colWidths`, `checklist` 미지정 항목 `checked: false`, 기존 블록 `id`와 추가 속성이 보존된다

</details>

<details>
<summary><strong><code>ADM-BLK-28</code></strong> <code>[unit]</code> 각주 번호 계산이 본문·인용·표 셀의 첫 참조 순서대로 번호를 매기고 코드·각주·미등록 블록 안 참조를 무시한다</summary>

- **전제**: `codeBlock`, 미등록 `callout`, `quote`(`fn-a`), `table`(`fn-b`, 중복 `fn-a`), `paragraph`(없는 `fn-missing`), 그리고 최상위 `footnote`(`fn-b`, `fn-a`, `fn-code`, `fn-nested`)가 담긴 `Doc`이 있다
- **행동**: `numberFootnotes(doc)`을 호출한다
- **결과**:
  - `ADM-BLK-28.1` `fn-a`가 1번, `fn-b`가 2번으로 첫 참조 순서대로 배정된다
  - `ADM-BLK-28.2` `codeBlock`·미등록 블록·`footnote` 본문 안 참조와 없는 `fn-missing`에는 번호가 배정되지 않으며 미참조 각주가 구분된다

</details>

<details>
<summary><strong><code>ADM-BLK-29</code></strong> <code>[unit]</code> 다건 미디어 병합 함수가 기존 순서를 유지하면서 중복 ID를 제외한다</summary>

- **전제**: 기존 선택 목록 `["m-1", "m-2"]`와 새로 고른 목록 `["m-2", "m-3", "m-1", "m-3"]`이 있다
- **행동**: `mergeMediaIds(["m-1", "m-2"], ["m-2", "m-3", "m-1", "m-3"])`을 호출한다
- **결과**:
  - `ADM-BLK-29.1` 결과 배열이 `["m-1", "m-2", "m-3"]`이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-BLK-30</code></strong> <code>[unit]</code> 미디어 주소 해석이 안전한 주소를 반환하고 위험한 미디어 주소일 때 안전한 직접 주소로 폴백한다</summary>

- **전제**: 안전한 `media.url`, 위험한 `media.url`(`javascript:alert(1)`)과 안전한 `attrs.src`(`https://cdn.dev/safe.png`) 조합, 그리고 둘 다 위험하거나 앞뒤 제어 문자가 든 입력이 있다
- **행동**: `resolveMediaUrl`을 각 입력에 호출한다
- **결과**:
  - `ADM-BLK-30.1` 안전한 `media.url`을 반환하고, `media.url`이 위험하더라도 직접 `attrs.src`가 안전하면 해당 `attrs.src`를 반환한다
  - `ADM-BLK-30.2` 양쪽 모두 위험 스킴(`javascript:`, `data:`, `//host`, `/\host`)이거나 제어 문자가 포함되면 `undefined`를 반환한다

</details>

<details>
<summary><strong><code>ADM-BLK-31</code></strong> <code>[unit]</code> 비정상 표 블록은 데이터를 변형하지 않고 원형 그대로 보존한다</summary>

- **전제**: `rows: []`인 표와 `null` 행·비배열 셀·불균일 열이 섞인 `table` 블록이 담긴 `Doc`이 있다
- **행동**: `docToTiptap`과 `tiptapToDoc`을 차례로 실행한다
- **결과**:
  - `ADM-BLK-31.1` 두 비정상 표 블록 모두 `montiRawBlock`으로 변환되고 `tiptapToDoc` 후 원본과 동일하게 보존된다

</details>

<details>
<summary><strong><code>ADM-BLK-32</code></strong> <code>[unit]</code> 표 셀 위험 링크, 각주 본문 중첩 참조, 붙여넣은 HTML 위험 이미지 주소를 걸러낸다</summary>

- **전제**: 표 셀에 `javascript:` 링크가 든 노드, 각주 본문에 `montiFootnoteRef`가 든 노드, 그리고 `data:image/svg+xml`·`javascript:alert(1)`·`https://cdn.dev/ok.png` `<img>`가 담긴 HTML 붙여넣기 입력이 있다
- **행동**: `tiptapToDoc`과 HTML 이미지 주소 필터 함수를 실행한다
- **결과**:
  - `ADM-BLK-32.1` 표 셀 위험 링크와 각주 본문 중첩 참조가 제거되고 일반 텍스트는 유지된다
  - `ADM-BLK-32.2` `data:`·`javascript:` 이미지 주소는 거절되고 `https://cdn.dev/ok.png`만 허용된다

</details>

<details>
<summary><strong><code>ADM-BLK-33</code></strong> <code>[story]</code> 이미지 캡션에서 <code>Enter</code>를 누르면 이미지 아래 빈 문단으로 이동한다</summary>

- **전제**: 이미지 블록과 그 아래 내용 있는 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 이미지 캡션에 커서를 두고 `Enter`를 누른다
- **결과**:
  - `ADM-BLK-33.1` 이미지 바로 아래에 빈 문단이 만들어지고 커서가 그 문단으로 이동한다
  - `ADM-BLK-33.2` 이미지 아래가 이미 빈 문단이면 새 문단을 만들지 않고 그 빈 문단으로 이동한다

</details>

<details>
<summary><strong><code>ADM-BLK-34</code></strong> <code>[story]</code> 슬래시 <code>/이미지</code>와 <code>/파일</code>에서 미디어를 여러 개 고르면 한 번에 차례로 삽입된다</summary>

- **전제**: 본문이 비어 있는 `posts` 글이 편집 화면에 열려 있고 미디어 라이브러리에 이미지 2장과 파일 2개가 있다
- **행동**: `/이미지`로 미디어 피커를 열어 이미지 2장을 골라 삽입하고, 이어서 `/파일`로 파일 2개를 골라 삽입한 뒤 `되돌리기`를 한 번 누른다
- **결과**:
  - `ADM-BLK-34.1` 고른 이미지 2장이 선택한 순서대로 연속 `image` 블록으로 삽입되고 마지막에 빈 문단 1개가 놓인다
  - `ADM-BLK-34.2` `/파일`로 고른 파일 2개도 순서대로 연속 `file` 블록으로 삽입되고, `되돌리기` 1회로 2개 블록이 함께 취소된다

</details>
