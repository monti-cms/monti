# `pages/trash/` (휴지통) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 1·5절, [`docs/acceptance/core/trash.md`](../../core/trash.md), [`docs/acceptance/admin/README.md`](../README.md)를 바탕으로 정한 휴지통 화면의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 조회 · 필터 · 검색 · 정렬 | 상단 헤더(`휴지통` · 항목 수 · 검색 · `휴지통 비우기`), 전체 휴지통 목록(`trash.list`)의 가상 스크롤 표(`이름` · `종류` · `지운 날`), `종류` 열 헤더 필터(`글` · `폴더` · `미디어`)와 활성 필터 칩, 이름 검색, 정렬(`지운 날` 기본 최신순 · `이름` 가나다순), 미디어 이미지 썸네일 및 컬렉션·범위별 종류 라벨을 보여 준다 | 로딩·조회 실패 시 `휴지통 비우기` 비활성, 조회 실패 시 오류 안내·다시 시도, 빈 휴지통과 검색·필터 결과 없음 구분, 이름 없는 글(`name: null`)의 `이름 없음` 표시, `url: null` 이미지 미디어의 아이콘 폴백 |
| 복원 · 영구 삭제 · 비우기 | 행 우클릭/`…` 메뉴의 단건 `복원`(`trash.restore`, 글·컬렉션 폴더는 초안 복귀 안내, 미디어·미디어 폴더는 일반 복원 안내)과 확인 후 `영구 삭제`(`trash.delete({ id })`), 개별 체크박스·`Shift + 클릭` 구간 선택 기반 하단 일괄 작업 바의 일괄 `복원`(`trashed_at` 최신순으로 항목별 `trash.restore`)과 확인 후 일괄 `영구 삭제`(`trash.delete({ ids })`), 헤더의 확인 후 `휴지통 비우기`(`trash.delete({ all: true })`)를 지원한다 | 폴더 포함 영구 삭제·비우기 시 함께 버린 항목도 영구 삭제된다는 안내, 필터가 걸려 있어도 `휴지통 비우기`는 전체 개수 기준 경고, 일괄 복원 부분 실패 시 성공 항목만 해제·실패 항목 유지, 일괄 영구 삭제 실패(`NOT_FOUND`) 시 원자적 미삭제 안내 및 목록 새로 고침, 쓰기 중 중복 클릭 차단, 필터·검색·정렬 변경 및 `Escape` 시 선택 초기화 |

> **공통 계약**:
> - **core `trash` 계약 일치**: core `trash.list({})`는 상위 폴더와 함께 들어간 항목을 폴더 한 줄로 묶은 판별 유니온 `TrashItem[]`(`entry: { kind, id, scope, name: string | null, trashed_at }`, `folder: { kind, id, scope, name, trashed_at }`, `media: { kind, id, scope: "media", name, mime_type, url: string | null, trashed_at }`)을 최근 지운 순으로 돌려주며, 자동 만료 기간(30일 카운트다운 등)과 서버 측 검색·필터·페이지네이션을 두지 않는다. `entry.name`은 원문 언어 작업본의 대표 최상위 `text` 필드(`title` → `name` → 첫 `text` 필드) 우선 → `slug` → `null`이다. 휴지통 항목의 `entries.get`·`media.get`은 `NOT_FOUND`이므로 상세 패널이나 만료 기간 열은 두지 않고, 이미지 미디어에 `url`이 있을 때만 행 앞 썸네일을 표시한다.
> - **항목 종류 표시**: `종류` 열은 `entry`는 스키마 컬렉션 이름(`글` · `태그` 등, 없으면 `scope`), `folder`는 범위별 폴더 이름(`scope === "media"`이면 `미디어 폴더`, 컬렉션이면 `<컬렉션 이름> 폴더`), `media`는 `미디어`로 표시한다(세부 형식은 파일명 확장자와 썸네일/MIME 아이콘으로 구분). `종류` 열 헤더 필터는 상위 분류(`모두` · `글` · `폴더` · `미디어`)로 거른다.
> - **화면 상태와 주소**: 검색·종류 필터·정렬 상태는 미디어 화면과 같이 화면 내부 상태로 유지하고 URL 쿼리에 남기지 않는다. 검색어·종류 필터·정렬 기준을 바꾸면 이전 다중 선택을 초기화한다.
> - **가상 스크롤 · 표 열 문법 · 다중/구간 선택**: 글 목록·미디어 표와 같은 `useResizableColumns` + `<Table layout="fixed" bleed>` + `VirtualTableBody`를 사용한다(열 너비는 `localStorage`의 `monti.admin.trashView`에 저장). 표 헤더의 `전체 선택` 체크박스는 두지 않고 개별 체크박스 클릭과 **`Shift + 클릭` 구간 선택**으로 다중 선택한다. 행의 우클릭(`ContextMenu`)과 우측 `…`(`Menu`)은 같은 메뉴 항목 컴포넌트(`복원` · `영구 삭제`)를 공유하며, 둘 이상 선택된 행을 우클릭하면 일괄 메뉴를 연다.
> - **복원 · 영구 삭제 호출 및 캐시 무효화 계약**:
>   - `복원`: 확인 대화창 없이 즉시 실행한다. core `trash.restore({ id })`는 단건만 지원하므로 일괄 복원은 화면 정렬이나 고른 순서와 관계없이 **`trashed_at` 최신순**(내림차순, 같은 시각이면 폴더 우선)으로 각 항목에 `trash.restore({ id })`를 차례로 호출한다(먼저 버린 글이 그 상위 폴더보다 먼저 복원되어 대체 폴더가 생기고 원래 폴더에 `-2`가 붙는 분할을 방지). 글과 컬렉션 폴더(`kind === "folder" && scope !== "media"`)를 복원하면 발행본이 비워지고 초안으로 돌아갈 수 있으므로(`TRH-RST-1`, `TRH-RST-2.2`) 완료 토스트에 초안 복귀를 함께 알리고, 미디어와 미디어 폴더(`scope === "media"`)만 복원할 때는 초안 복귀 문구 없이 일반 복원 완료를 알린다. 복원 성공 후 `trash`·`entries`·`folders`·`media` 쿼리를 무효화하고 `mediaQueries.details`의 비활성 캐시를 제거해 사이드바 글·미디어 개수와 각 화면을 최신 상태로 맞춘다.
>   - `영구 삭제` · `휴지통 비우기`: 되돌릴 수 없는 파괴 작업이므로 항상 위험 확인 대화창(`ConfirmDialog`, `danger`)을 거친다. 단건은 `trash.delete({ id })`, 일괄은 core의 원자적 계약인 `trash.delete({ ids })`, 전체 비우기는 `trash.delete({ all: true })`를 호출한다. 폴더가 포함된 단건·일괄 영구 삭제와 폴더가 있는 휴지통 비우기 확인창은 폴더와 함께 버린 항목도 영구 삭제된다는 안내를 포함한다. 영구 삭제·비우기 성공 후에는 다른 글의 참조와 미디어 사용처 변경을 반영하기 위해 `trash`·`entries`·`media` 쿼리를 무효화한다.
>   - **실패 시 재조회**: 단건·일괄·비우기 모두 실패한 뒤에도 `trash` 쿼리를 무효화해 다른 탭에서 이미 처리된 항목이 화면에 남지 않게 한다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

- **메인 영역 (`PageShell`)**:
  - **상단 단일 헤더**: 왼쪽 `휴지통` 제목과 현재 표시 개수(`3개`), 오른쪽 상시 검색 입력(`HeaderSearchForm`), `휴지통 비우기` 위험 버튼(로딩 중·오류 상태·빈 휴지통·쓰기 중 비활성).
  - **본문**: `종류` 필터 활성 시 표 위 전용 활성 필터 칩 바(`DataTableActiveFilters`)를 표시하고, 아래에 가상 스크롤 공용 표(`이름` · `종류 ▾` · `지운 날` · `…`)를 보여 준다. 항목 선택 시 하단 일괄 작업 바(`PageShell.floatingBar`, `복원` · `영구 삭제`)가 뜬다.
  - **상태 줄 (`StatusBarHost`)**: 앱 공통 하단 상태 줄에 연결된다(`StatusBarScope`).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TRH-1</code></strong> <code>[story]</code> 기본 휴지통 화면에서 지운 글·폴더·미디어를 최근에 지운 순서대로 보여 준다</summary>

- **전제**: 서로 다른 시각에 휴지통에 들어간 `posts` 글, `tags` 글, 이름 없는 글(`name: null`), `posts` 폴더, `media` 폴더, 이미지 미디어(`image/png`, `url` 있음) 여섯 항목이 있다
- **행동**: 휴지통 화면을 연다
- **결과**:
  - `ADM-TRH-1.1` 헤더에 `휴지통` 제목, 개수(`6개`), 검색 입력, 활성화된 `휴지통 비우기` 버튼이 표시된다
  - `ADM-TRH-1.2` 여섯 항목이 최근에 지운 순서대로 표에 표시되고 각 행의 종류(`글`, `태그`, `글 폴더`, `미디어 폴더`, `미디어`)와 지운 날이 나타나며, 이미지 미디어 행에 썸네일 이미지가 표시된다
  - `ADM-TRH-1.3` 이름이 없는 글은 `이름 없음`으로 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-2</code></strong> <code>[story]</code> 종류 필터로 특정 종류의 항목만 걸러 보고 활성 필터 칩으로 해제한다</summary>

- **전제**: 휴지통에 글, 폴더, 미디어가 하나씩 있다
- **행동**: `종류` 열 헤더 필터에서 `미디어`를 선택한 뒤 표 위 활성 필터 칩의 제거(`×`) 버튼을 클릭한다
- **결과**:
  - `ADM-TRH-2.1` `미디어` 선택 시 미디어 한 줄만 남고 헤더 개수가 `1개`로 바뀌며 활성 필터 칩(`종류 · 미디어`)이 표시된다
  - `ADM-TRH-2.2` 활성 필터 칩 제거 시 세 항목이 모두 다시 표시되고 헤더 개수가 `3개`로 돌아온다

</details>

<details>
<summary><strong><code>ADM-TRH-3</code></strong> <code>[story]</code> 이름으로 휴지통 항목을 검색한다</summary>

- **전제**: 휴지통에 `old-notice`(글), 이름 없는 글(`name: null`), `banner-wide.png`(파일)가 있다
- **행동**: 상단 검색 칸에 `banner`를 입력하고 `Enter`로 검색한 뒤 검색어를 비운다
- **결과**:
  - `ADM-TRH-3.1` 검색 시 `banner-wide.png` 한 줄만 표에 남고 헤더 개수가 `1개`로 바뀐다
  - `ADM-TRH-3.2` 검색어를 비우면 세 항목이 모두 다시 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-4</code></strong> <code>[story]</code> 이름과 지운 날 열 헤더를 눌러 정렬 기준과 방향을 바꾼다</summary>

- **전제**: 이름과 지운 시각이 서로 다른 글 둘과 이름 없는 글 하나가 휴지통에 있다
- **행동**: `이름` 열 헤더를 클릭한 뒤 `지운 날` 열 헤더를 두 번 클릭한다
- **결과**:
  - `ADM-TRH-4.1` `이름` 열 클릭 시 이름 오름차순(`aria-sort="ascending"`)으로 정렬되고 `이름 없음` 항목이 마지막 줄에 놓인다
  - `ADM-TRH-4.2` `지운 날` 열 첫 클릭 시 최근 지운 순(`aria-sort="descending"`), 두 번째 클릭 시 오래된 순(`aria-sort="ascending"`)으로 행 순서가 바뀐다

</details>

<details>
<summary><strong><code>ADM-TRH-5</code></strong> <code>[story]</code> 항목 메뉴에서 단건 항목을 확인 없이 바로 복원한다</summary>

- **전제**: 휴지통에 글 하나와 미디어 폴더 하나가 있다
- **행동**: 글 행의 `…` 메뉴에서 `복원`을 클릭한 뒤, 이어서 미디어 폴더 행의 `…` 메뉴에서 `복원`을 클릭한다
- **결과**:
  - `ADM-TRH-5.1` 확인 대화창 없이 `trash.restore({ id })`가 각 항목 id로 호출된다
  - `ADM-TRH-5.2` 글 복원 시 목록에서 사라지고 초안 복귀 안내 토스트가 표시되며, 미디어 폴더 복원 시 초안 복귀 문구 없는 일반 복원 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-6</code></strong> <code>[story]</code> 항목 메뉴에서 단건 항목을 확인 후 영구 삭제한다</summary>

- **전제**: 휴지통에 폴더 하나와 글 하나가 있다
- **행동**: 폴더 행을 우클릭해 `영구 삭제`를 선택하고 확인 대화창에서 취소를 누른 뒤, 다시 `…` 메뉴에서 `영구 삭제`를 열어 확인 버튼을 클릭한다
- **결과**:
  - `ADM-TRH-6.1` 취소 시 `trash.delete`가 호출되지 않고 폴더가 목록에 그대로 남는다
  - `ADM-TRH-6.2` 폴더 영구 삭제 확인 대화창에 폴더와 함께 버린 항목도 영구 삭제된다는 안내가 표시된다
  - `ADM-TRH-6.3` 확인 시 `trash.delete({ id })`가 호출되어 폴더가 목록에서 사라지고 영구 삭제 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-7</code></strong> <code>[story]</code> 여러 항목을 Shift 구간 선택으로 골라 지운 시각 최신순으로 일괄 복원한다</summary>

- **전제**: 휴지통에 먼저 버린 글, 그 뒤에 버린 폴더, 그 뒤에 버린 파일 셋이 있고 `지운 날` 오래된 순으로 정렬되어 있다
- **행동**: 첫째 항목(글) 체크박스를 클릭하고 둘째 항목(폴더) 체크박스를 `Shift + 클릭`한 뒤 하단 일괄 작업 바의 `복원`을 클릭한다
- **결과**:
  - `ADM-TRH-7.1` 하단 일괄 작업 바에 `2개 선택`이 표시된다
  - `ADM-TRH-7.2` 화면 정렬이 오래된 순이어도 `trash.restore`가 폴더 → 글(`trashed_at` 최신순) 차례로 호출되고 목록에서 사라지며 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-8</code></strong> <code>[story]</code> 여러 항목을 골라 하단 일괄 작업 바로 확인 후 영구 삭제한다</summary>

- **전제**: 휴지통에 폴더 하나, 글 하나, 파일 하나가 있다
- **행동**: 폴더와 글의 체크박스를 켜고 하단 일괄 작업 바의 `영구 삭제`를 클릭해 확인 대화창을 승인한다
- **결과**:
  - `ADM-TRH-8.1` 확인 대화창에 선택한 개수(`2개`)와 폴더와 함께 버린 항목도 영구 삭제된다는 안내가 표시된다
  - `ADM-TRH-8.2` 승인 시 `trash.delete({ ids })`가 선택한 두 id로 한 번 호출되어 목록에서 사라지고 일괄 작업 바가 닫히며 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-9</code></strong> <code>[story]</code> 휴지통 비우기로 전체 항목을 확인 후 한꺼번에 영구 삭제한다</summary>

- **전제**: 휴지통에 폴더 하나, 글 하나, 미디어 하나(총 3개)가 있고 `종류` 필터가 `미디어`(1개)로 걸려 있다
- **행동**: 헤더의 `휴지통 비우기` 버튼을 클릭해 확인 대화창 안내를 확인하고 승인한다
- **결과**:
  - `ADM-TRH-9.1` 필터가 걸려 있어도 확인 대화창에 전체 휴지통 개수(`3개`)와 폴더와 함께 버린 항목도 영구 삭제된다는 안내가 표시된다
  - `ADM-TRH-9.2` 승인 시 `trash.delete({ all: true })`가 호출되어 빈 휴지통 안내와 완료 토스트가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-10</code></strong> <code>[story]</code> 휴지통이 비어 있으면 빈 화면 안내를 보여 주고 비우기 버튼을 비활성화한다</summary>

- **전제**: 휴지통에 항목이 하나도 없다
- **행동**: 휴지통 화면을 연다
- **결과**:
  - `ADM-TRH-10.1` 빈 휴지통 안내(`휴지통이 비었어요`)가 표시된다
  - `ADM-TRH-10.2` 헤더의 `휴지통 비우기` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-TRH-11</code></strong> <code>[story]</code> 검색 결과가 없으면 결과 없음 안내를 보여 주고 필터 지우기로 복구한다</summary>

- **전제**: 휴지통에 글과 파일이 있다
- **행동**: 어떤 항목과도 일치하지 않는 검색어를 입력해 실행한 뒤 `필터 지우기`를 클릭한다
- **결과**:
  - `ADM-TRH-11.1` 표 헤더는 유지된 채 빈 휴지통과 구분되는 결과 없음 안내와 `필터 지우기` 버튼이 표시된다
  - `ADM-TRH-11.2` `필터 지우기` 클릭 시 검색어가 비워지고 원래 목록이 복구된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TRH-12</code></strong> <code>[story]</code> 목록을 불러오는 동안 로딩 표시를 보여 주고 비우기 버튼을 비활성화한다</summary>

- **전제**: `trash.list` 응답이 지연된다
- **행동**: 휴지통 화면을 연다
- **결과**:
  - `ADM-TRH-12.1` 응답이 오기 전에 로딩 표시가 나타나고 빈 휴지통 안내가 미리 뜨지 않는다
  - `ADM-TRH-12.2` 로딩 중 헤더의 `휴지통 비우기` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-TRH-13</code></strong> <code>[story]</code> 목록 조회가 실패하면 오류 안내를 보여 주고 다시 시도로 복구한다</summary>

- **전제**: 첫 `trash.list` 호출이 `INTERNAL_ERROR`로 실패하고 다음 호출은 성공한다
- **행동**: 휴지통 화면을 열어 오류 안내를 확인한 뒤 `다시 시도`를 클릭한다
- **결과**:
  - `ADM-TRH-13.1` 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-TRH-13.2` 오류 상태에서 헤더의 `휴지통 비우기` 버튼이 비활성화된다
  - `ADM-TRH-13.3` `다시 시도` 클릭 후 휴지통 목록이 정상 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-14</code></strong> <code>[story]</code> 일괄 복원 중 일부 항목이 실패해도 성공한 항목은 복원하고 실패 항목은 선택 상태로 남긴다</summary>

- **전제**: 휴지통에 항목 둘이 있고 두 번째 항목의 `trash.restore`만 `INTERNAL_ERROR`로 실패한다
- **행동**: 두 항목을 선택하고 하단 일괄 작업 바의 `복원`을 클릭한다
- **결과**:
  - `ADM-TRH-14.1` 성공한 첫째 항목은 목록과 선택에서 빠지고 실패한 둘째 항목은 선택된 채 남는다
  - `ADM-TRH-14.2` 부분 완료 요약 토스트(`1건 완료, 1건 실패`)가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRH-15</code></strong> <code>[story]</code> 일괄 영구 삭제 중 대상이 이미 사라져 실패하면 오류를 알리고 목록을 새로 고친다</summary>

- **전제**: 휴지통에 항목 둘이 있고 `trash.delete`가 `NOT_FOUND`로 실패하도록 설정되어 있다
- **행동**: 두 항목을 선택해 일괄 `영구 삭제` 확인 대화창을 승인한다
- **결과**:
  - `ADM-TRH-15.1` 일부가 이미 사라져 삭제하지 않았다는 오류 안내 토스트가 표시된다
  - `ADM-TRH-15.2` 실패 후 최신 상태를 반영하기 위해 `trash.list`가 다시 호출된다

</details>

<details>
<summary><strong><code>ADM-TRH-16</code></strong> <code>[story]</code> 쓰기 요청 진행 중에는 중복 클릭을 차단한다</summary>

- **전제**: 휴지통에 항목 둘이 있고 `trash.restore` 응답에 지연이 걸려 있다
- **행동**: 첫째 항목을 선택해 하단 일괄 작업 바의 `복원` 버튼을 지연 중 연속 두 번 클릭한다
- **결과**:
  - `ADM-TRH-16.1` 요청이 진행되는 동안 작업 버튼이 비활성화되어 연타해도 `trash.restore`는 한 번만 호출된다

</details>

<details>
<summary><strong><code>ADM-TRH-17</code></strong> <code>[story]</code> 종류 필터를 바꾸면 이전 선택이 초기화된다</summary>

- **전제**: 휴지통에 글과 미디어가 하나씩 있고 글을 체크해 하단 일괄 작업 바가 떠 있다
- **행동**: `종류` 열 헤더 필터에서 `미디어`를 선택한다
- **결과**:
  - `ADM-TRH-17.1` 필터 변경 즉시 선택이 초기화되어 하단 일괄 작업 바가 닫힌다

</details>

<details>
<summary><strong><code>ADM-TRH-18</code></strong> <code>[story]</code> Escape를 누르면 다중 선택이 해제된다</summary>

- **전제**: 휴지통에서 항목 하나가 체크되어 하단 일괄 작업 바가 떠 있다
- **행동**: `Escape`를 누른다
- **결과**:
  - `ADM-TRH-18.1` 선택이 해제되고 하단 일괄 작업 바가 닫힌다

</details>

---

<details>
<summary><strong><code>ADM-TRH-22</code></strong> <code>[story]</code> 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다</summary>

- **전제**: 같은 검색 · 필터 조건에서 `trash.list`의 정상 응답으로 휴지통 항목 목록이 표시되어 있다
- **행동**: 목록을 백그라운드에서 재조회하고 오류 응답이 도착한 뒤 오류 안내의 다시 시도를 눌러 변경된 정상 응답을 받는다
- **결과**:
  - `ADM-TRH-22.1` 실패 후에도 기존 목록의 휴지통 항목이 표시되며 초기 불러오기 오류 화면으로 덮이지 않으며 이전 목록임을 알리는 안내와 다시 시도를 표시한다
  - `ADM-TRH-22.2` 다시 시도는 실패한 목록 조회만 호출하며 변경된 정상 목록이 표시되고 안내가 사라진다

</details>

<details>
<summary><strong><code>ADM-TRH-23</code></strong> <code>[story]</code> 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다</summary>

- **전제**: 휴지통 목록에 항목 두 개가 표시되어 있다
- **행동**: 휴지통의 글을 복원한다. 서버는 변경을 성공시키고 뒤따르는 목록 재조회만 실패시키며, 사용자가 오류 안내의 다시 시도를 누르면 읽기에 성공한다
- **결과**:
  - `ADM-TRH-23.1` 서버의 변경은 성공했으며 기존 성공 결과를 유지하고, 이전 목록과 이전 목록임을 알리는 안내가 표시된다
  - `ADM-TRH-23.2` 다시 시도는 실패한 읽기만 다시 호출한다. 변경을 다시 실행하지 않으며, 복원한 글이 목록에서 사라지고 남은 항목이 표시되며 안내가 사라진다

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TRH-19</code></strong> <code>[unit]</code> 휴지통 목록에 종류 필터와 이름 검색을 적용한다</summary>

- **전제**: 이름이 있는 글(`old-notice`), 이름 없는 글(`name: null`), 폴더(`임시 폴더`), 미디어 파일(`Banner-Wide.png`)이 있다
- **행동**: `filterTrashItems`를 전체/공백 검색, 종류 `folder`, 앞뒤 공백이 있는 검색어 `"  banner  "`로 호출한다
- **결과**:
  - `ADM-TRH-19.1` `kind: "all"`과 공백 검색어이면 전체 네 항목을 돌려준다
  - `ADM-TRH-19.2` `kind: "folder"`이면 폴더 한 항목만 돌려준다
  - `ADM-TRH-19.3` 검색어 `"  banner  "`는 공백을 정리하고 대소문자를 가리지 않아 `Banner-Wide.png`만 돌려주며 `name: null` 항목은 제외한다

</details>

<details>
<summary><strong><code>ADM-TRH-20</code></strong> <code>[unit]</code> 휴지통 목록을 지운 날 또는 이름 기준으로 정렬한다</summary>

- **전제**: 서로 다른 `trashed_at`과 이름(`null` 및 숫자 포함 이름)을 가진 항목들이 있다
- **행동**: `sortTrashItems`를 `trashed_at`(`desc`/`asc`)과 `name`(`asc`/`desc`)으로 호출한다
- **결과**:
  - `ADM-TRH-20.1` `trashed_at` 내림차순(`desc`)은 최근 지운 항목부터, 오름차순(`asc`)은 오래된 항목부터 돌려준다
  - `ADM-TRH-20.2` `name` 정렬은 오름차순·내림차순 모두 `name`이 `null`이거나 공백인 항목을 항상 뒤(`NULLS LAST`)에 두고 나머지를 자연 정렬한다
  - `ADM-TRH-20.3` 입력 배열을 직접 변경하지 않는다

</details>

<details>
<summary><strong><code>ADM-TRH-21</code></strong> <code>[unit]</code> 일괄 복원 대상 항목을 지운 시각 최신순으로 정렬한다</summary>

- **전제**: 먼저 버린 글, 그 뒤에 버린 폴더, 폴더와 같은 시각에 버린 다른 글이 있다
- **행동**: `orderForRestore`를 호출한다
- **결과**:
  - `ADM-TRH-21.1` `trashed_at`이 가장 늦은 항목이 먼저 오고, 시각이 같으면 `folder` 항목이 글·파일보다 먼저 온다
  - `ADM-TRH-21.2` 입력 배열을 직접 변경하지 않는다

</details>
