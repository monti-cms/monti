# `pages/media/` (미디어 라이브러리) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 1·5절, [`docs/acceptance/core/media.md`](../../core/media.md), [`docs/acceptance/core/folders.md`](../../core/folders.md), [`docs/acceptance/core/trash.md`](../../core/trash.md), [`docs/acceptance/admin/README.md`](../README.md), 브랜드 시안([`media-brand.html`](../../../design/admin/mockups/media-brand.html)) 및 기능 참고 시안(`04-미디어`)을 바탕으로 정한 미디어 화면의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 조회 · 필터 · 정렬 · 보기 | 상단 헤더(`미디어` · 파일/폴더 수 · 검색 · `올리기`), 종류 필터(`모두`·`이미지`·`동영상`·`오디오`·`파일`), 정렬(`올린 날`·`이름`·`크기`), 그리드 ↔ 목록 보기(`localStorage`), 1쪽 직속 폴더 타일과 파일 타일(썸네일/아이콘 · 해상도/크기 메타), 바닥글 페이지 범위를 표시한다 | 로딩 표시, 실패 시 오류 안내·재시도, 빈 미디어(녹은 Monti)와 결과 없음 구분, 검색 활성 시 전체 폴더 검색·폴더 타일 숨김 |
| 폴더 · 업로드 · 파일 관리 | 빈 영역 우클릭/`…` 메뉴로 `새 폴더`·폴더 이름 변경·폴더 이동·폴더 휴지통 이동, `올리기` 버튼·드래그 앤 드롭 업로드(`startUpload` → 전송 → `create`), 파일/폴더 드래그 이동, 다중 선택 일괄 작업 바(`폴더로 옮기기` `media.update({ ids })` · `휴지통으로` `trash.move` + `되돌리기`)를 지원한다 | 업로드 실패(`BAD_REQUEST`·`CONFLICT`) 안내·다건 부분 실패 보존, 사용 중인 파일 휴지통 이동 시 확인 대화창, 공백 이름·중복 폴더명 거절, 쓰기 진행 중 중복 클릭 차단 |
| 오른쪽 340px 상세 패널 | 파일 클릭 시 `?file=<id>`로 오른쪽 340px 카드 패널을 열어 큰 미리보기, 파일 이름(확장자 분리) 수정, 폴더 이동, 정보(종류·크기·올린 날), `media.get` 기반 `쓰는 곳` 글 목록(클릭 열기), `…` 메뉴(`파일 교체`·`휴지통으로`), `×` 닫기를 제공한다 | 사라진 `?folder`는 루트 복귀, 사라진 `?file`은 패널 닫기, 범위 전환 시 선택 초기화, `Escape`로 선택 해제·패널 닫기 |

> **공통 계약**:
> - **core `media` 계약 일치**: `media.list`는 `folder_id` · `search` · `kind` · `sort` · `order` · `limit` · `offset`을 지원하며 `uses`를 돌려주지 않는다(`쓰임` 필터와 `alt` 필드는 core 미지원이므로 두지 않는다). `쓰는 곳` 목록은 파일을 선택해 상세 패널을 열 때 `media.get({ id })`로 읽는다.
> - **업로드 3단계**: 파일 올리기와 `파일 교체`는 모두 `media.startUpload({ mime_type, size })` → 발급된 `url`로 전송(`memory://`는 네트워크 전송 생략) → `media.create`(또는 교체 시 `media.update({ id, key, filename, width, height })`) 순서를 따른다.
> - **폴더 규칙**: 미디어 폴더는 `folders.list({ scope: "media" })`에서 읽고, 1쪽의 파일 목록 위에 현재 폴더의 직속 하위 폴더만 표시한다. 검색어나 `kind` 필터가 활성화되면 폴더 타일을 숨기며, 검색어가 있을 때만 `folder_id`를 생략해 전체 미디어에서 찾는다.
> - **휴지통 확인 기준**: `media.get` 결과 `uses.length > 0`인 사용 중 파일을 휴지통으로 옮길 때 확인 대화창을 띄운다. 이동 성공 후 `되돌리기` 토스트(`⌘Z`/버튼)로 `trash.restore`를 실행할 수 있다.
> - **개인 보기 설정 (`localStorage`)**: 보기 방식과 페이지 크기(`monti.admin.mediaView`, `{ view: "grid" | "list", pageSize: 24 | 48 | 96 }`, 기본 `"grid"` · `24`)는 브라우저에만 저장한다.
> - **시각 · 촉감 검증**: 여백·타이포·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

시각 배치는 [`media-brand.html`](../../../design/admin/mockups/media-brand.html)을 따르며, 선택된 파일이 있을 때 메인 카드 오른쪽에 340px 상세 패널 카드가 나란히 선다.

- **메인 카드 (`PageShell`, `surface-1`)**:
  - **상단 헤더**: 왼쪽 `미디어` 제목(폴더 진입 시 `미디어 › 표지` 브레드크럼)과 파일·폴더 수, 오른쪽 폴더 선택기(`최상위 ▾`), 검색 입력, `올리기` 주 버튼(`primary`).
  - **필터 · 보기 줄**: 왼쪽 `종류: 모두 ▾` 필터, 오른쪽 정렬 선택(`올린 날 · 최근부터 ▾`)과 `그리드`/`목록` 세그먼트 전환.
  - **본문**: 1쪽 상단 컴팩트 폴더 타일 줄(폴더명 + `…` 메뉴) 아래 파일 그리드(마지막에 점선 드롭 업로드 타일 포함) 또는 목록 표. 파일 선택 시 하단 일괄 작업 바(`PageShell.floatingBar`).
  - **바닥글 (`PageFooter`)**: 현재 범위(`1–7 / 7개`), 페이지 크기, 페이지 이동.
- **오른쪽 상세 패널 (`340px`, `surface-1`, `?file` 활성 시 표시)**:
  - 상단 파일명 + `…` 메뉴(`파일 교체` · `휴지통으로`) + 닫기(`×`) 버튼.
  - 큰 미리보기(이미지 또는 파일 아이콘) · **파일** 구역(`이름` 확장자 분리 입력 · `폴더` 선택) · **정보** 구역(`종류` · `크기` · `올린 날`) · **쓰는 곳** 구역(참조 글 목록, 클릭 시 `onOpenEntry` 호출).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-MED-1</code></strong> <code>[story]</code> 기본 미디어 화면에서 폴더 타일·파일 그리드·메타·바닥글 범위를 표시한다</summary>

- **전제**: 미디어 `scope`의 최상위 폴더(`표지`, `문서`)와 루트 파일(이미지 `png`와 일반 파일 `csv` 포함) 6개가 있다
- **행동**: 미디어 화면을 연다
- **결과**:
  - `ADM-MED-1.1` 헤더에 `미디어`, 파일·폴더 개수, 검색 입력, `올리기` 버튼이 표시된다
  - `ADM-MED-1.2` 파일 위에 직속 하위 폴더(`표지`, `문서`)가 표시되고 각 파일 타일에 파일 이름과 해상도·크기 메타가 표시된다
  - `ADM-MED-1.3` 바닥글에 현재 범위와 전체 파일 수(`1–6 / 6개`)가 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-2</code></strong> <code>[story]</code> 폴더 탐색과 생성·이름 변경·폴더 이동·휴지통 이동이 동작한다</summary>

- **전제**: 미디어 최상위 폴더 `표지` · `문서`와 각 폴더 안에 속한 파일이 있다
- **행동**: 빈 영역 우클릭 메뉴로 새 폴더(`배너`)를 만들고, `표지` 폴더로 진입해 브레드크럼과 폴더 선택기로 이동한 뒤, `배너` 폴더의 `…` 메뉴에서 이름 변경·`문서` 안으로 이동·휴지통 이동을 차례로 실행한다
- **결과**:
  - `ADM-MED-2.1` 새 폴더 생성 시 `folders.create({ scope: "media" })`가 호출되어 폴더 타일에 바로 나타난다
  - `ADM-MED-2.2` `표지` 진입 시 `미디어 › 표지` 브레드크럼과 해당 폴더 파일만 표시되고, 폴더 선택기·브레드크럼으로 다른 폴더·최상위로 이동한다
  - `ADM-MED-2.3` `배너` 폴더의 이름 변경·폴더 이동(자기 자신·하위 비활성)·휴지통 이동이 각각 `folders.update`와 `trash.move`로 반영된다

</details>

<details>
<summary><strong><code>ADM-MED-3</code></strong> <code>[story]</code> 검색·종류 필터·정렬·보기 전환(그리드/목록)이 동작한다</summary>

- **전제**: 루트와 하위 폴더에 이미지(`png`)·일반 파일(`csv`)이 섞여 있고 크기와 올린 날이 서로 다르다
- **행동**: `종류` 필터에서 `이미지`를 고르고, 정렬을 `크기`로 바꾼 뒤, 검색어(`csv`)로 전체 폴더에서 찾고, 마지막으로 필터를 지운 뒤 `목록` 보기로 전환한다
- **결과**:
  - `ADM-MED-3.1` `이미지` 필터 적용 시 폴더 타일이 숨고 이미지 파일만 남는다
  - `ADM-MED-3.2` 정렬을 `크기`로 바꾸면 `media.list`가 `sort: "size"`로 호출된다
  - `ADM-MED-3.3` 검색어 입력 시 하위 폴더의 일치 파일까지 함께 나타나고, `목록` 보기 전환 시 표 형태로 표시되며 설정이 `localStorage`에 저장된다

</details>

<details>
<summary><strong><code>ADM-MED-4</code></strong> <code>[story]</code> 올리기 버튼과 파일 드롭으로 현재 폴더에 파일을 업로드한다</summary>

- **전제**: `표지` 폴더 안에 진입한 미디어 화면이다
- **행동**: 파일 입력(`올리기`)으로 PNG 파일 하나를 선택하고, 이어서 드롭 영역에 PDF 파일을 드롭한다
- **결과**:
  - `ADM-MED-4.1` 각 파일마다 `media.startUpload` 후 `media.create`가 현재 `folder_id`와 파일명으로 호출된다
  - `ADM-MED-4.2` 업로드가 끝난 두 파일이 `표지` 폴더 목록에 즉시 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-5</code></strong> <code>[story]</code> 파일을 클릭하면 오른쪽 상세 패널에서 이름·폴더 수정과 쓰는 곳 이동을 할 수 있다</summary>

- **전제**: 글 1편이 참조하는 이미지 파일(`hero.png`, 1600×900)과 폴더(`표지`)가 있다
- **행동**: `hero.png` 타일을 클릭해 상세 패널을 열고, 파일 이름을 `cover`로 바꿔 저장한 뒤 폴더를 `표지`로 바꾸고, `쓰는 곳` 목록의 글을 클릭한 다음 닫기(`×`)를 누른다
- **결과**:
  - `ADM-MED-5.1` 오른쪽 상세 패널에 큰 미리보기, 확장자(`.png`)가 분리된 이름 입력, `PNG 이미지`·`1600×900`·올린 날 정보와 `쓰는 곳 1`이 표시된다
  - `ADM-MED-5.2` 이름 저장 시 `media.update({ id, filename: "cover.png" })`가, 폴더 변경 시 `media.update({ id, folder_id })`가 호출된다
  - `ADM-MED-5.3` 쓰는 곳 글 클릭 시 `onOpenEntry`가 호출되고, 닫기(`×`) 클릭 시 상세 패널이 닫힌다

</details>

<details>
<summary><strong><code>ADM-MED-6</code></strong> <code>[story]</code> 파일 교체·일괄 폴더 이동·휴지통 이동(사용 중 확인 및 되돌리기)이 동작한다</summary>

- **전제**: 사용 중인 파일 A와 미사용 파일 B, 폴더 `표지`가 있다
- **행동**: 파일 A 상세 패널의 `…` 메뉴에서 `파일 교체`로 새 파일을 올리고, 파일 A·B를 체크해 하단 일괄 작업 바로 `표지` 폴더로 옮긴 뒤, 파일 A를 `휴지통으로` 보내 확인 대화창을 승인하고 토스트의 `되돌리기`를 클릭한다
- **결과**:
  - `ADM-MED-6.1` `파일 교체` 실행 시 `media.startUpload` 후 `media.update({ id, key })`가 호출되어 교체된 파일 정보가 반영된다
  - `ADM-MED-6.2` 일괄 이동 시 `media.update({ ids, folder_id })`가 호출되고 선택이 해제된다
  - `ADM-MED-6.3` 사용 중인 파일 휴지통 이동 시 확인 대화창이 뜨고, 승인하면 `trash.move` 호출 후 `되돌리기` 클릭으로 `trash.restore`가 실행되어 목록에 복원된다

</details>

<details>
<summary><strong><code>ADM-MED-7</code></strong> <code>[story]</code> 빈 미디어와 검색·필터 결과 없음 화면을 구분해 보여 준다</summary>

- **전제**: 파일과 폴더가 하나도 없는 빈 미디어와, 파일은 있지만 일치하지 않는 검색어가 걸린 미디어가 있다
- **행동**: 빈 미디어 화면을 확인한 뒤, 파일이 있는 미디어에서 일치하지 않는 검색어를 입력하고 `필터 지우기`를 누른다
- **결과**:
  - `ADM-MED-7.1` 빈 미디어에서는 빈 상태 안내와 `올리기` 주 버튼이 표시된다
  - `ADM-MED-7.2` 검색 결과 0건에서는 결과 없음 안내와 `필터 지우기` 버튼이 표시되고, 클릭 시 원래 목록이 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-MED-8</code></strong> <code>[story]</code> 지연 로딩·조회 실패·존재하지 않는 폴더 및 파일 주소에서 안전하게 복구한다</summary>

- **전제**: `media.list`가 지연되거나 실패(`INTERNAL_ERROR`)하는 상황과, 삭제된 `folder`·`file` 쿼리를 가진 주소가 있다
- **행동**: 지연·실패 화면에서 `다시 시도`를 확인하고, 없는 `folder`와 없는 `file`로 화면을 연다
- **결과**:
  - `ADM-MED-8.1` 지연 중에는 로딩 표시가 나타나고, 실패 시 오류 안내와 `다시 시도` 버튼으로 재조회할 수 있다
  - `ADM-MED-8.2` 존재하지 않는 `folder`는 최상위로 복귀하고, 존재하지 않는 `file`은 상세 패널을 연 채 깨지지 않고 닫는다

</details>

<details>
<summary><strong><code>ADM-MED-9</code></strong> <code>[story]</code> 업로드 거절과 다건 업로드 부분 실패 시 오류를 알리고 성공 파일은 보존한다</summary>

- **전제**: `media.startUpload` 또는 `media.create`가 실패(`BAD_REQUEST`)하거나 다건 업로드 중 두 번째 파일만 실패하는 상황이다
- **행동**: 파일 2개를 한꺼번에 업로드한다
- **결과**:
  - `ADM-MED-9.1` 실패한 파일에 대해 오류 안내가 표시되고, 성공한 파일은 목록에 그대로 추가된다
  - `ADM-MED-9.2` 업로드 진행 중에는 중복 업로드 시작이 차단된다

</details>

<details>
<summary><strong><code>ADM-MED-10</code></strong> <code>[story]</code> 공백 이름과 서버 쓰기 거절 시 입력을 막거나 상태를 보존한다</summary>

- **전제**: 파일 상세 패널과 새 폴더 대화창이 있고, 서버가 `folders.create`를 `CONFLICT`로 거절하는 상황이다
- **행동**: 상세 패널에서 파일 이름을 공백으로 비워 저장을 시도하고, 새 폴더 대화창에 공백·중복 이름을 제출한다
- **결과**:
  - `ADM-MED-10.1` 공백 파일명과 공백 폴더명은 서버 호출 없이 거절되고 기존 이름이 보존된다
  - `ADM-MED-10.2` 중복 폴더명(`CONFLICT`) 거절 시 오류 안내가 대화창에 표시되고 입력값이 유지된다

</details>

<details>
<summary><strong><code>ADM-MED-11</code></strong> <code>[story]</code> 폴더·필터 전환 시 다중 선택이 초기화되고 Escape로 선택과 상세 패널을 닫는다</summary>

- **전제**: 파일 2개가 선택되고 상세 패널이 열려 있는 미디어 화면이다
- **행동**: `Escape`를 눌러 선택·패널 상태를 확인하고, 다시 파일을 선택한 뒤 다른 폴더로 이동한다
- **결과**:
  - `ADM-MED-11.1` `Escape`를 누르면 다중 선택과 상세 패널이 순서대로 정리된다
  - `ADM-MED-11.2` 다른 폴더로 이동하면 이전 폴더의 선택이 일괄 작업 바에 남지 않는다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-MED-12</code></strong> <code>[unit]</code> 파일 크기·MIME 종류 라벨·타일 메타 문자열을 사람이 읽기 좋게 포맷한다</summary>

- **전제**: 바이트·KB·MB 단위 크기, 이미지(`image/png`, `1600×900`)·PDF(`application/pdf`)·CSV(`text/csv`) 파일 정보가 있다
- **행동**: `formatBytes`, `mediaKindLabel`, `mediaMetaText`를 호출한다
- **결과**:
  - `ADM-MED-12.1` `formatBytes`는 바이트·KB·MB 단위로 반올림해 돌려준다
  - `ADM-MED-12.2` `mediaKindLabel`은 `image/png` → `PNG 이미지`, `application/pdf` → `PDF 파일`처럼 읽기 쉬운 한글 라벨을 돌려준다
  - `ADM-MED-12.3` `mediaMetaText`는 해상도가 있는 이미지엔 `1600×900 · 27KB`, 일반 파일엔 `CSV · 8바이트` 형식을 돌려준다

</details>

<details>
<summary><strong><code>ADM-MED-13</code></strong> <code>[unit]</code> 파일 이름과 확장자를 안전하게 분리하고 다시 합친다</summary>

- **전제**: `photo.png`, `archive.tar.gz`, `README`, `.gitignore`, 공백 stem 입력이 있다
- **행동**: `splitFilename`과 `joinFilename`을 호출한다
- **결과**:
  - `ADM-MED-13.1` `splitFilename`은 마지막 점 기준 확장자를 분리하되 확장자가 없거나 선행 점 파일(`.gitignore`)은 전체를 `stem`으로 둔다
  - `ADM-MED-13.2` `joinFilename`은 `stem`의 앞뒤 공백을 정리해 확장자를 다시 붙이고, `stem`이 비어 있으면 `null`을 돌려준다

</details>

<details>
<summary><strong><code>ADM-MED-14</code></strong> <code>[unit]</code> 미디어 조회 파라미터 생성과 페이지 클램핑 규칙을 일관되게 계산한다</summary>

- **전제**: 현재 폴더, 검색어(공백·200자 초과 포함), 종류 필터, 정렬, 페이지 번호와 전체 개수가 있다
- **행동**: `buildMediaListInput`과 `clampMediaPage`를 호출한다
- **결과**:
  - `ADM-MED-14.1` 검색어가 없으면 `folder_id`를 포함하고, 검색어가 있으면 `folder_id`를 생략해 전체 폴더에서 검색하며 공백 검색어는 무시하고 200자를 넘기지 않는다
  - `ADM-MED-14.2` `clampMediaPage`는 결과가 0건이면 1쪽을, 범위 밖 페이지는 마지막 유효 쪽과 `from`/`to`를 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-MED-15</code></strong> <code>[unit]</code> 손상되거나 알 수 없는 미디어 보기 설정은 안전한 기본값으로 폴백한다</summary>

- **전제**: 잘못된 JSON 문자열, 지원하지 않는 `view` 값, 허용 목록 밖 `pageSize`가 저장된 상태다
- **행동**: `parseMediaViewPrefs`를 호출한다
- **결과**:
  - `ADM-MED-15.1` 잘못된 입력이 들어와도 예외를 던지지 않고 기본값(`view: "grid"`, `pageSize: 24`)을 돌려준다

</details>
