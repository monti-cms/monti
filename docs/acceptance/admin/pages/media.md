# `pages/media/` (미디어 라이브러리) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 1·5절, [`docs/acceptance/core/media.md`](../../core/media.md), [`docs/acceptance/core/folders.md`](../../core/folders.md), [`docs/acceptance/core/trash.md`](../../core/trash.md), [`docs/acceptance/admin/README.md`](../README.md), 브랜드 시안([`media-brand.html`](../../../design/admin/mockups/media-brand.html)) 및 기능 참고 시안(`04-미디어`)을 바탕으로 정한 미디어 화면의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 조회 · 필터 · 정렬 · 보기 · 이어 불러오기 | 상단 헤더(`미디어 ▾` 제목 폴더 드롭다운 · 파일 수 · 검색 · `올리기`), 상단 직속 하위 폴더와 파일 그리드/목록, 종류 필터(`이미지`·`동영상`·`오디오`·`파일`), 정렬(`올린 날`·`이름`·`크기`), 그리드 ↔ 목록 보기(`localStorage`), 스크롤 선제 이어 불러오기(`60`개 묶음)를 보여 준다 | 로딩 표시, 첫 조회·추가 묶음 실패 시 오류 안내·다시 시도(기존 목록 보존), 빈 미디어와 결과 없음 구분, 사라진 폴더·파일 주소 복구 |
| 폴더 · 업로드 · 일괄 관리 | 폴더 진입·브레드크럼·폴더 선택기, 빈 영역 우클릭 `새 폴더`, 폴더 이름 변경·이동·휴지통 이동, `올리기`·파일 드롭 업로드(`startUpload`→전송→`create`), 다중 선택 일괄 폴더 이동(`media.update({ ids })`)과 일괄 휴지통 이동(`trash.move`), 미사용 파일 즉시 휴지통·사용 중 파일 확인 후 휴지통+`되돌리기`(`trash.restore`)를 지원한다 | 전송/등록 실패와 다건 부분 실패 시 성공 파일 보존·실패 파일명 안내, 폴더 이동 시 자기 자신·하위 비활성, 공백 이름·중복 폴더명 거절, 쓰기 진행 중 중복 클릭 차단, 폴더 전환 시 선택 초기화 |
| 오른쪽 상세 패널 | 파일 클릭 시 `?file=<id>`로 오른쪽 상세 패널을 열어 미리보기, 확장자 분리 파일명 인라인 수정, 종류·크기·올린 날 정보, `media.get` 기반 `쓰는 곳` 목록(글 클릭 열기), `…` 메뉴 `파일 교체`·`휴지통으로`, 닫기(`×`)를 제공한다 | 공백 파일명 거절·기존 이름 유지, `Escape`로 다중 선택 해제 뒤 상세 패널 닫기 |

> **공통 계약**:
> - **미디어 조회 · 이어 불러오기 · 가상 스크롤**: core `media.list`는 `folder_id` · `search` · `kind` · `sort` · `order` · `limit` · `offset`을 지원하며 `uses`를 돌려주지 않는다(`쓰임` 필터와 `alt` 필드는 core 미지원이므로 두지 않는다). 한 묶음에 `60`개(`limit: 60`)씩 `offset`으로 불러오며 별도 쪽 이동과 쪽당 파일 수 선택, 상시 노출 박스형 `더 보기` 단추는 두지 않는다. 그리드(`MediaGrid`), 목록 표(`MediaTable`), 미디어 피커(`MediaPickerDialog`) 모두 화면 뷰포트 근처의 행·타일 줄만 DOM에 마운트하는 가상 스크롤을 적용하고 단건 체크박스 토글 시 형제 항목 리렌더를 격리한다. 아직 불러오지 않은 파일이 남아 있으면(`loaded < total`) 스크롤 뷰포트 하단에 닿기 전에 다음 묶음을 선제 요청해 자동으로 이어 붙이고(지연 시 스켈레톤 표시, 키보드 초점 이동 시에만 보조 `더 보기` 노출), 추가 묶음 조회가 실패한 동안에는 자동 재요청을 멈추고 인라인 오류 안내와 `다시 시도` 단추를 표시한다(모두 불러오면 숨기며, `id` 기준으로 중복을 제거해 병합).
> - **폴더 조회 · 표 열 문법 · 다중/구간 선택**: 미디어 폴더는 `folders.list({ scope: "media" })`에서 읽고, 파일 목록 위에 현재 폴더의 직속 하위 폴더를 이름순(`localeCompare`, 숫자 자연 정렬)으로 모두 표시한다(임의 개수로 잘라 접지 않으며, 검색·종류 필터 활성 시 폴더 선반/폴더 행 숨김). 목록 표 보기에서 폴더 행은 일반 행과 같은 열 문법을 따라 맨 왼쪽에 선택 체크박스를 두고 `이름` 열 칸에만 폴더 아이콘과 이름을 말줄임으로 그리며 나머지 메타 열은 비우고 맨 오른쪽에 `…` 메뉴를 둔다(`상위 폴더로` 행만 체크박스 제외). 그리드 보기의 상단 폴더 타일에도 선택 체크박스를 두어 `그리드 ↔ 목록` 보기를 오가도 선택한 폴더와 파일이 그대로 유지된다. 표 헤더의 `전체 선택` 체크박스는 두지 않고 개별 체크박스 클릭과 **`Shift + 클릭` 구간 선택**으로 다중 선택하며, 선택한 폴더는 파일과 함께 하단 일괄 작업 바의 `폴더로 옮기기`(`folders.update`) 및 `휴지통으로`(`trash.move`, 폴더 포함 시 확인 대화창 표시) 대상으로 함께 처리한다. 빈 하위 폴더에서도 `상위 폴더로` 행/타일을 유지한 채 빈 안내를 표시한다. 검색어가 없으면 루트에서는 `folder_id: null`, 폴더 안에서는 `folder_id: currentFolderId`를 넘기고, 검색어가 있을 때만 `folder_id`를 생략해 전체 미디어에서 찾는다.
> - **업로드 3단계**: 파일 올리기와 `파일 교체`는 `media.startUpload({ mime_type, size })` → 반환된 `url`·`headers`로 전송 → `media.create({ key, folder_id, filename, width, height })`(또는 교체 시 `media.update({ id, key, filename, width, height })`) 순서를 따른다. 이미지 파일은 브라우저에서 자연 크기(`width`·`height`)를 읽어 함께 넘기고, 이미지가 아니면 생략(`null`)한다.
> - **쓰는 곳 (`uses`) 규칙**: 파일을 선택해 상세 패널을 열 때 `media.get({ id })`를 호출한다. `uses`는 `{ source_kind: "entry" | "template", source_id, field_path }` 목록이므로 `(source_kind, source_id)` 단위로 중복을 합쳐 고유 개수를 세며, `source_kind === "entry"` 항목은 `entries.get({ id: source_id, draft: true })`로 제목과 컬렉션을 조회해 표시하고 클릭 시 `onOpenEntry({ collection, id, locale: entry.source_locale })`를 호출한다. `source_kind === "template"` 항목은 읽기 전용 템플릿 라벨로 표시한다.
> - **휴지통 확인 기준**: `media.get` 결과 `uses.length > 0`인 사용 중 파일과 폴더를 휴지통으로 옮길 때 확인 대화창을 띄우고, 쓰는 곳이 없는 파일은 확인 없이 즉시 옮긴다. 이동 성공 후 `되돌리기` 토스트로 `trash.restore`를 실행할 수 있다. 일괄 휴지통 이동은 각 파일마다 단건 `trash.move({ id })`를 호출한다.
> - **개인 보기 설정 (`localStorage`)**: 보기 방식과 목록 표 열 너비(`monti.admin.mediaView`, `{ view: "grid" | "list", columnWidths? }`, 기본 `"grid"`)는 브라우저에만 저장한다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

시각 배치는 [`media-brand.html`](../../../design/admin/mockups/media-brand.html)을 따르며, 선택된 파일이 있을 때 메인 카드 오른쪽에 상세 패널이 나란히 선다.

- **메인 영역 (`PageShell`)**:
  - **상단 단일 헤더**: 왼쪽 `미디어` 제목(폴더가 있으면 `미디어 ▾`, 폴더 진입 시 `미디어 › 표지 ▾` 제목 드롭다운으로 폴더 바로 이동), 오른쪽 상시 검색 입력, (그리드 보기에서는 `종류 ▾` · 정렬 선택 포함), `그리드`/`목록` 세그먼트 전환, `올리기` 버튼.
  - **본문**: 그리드 보기에서는 상단 공용 폴더 선반(폴더 타일 선택 체크박스 포함) 아래 가상 스크롤 파일 격자, 목록 보기에서는 표 상단 공용 폴더 행(선택 체크박스 · `이름` 열에만 폴더명 배치)과 열 헤더 통합 `종류 ▾` 필터·정렬(`이름`·`크기`·`올린 날`)이 있는 가상 스크롤 공용 표를 보여 준다(헤더 전체 선택 체크박스 없이 개별 체크와 `Shift + 클릭` 구간 선택 지원). 남은 파일이 있으면 스크롤 선제 이어 불러오기로 다음 묶음을 이어 붙인다. 화면 전체가 파일 드래그 오버레이 드롭 영역이며, 폴더나 파일 선택 시 하단 일괄 작업 바(`PageShell.floatingBar`)가 뜬다.
  - **상태 줄 (`StatusBarHost`)**: 흰 판 아래 틀 위 공통 상태 줄. 쪽 이동과 쪽당 파일 수 선택은 두지 않고 오른쪽에 등록된 플러그인 단추들을 둔다.
- **오른쪽 상세 패널 (`?file` 활성 시 표시)**:
  - 상단 파일명 + `…` 메뉴(`파일 교체` · `휴지통으로`) + 닫기(`×`) 버튼.
  - 미리보기(이미지 또는 파일 아이콘) · `이름`(확장자 분리 인라인 입력) · `폴더` 선택 · **정보** 구역(`종류` · `크기` · `올린 날`) · **쓰는 곳** 구역(참조 글·템플릿 목록).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-MED-1</code></strong> <code>[story]</code> 기본 미디어 화면에서 직속 폴더와 파일 그리드를 보여 준다</summary>

- **전제**: 미디어 최상위 폴더 둘(`표지`, `문서`)과 루트 파일 여섯(PNG 이미지와 CSV 일반 파일 포함)이 있다
- **행동**: 미디어 화면을 연다
- **결과**:
  - `ADM-MED-1.1` 헤더에 `미디어` 제목, 파일 수(`6개`), 검색 입력, `올리기` 버튼이 표시된다
  - `ADM-MED-1.2` 파일 위에 직속 하위 폴더(`표지`, `문서`)가 표시된다
  - `ADM-MED-1.3` 각 파일 타일에 파일 이름과 해상도·크기 메타가 표시된다
  - `ADM-MED-1.4` 상태 줄에 쪽당 파일 수 선택 단추가 표시되지 않는다
  - `ADM-MED-1.5` 상태 줄에 이전·다음 쪽 이동 단추가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-MED-2</code></strong> <code>[story]</code> 폴더를 클릭해 안으로 들어가고 브레드크럼과 폴더 선택기로 오간다</summary>

- **전제**: 미디어 최상위 폴더 둘(`표지`, `문서`)과 각 폴더에 속한 파일이 있다
- **행동**: `표지` 폴더 타일을 클릭해 진입한 뒤 헤더 제목 폴더 드롭다운에서 `문서`를 고르고, 이어서 브레드크럼의 `미디어`를 클릭한다
- **결과**:
  - `ADM-MED-2.1` `표지` 진입 시 `미디어 › 표지` 브레드크럼과 `표지` 폴더의 파일만 표시된다
  - `ADM-MED-2.2` 헤더 제목 폴더 드롭다운에서 `문서`를 고르면 `미디어 › 문서`로 바로 전환된다
  - `ADM-MED-2.3` 브레드크럼의 `미디어` 클릭 시 최상위 폴더 타일과 루트 파일로 돌아온다

</details>

<details>
<summary><strong><code>ADM-MED-3</code></strong> <code>[story]</code> 빈 영역 우클릭 메뉴에서 새 미디어 폴더를 만든다</summary>

- **전제**: 미디어 루트 화면이 열려 있다
- **행동**: 빈 영역을 우클릭해 `새 폴더`를 열고 이름 `배너`를 입력해 제출한다
- **결과**:
  - `ADM-MED-3.1` `folders.create({ scope: "media", name: "배너", parent_id: null })`가 호출된다
  - `ADM-MED-3.2` 새 폴더 `배너`가 폴더 선반에 즉시 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-4</code></strong> <code>[story]</code> 폴더 메뉴에서 폴더 이름을 바꾸고 휴지통으로 옮긴다</summary>

- **전제**: 미디어 최상위 폴더 `표지`가 있다
- **행동**: `표지` 폴더의 `…` 메뉴에서 `이름 바꾸기`를 열어 `대표 이미지`로 저장한 뒤, 다시 `…` 메뉴에서 `휴지통으로`를 선택해 확인 대화창을 승인한다
- **결과**:
  - `ADM-MED-4.1` 이름 저장 시 `folders.update({ id, name: "대표 이미지" })`가 호출되고 폴더 선반 이름이 `대표 이미지`로 바뀐다
  - `ADM-MED-4.2` 폴더 휴지통 이동 확인 시 `trash.move({ id })`가 호출되고 폴더 선반에서 사라진다
  - `ADM-MED-4.3` 폴더 이름 변경과 폴더 휴지통 확인 창을 닫는 동안 직전에 보이던 제목·설명·버튼 이름을 그대로 표시하고 닫힌 뒤 제거한다.

</details>

<details>
<summary><strong><code>ADM-MED-5</code></strong> <code>[story]</code> 폴더를 다른 폴더 안으로 옮길 때 자기 자신과 하위 폴더는 고를 수 없다</summary>

- **전제**: 최상위 폴더 `표지` · `문서`와 `표지` 아래 하위 폴더 `가로형`이 있다
- **행동**: `표지` 폴더의 `…` 메뉴에서 `폴더로 옮기기`를 열어 비활성 항목을 확인한 뒤 `문서`를 선택한다
- **결과**:
  - `ADM-MED-5.1` 이동 대화창에서 자기 자신(`표지`)과 하위 폴더(`가로형`)가 비활성화된다
  - `ADM-MED-5.2` `문서`를 고르면 `folders.update({ id, parent_id })`가 `문서` 폴더 id로 호출된다

</details>

<details>
<summary><strong><code>ADM-MED-6</code></strong> <code>[story]</code> 종류 필터로 현재 폴더에서 특정 형식의 파일만 걸러 보고 폴더 선반을 숨긴다</summary>

- **전제**: 미디어 루트에 폴더 `표지`와 PNG 이미지 파일, CSV 일반 파일이 함께 있다
- **행동**: `종류` 필터에서 `이미지`를 선택한다
- **결과**:
  - `ADM-MED-6.1` `media.list`가 `folder_id: null`, `kind: "image"`로 호출되어 PNG 이미지만 남고 CSV 파일은 숨는다
  - `ADM-MED-6.2` 필터가 걸린 동안 폴더 선반이 숨겨진다

</details>

<details>
<summary><strong><code>ADM-MED-7</code></strong> <code>[story]</code> 검색어로 하위 폴더까지 전체 미디어에서 파일을 찾는다</summary>

- **전제**: 루트에 PNG 파일이 있고 `문서` 하위 폴더 안에 `guide.pdf`가 있다
- **행동**: 상단 검색 칸에 `guide`를 입력하고 `Enter`로 검색한다
- **결과**:
  - `ADM-MED-7.1` `media.list`가 `folder_id` 없이 `search: "guide"`로 호출된다
  - `ADM-MED-7.2` 하위 폴더의 `guide.pdf`가 결과에 표시되고 폴더 선반은 숨겨지며, 헤더 파일 수가 일치하는 파일 수(`1개`)로 바뀐다

</details>

<details>
<summary><strong><code>ADM-MED-8</code></strong> <code>[story]</code> 정렬 기준을 바꾸면 선택한 기준으로 파일 목록을 다시 불러온다</summary>

- **전제**: 크기와 올린 날이 서로 다른 미디어 파일 셋이 있다
- **행동**: 정렬 선택 메뉴에서 `크기`를 선택한다
- **결과**:
  - `ADM-MED-8.1` `media.list`가 `sort: "size"`, `order: "desc"`로 호출된다
  - `ADM-MED-8.2` 정렬 버튼 라벨이 선택한 기준으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-MED-9</code></strong> <code>[story]</code> 그리드와 목록 보기 전환을 브라우저에 기억한다</summary>

- **전제**: 미디어 루트에 파일들과 폴더 `표지`가 있고 기본 보기 방식은 `그리드(grid)`이다
- **행동**: 보기 전환 세그먼트에서 `목록`을 클릭한다
- **결과**:
  - `ADM-MED-9.1` 파일 목록 표가 표시된다
  - `ADM-MED-9.2` 표 상단에 `표지` 폴더 행이 표시된다
  - `ADM-MED-9.3` `localStorage`의 `monti.admin.mediaView`에 `view: "list"`가 저장된다

</details>

<details>
<summary><strong><code>ADM-MED-10</code></strong> <code>[story]</code> 올리기 버튼과 파일 드롭으로 현재 폴더에 새 파일을 업로드한다</summary>

- **전제**: `표지` 폴더 안에 진입한 미디어 화면이다
- **행동**: `올리기` 파일 입력으로 PNG 파일(`hero.png`)을 선택하고, 이어서 화면 드롭 영역에 PDF 파일(`spec.pdf`)을 끌어다 놓는다
- **결과**:
  - `ADM-MED-10.1` `hero.png` 업로드 시 `media.startUpload` → 전송 → `media.create`가 현재 `folder_id`와 `filename: "hero.png"`(이미지 크기 포함)로 호출된다
  - `ADM-MED-10.2` 드롭한 `spec.pdf`도 같은 3단계로 등록되어 두 파일이 `표지` 폴더 목록에 즉시 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-11</code></strong> <code>[story]</code> 파일을 클릭하면 오른쪽 상세 패널에 미리보기·정보·쓰는 곳을 보여 주고 쓰는 글로 이동한다</summary>

- **전제**: 글 1편의 필드 두 곳과 템플릿 1곳이 참조하는 PNG 이미지 파일(`hero.png`, 1600×900)이 있다
- **행동**: `hero.png` 타일을 클릭해 상세 패널을 열고 `쓰는 곳` 목록의 글을 클릭한 뒤 닫기(`×`)를 누른다
- **결과**:
  - `ADM-MED-11.1` 오른쪽 상세 패널에 큰 미리보기가 표시된다
  - `ADM-MED-11.2` 정보 구역에 `PNG 이미지`와 `1600×900`이 표시된다
  - `ADM-MED-11.3` 중복 합산된 `쓰는 곳 2`(글 1건의 제목 + 템플릿 1건 라벨)가 표시된다
  - `ADM-MED-11.4` 글 항목 클릭 시 `onOpenEntry({ collection, id, locale })`가 호출되고, 닫기(`×`) 클릭 시 상세 패널이 닫힌다

</details>

<details>
<summary><strong><code>ADM-MED-12</code></strong> <code>[story]</code> 상세 패널에서 확장자를 유지한 채 파일 이름을 바꾼다</summary>

- **전제**: `hero.png` 파일의 상세 패널이 열려 있다
- **행동**: 이름 칸을 `cover`로 고치고 `Enter`로 확정한다
- **결과**:
  - `ADM-MED-12.1` 확장자(`.png`)가 이름 칸 옆에 분리 표시되고 `media.update({ id, filename: "cover.png" })`가 호출된다
  - `ADM-MED-12.2` 패널 제목과 목록 타일이 `cover.png`로 갱신된다

</details>

<details>
<summary><strong><code>ADM-MED-13</code></strong> <code>[story]</code> 파일 메뉴에서 파일을 다른 폴더로 옮긴다</summary>

- **전제**: 루트에 `hero.png`와 `표지` 폴더가 있고 `hero.png` 상세 패널이 열려 있다
- **행동**: 상세 패널에 폴더 선택기가 없음을 확인한 뒤, `hero.png` 타일의 `…` 메뉴에서 `폴더로 옮기기`를 열어 `표지`를 고른다
- **결과**:
  - `ADM-MED-13.1` 상세 패널에 폴더 선택 버튼이 표시되지 않고, 이동 대화창에서 `표지`를 고르면 `media.update({ id, folder_id })`가 `표지` 폴더 id로 호출된다
  - `ADM-MED-13.2` 루트 목록에서 `hero.png`가 빠진다

</details>

<details>
<summary><strong><code>ADM-MED-14</code></strong> <code>[story]</code> 상세 패널의 더보기 메뉴에서 파일을 새 파일로 교체한다</summary>

- **전제**: `hero.png`의 상세 패널이 열려 있다
- **행동**: 상세 패널 `…` 메뉴에서 `파일 교체`를 실행해 새 PNG 파일(`hero-v2.png`)을 선택한다
- **결과**:
  - `ADM-MED-14.1` `media.startUpload` → 전송 뒤 `media.update({ id, key, filename: "hero-v2.png", width, height })`가 호출된다
  - `ADM-MED-14.2` 교체 완료 알림이 표시되고 상세 패널 제목이 `hero-v2.png`로 갱신된다

</details>

<details>
<summary><strong><code>ADM-MED-15</code></strong> <code>[story]</code> 여러 파일을 골라 하단 일괄 작업 바로 폴더 이동과 휴지통 이동을 실행한다</summary>

- **전제**: 루트에 미사용 파일 둘과 폴더 `표지`가 있다
- **행동**: 파일 둘의 체크박스를 켜고 하단 일괄 작업 바의 `폴더로 옮기기`에서 `표지`를 고른 뒤, `표지` 폴더로 들어가 다시 둘을 선택해 일괄 `휴지통으로`를 실행한다
- **결과**:
  - `ADM-MED-15.1` 파일 둘 선택 시 하단 일괄 작업 바에 `2개 선택`이 표시된다
  - `ADM-MED-15.2` 일괄 이동 시 `media.update({ ids, folder_id })`가 호출되고 선택이 해제된다
  - `ADM-MED-15.3` 일괄 휴지통 이동 시 각 파일에 `trash.move({ id })`가 호출되어 목록에서 사라진다

</details>

<details>
<summary><strong><code>ADM-MED-16</code></strong> <code>[story]</code> 파일 휴지통 이동 시 쓰는 곳 유무에 따라 즉시 이동·되돌리기와 확인 대화창을 구분한다</summary>

- **전제**: 쓰는 곳이 없는 파일 `미사용 파일`과 글 1편이 참조하는 `사용 중 파일`이 있다
- **행동**: `미사용 파일`을 휴지통으로 옮긴 뒤 토스트의 `되돌리기`를 클릭하고, 이어서 `사용 중 파일`의 상세 패널에서 `휴지통으로`를 선택해 확인 대화창을 승인한다
- **결과**:
  - `ADM-MED-16.1` `미사용 파일`은 확인 대화창 없이 즉시 `trash.move({ id })`로 목록에서 사라진다
  - `ADM-MED-16.2` 토스트의 `되돌리기` 클릭 시 `trash.restore({ id })`가 호출되어 `미사용 파일`이 목록에 복원된다
  - `ADM-MED-16.3` `사용 중 파일`은 확인 대화창이 먼저 열리고 승인해야 `trash.move({ id })`로 목록에서 사라지며 상세 패널이 닫힌다
  - `ADM-MED-16.4` 사용 중 파일의 휴지통 이동 확인 창을 닫는 동안 직전에 표시한 사용처 건수·설명을 그대로 표시하고 닫힌 뒤 제거한다.

</details>

<details>
<summary><strong><code>ADM-MED-35</code></strong> <code>[story]</code> 빈 미디어 폴더에서도 상위 폴더로 돌아갈 수 있고 파일이 없다고 알려 준다</summary>

- **전제**: 미디어 루트에 하위 폴더와 파일이 모두 없는 빈 폴더 `빈 폴더`가 있다
- **행동**: `그리드` 보기와 `목록` 보기에서 각각 `빈 폴더` 안 화면을 확인하고 `상위 폴더로`를 클릭해 루트로 돌아간다
- **결과**:
  - `ADM-MED-35.1` `그리드`·`목록` 보기 모두에서 `상위 폴더로` 항목과 `아직 파일이 없어요` 안내가 함께 표시된다
  - `ADM-MED-35.2` `상위 폴더로` 클릭 시 미디어 루트로 돌아간다

</details>

<details>
<summary><strong><code>ADM-MED-17</code></strong> <code>[story]</code> 파일과 폴더가 모두 없으면 빈 화면 안내와 올리기 버튼을 보여 준다</summary>

- **전제**: 파일 저장소가 설정되어 있고(`config.get`에 `storage`가 있음) 미디어 파일과 미디어 폴더가 하나도 없다
- **행동**: 빈 미디어 화면을 연다
- **결과**:
  - `ADM-MED-17.1` 빈 상태 안내와 `올리기` 주 버튼이 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-18</code></strong> <code>[story]</code> 검색이나 필터 결과가 없으면 결과 없음 안내를 보여 주고 필터 지우기로 복구한다</summary>

- **전제**: 미디어 파일 여러 개가 있다
- **행동**: 어떤 파일과도 일치하지 않는 검색어를 입력해 실행한 뒤 `필터 지우기`를 클릭한다
- **결과**:
  - `ADM-MED-18.1` 빈 미디어와 구분되는 결과 없음 안내와 `필터 지우기` 버튼이 표시된다
  - `ADM-MED-18.2` `필터 지우기` 클릭 시 검색어가 비워지고 원래 파일 목록이 복구된다

</details>

<details>
<summary><strong><code>ADM-MED-37</code></strong> <code>[story]</code> 남은 미디어 파일이 있으면 목록 하단으로 스크롤할 때 다음 묶음을 자동으로 이어 불러온다</summary>

- **전제**: 미디어 루트에 파일 75개와 폴더 `표지`가 있다
- **행동**: 첫 묶음 60개가 표시된 목록을 아래로 스크롤한다
- **결과**:
  - `ADM-MED-37.1` `media.list`가 `limit: 60`, `offset: 60`으로 호출된다
  - `ADM-MED-37.2` 첫 묶음 60개 뒤에 나머지 15개가 이어 붙어 총 75개의 파일 타일이 표시된다
  - `ADM-MED-37.3` 상단의 `표지` 폴더 타일이 그대로 유지된다
  - `ADM-MED-37.4` 모든 파일을 불러온 뒤에는 이어 불러오기 영역이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-MED-39</code></strong> <code>[story]</code> 미디어 그리드 보기에서도 폴더 타일과 파일을 Shift 구간 선택으로 함께 골라 일괄 이동한다</summary>

- **전제**: 미디어 루트에 폴더 `문서` · `표지`와 파일 `hero.png`가 기본 그리드 보기로 열려 있다
- **행동**: `표지` 폴더 타일의 체크박스를 클릭한 뒤 `hero.png` 타일의 체크박스를 `Shift + 클릭`해 함께 고르고 하단 일괄 작업 바의 `폴더로 옮기기`에서 `문서`를 선택한다
- **결과**:
  - `ADM-MED-39.1` 하단 일괄 작업 바에 `2개 선택`이 표시된다
  - `ADM-MED-39.2` 이동 대화창에서 선택된 `표지` 폴더가 비활성화된다
  - `ADM-MED-39.3` `문서` 선택 시 `folders.update`와 `media.update`가 각각 호출되고 선택이 해제된다

</details>

<details>
<summary><strong><code>ADM-MED-42</code></strong> <code>[story]</code> 미디어 상세 패널의 쓰는 곳은 등록된 플러그인 출처를 제목과 안전한 링크로 표시하고 항목을 찾지 못하면 대체 이름을 보여 준다</summary>

- **전제**: `PluginsProvider`와 라우터 주소 컨텍스트 안에서, 미디어 파일 하나의 `uses`에 서로 다른 `source_id`를 가진 `"inbox"` 출처 둘(① `source_id: "i1"` — `useResolve`가 `{ label: "영감 메모", to: "/p/inbox/inbox?item=i1" }` 반환, ② `source_id: "i2"` — `useResolve`가 `null` 반환, `fallbackLabel: "인박스 조각"`)이 들어 있다
- **행동**: 해당 미디어의 상세 패널을 열어 `쓰는 곳` 건수와 각 항목을 확인하고 `"영감 메모"` 링크를 클릭한다
- **결과**:
  - `ADM-MED-42.1` `쓰는 곳` 건수가 `2`이고 `"영감 메모"` 링크(`href`가 `"/p/inbox/inbox?item=i1"`의 호스트 주소와 일치)와 `"인박스 조각"` 일반 텍스트 행이 함께 표시된다
  - `ADM-MED-42.2` `"영감 메모"` 링크 클릭 시 `api.navigate`가 `"/p/inbox/inbox?item=i1"`로 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-MED-19</code></strong> <code>[story]</code> 목록을 불러오는 동안 로딩 표시를 보여 준다</summary>

- **전제**: `media.list` 응답이 지연된다
- **행동**: 미디어 화면을 연다
- **결과**:
  - `ADM-MED-19.1` 응답이 오기 전에 로딩 표시가 나타나고 빈 화면 안내가 미리 뜨지 않는다

</details>

<details>
<summary><strong><code>ADM-MED-20</code></strong> <code>[story]</code> 목록 조회가 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다</summary>

- **전제**: 첫 `media.list` 호출이 `INTERNAL_ERROR`로 실패하고 다음 호출은 성공한다
- **행동**: 미디어 화면을 열어 오류 배너를 확인한 뒤 `다시 시도`를 클릭한다
- **결과**:
  - `ADM-MED-20.1` 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-MED-20.2` `다시 시도` 클릭 후 파일 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-21</code></strong> <code>[story]</code> 존재하지 않는 폴더 주소로 열면 최상위로 돌아간다</summary>

- **전제**: 삭제되었거나 존재하지 않는 `folder` 쿼리로 미디어 화면을 열었다
- **행동**: 폴더 목록 응답이 도착한다
- **결과**:
  - `ADM-MED-21.1` `onSearchChange`로 `folder: undefined`가 전달되어 최상위 미디어 목록을 보여 준다

</details>

<details>
<summary><strong><code>ADM-MED-22</code></strong> <code>[story]</code> 존재하지 않는 파일 주소로 열면 상세 패널이 깨지지 않고 닫힌다</summary>

- **전제**: 존재하지 않는 `file` 쿼리로 미디어 화면을 열어 `media.get`이 `NOT_FOUND`를 돌려준다
- **행동**: 상세 조회 응답이 도착한다
- **결과**:
  - `ADM-MED-22.1` `onSearchChange`로 `file: undefined`가 전달되고 상세 패널이 닫힌 채 목록이 정상 유지된다

</details>

<details>
<summary><strong><code>ADM-MED-23</code></strong> <code>[story]</code> 다건 업로드 중 전송이나 등록이 일부 실패해도 실패 파일명을 알리고 성공한 파일은 남긴다</summary>

- **전제**: 파일 둘(`ok.png`, `bad.png`)을 올릴 때 두 번째 파일(`bad.png`)의 업로드 전송 또는 `media.create`가 실패한다
- **행동**: 파일 입력으로 `ok.png`와 `bad.png`를 한꺼번에 선택한다
- **결과**:
  - `ADM-MED-23.1` 실패한 파일 이름(`bad.png`)이 포함된 오류 안내가 표시된다
  - `ADM-MED-23.2` 먼저 성공한 `ok.png`는 목록에 그대로 추가된다

</details>

<details>
<summary><strong><code>ADM-MED-24</code></strong> <code>[story]</code> 상세 패널에서 공백 파일명은 서버에 보내지 않고 원래 이름으로 되돌린다</summary>

- **전제**: `hero.png` 파일의 상세 패널이 열려 있다
- **행동**: 이름 칸을 공백으로 비워 `Enter`를 누른다
- **결과**:
  - `ADM-MED-24.1` `media.update`가 호출되지 않고 입력값이 원래 이름 `hero`로 되돌아간다

</details>

<details>
<summary><strong><code>ADM-MED-25</code></strong> <code>[story]</code> 공백 폴더명은 거절하고 중복 폴더명 충돌 시 오류를 알리며 입력을 유지한다</summary>

- **전제**: 미디어 루트에 `표지` 폴더가 이미 있고 같은 이름으로 `folders.create`·`folders.update` 호출 시 서버가 `CONFLICT`를 돌려준다
- **행동**: 새 폴더 대화창에 공백만 입력해 제출한 뒤, `표지`를 입력해 다시 제출한다
- **결과**:
  - `ADM-MED-25.1` 공백 제출 시 `folders.create`가 호출되지 않고 대화창에 입력 오류가 표시된다
  - `ADM-MED-25.2` `표지` 제출로 `CONFLICT`가 돌아오면 대화창에 이름 중복 안내가 표시되고 입력값 `표지`가 유지된다

</details>

<details>
<summary><strong><code>ADM-MED-26</code></strong> <code>[story]</code> 쓰기 요청 진행 중에는 중복 클릭을 차단한다</summary>

- **전제**: `folders.create` 응답에 지연이 걸려 있다
- **행동**: 새 폴더 대화창에 이름을 입력하고 제출 버튼을 지연 중 연속 두 번 클릭한다
- **결과**:
  - `ADM-MED-26.1` 요청이 진행되는 동안 제출 버튼이 비활성화되어 연타해도 `folders.create`는 한 번만 호출된다

</details>

<details>
<summary><strong><code>ADM-MED-27</code></strong> <code>[story]</code> 다른 폴더로 이동하면 이전 폴더의 다중 선택이 초기화된다</summary>

- **전제**: 루트에서 파일 1개를 선택해 하단 일괄 작업 바가 떠 있고 `표지` 폴더가 있다
- **행동**: `표지` 폴더 타일을 클릭해 진입한다
- **결과**:
  - `ADM-MED-27.1` `표지` 폴더로 이동하면 하단 일괄 작업 바가 닫히고 이전 선택이 남지 않는다

</details>

<details>
<summary><strong><code>ADM-MED-28</code></strong> <code>[story]</code> Escape를 누르면 다중 선택 해제 뒤 상세 패널을 순서대로 닫는다</summary>

- **전제**: 파일 1개가 체크되어 있고 상세 패널도 열려 있다
- **행동**: `Escape`를 두 번 누른다
- **결과**:
  - `ADM-MED-28.1` 첫 `Escape`로 다중 선택(일괄 작업 바)이 해제되고 상세 패널은 열린 채 남는다
  - `ADM-MED-28.2` 두 번째 `Escape`로 오른쪽 상세 패널이 닫힌다

</details>

<details>
<summary><strong><code>ADM-MED-38</code></strong> <code>[story]</code> 미디어 다음 묶음 불러오기가 실패하면 자동 재요청을 멈춰 기존 파일을 유지하고 다시 시도로 이어 불러온다</summary>

- **전제**: 미디어 루트에 파일 75개가 있고, `offset: 60`에 대한 첫 `media.list` 호출만 `INTERNAL_ERROR`로 실패하고 다음 호출은 성공한다
- **행동**: 목록을 끝까지 스크롤해 실패를 확인한 뒤 하단의 `다시 시도` 단추를 클릭한다
- **결과**:
  - `ADM-MED-38.1` 스크롤 후 첫 실패 시 기존 60개의 파일 타일이 화면에 그대로 유지된다
  - `ADM-MED-38.2` 오류 알림이 표시된다
  - `ADM-MED-38.3` `다시 시도` 단추가 표시된다
  - `ADM-MED-38.4` `다시 시도` 클릭 시 나머지 15개가 이어 붙어 총 75개의 파일 타일이 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-40</code></strong> <code>[story]</code> 파일 저장소가 설정되지 않은 사이트에서는 미디어 화면이 장애 오류 대신 저장소 미설정 안내를 보여 주고 업로드·폴더 생성을 비활성화한다</summary>

- **전제**: `config.get`이 처음에는 보류 중이었다가 `storage`가 없는(`undefined`) 성공 응답으로 완료되고, `MediaPage`가 단독으로 마운트된다
- **행동**: `config.get` 보류 중 화면을 확인한 뒤 응답을 완료하고, 상단 제어 요소를 확인한 다음 빈 영역을 우클릭하고 파일 하나를 화면에 드롭한다
- **결과**:
  - `ADM-MED-40.1` `config.get` 대기 중에는 저장소 미설정 안내가 표시되지 않고 로딩 상태가 유지된다
  - `ADM-MED-40.2` 응답 완료 뒤에는 오류 배너와 `다시 시도` 버튼 대신 파일 저장소가 설정되지 않았다는 안내가 표시된다
  - `ADM-MED-40.3` `MediaPage`에서 `media.list`가 호출되지 않는다
  - `ADM-MED-40.4` 상단 `올리기` 버튼이 표시되지 않거나 비활성화된다
  - `ADM-MED-40.5` 빈 영역을 우클릭해도 `새 폴더` 메뉴가 열리지 않는다
  - `ADM-MED-40.6` 파일을 화면에 드롭해도 `media.startUpload`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-MED-41</code></strong> <code>[story]</code> <code>config.get</code> 조회가 실패하면 저장소 미설정 안내 대신 기존 오류 안내와 다시 시도 버튼을 유지한다</summary>

- **전제**: `config.get`이 첫 호출에서 `INTERNAL_ERROR`로 실패하고, 다음 호출에서는 `storage`가 포함된 정상 설정으로 성공한다
- **행동**: `MediaPage`를 열어 실패 상태를 확인한 뒤 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `ADM-MED-41.1` `config.get` 실패 시 파일 저장소 미설정 안내가 표시되지 않는다
  - `ADM-MED-41.2` 오류 배너와 `다시 시도` 버튼이 표시된다
  - `ADM-MED-41.3` `다시 시도` 클릭 시 `config.get`과 `media.list`를 다시 불러 정상 미디어 목록이 표시된다

</details>

<details>
<summary><strong><code>ADM-MED-43</code></strong> <code>[story]</code> 미디어 상세 패널의 쓰는 곳은 위험 주소·훅 예외·미등록 출처 종류가 섞여 있어도 패널을 깨뜨리지 않고 건수와 일치하게 격리 표시한다</summary>

- **전제**: `PluginsProvider`와 이동 스파이가 연결된 미디어 상세 패널에, 서로 다른 `source_id`를 가진 출처 셋(① `source_kind: "inbox"`, `source_id: "bad-url"` — `useResolve`가 `{ label: "외부 링크", to: "https://evil.example" }` 반환, ② `source_kind: "broken"`, `source_id: "b1"` — `useResolve`에서 예외를 던지며 `fallbackLabel: "깨진 출처"`, ③ 어떤 플러그인도 등록하지 않은 `source_kind: "legacy"`, `source_id: "l1"`)이 들어 있다
- **행동**: 해당 미디어의 상세 패널을 열어 `쓰는 곳` 구역을 확인한다
- **결과**:
  - `ADM-MED-43.1` `쓰는 곳` 건수가 `3`이고 3개 행이 모두 표시된다
  - `ADM-MED-43.2` 안전하지 않은 외부 주소를 돌려준 `"외부 링크"`는 링크 요소 없이 일반 텍스트로 표시된다
  - `ADM-MED-43.3` 예외를 던진 `"broken"` 출처는 패널 전체를 깨뜨리지 않고 `"깨진 출처"`로, 미등록 `"legacy"` 출처는 `"legacy"`로 표시된다

</details>

---

<details>
<summary><strong><code>ADM-MED-44</code></strong> <code>[story]</code> 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다</summary>

- **전제**: `config.get` · `folders.list` · `media.list`의 정상 응답으로 하위 폴더의 파일 목록이 표시되어 있다
- **행동**: 화면 전체의 쿼리를 백그라운드에서 다시 조회하면서 `media.list`, `folders.list`, `config.get`를 각각 단독으로 실패시킨 뒤 오류 안내의 다시 시도를 누르고 해당 조회에서 정상 응답을 받는다
- 별도로 다음 묶음이 남은 목록에서 목록 자체의 재조회에 실패한 뒤 목록 끝까지 스크롤하고 오류 안내의 다시 시도를 누른다
- **결과**:
  - `ADM-MED-44.1` 각 실패 후에도 기존 파일 목록과 폴더 위치를 유지하며 초기 불러오기 오류 · 로딩 화면으로 덮이지 않으며 이전 목록임을 알리는 안내와 다시 시도를 표시한다
  - `ADM-MED-44.2` 다시 시도는 실패한 조회만 호출하며, 해당 조회의 정상 응답(목록 변경, 폴더·컬렉션 이름 변경 또는 설정)이 반영되고 안내가 사라진다
  - `ADM-MED-44.3` 앞서 읽은 묶음은 그대로 유지되고 다음 묶음이 남아 있으면 목록 끝의 이어 불러오기 자리에서도 이전 목록임을 알리는 오류와 다시 시도가 표시된다. 그 다시 시도는 실패한 목록 자체를 먼저 다시 읽고, 읽기에 성공할 때까지 다음 묶음 요청은 시작되지 않는다. 성공 뒤에만 이어 불러오기를 재개한다.

</details>

<details>
<summary><strong><code>ADM-MED-47</code></strong> <code>[story]</code> 파일 상세를 다시 읽지 못해도 이전에 읽은 정보를 볼 수 있다</summary>

- **전제**: 파일 상세를 읽어 이름, 미리보기, 정보가 표시된다
- **행동**: media.get 재조회만 INTERNAL_ERROR로 실패한 뒤 안내의 다시 시도를 누른다
- **결과**:
  - `ADM-MED-47.1` 이전 상세의 이름·미리보기·정보와 이전 정보임을 알리는 안내 및 다시 시도가 표시되며 이름 저장·교체·휴지통 등 쓰기 조작은 막힌다
  - `ADM-MED-47.2` 다시 시도는 media.get만 호출하며 성공 시 최신 상세와 기존 쓰기 조작이 복구되고 안내가 사라진다

</details>

<details>
<summary><strong><code>ADM-MED-46</code></strong> <code>[story]</code> 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다</summary>

- **전제**: 파일 목록에 항목 두 개가 표시되어 있다
- **행동**: 파일을 휴지통으로 옮긴다. 서버는 변경을 성공시키고 뒤따르는 목록 재조회만 실패시키며, 사용자가 오류 안내의 다시 시도를 누르면 읽기에 성공한다
- **결과**:
  - `ADM-MED-46.1` 서버의 변경은 성공했으며 기존 성공 결과를 유지하고, 이전 목록과 이전 목록임을 알리는 안내가 표시된다
  - `ADM-MED-46.2` 다시 시도는 실패한 읽기만 다시 호출한다. 변경을 다시 실행하지 않으며, 옮긴 파일이 목록에서 사라지고 남은 항목이 표시되며 안내가 사라진다

</details>

<details>
<summary><strong><code>ADM-MED-45</code></strong> <code>[story]</code> 가리킬 수 없는 터치 화면에서도 미디어 그리드의 폴더·파일을 고르고 메뉴를 열 수 있다</summary>

- **전제**: 가리킬 수 없는 터치 입력 환경이고, 미디어 그리드에 아직 고르지 않은 폴더와 파일이 있다
- **행동**: 아무 타일도 가리키거나 초점을 주지 않은 상태에서 고르기 표시와 더보기 단추를 확인하고 각각 직접 누른다
- **결과**:
  - `ADM-MED-45.1` 폴더·파일 타일의 고르기 표시와 더보기 단추가 보인다
  - `ADM-MED-45.2` 고르기 표시를 각각 누르면 두 항목이 선택되고 파일이나 폴더를 열지 않는다
  - `ADM-MED-45.3` 더보기 단추를 직접 누르면 그 타일의 기존 메뉴가 열린다

</details>

<details>
<summary><strong><code>ADM-MED-48</code></strong> <code>[story]</code> 파일 업로드의 안전한 거절 이유를 파일별로 확인한다</summary>

- **전제**: 기존 미디어 목록이 표시되어 있고 정상 파일, 형식 제한 파일, 크기 제한 파일(설정된 최대 1024바이트), 알 수 없거나 규약이 맞지 않는 오류 파일이 한 묶음에 있다.
- **행동**: 함께 올리고 오류 안내를 확인한다.
- **결과**:
  - `ADM-MED-48.1` 성공 파일은 한 번만 등록되어 목록에 남으며 발급이 거절된 파일은 전송·등록되지 않는다.
  - `ADM-MED-48.2` 하나의 오류 안내에서 실패 파일마다 파일명과 관리자 언어에 맞는 허용 형식·크기 범위 이유 또는 기존 일반 실패 문구가 보인다. 크기 범위는 서버가 준 값과 같다.
  - `ADM-MED-48.3` 알 수 없거나 잘못된 상세·내부 오류의 원문과 비밀값은 보이지 않고 오류 안내를 확인·닫아도 재업로드하지 않는다.

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-MED-29</code></strong> <code>[unit]</code> 파일 크기를 B·KB·MB·GB 문자열로 읽기 쉽게 바꾼다</summary>

- **전제**: `8`, `27_648`, `2_202_009`, `4_812_000_000` 바이트 값이 있다
- **행동**: `formatBytes`를 호출한다
- **결과**:
  - `ADM-MED-29.1` 1KB 미만은 `8 B`, 1MB 미만은 `27 KB`, 1GB 미만은 `2.1 MB`, 1GB 이상은 `4.5 GB`로 돌려준다

</details>

<details>
<summary><strong><code>ADM-MED-30</code></strong> <code>[unit]</code> MIME 형식과 해상도로 파일 종류 라벨과 타일 메타 문자열을 만든다</summary>

- **전제**: `1600×900` PNG 이미지(`27_648`바이트)와 CSV 파일(`8`바이트) 정보가 있다
- **행동**: `mediaKindLabel`과 `mediaMetaText`를 호출한다
- **결과**:
  - `ADM-MED-30.1` `mediaKindLabel`은 `image/png` → `PNG 이미지`, `text/csv` → `CSV 파일`을 돌려준다
  - `ADM-MED-30.2` `mediaMetaText`는 이미지엔 `1600×900 · 27 KB`, 일반 파일엔 `CSV · 8 B`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-MED-31</code></strong> <code>[unit]</code> 파일 이름과 확장자를 분리하고 다시 합친다</summary>

- **전제**: `photo.png`, `archive.tar.gz`, `README`, `.gitignore`와 공백 stem 입력이 있다
- **행동**: `splitFilename`과 `joinFilename`을 호출한다
- **결과**:
  - `ADM-MED-31.1` `splitFilename`은 `photo.png` → `photo` + `.png`, `archive.tar.gz` → `archive.tar` + `.gz`로 마지막 점 기준 확장자를 분리한다
  - `ADM-MED-31.2` 확장자가 없는 `README`와 선행 점 파일 `.gitignore`는 전체를 `stem`으로 두고 `ext`는 빈 문자열을 돌려준다
  - `ADM-MED-31.3` `joinFilename`은 `stem`의 앞뒤 공백을 정리해 확장자를 다시 붙이고, `stem`이 비어 있으면 `null`을 돌려준다

</details>

<details>
<summary><strong><code>ADM-MED-32</code></strong> <code>[unit]</code> 화면 상태에서 core media.list 입력 파라미터를 조립한다</summary>

- **전제**: 현재 폴더(루트 `null` 또는 폴더 id), 검색어(공백·205자 포함), 종류 필터, 정렬(`created_at`·`filename`·`size`), 방향(`desc`·`asc`), 묶음 크기(`limit`)와 시작 위치(`offset`)가 있다
- **행동**: `buildMediaListInput`을 호출한다
- **결과**:
  - `ADM-MED-32.1` 검색어가 없으면 루트에서 `folder_id: null`, 폴더 안에서 `folder_id: currentFolderId`를 포함한다
  - `ADM-MED-32.2` 검색어가 있으면 `folder_id`를 생략하고, 공백 검색어는 무시하며 200자를 넘는 검색어는 앞 200자로 자른다
  - `ADM-MED-32.3` `sort` · `order` · `limit`(기본 `60`) · `offset`(기본 `0`)을 core 계약 모양으로 채운다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-MED-34</code></strong> <code>[unit]</code> 손상되거나 알 수 없는 미디어 보기 설정은 기본값으로 되돌린다</summary>

- **전제**: 잘못된 JSON 문자열, 지원하지 않는 `view` 값, `null`이 저장된 상태다
- **행동**: `parseMediaViewPrefs`를 호출한다
- **결과**:
  - `ADM-MED-34.1` 잘못된 입력이 들어와도 예외를 던지지 않고 기본값(`view: "grid"`)을 돌려준다

</details>
