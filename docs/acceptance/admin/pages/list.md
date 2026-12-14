# `pages/list/` (컬렉션 목록) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 1절·5절, [`docs/acceptance/core/entries.md`](../../core/entries.md) 2·4·5·6절, [`docs/acceptance/core/folders.md`](../../core/folders.md), [`docs/acceptance/core/trash.md`](../../core/trash.md), [`docs/acceptance/admin/README.md`](../README.md)와 확정된 `@monti-cms/ui` 목록 시안(`Overview/Screens · 목록`)을 바탕으로 정한 컬렉션 목록 화면의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 목록 조회 · 열 구성 | 스키마 기반 열(`상태` · `제목`/`이름` · 추가 필드 · `생성일`, 선택 열 `수정일`)과 1쪽 직속 하위 폴더 행(`제목` 열 정렬), 바닥글 범위를 표시한다 | 조회 지연 중 로딩 표시, 실패 시 오류 안내·재시도, 빈 컬렉션과 필터 결과 없음 구분 |
| 다국어 전환 · 필터 · 검색 | 다국어 사이트(`schema.locales.length > 1`)에서는 헤더 언어 선택기로 선택한 언어 기준(`fallback: true`, `draft: true`)으로 조회하며 번역이 없는 글도 원문 제목과 원문 언어 라벨(`[KO]`)로 함께 보여 준다. 헤더 상시 검색(200자 상한)은 컬렉션 전체에서 찾고, 열 헤더 필터(`상태` · `relation` · `select` · `boolean`)는 현재 폴더 안에서 걸어 표 위 활성 필터 바에 칩으로 보여 주며 개별 `×`와 `모두 지우기`로 되돌린다 | 단일 언어 사이트에서 언어 선택기·`미번역` 필터 숨김, 미번역 글에서 발행·발행 취소 제외, 단건 `{ eq }` / 다건 `{ in }` 구분, 검색·필터 활성 시 폴더 행 숨김, 공백 검색어 무시 |
| 보기 전환 · 정렬 · 페이지네이션 · 열 설정 | `목록(표)` ↔ `시트 그리드(4:3 종이 시트 + 폴더 실루엣)` 전환, 정렬 가능한 열 헤더 클릭으로 오름/내림차순(`생성일 ↓`) 전환, 페이지 이동·페이지 크기(기본 25, `localStorage`) 및 열 설정 팝오버(표시·숨김·위/아래 순서 이동·초기화, `localStorage`) 지원 | `제목`/`이름` 열 숨김 불가, 범위 밖 페이지 클램핑, 스키마에서 사라진 저장 열 자동 정리 |
| 단건 · 일괄 · 폴더 · 우클릭 액션 | 헤더 `+` 새 글 작성, 빈 영역 우클릭 `ContextMenu`로 새 글·템플릿(`templates.list`)·새 폴더(`folders.create`), 행·폴더 우클릭 `ContextMenu` 및 `…` 메뉴로 이름 변경(`folders.update`)·발행·발행 취소·복제·폴더 이동·휴지통 이동(`trash.move`)+되돌리기, 행 클릭 열기(미번역 행은 `untranslated: true` 포함), 하단 일괄 작업 바 제공 | 어느 언어라도 발행본이 있는 글·폴더 휴지통 이동 시 확인 다이얼로그, 일괄 대상 0편 시 버튼 비활성화, 서버 검증 거절(`BAD_REQUEST`·`CONFLICT`) 시 오류 토스트와 상태 보존, 공백 폴더명 거절, 쓰기 진행 중 중복 클릭 차단, 조회 조건·컬렉션 전환 시 선택·상태 초기화, `Escape` 닫기·선택 해제 |

> **공통 계약**:
> - **글 목록 조회**: 항상 작업본(`draft: true`) 기준이다. 다국어 사이트(`schema.locales.length > 1`)에서는 선택한 `locale`과 `fallback: true`를 함께 넘겨 번역이 없는 글도 목록에서 빠지지 않고 원문 제목과 원문 언어 라벨(`[KO]`)로 보이게 하고, 단일 언어 사이트(`schema.locales.length <= 1`)에서는 `fallback`을 생략한다. 헤더 언어 선택기와 미번역 라벨로 다국어 상태를 알리므로 표에 별도 `언어` 열은 두지 않는다. 바닥글 전체 수는 현재 조회의 `total`을 사용한다.
> - **폴더 출처와 규칙**: 폴더 행 · 브레드크럼 · 폴더 이동 대상 목록은 `folders.list({ scope: collection })`에서 읽고, 현재 폴더의 직속 하위 폴더(`parent_id === currentFolderId`)만 **1쪽**의 글 행 위에 체크박스 없이(`제목` 열 시작선 정렬) 표시한다. 시트 그리드 보기에서도 1쪽의 글 타일 앞에 폴더 실루엣 타일로 표시한다. 폴더 행은 바닥글 글 수(`total`)에 포함하지 않으며, 검색어나 필터가 활성화되면 폴더 행을 숨긴다. 열 헤더 필터는 현재 폴더(`folder_id`) 안에서 거르고, 검색어가 있을 때만 `folder_id`를 생략해 컬렉션 전체에서 찾는다.
> - **미번역 글 판정**: core `Entry`에는 `status` 필드가 없다. 선택한 언어가 `entry.locales`에 없는 글(`entry.locale !== selectedLocale`)은 화면 모델(`ADM-LST-24`)이 `"untranslated"`로 판정한다. 미번역 글을 클릭해 열 때는 `{ id, locale: selectedLocale, untranslated: true }`를 넘겨 편집기가 해당 언어 번역 시작 화면을 열 수 있게 하며, 우클릭/`…` 메뉴와 일괄 `발행`·`발행 취소` 대상에서는 제외한다(`ENT-PUB-10` · `ENT-UNPUB-5`).
> - **발행 · 휴지통 계약**: `entries.publish` · `entries.unpublish`는 항상 `locale: selectedLocale`을 함께 넘긴다. 발행 무결성 검증(필수 필드·슬러그·참조·본문)은 core에 맡기며 화면이 일부 필드만 미리 잘라 대체하지 않는다. 휴지통 이동 시 확인 다이얼로그 기준은 단건·일괄 모두 **`hasPublishedSelection`("어느 언어라도 `published` 또는 `changed`가 있음")**으로 통일한다(`TRH-RST-1`). 일괄 발행·발행 취소·휴지통은 core 단건 API를 글마다 한 번씩 호출하고 결과를 성공·실패 건수로 안내한다.
> - **필터 선택지 · 템플릿 출처**: `relation` 필터 선택지는 대상 컬렉션의 `entries.list({ collection: field.to, draft: true })`, `select`는 스키마 `options`, `boolean`은 예/아니오를 사용한다(`text` · `date` · `number` · `media` · `conditional`은 헤더 필터 팝오버 없음). 우클릭 `ContextMenu`의 템플릿 항목은 `templates.list({ collection })`에서 읽는다.
> - **개인 보기 설정 (`localStorage`)**: 페이지 크기와 보기 방식(`monti.admin.listView`, `{ pageSize: 25 | 50 | 100, view: "list" | "sheet" }`, 기본 `25` · `"list"`)과 컬렉션별 열 설정(`monti.admin.listColumns`, `{ order, hidden, widths }`)은 브라우저에만 저장한다.
> - **범위 밖 (core 미지원)**: `tags.png` 시안의 `글`(사용 수) 열과 일괄 `태그` 수정은 core 목록/일괄 수정 API가 제공하지 않으므로 이번 목록 범위에서 제외한다.
> - **시각 · 촉감 검증**: 세부 여백·정렬·타이포·모션 감각은 이 문서의 자동 테스트로 고정하지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

시각 배치는 `@monti-cms/ui` Storybook의 `Overview/Screens · 목록` 화면을 기준으로 하며, 각 구역의 역할은 아래와 같다(사이드바 · AI 런처는 `app/admin-frame.tsx` 소관).

- **상단 헤더 (`PageHeader`)**: 왼쪽에 컬렉션 이름(폴더가 있으면 `글 ▾` / 폴더 진입 시 `글 › 안내 ▾` 제목 드롭다운으로 바로 점프, 폴더 안에서 검색 중이면 `전체에서 검색` 안내), 오른쪽에 상시 검색칸, 다국어 사이트용 언어 선택기, `목록`/`시트` 보기 전환, `+ 새 글` 버튼을 둔다. AI 런처는 메인 카드 아래 하단 L0 유틸 바(`PageShell.bottomBar`)에 둔다.
- **본문 (표 · 시트 그리드)**: `목록` 보기에서는 열 헤더 필터(`상태`, 관계·선택지·불리언 필드)와 정렬(`생성일` 기본 내림차순, 선택 열 `수정일` 등), 필터 활성 시 헤더와 표 사이의 활성 필터 칩 바, 1쪽 폴더 행(체크박스 없이 제목 열에 정렬), 글 행, 열 설정 팝오버를 보여 준다. `시트` 보기에서는 상단 컴팩트 폴더 선반과 4:5 에디토리얼 문서 시트(커버 풀블리드 또는 미니어처 종이 미리보기, 바깥 아래에 제목 중앙정렬)를 보여 준다.
- **우클릭 `ContextMenu` · `…` 메뉴**: 빈 영역 우클릭으로 `새 글` · 템플릿 시작 · `새 폴더`를, 폴더/글 행이나 시트 타일 우클릭 및 `…` 버튼으로 단건 액션을 연다.
- **하단 일괄 작업 바 (`PageShell.floatingBar`)**: 글을 1편 이상 선택하면 본문 하단 중앙에 `폴더로 옮기기` · `발행` · `발행 취소` · `휴지통으로` · 선택 해제 막대를 띄운다.
- **바닥글 (`PageFooter`)**: 왼쪽에 현재 범위(`1–16 / 16편`)와 페이지 크기 선택(`25개씩`), 오른쪽에 활성 필터가 있을 때 `필터 N개 · 모두 지우기`와 2쪽 이상일 때 이전/다음 페이지 이동 버튼을 둔다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-LST-1</code></strong> <code>[story]</code> 다국어 사이트 기본 목록에서 스키마 열과 폴더 행, 언어 선택기, 바닥글 범위를 표시한다</summary>

- **전제**: 다국어(`ko`, `en`, `ja`, `de`) 사이트에 `title` · `tags` · `series` 필드를 정의한 `posts` 컬렉션, 최상위 하위 폴더(`안내`, `소식`), 루트 글 10편(제목이 있는 글, 제목이 비어 있는 글 포함)이 있다
- **행동**: `posts` 컬렉션 목록을 연다
- **결과**:
  - `ADM-LST-1.1` 헤더에 컬렉션 이름(`글`)과 언어 선택기(기본값 `ko`)가 표시된다
  - `ADM-LST-1.2` 글 행 위에 `folders.list({ scope: "posts" })`의 루트 직속 하위 폴더(`안내`, `소식`)가 체크박스 없이 표시된다
  - `ADM-LST-1.3` 표에 스키마 정의에 따라 동적으로 도출된 열(`상태` · `제목` · `태그` · `시리즈` · `생성일`)이 서고 별도 `언어` 열은 표시되지 않으며, 제목이 빈 글은 `제목 없음`으로 표시된다
  - `ADM-LST-1.4` 바닥글에 현재 범위와 전체 글 수(`1–10 / 10편`, 폴더 행 제외)가 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-2</code></strong> <code>[story]</code> 단일 언어 사이트의 짧은 컬렉션에서는 스키마에 맞는 열을 세우고 언어 선택기와 미번역 필터를 숨긴다</summary>

- **전제**: 단일 언어(`ko`) 사이트에 `body`가 없고 `name` 필드만 가진 `tags` 컬렉션과 글 8편이 있다
- **행동**: `tags` 컬렉션 목록을 연다
- **결과**:
  - `ADM-LST-2.1` 표에 `상태` · `이름` · `주소` · `생성일` 열이 표시된다
  - `ADM-LST-2.2` 헤더의 언어 선택기가 숨겨지고 `상태` 필터 팝오버에 `미번역` 선택지가 나타나지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-3</code></strong> <code>[story]</code> 언어를 바꾸면 해당 언어 기준 목록으로 전환하고 번역이 없는 글은 미번역으로 구분한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 `en`이 발행된 글, `en`이 초안인 글, `ko`만 있고 `en`이 없는 미번역 글이 있다
- **행동**: 헤더의 언어 선택기에서 `en`을 고르고 미번역 글의 `…` 메뉴를 확인한 뒤, `상태` 열 헤더 팝오버에서 `미번역` 필터를 선택한다
- **결과**:
  - `ADM-LST-3.1` `en` 전환 시 `en` 번역본이 있는 글은 `en`의 상태(`발행됨` · `초안`)로, `en`이 없는 글은 `미번역` 상태와 원문 제목·제목 옆 원문 언어 라벨(`KO`)로 표시된다
  - `ADM-LST-3.2` 미번역 글의 `…` 메뉴에는 `발행`과 `발행 취소`가 표시되지 않는다
  - `ADM-LST-3.3` `상태` 필터에서 `미번역`을 고르면 `en` 번역이 없는 미번역 글만 남는다

</details>

<details>
<summary><strong><code>ADM-LST-4</code></strong> <code>[story]</code> 폴더 행과 헤더 브레드크럼·폴더 선택기로 폴더 안팎을 오간다</summary>

- **전제**: `posts` 컬렉션에 최상위 폴더 `안내` · `소식`, 하위 폴더 `국내`(부모 `안내`), 루트 글과 각 폴더 직속 글이 있다
- **행동**: 루트 목록에서 `안내` 폴더 행을 클릭해 진입한 뒤, 헤더 왼쪽 폴더 제목 드롭다운(`안내 ▾`)에서 `소식`을 골라 바로 이동하고, 이어서 브레드크럼의 컬렉션 루트(`글`)를 클릭한다
- **결과**:
  - `ADM-LST-4.1` `안내` 폴더 진입 시 직속 하위 폴더(`국내`)와 `안내` 직속 글만 표시되고, 헤더 왼쪽에 `글 › 안내 ▾` 브레드크럼이 나타난다
  - `ADM-LST-4.2` 폴더 제목 드롭다운에서 `소식`을 고르면 루트를 거치지 않고 곧바로 `소식` 폴더(`글 › 소식 ▾`)의 글 목록으로 전환된다
  - `ADM-LST-4.3` 브레드크럼의 `글` 클릭 시 루트 폴더 행(`안내`, `소식`)과 루트 글이 다시 표시되고 브레드크럼이 닫혀 `글 ▾`로 돌아온다

</details>

<details>
<summary><strong><code>ADM-LST-5</code></strong> <code>[story]</code> 검색어와 열 헤더 필터로 컬렉션 전체에서 글을 거르고 개별 해제와 모두 지우기로 되돌린다</summary>

- **전제**: `posts` 컬렉션에 폴더와 초안·발행됨 글, 서로 다른 태그(`many: true`)와 시리즈(단건)를 가진 글이 루트와 폴더 안에 걸쳐 여러 편 있다
- **행동**: 검색창에 검색어를 입력하고 `Enter`로 실행한 뒤, `상태` 열 팝오버에서 `초안`, `태그` 열 팝오버에서 특정 태그, `시리즈` 열 팝오버에서 특정 시리즈를 고른 다음, 상태 필터 칩의 `×`와 바닥글의 `모두 지우기`를 차례로 누른다
- **결과**:
  - `ADM-LST-5.1` 검색어 실행 시 폴더 행이 숨겨지고 폴더 안의 글을 포함해 컬렉션 전체에서 일치하는 글만 표시된다
  - `ADM-LST-5.2` `상태` · `태그` · `시리즈` 필터를 걸면 표 위의 활성 필터 바에 각 필터 칩(선택한 모든 값 표시)과 `×` 해제 버튼·`모두 지우기` 버튼이 표시되고, 바닥글에 활성 필터 수가 나타난다
  - `ADM-LST-5.3` 상태 칩의 `×`를 누르면 상태 필터만 풀리고 나머지 필터는 유지된다
  - `ADM-LST-5.4` `모두 지우기`를 누르면 남은 필터와 검색어가 모두 풀리고 폴더 행과 전체 루트 목록이 돌아온다

</details>

<details>
<summary><strong><code>ADM-LST-6</code></strong> <code>[story]</code> 페이지 이동·페이지 크기 변경·정렬과 목록/시트 보기 전환으로 목록을 탐색한다</summary>

- **전제**: `posts` 컬렉션 루트에 글 30편과 폴더 2개가 있고 기본 페이지 크기는 `25`, 기본 보기 방식은 `목록(list)`이다
- **행동**: 다음 페이지(2쪽)로 이동한 뒤, `생성일` 헤더를 눌러 오름차순(`↑`)으로 바꾸고, `제목` 헤더를 눌러 제목 오름차순으로 바꾼 다음, 페이지 크기를 `50개씩`으로 바꾸고 헤더 보기 알약에서 `시트 보기`로 전환한다
- **결과**:
  - `ADM-LST-6.1` 2쪽 이동 시 바닥글 범위가 `26–30 / 30편`으로 바뀌고 폴더 행은 2쪽에 표시되지 않는다
  - `ADM-LST-6.2` 2쪽에서 `생성일` 헤더 클릭 시 1쪽(`1–25 / 30편`)으로 돌아오며 오름차순(`↑`)으로 정렬된다
  - `ADM-LST-6.3` `제목` 헤더 클릭 시 제목 오름차순(`↑`)으로 정렬되어 행 순서가 바뀐다
  - `ADM-LST-6.4` 페이지 크기를 `50개씩`으로 바꾸면 30편이 한 쪽(`1–30 / 30편`)에 표시되고 `localStorage`의 `monti.admin.listView`에 `pageSize: 50`이 저장된다
  - `ADM-LST-6.5` `시트 보기` 전환 시 상단 1쪽 폴더 타일과 에디토리얼 문서 시트 타일(커버 풀블리드 또는 미니어처 문서 미리보기, 바깥에 제목 중앙정렬)이 표시되고 `monti.admin.listView`에 `view: "sheet"`가 저장된다

</details>

<details>
<summary><strong><code>ADM-LST-7</code></strong> <code>[story]</code> 열 설정 팝오버로 열의 표시·숨김·순서·초기화를 바꾸고 브라우저에 기억한다</summary>

- **전제**: `posts` 컬렉션 목록이 기본 열 구성(`상태` · `제목` · `태그` · `시리즈` · `생성일`)으로 열려 있다
- **행동**: 표 헤더 우측의 열 설정 버튼을 열어 `태그` 열을 숨기고 `시리즈` 열의 위로 이동 버튼을 눌러 순서를 앞당긴 뒤, `초기화` 버튼을 누른다
- **결과**:
  - `ADM-LST-7.1` `제목` 열은 숨김 토글이 비활성화되어 숨길 수 없다
  - `ADM-LST-7.2` `태그` 숨김과 `시리즈` 순서 이동이 표 헤더에 즉시 반영되고 `localStorage`의 `monti.admin.listColumns`의 `posts` 항목에 저장된다
  - `ADM-LST-7.3` `초기화` 클릭 시 `태그` 열과 기본 열 순서가 복원된다

</details>

<details>
<summary><strong><code>ADM-LST-8</code></strong> <code>[story]</code> 헤더 `+` 버튼과 우클릭 ContextMenu로 새 글·템플릿 시작과 폴더 생성·이름 변경·휴지통 이동을 실행한다</summary>

- **전제**: `posts` 컬렉션에 템플릿(`공지 틀`)과 기존 폴더(`안내`)가 있고 새 글 이동 콜백(`onCreateEntry`)이 연결되어 있다
- **행동**: 헤더의 `+` 버튼을 누르고, 목록 영역 우클릭 `ContextMenu`에서 `공지 틀로 시작하기`와 `새 폴더`를 차례로 실행해 `  임시 폴더  `를 만든 뒤, 생성된 폴더를 우클릭해 이름을 `보관함`으로 바꾸고 `휴지통으로`를 확인 다이얼로그로 확정한다
- **결과**:
  - `ADM-LST-8.1` 헤더 `+` 클릭 시 현재 컬렉션·폴더·선택 언어로 `onCreateEntry`가 호출되고, 우클릭 `ContextMenu`의 `공지 틀로 시작하기` 클릭 시 `templateId`가 함께 전달된다
  - `ADM-LST-8.2` 우클릭 `ContextMenu`의 `새 폴더` 제출 시 앞뒤 공백을 제거한 `folders.create({ scope: "posts", name: "임시 폴더", parent_id: null })`이 호출되어 `임시 폴더` 행이 추가된다
  - `ADM-LST-8.3` 폴더 우클릭 `이름 바꾸기` 제출 시 `folders.update({ id, name: "보관함" })`이 호출되어 행 이름이 `보관함`으로 바뀐다
  - `ADM-LST-8.4` 폴더 `휴지통으로` 확인 시 `trash.move({ id })`가 호출되어 폴더 행이 목록에서 사라진다

</details>

<details>
<summary><strong><code>ADM-LST-9</code></strong> <code>[story]</code> 행 클릭으로 일반·미번역 글을 열고 우클릭·더보기 메뉴로 상태별 발행과 발행 취소를 실행한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 `en` 기준 `초안` 글, `발행됨` 글, `바뀜` 글, `미번역` 글이 각각 한 편씩 있고 `onOpenEntry` 콜백이 연결되어 있다
- **행동**: 언어 선택기를 `en`으로 바꾼 뒤 `초안` 글과 `미번역` 글 행을 각각 클릭하고, 이어서 `초안` 글은 우클릭 `ContextMenu`로 `발행`, `발행됨` 글은 `…` 메뉴로 `발행 취소`를 눌러 확인 다이얼로그를 확정하고, `바뀜` 글은 메뉴 항목 구성을 확인한다
- **결과**:
  - `ADM-LST-9.1` 일반 행 클릭 시 `{ id, locale: "en", untranslated: false }`로, 미번역 행 클릭 시 `{ id, locale: "en", untranslated: true }`로 `onOpenEntry`가 호출된다
  - `ADM-LST-9.2` 우클릭·`…` 메뉴에 `초안`은 `발행`만, `발행됨`은 `발행 취소`만, `바뀜`은 `발행`과 `발행 취소`가 모두 표시된다
  - `ADM-LST-9.3` `초안` 글 `발행` 실행 시 `entries.publish({ id, locale: "en" })`로 상태가 `발행됨`으로 바뀌고, `발행됨` 글 `발행 취소`는 확인 다이얼로그를 거친 뒤 `entries.unpublish({ id, locale: "en" })`로 상태가 `초안`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-LST-10</code></strong> <code>[story]</code> 더보기 메뉴와 드래그 앤 드롭으로 글 복제 및 글·폴더 이동을 실행한다</summary>

- **전제**: `posts` 컬렉션 루트에 서로 다른 글 `글 A` · `글 B` · `글 C`와 폴더 `안내` · `소식` · `메모`가 있다
- **행동**: `글 A`의 `…` 메뉴에서 `복제`를 실행하고, `글 B`의 `…` 메뉴에서 `폴더로 옮기기` → `안내`를 실행한 뒤, `글 C` 행을 `안내` 폴더 행 위에 드래그 앤 드롭하고, `소식` 폴더는 `…` 메뉴 `폴더로 옮기기` → `안내`로, `메모` 폴더는 `안내` 폴더 행 위로 드래그 앤 드롭한다
- **결과**:
  - `ADM-LST-10.1` `복제` 실행 시 `entries.duplicate({ id })`가 호출되어 복제 글이 목록에 추가된다
  - `ADM-LST-10.2` `폴더로 옮기기` 실행 시 `entries.update({ id, folder_id })`가 호출되어 `글 B`가 현재 루트 목록에서 빠진다
  - `ADM-LST-10.3` 글 행(또는 시트 타일)을 폴더 행(또는 폴더 타일)에 드래그 앤 드롭하면 `entries.update({ id, folder_id })`(다중 선택 중 선택 항목을 끌면 `ids` 일괄 이동)가 호출되어 `글 C`가 현재 루트 목록에서 빠진다
  - `ADM-LST-10.4` 폴더의 `…`·우클릭 메뉴 `폴더로 옮기기`(자기 자신·하위 폴더 선택 불가) 또는 폴더 행·타일 드래그 앤 드롭으로 다른 폴더 안에 넣으면 `folders.update({ id, parent_id })`가 호출되어 현재 루트 목록에서 빠진다

</details>

<details>
<summary><strong><code>ADM-LST-11</code></strong> <code>[story]</code> 글 휴지통 이동 시 발행본 유무에 따라 즉시 이동·되돌리기와 확인 다이얼로그를 구분한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 모든 언어가 초안뿐인 글(`순수 초안`)과, `en`은 초안이지만 `ko`가 발행된 글(`타언어 발행 글`)이 있다
- **행동**: `en` 보기에서 `순수 초안`의 `…` 메뉴 `휴지통으로`를 눌러 이동한 뒤 토스트의 `되돌리기`를 누르고, 이어서 `타언어 발행 글`의 `…` 메뉴 `휴지통으로`를 눌러 확인 다이얼로그를 확정한다
- **결과**:
  - `ADM-LST-11.1` `순수 초안`은 확인 다이얼로그 없이 즉시 `trash.move({ id })`로 목록에서 사라지고 `되돌리기` 토스트가 표시된다
  - `ADM-LST-11.2` `되돌리기` 클릭 시 `trash.restore({ id })`로 `순수 초안`이 목록에 복원된다
  - `ADM-LST-11.3` `타언어 발행 글`은 현재 언어가 `초안`이어도 다른 언어 발행본이 있으므로 확인 다이얼로그가 먼저 열리고, 확인을 눌러야 `trash.move({ id })`로 목록에서 사라진다

</details>

<details>
<summary><strong><code>ADM-LST-12</code></strong> <code>[story]</code> 여러 글을 골라 일괄 폴더 이동·발행·발행 취소·휴지통 이동과 선택 해제를 수행한다</summary>

- **전제**: `posts` 컬렉션 루트에 초안 글 3편, 발행된 글 2편, 폴더 `안내`가 있다
- **행동**: 초안 글 2편을 선택해 일괄 `발행` → 다시 선택해 일괄 `발행 취소`(확인 다이얼로그 확정) → 일괄 `폴더로 옮기기`(`안내`)를 실행하고, 남은 초안 1편과 발행 글 1편을 선택해 일괄 `휴지통으로`를 확인 다이얼로그로 확정한 뒤, 헤더 전체 선택 체크박스와 `고르기 풀기`로 선택을 토글한다
- **결과**:
  - `ADM-LST-12.1` 일부 글 선택 시 헤더 체크박스가 부분 선택(`indeterminate`) 상태가 되고 하단에 `2개 선택` 일괄 작업 바가 표시되며, 대상이 없는 액션 버튼(`초안만 선택 시 발행 취소`)은 비활성화된다
  - `ADM-LST-12.2` 일괄 `발행`과 확인 다이얼로그를 거친 일괄 `발행 취소`가 각 글에 현재 선택 언어로 호출되어 상태가 갱신되고 완료 후 선택이 해제된다
  - `ADM-LST-12.3` 일괄 `폴더로 옮기기` 실행 시 `entries.update({ ids, folder_id })`가 호출되어 루트 목록에서 빠지고 선택이 해제된다
  - `ADM-LST-12.4` 발행본이 있는 글이 포함된 일괄 `휴지통으로`는 확인 다이얼로그를 거친 뒤 각 글에 `trash.move({ id })`를 호출한다
  - `ADM-LST-12.5` 헤더 전체 선택 체크박스로 현재 페이지의 모든 글 행을 선택하고, `고르기 풀기`로 선택을 모두 해제한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-LST-13</code></strong> <code>[story]</code> 조회 응답 지연 중 로딩 상태를 보여 주고 응답 도착 후 목록으로 전환한다</summary>

- **전제**: `entries.list` 응답이 지연(`delayMs`)되도록 설정된 클라이언트가 있다
- **행동**: `posts` 컬렉션 목록을 열어 응답 전후 화면을 확인한다
- **결과**:
  - `ADM-LST-13.1` 응답 도착 전 로딩 표시가 나타난다
  - `ADM-LST-13.2` 응답 도착 후 정상 목록과 바닥글 범위로 전환된다

</details>

<details>
<summary><strong><code>ADM-LST-14</code></strong> <code>[story]</code> 목록 조회가 실패하면 오류를 안내하고 다시 시도로 복구한다</summary>

- **전제**: 첫 번째 `entries.list` 호출은 오류를 반환하고 재시도 호출은 정상 목록을 반환하는 클라이언트가 있다
- **행동**: 목록을 열어 오류 안내를 확인한 뒤 `다시 시도` 버튼을 누른다
- **결과**:
  - `ADM-LST-14.1` 조회 실패 시 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-LST-14.2` `다시 시도` 클릭 시 `entries.list`를 다시 호출해 정상 목록으로 복구한다

</details>

<details>
<summary><strong><code>ADM-LST-15</code></strong> <code>[story]</code> 비어 있는 컬렉션에서는 빈 상태 안내와 새 글 작성 행동을 보여 준다</summary>

- **전제**: 글과 폴더가 하나도 없는 빈 `posts` 컬렉션이 있다
- **행동**: 빈 `posts` 컬렉션 목록을 열고 빈 상태의 새 글 버튼을 클릭한다
- **결과**:
  - `ADM-LST-15.1` 빈 상태 안내와 새 글 작성 버튼이 표시된다
  - `ADM-LST-15.2` 빈 상태의 새 글 작성 버튼 클릭 시 `onCreateEntry`가 호출된다

</details>

<details>
<summary><strong><code>ADM-LST-16</code></strong> <code>[story]</code> 검색·필터 결과가 없으면 결과 없음 안내를 보여 주고 필터 지우기로 복구한다</summary>

- **전제**: 글이 여러 편 있는 `posts` 컬렉션이 있다
- **행동**: 어떤 글과도 일치하지 않는 검색어를 입력하고 `Enter`로 실행한 뒤 `필터 지우기` 버튼을 누른다
- **결과**:
  - `ADM-LST-16.1` 빈 컬렉션과 구분되는 결과 없음 안내와 `필터 지우기` 버튼이 표시된다
  - `ADM-LST-16.2` `필터 지우기` 클릭 시 검색어가 비워지고 원래 글 목록이 복구된다

</details>

<details>
<summary><strong><code>ADM-LST-17</code></strong> <code>[story]</code> 서버가 단건·일괄 발행을 거절하면 오류와 성공·실패 건수를 안내하고 상태를 보존한다</summary>

- **전제**: 특정 초안 글(`필수값 누락 글`)에 대한 `entries.publish`만 `BAD_REQUEST`로 거절하고 다른 초안 글은 성공하는 클라이언트가 있다
- **행동**: `필수값 누락 글`에 단건 `발행`을 실행하고, 이어서 정상 초안 글과 `필수값 누락 글` 2편을 함께 골라 일괄 `발행`을 실행한다
- **결과**:
  - `ADM-LST-17.1` 단건 발행이 `BAD_REQUEST`로 거절되면 오류 토스트가 표시되고 글의 상태는 `초안` 그대로 유지된다
  - `ADM-LST-17.2` 일괄 발행에서 일부 글만 거절되면 성공 건수(1건)와 실패 건수(1건)가 함께 안내되고 성공한 글만 `발행됨`으로 갱신된다

</details>

<details>
<summary><strong><code>ADM-LST-18</code></strong> <code>[story]</code> 폴더 생성·이름 변경에서 공백 입력을 거절하고 이름 중복 충돌 시 다이얼로그를 유지한다</summary>

- **전제**: `posts` 컬렉션 루트에 기존 폴더 `안내`가 있고, 같은 위치에 같은 이름으로 `folders.create` 시 `CONFLICT`를 반환하는 클라이언트가 있다
- **행동**: 새 폴더 다이얼로그에 공백만 입력해 제출한 뒤, 기존 폴더와 같은 `안내`를 입력해 제출하고, 이어서 `안내` 폴더의 이름 변경 다이얼로그에 공백만 입력해 제출한다
- **결과**:
  - `ADM-LST-18.1` 새 폴더 이름에 공백만 넣고 제출하면 `folders.create`가 호출되지 않고 입력 오류 안내가 표시된다
  - `ADM-LST-18.2` 중복 이름 `안내`로 제출해 `CONFLICT`가 돌아오면 오류 안내가 표시되고 다이얼로그가 열린 채 유지된다
  - `ADM-LST-18.3` 폴더 이름 변경에 공백만 넣고 제출하면 `folders.update`가 호출되지 않고 입력 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-19</code></strong> <code>[story]</code> 쓰기 요청 진행 중 중복 클릭을 차단한다</summary>

- **전제**: `folders.create` 응답에 지연이 걸려 있는 클라이언트가 있다
- **행동**: 새 폴더 다이얼로그에 이름을 입력하고 제출 버튼을 지연 중 연속 두 번 클릭한다
- **결과**:
  - `ADM-LST-19.1` 요청이 진행되는 동안 제출 버튼이 비활성화되어 연타해도 `folders.create`는 한 번만 호출된다

</details>

<details>
<summary><strong><code>ADM-LST-20</code></strong> <code>[story]</code> 조회 조건이나 컬렉션이 바뀌면 선택과 페이지를 초기화한다</summary>

- **전제**: 다국어 사이트의 `posts` 컬렉션(루트 글 30편, 폴더 `안내`)과 `tags` 컬렉션이 있다
- **행동**: 1쪽에서 글을 선택한 뒤 폴더 진입 → 루트 복귀 → 2쪽 이동 후 글 선택 → 언어 전환 → 다시 글 선택 후 검색어 실행 → 컬렉션(`tags`) 전환을 차례로 수행한다
- **결과**:
  - `ADM-LST-20.1` 폴더 진입 · 언어 전환 · 검색어 실행 · 페이지 이동 시 기존 체크박스 선택이 모두 초기화되고 일괄 작업 바가 닫힌다
  - `ADM-LST-20.2` 2쪽에서 언어 전환 · 검색어 실행 시 페이지가 1쪽으로 초기화된다
  - `ADM-LST-20.3` `tags` 컬렉션으로 전환 시 기존 폴더 · 검색어 · 필터 · 정렬 · 선택 · 페이지가 모두 초기화된다

</details>

<details>
<summary><strong><code>ADM-LST-21</code></strong> <code>[story]</code> 팝오버·확인 다이얼로그·선택 상태를 Escape 키로 닫고 해제한다</summary>

- **전제**: `posts` 컬렉션 목록에 발행된 글이 있다
- **행동**: `상태` 필터 팝오버를 열어 `Escape`를 누르고, 발행된 글 휴지통 확인 다이얼로그를 열어 `Escape`를 누른 뒤, 글 체크박스를 선택한 상태에서 `Escape`를 누른다
- **결과**:
  - `ADM-LST-21.1` `상태` 필터 팝오버가 `Escape`로 닫힌다
  - `ADM-LST-21.2` 발행된 글 휴지통 확인 다이얼로그가 `Escape`로 취소·닫히며 `trash.move`는 호출되지 않는다
  - `ADM-LST-21.3` 글이 선택된 상태에서 `Escape`를 누르면 선택이 모두 해제되고 일괄 작업 바가 닫힌다

</details>

---

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-LST-22</code></strong> <code>[unit]</code> 스키마로 컬렉션의 기본 열 목록과 정렬·필터 가능 여부를 결정한다</summary>

- **전제**: `body: true`이고 `title` · `summary` · `cover(media)` · `tags(relation many)` · `series(relation)` 필드를 가진 `posts` 스키마와, `body`가 없고 `name` 필드만 가진 `tags` 스키마, 그리고 `conditional` · `select` · `number` · `boolean` 필드를 가진 커스텀 스키마가 있다
- **행동**: 각 컬렉션 스키마로 기본 열 목록 계산 함수를 호출한다
- **결과**:
  - `ADM-LST-22.1` 모든 컬렉션에 `status`(필터 가능, 정렬 불가)와 대표 제목 열(`title` 또는 `name`, 숨김 불가·정렬 가능), 기본 표시 `created_at`(정렬 가능)과 선택 표시 `updated_at`(정렬 가능)이 포함되며 별도 `locales` 열은 포함하지 않는다
  - `ADM-LST-22.2` `posts`에서는 `media` 필드는 기본 열에서 제외되고 `tags` · `series`(필터 가능, 정렬 불가)가 포함된다
  - `ADM-LST-22.3` `body`가 없고 추가 스칼라/관계 필드가 없는 `tags`에서는 `slug`(정렬 가능)가 기본 열에 포함된다
  - `ADM-LST-22.4` `conditional` 필드는 기본 열·필터·정렬 대상에서 제외되고, `select` · `boolean`은 필터·정렬 가능(`many: true` `select`는 필터만 가능), `number` · `date` · `text`는 정렬 가능(헤더 필터 없음)으로 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-23</code></strong> <code>[unit]</code> 저장된 열 설정을 스키마 변경과 합쳐 보이는 열 순서와 숨김을 계산한다</summary>

- **전제**: 기본 열 목록(`status`, `title`, `tags`, `series`, `created_at`)과, 삭제된 열 키(`obsolete`)·새로 추가된 열(`series` 누락)·숨김 불가 열(`title`)이 섞여 저장된 사용자 열 설정이 있다
- **행동**: 열 설정 병합, 열 숨김 토글, 열 순서 이동 함수를 호출한다
- **결과**:
  - `ADM-LST-23.1` 스키마에서 사라진 `obsolete` 키는 버려지고, 저장 순서에 없던 새 열 `series`는 기본 순서로 뒤에 붙는다
  - `ADM-LST-23.2` `hidden`에 `title`이 들어 있더라도 숨김 불가 열은 항상 보이는 열에 남고, `toggleColumn`으로 숨기려 해도 변화가 없다
  - `ADM-LST-23.3` `moveColumn`으로 열을 앞·뒤로 옮기면 순서가 바뀌고, 첫 번째 앞이나 마지막 뒤로의 경계 밖 이동은 무시한다

</details>

<details>
<summary><strong><code>ADM-LST-24</code></strong> <code>[unit]</code> 선택 언어 기준으로 행 상태·다건 값 표시를 계산한다</summary>

- **전제**: `locales`가 `{ ko: "published", en: "changed", ja: "draft", de: "published" }`인 글과 `{ ko: "draft" }`만 있는 글, 태그 이름 5개를 가진 글이 있다
- **행동**: 선택 언어별 행 상태 판정과 다건 값 요약 함수를 호출한다
- **결과**:
  - `ADM-LST-24.1` 선택 언어가 `entry.locales`에 있으면 해당 상태(`"published"` · `"changed"` · `"draft"`)와 `isFallback: false`를 돌려준다
  - `ADM-LST-24.2` 선택 언어(`en`)가 `entry.locales`에 없으면 상태 `"untranslated"`, `isFallback: true`, 원문 언어 `entry.source_locale`을 돌려준다
  - `ADM-LST-24.3` 다건 관계·선택지 값 요약은 최대 2개까지 쉼표로 잇고 남는 개수는 `+N`으로 줄인다

</details>

<details>
<summary><strong><code>ADM-LST-25</code></strong> <code>[unit]</code> 목록 화면 상태에서 core entries.list 입력 파라미터를 조립한다</summary>

- **전제**: 컬렉션, 선택 언어, 현재 폴더 ID(루트 `null` 또는 폴더 ID), 검색어, 상태 필터, 단건(`series`)·다건(`tags`) 필드 필터, 정렬, 페이지, 페이지 크기, 사이트 다국어 정보가 있다
- **행동**: 루트 기본 조회, 루트·폴더 안 검색/필터 조회, 다국어 사이트 조회, 단일 언어 사이트 조회 조합으로 쿼리 빌더를 호출한다
- **결과**:
  - `ADM-LST-25.1` 항상 `draft: true`를 포함하고 `limit`과 `offset = (page - 1) * pageSize`를 계산한다
  - `ADM-LST-25.2` 다국어 사이트(`locales.length > 1`)에서는 `locale`과 `fallback: true`를 함께 넘기고, 단일 언어 사이트에서는 `fallback`을 생략한다
  - `ADM-LST-25.3` 검색어가 없으면 열 필터 여부와 무관하게 `folder_id`로 현재 폴더(`null` 또는 폴더 ID)를 넘겨 현재 폴더 안에서 조회하고, 검색어가 있으면 위치와 무관하게 `folder_id`를 생략해 컬렉션 전체에서 찾는다
  - `ADM-LST-25.4` `where`에서 단건 필드는 `{ eq }`로, 다건 필드(`many: true`)는 `{ in: [...] }`로 조립하고 `publication` · `search`(앞뒤 공백 제거) · `sort` · `order`를 core 계약 모양에 맞게 채운다

</details>

<details>
<summary><strong><code>ADM-LST-26</code></strong> <code>[unit]</code> 선택 집합으로부터 헤더 체크 상태와 일괄 작업 대상을 계산한다</summary>

- **전제**: 현재 페이지 글 4편(선택 언어 기준 초안 1편, 발행됨 1편, 바뀜 1편, 미번역 1편)과 빈 선택·일부 선택·전체 선택 상태가 있다
- **행동**: 헤더 체크 상태, 발행본 포함 여부, 일괄 발행·일괄 발행 취소 대상 계산 함수를 호출한다
- **결과**:
  - `ADM-LST-26.1` 현재 페이지 글 기준 선택 수가 0이면 `"none"`, 일부면 `"some"`, 전부면 `"all"`을 돌려준다
  - `ADM-LST-26.2` 선택된 글 중 어느 언어라도 `"published"` 또는 `"changed"`가 있으면 `hasPublishedSelection`이 `true`, 모두 `"draft"`뿐이면 `false`이다
  - `ADM-LST-26.3` 일괄 발행 대상은 선택 언어의 상태가 `"draft"` 또는 `"changed"`인 글만 추린다(미번역·이미 발행됨 제외)
  - `ADM-LST-26.4` 일괄 발행 취소 대상은 선택 언어의 상태가 `"published"` 또는 `"changed"`인 글만 추린다(미번역·초안 제외)

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-LST-27</code></strong> <code>[unit]</code> 범위 밖 페이지와 공백·길이 초과 검색어를 안전하게 정규화한다</summary>

- **전제**: `total: 0`과 `total: 40`, `pageSize: 25`, `page: 0` · `page: 99`, 공백만 있는 검색어 `"   "`, 205자 검색어가 있다
- **행동**: 페이지 범위 클램핑과 검색어 정규화 함수를 호출한다
- **결과**:
  - `ADM-LST-27.1` `page < 1`은 `1`로, 전체 페이지 수를 넘는 `page: 99`는 마지막 페이지(`2`)로 클램핑하고, `total: 0`일 때는 범위 `{ from: 0, to: 0, totalPages: 1 }`을 돌려준다
  - `ADM-LST-27.2` 공백만 있는 검색어는 `search` 키를 생략한다
  - `ADM-LST-27.3` 200자를 넘는 검색어는 앞 200자로 잘라 core `searchInput` 상한을 넘지 않게 한다

</details>
