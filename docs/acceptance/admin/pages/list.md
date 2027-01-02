# `pages/list/` (컬렉션 목록) 인수 조건

[`docs/refactor/admin.md`](../../../refactor/admin.md) 1절·5절, [`docs/acceptance/core/entries.md`](../../core/entries.md) 2·4·5·6절, [`docs/acceptance/core/folders.md`](../../core/folders.md), [`docs/acceptance/core/trash.md`](../../core/trash.md), [`docs/acceptance/admin/README.md`](../README.md)와 확정된 `@monti-cms/ui` 목록 시안(`Overview/Screens · 목록`)을 바탕으로 정한 컬렉션 목록 화면의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 목록 조회 · 열 구성 · 이어 불러오기 · 상태 줄 | 스키마 기반 열(`제목`/`이름` · `상태` · 추가 필드 · `생성일`, 선택 열 `수정일`)과 표 열 문법을 따르는 상단 직속 하위 폴더 행, 스크롤 선제 이어 불러오기(`50`편 묶음), 하단 상태 줄(`StatusBar`)의 언어 메뉴 · 플러그인 단추를 표시한다 | 조회 지연 중 로딩 표시, 첫 조회·추가 묶음 실패 시 오류 안내·다시 시도(기존 목록 보존), 이어 불러온 묶음 중복 ID 제거, 빈 컬렉션과 필터 결과 없음 구분 |
| 다국어 전환 · 원문 바뀜 · 필터 · 검색 | 다국어 사이트(`schema.locales.length > 1`)에서는 하단 상태 줄의 언어 메뉴로 선택한 언어 기준(`fallback: true`, `draft: true`)으로 조회해 미번역 글은 원문 제목·원문 언어 라벨(`ko`, 상자 없는 글자)로, 원문이 바뀐 번역 글(`outdated_count > 0`)은 표 `상태` 열과 시트 상태 줄에 `원문 바뀜`을 함께 표시해 구분한다. 헤더 상시 검색(200자 상한)은 컬렉션 전체에서 찾고, 열 헤더 필터(`상태` — `body: false`는 `공개됨` · `relation` · `select` · `boolean`)는 현재 폴더 안에서 걸어 표 위 활성 필터 바에 칩으로 보여 주며 개별 `×`와 `모두 지우기`로 되돌린다 | 단일 언어 사이트에서 언어 메뉴·`미번역` 필터 숨김, `translationStatus.list` 실패 시에도 글 목록 정상 표시, 미번역 글에서 발행·발행 취소 제외, 단건 `{ eq }` / 다건 `{ in }` 구분, 검색·필터 활성 시 폴더 행 숨김, 공백 검색어 무시 |
| 보기 전환 · 정렬 · 주소 동기화 · 열 설정 | `목록(표)` ↔ `시트 그리드(4:5 에디토리얼 문서 시트 + 폴더 선반)` 전환(`localStorage`), 정렬 가능한 열 헤더 클릭으로 오름/내림차순(`생성일 ↓`) 전환, 폴더·검색·필터·정렬·언어의 주소 동기화, 열 설정 팝오버(표시·숨김·위/아래 순서 이동·초기화, `localStorage`) 지원 | 대표 제목 열 숨김 불가(최상위 `text` 필드가 없으면 정렬 비활성), 잘못된·허용되지 않은 주소 필터·정렬 무시 및 기본 정렬 보정, 스키마에서 사라진 저장 열 자동 정리 |
| 단건 · 일괄 · 폴더 · 우클릭 액션 | 헤더 `+` 새 글 작성, 빈 영역 우클릭 `ContextMenu`로 새 글·템플릿(`templates.list`)·새 폴더(`folders.create`), 행·폴더 우클릭 `ContextMenu` 및 `…` 메뉴로 이름 변경(`folders.update`)·발행(`공개`)·발행 취소(`공개 취소`)·복제·폴더 이동·휴지통 이동(`trash.move`)+되돌리기, 행 클릭 열기(미번역 행은 `untranslated: true` 포함), 하단 일괄 작업 바 제공 | 어느 언어라도 발행본이 있는 글·폴더 휴지통 이동 시 확인 다이얼로그, 일괄 대상 0편 시 버튼 비활성화, 서버 검증 거절(`BAD_REQUEST`·`CONFLICT`) 시 오류 토스트와 상태 보존, 공백 폴더명 거절, 쓰기 진행 중 중복 클릭 차단, 조회 조건·컬렉션 전환 시 선택·상태 초기화, `Escape` 닫기·선택 해제, 검토한 작업본·발행본 버전 불일치 시 해당 행만 거절·최신 목록 표시 |

> **공통 계약**:
> - **글 목록 조회와 이어 불러오기 · 가상 스크롤**: 항상 작업본(`draft: true`) 기준이며 한 묶음에 `50`편(`limit: 50`)씩 `offset`으로 불러온다(별도 쪽 이동과 쪽당 글 수 선택, 상시 노출 박스형 `더 보기` 단추는 두지 않는다). 표 보기(`ListTable`)와 시트 그리드 보기(`ListSheetGrid`) 모두 화면 뷰포트 근처의 행·타일 줄만 DOM에 마운트하는 가상 스크롤을 적용하고 단건 체크박스 토글 시 형제 행·타일 리렌더를 격리한다. 아직 불러오지 않은 글이 남아 있으면(`loaded < total`) 스크롤 뷰포트 하단에 닿기 전에 다음 묶음을 선제 요청해 자동으로 이어 붙이고(지연 시 행·타일 스켈레톤 표시, 키보드 초점 이동 시에만 보조 `더 보기` 노출), 추가 묶음 조회가 실패한 동안에는 자동 재요청을 멈추고 인라인 오류 안내와 `다시 시도` 단추를 표시한다(모든 글을 불러오면 이어 불러오기 영역을 숨기며, 묶음을 합칠 때는 `id` 기준으로 중복을 제거한다). 다국어 사이트(`schema.locales.length > 1`)에서는 선택한 `locale`과 `fallback: true`를 함께 넘겨 번역이 없는 글도 목록에서 빠지지 않고 원문 제목과 원문 언어 라벨(`ko`, 상자 없는 글자)로 보이게 하고, 단일 언어 사이트(`schema.locales.length <= 1`)에서는 `fallback`을 생략한다. 하단 상태 줄 언어 메뉴와 `상태` 열 표시로 다국어 상태를 알리므로 표에 별도 `언어`·`번역` 열은 두지 않는다. 헤더 전체 글 수는 현재 조회의 `total`을 사용한다.
> - **폴더 출처 · 표 열 문법 · 다중/구간 선택**: 폴더 행 · 브레드크럼 · 폴더 이동 대상 목록은 `folders.list({ scope: collection })`에서 읽고, 현재 폴더의 직속 하위 폴더(`parent_id === currentFolderId`)를 이름순(`localeCompare`, 숫자 자연 정렬)으로 모두 글 행 위에 표시한다. 표 보기에서 폴더 행은 일반 행과 동일한 열 구조를 따른다: 맨 왼쪽에 선택 체크박스를 두고, 열 순서가 바뀌더라도 항상 대표 제목 열(`type === "text"`인 `title` → `name` → 첫 최상위 `text` 필드) 칸 안에만 폴더 아이콘과 이름을 말줄임으로 그리며, 폴더 메타데이터를 두지 않아 나머지 데이터 열은 빈칸으로 비우고 맨 오른쪽 칸에 `…` 메뉴를 둔다(`상위 폴더로` 이동 행만 체크박스 없이 제목 열 칸에 이름을 둔다). 시트 그리드 보기에서도 글 타일 앞에 공용 폴더 선반으로 직속 하위 폴더를 모두 표시하며(임의 개수로 잘라 접지 않는다), 폴더 타일에도 선택 체크박스를 두어 `목록 ↔ 시트` 보기를 전환해도 선택한 폴더와 글이 그대로 유지된다. 무한 스크롤과 맞지 않는 표 헤더의 `전체 선택` 체크박스는 두지 않고, 표와 시트 모두 개별 체크박스 클릭과 **`Shift + 클릭` 구간 선택**(마지막으로 누른 항목부터 현재 항목까지의 표시 순서 구간을 한꺼번에 같은 체크 상태로 맞춤)으로 다중 선택한다. 선택한 폴더는 글과 함께 하단 일괄 작업 막대의 `폴더로 옮기기`(`folders.update`, 선택된 폴더 자신과 하위 폴더 비활성화) 및 `휴지통으로`(`trash.move`, 폴더가 포함되면 항상 확인 다이얼로그 표시) 대상으로 함께 처리한다(일괄 발행·발행 취소 대상에서는 폴더 제외). 빈 하위 폴더에서도 표 틀·`상위 폴더로` 행/타일을 유지한 채 빈 안내를 표시한다. 폴더 행은 헤더 글 수(`total`)에 포함하지 않으며, 검색어나 필터가 활성화되면 폴더 행과 선반을 숨긴다. 열 헤더 필터는 현재 폴더(`folder_id`) 안에서 거르고, 검색어가 있을 때만 `folder_id`를 생략해 컬렉션 전체에서 찾는다.
> - **미번역 글 판정과 상태 열 원문 바뀜 표시**: core `Entry`에는 `status` 필드가 없다. 선택한 언어가 `entry.locales`에 없는 글(`entry.locale !== selectedLocale`)은 화면 모델(`ADM-LST-24`)이 `"untranslated"`로 판정한다. 미번역 글을 클릭해 열 때는 `{ id, locale: selectedLocale, untranslated: true }`를 넘겨 편집기가 해당 언어 번역 시작 화면을 열 수 있게 하며, 우클릭/`…` 메뉴와 일괄 `발행`·`발행 취소` 대상에서는 제외한다(`ENT-PUB-10` · `ENT-UNPUB-5`). 다국어 사이트에서는 `translationStatus.list({ collection, locale: selectedLocale })`를 함께 조회해, 선택 언어 번역본이 있는 글(`!isFallback`이고 `selectedLocale !== entry.source_locale`) 가운데 `outdated_count > 0`인 글은 제목 옆 배지 대신 표의 `상태` 열과 시트 타일 하단 상태 줄에 발행 상태와 함께 `원문 바뀜`(예: `발행됨 · 원문 바뀜`)을 표시한다(행 메뉴·일괄 발행 규칙은 발행 상태를 그대로 따르며, `translationStatus.list` 조회가 지연되거나 실패해도 글 목록은 정상 표시한다).
> - **발행 · 휴지통 계약**: `entries.publish` · `entries.unpublish`는 항상 `locale: selectedLocale`을 함께 넘긴다. `body: false` 컬렉션(`tags` 등)에서는 상태 표시 · 상태 필터 · 행 메뉴 · 일괄 작업 막대 · 확인 다이얼로그 · 알림에서 `발행됨` · `발행` · `발행 취소` 대신 `공개됨` · `공개` · `공개 취소` 어휘를 쓴다. 발행 무결성 검증(필수 필드·슬러그·참조·본문)은 core에 맡기며 화면이 일부 필드만 미리 잘라 대체하지 않는다. 휴지통 이동 시 확인 다이얼로그 기준은 단건·일괄 모두 **`hasPublishedSelection`("어느 언어라도 `published` 또는 `changed`가 있음")**으로 통일한다(`TRH-RST-1`). 일괄 발행·발행 취소·휴지통은 core 단건 API를 글마다 한 번씩 호출하고 결과를 성공·실패 건수로 안내한다.
> - **필터 선택지 · 템플릿 출처**: `relation` 필터 선택지는 대상 컬렉션의 `entries.list({ collection: field.to, draft: true })`, `select`는 스키마 `options`, `boolean`은 예/아니오를 사용한다(`text` · `date` · `number` · `media` · `conditional`은 헤더 필터 팝오버 없음). 우클릭 `ContextMenu`의 템플릿 항목은 `templates.list({ collection })`에서 읽는다.
> - **주소 동기화와 개인 보기 설정 (`localStorage`)**: 목록의 현재 범위(`folder` · `q` · `status` · `where` · `sort` · `order` · `locale`)는 `onSearchChange`로 주소 검색 파라미터에 반영해 글을 열었다가 돌아와도 원래 목록 조건과 불러온 자리·스크롤 위치가 유지되게 한다(`src/app/monti-admin.stories.tsx` 회귀 스토리로 라우트 왕복 복원 검증). 보기 방식(`monti.admin.listView`, `{ view: "list" | "sheet" }`, 기본 `"list"`)과 컬렉션별 열 설정(`monti.admin.listColumns`, `{ order, hidden, widths }`)은 브라우저에만 저장한다.
> - **범위 밖 (core 미지원)**: `tags.png` 시안의 `글`(사용 수) 열과 일괄 `태그` 수정은 core 목록/일괄 수정 API가 제공하지 않으므로 이번 목록 범위에서 제외한다.
> - **시각 · 촉감 검증**: 세부 여백·정렬·타이포·모션 감각은 이 문서의 자동 테스트로 고정하지 않고 [`docs/refactor/admin.md`](../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

> **발행 · 발행 취소의 검토 버전**: 단건 메뉴를 열거나 일괄 목록에서 행을 고른 때 화면에 있던 행의 실제 `id`·`locale`·작업본 및 발행본 버전을 보존한다. 확인 창을 열 때의 대상 묶음과 언어·버전은 목록이 다시 읽혀도 실행 전에 대체하지 않는다. 실제 반환 언어가 선택 언어와 다른 미번역 원문 대체 행은 대상에서 제외한다. 각 행에 `expected_version`·`expected_published_version`을 전달한다. 단건은 검토본 불일치 오류를 안내하고 최신 목록을 읽는다. 일괄은 바뀐 글만 실패시키고 정상 글은 계속 실행하며 성공·실패 건수와 최신 목록을 표시한다. 실패 행을 자동 재시도하지 않는다.

## 화면 구성

시각 배치는 `@monti-cms/ui` Storybook의 `Overview/Screens · 목록` 화면을 기준으로 하며, 각 구역의 역할은 아래와 같다(사이드바 · 공통 상태 줄은 `app/admin-frame.tsx` 소관).

- **상단 헤더 (`PageHeader`)**: 왼쪽에 컬렉션 이름(폴더가 있으면 `글 ▾` / 폴더 진입 시 `글 › 안내 ▾` 제목 드롭다운으로 바로 점프, 폴더 안에서 검색 중이면 `전체에서 검색` 안내)과 그 옆 글 수(`16편`: 지금 검색 · 필터에 맞는 글 수, 폴더 행 제외), 오른쪽에 상시 검색칸, `목록`/`시트` 보기 전환, `+ 새 글` 버튼을 둔다(헤더에는 언어 선택기를 두지 않는다).
- **본문 (표 · 시트 그리드)**: `목록` 보기에서는 기본 열(대표 제목 열 · `상태` · 추가 필드 · `생성일`, 선택 열 `수정일`)의 헤더 필터(`상태`, 관계·선택지·불리언 필드)와 정렬(`생성일` 기본 내림차순), 필터 활성 시 헤더와 표 사이의 활성 필터 칩 바, 상단 폴더 행(체크박스 · 제목 열에만 이름 배치 · 나머지 메타 열 빈칸 · 이름순 전체 노출), 빈 하위 폴더의 `상위 폴더로` 행 + 빈 안내, 글 행(원문이 바뀐 번역 글은 `상태` 열에 `원문 바뀜` 병기), 열 설정 팝오버를 보여 준다. `시트` 보기에서는 상단 공용 폴더 선반(이름순 전체 노출)과 4:5 에디토리얼 문서 시트(커버 풀블리드 또는 미니어처 종이 미리보기, 바깥 아래에 제목·상태)를 보여 준다. 아직 불러오지 않은 글이 남아 있으면 스크롤 선제 이어 불러오기로 다음 묶음을 이어 붙인다.
- **우클릭 `ContextMenu` · `…` 메뉴**: 빈 영역 우클릭으로 `새 글` · 템플릿 시작 · `새 폴더`를, 폴더/글 행이나 시트 타일 우클릭 및 `…` 버튼으로 단건 액션을 연다.
- **하단 일괄 작업 바 (`PageShell.floatingBar`)**: 폴더나 글을 1개 이상 선택하면 본문 하단 중앙에 `폴더로 옮기기` · `발행`(`body: false`는 `공개`) · `발행 취소`(`공개 취소`) · `휴지통으로` · 선택 해제 막대를 띄운다.
- **상태 줄 (`StatusBarHost`)**: 흰 판 아래 틀 위 공통 상태 줄. 왼쪽에 다국어 사이트용 화살표 없는 언어 메뉴(`locale`)만 두고(쪽 이동과 쪽당 글 수 선택은 두지 않는다), 오른쪽에 등록된 플러그인 단추들([`entities/plugin.md`](../entities/plugin.md))을 둔다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-LST-1</code></strong> <code>[story]</code> 다국어 사이트 기본 목록에서 스키마 열과 폴더 행, 상태 줄의 언어 메뉴를 표시한다</summary>

- **전제**: 다국어(`ko`, `en`, `ja`, `de`) 사이트에 `title` · `tags` · `series` 필드를 정의한 `posts` 컬렉션, 최상위 하위 폴더(`안내`, `소식`), 루트 글 10편(제목이 있는 글, 제목이 비어 있는 글 포함)이 있다
- **행동**: `posts` 컬렉션 목록을 연다
- **결과**:
  - `ADM-LST-1.1` 헤더에 컬렉션 이름(`글`)과 글 수(`10편`)가 표시된다
  - `ADM-LST-1.2` 헤더에는 언어 선택기가 표시되지 않는다
  - `ADM-LST-1.3` 글 행 위에 `folders.list({ scope: "posts" })`의 루트 직속 하위 폴더(`안내`, `소식`)가 각자 선택 체크박스와 함께 `제목` 열 칸에 표시된다
  - `ADM-LST-1.4` 표에 스키마 정의에 따라 동적으로 도출된 열(`제목` · `상태` · `태그` · `시리즈` · `생성일`)이 순서대로 서고 별도 `언어` 열은 표시되지 않으며, 제목이 빈 글은 `제목 없음`으로 표시된다
  - `ADM-LST-1.5` 하단 상태 줄 왼쪽에 언어 메뉴(기본값 `한국어`)가 표시된다
  - `ADM-LST-1.6` 하단 상태 줄에 쪽당 글 수 선택 단추가 표시되지 않는다
  - `ADM-LST-1.7` 하단 상태 줄에 이전·다음 쪽 이동 단추가 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-2</code></strong> <code>[story]</code> 단일 언어 사이트의 짧은 컬렉션에서는 스키마에 맞는 열을 세우고 언어 메뉴와 미번역 필터를 숨긴다</summary>

- **전제**: 단일 언어(`ko`) 사이트에 `body`가 없고 `name` 필드만 가진 `tags` 컬렉션과 글 8편이 있다
- **행동**: `tags` 컬렉션 목록을 연다
- **결과**:
  - `ADM-LST-2.1` 표에 `이름` · `상태` · `주소` · `생성일` 열이 순서대로 표시된다
  - `ADM-LST-2.2` 하단 상태 줄의 언어 메뉴가 숨겨지고 `상태` 필터 팝오버에 `미번역` 선택지가 나타나지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-3</code></strong> <code>[story]</code> 상태 줄의 언어 메뉴를 바꾸면 해당 언어 기준 목록으로 전환하고 번역이 없는 글은 미번역으로 구분한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 `en`이 발행된 글, `en`이 초안인 글, `ko`만 있고 `en`이 없는 미번역 글이 있다
- **행동**: 하단 상태 줄의 언어 메뉴에서 `English`를 고르고 미번역 글의 `…` 메뉴를 확인한 뒤, `상태` 열 헤더 팝오버에서 `미번역` 필터를 선택한다
- **결과**:
  - `ADM-LST-3.1` `en` 전환 시 `en` 번역본이 있는 글은 `en`의 상태(`발행됨` · `초안`)로, `en`이 없는 글은 `미번역` 상태와 원문 제목·제목 옆 원문 언어 라벨(`ko`)로 표시된다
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
- **행동**: 검색창에 검색어를 입력하고 `Enter`로 실행한 뒤, `상태` 열 팝오버에서 `초안`, `태그` 열 팝오버에서 특정 태그, `시리즈` 열 팝오버에서 특정 시리즈를 고른 다음, 상태 필터 칩의 `×`와 필터 바의 `모두 지우기`를 차례로 누른다
- **결과**:
  - `ADM-LST-5.1` 검색어 실행 시 폴더 행이 숨겨지고 폴더 안의 글을 포함해 컬렉션 전체에서 일치하는 글만 표시되며, 헤더 글 수가 일치하는 글 수로 바뀐다
  - `ADM-LST-5.2` `상태` · `태그` · `시리즈` 필터를 걸면 표 위의 활성 필터 바에 각 필터 칩(선택한 모든 값 표시)과 `×` 해제 버튼·`모두 지우기` 버튼이 표시된다
  - `ADM-LST-5.3` 상태 칩의 `×`를 누르면 상태 필터만 풀리고 나머지 필터는 유지된다
  - `ADM-LST-5.4` `모두 지우기`를 누르면 남은 필터와 검색어가 모두 풀리고 폴더 행과 전체 루트 목록이 돌아온다

</details>

<details>
<summary><strong><code>ADM-LST-6</code></strong> <code>[story]</code> 정렬 기준 전환과 목록·시트 보기 전환으로 목록을 탐색하고 보기 방식을 브라우저에 기억한다</summary>

- **전제**: `posts` 컬렉션 루트에 생성일과 제목이 서로 다른 글들과 폴더 `안내`가 있고 기본 보기 방식은 `목록(list)`이다
- **행동**: `생성일` 헤더를 눌러 오름차순(`↑`)으로 바꾸고 `제목` 헤더를 눌러 제목 오름차순으로 바꾼 뒤, 헤더 보기 알약에서 `시트 보기`로 전환한다
- **결과**:
  - `ADM-LST-6.1` `생성일` 헤더 클릭 시 오름차순(`↑`)으로 정렬된다
  - `ADM-LST-6.2` `제목` 헤더 클릭 시 제목 오름차순(`↑`)으로 정렬되어 행 순서가 바뀐다
  - `ADM-LST-6.3` `시트 보기` 전환 시 상단 폴더 타일(`안내`)이 표시된다
  - `ADM-LST-6.4` `시트 보기` 전환 시 에디토리얼 문서 시트 타일이 표시된다
  - `ADM-LST-6.5` `localStorage`의 `monti.admin.listView`에 `view: "sheet"`가 저장된다

</details>

<details>
<summary><strong><code>ADM-LST-7</code></strong> <code>[story]</code> 열 설정 팝오버로 열의 표시·숨김·순서·초기화를 바꾸고 브라우저에 기억한다</summary>

- **전제**: `posts` 컬렉션 목록이 기본 열 구성(`제목` · `상태` · `태그` · `시리즈` · `생성일`)으로 열려 있다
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
- **행동**: 하단 상태 줄의 언어 메뉴에서 `English`를 고른 뒤 `초안` 글과 `미번역` 글 행을 각각 클릭하고, 이어서 `초안` 글은 우클릭 `ContextMenu`로 `발행`, `발행됨` 글은 `…` 메뉴로 `발행 취소`를 눌러 확인 다이얼로그를 확정하고, `바뀜` 글은 메뉴 항목 구성을 확인한다
- **결과**:
  - `ADM-LST-9.1` 일반 행 클릭 시 `{ id, locale: "en", untranslated: false }`로, 미번역 행 클릭 시 `{ id, locale: "en", untranslated: true }`로 `onOpenEntry`가 호출된다
  - `ADM-LST-9.2` 우클릭·`…` 메뉴에 `초안`은 `발행`만, `발행됨`은 `발행 취소`만, `바뀜`은 `발행`과 `발행 취소`가 모두 표시된다
  - `ADM-LST-9.3` `초안` 글 발행은 메뉴에서 검토한 영어 행의 버전을 담은 `entries.publish({ id, locale: "en", expected_version, expected_published_version })`로 상태가 발행됨이 되고, `발행됨` 글의 발행 취소는 확인 창에서 검토한 두 버전으로 `entries.unpublish({ id, locale: "en", expected_version, expected_published_version })`를 호출해 상태가 초안이 된다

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
<summary><strong><code>ADM-LST-12</code></strong> <code>[story]</code> 여러 글을 골라 일괄 폴더 이동·발행·발행 취소·휴지통 이동과 Shift 구간 선택·선택 해제를 수행한다</summary>

- **전제**: `posts` 컬렉션 루트에 초안 글 3편, 발행된 글 2편, 폴더 `안내`가 있다
- **행동**: 초안 글 2편을 선택해 일괄 `발행` → 다시 선택해 일괄 `발행 취소`(확인 다이얼로그 확정) → 일괄 `폴더로 옮기기`(`안내`)를 실행하고, 남은 초안 1편과 발행 글 1편을 선택해 일괄 `휴지통으로`를 확인 다이얼로그로 확정한 뒤, 첫 행 선택 후 다른 행을 `Shift + 클릭`해 구간 선택하고 `고르기 풀기`로 선택을 해제한다
- **결과**:
  - `ADM-LST-12.1` 일부 글 선택 시 표 헤더에는 전체 선택 체크박스가 표시되지 않고 하단에 `2개 선택` 일괄 작업 바가 표시되며, 대상이 없는 액션 버튼(`초안만 선택 시 발행 취소`)은 비활성화된다
  - `ADM-LST-12.2` 일괄 발행과 확인 다이얼로그를 거친 일괄 발행 취소가 각 글을 선택할 때 검토한 해당 언어의 작업본·발행본 버전 두 값을 담아 각 글에 호출되어 상태가 갱신되고 완료 후 선택이 해제된다
  - `ADM-LST-12.3` 일괄 `폴더로 옮기기` 실행 시 `entries.update({ ids, folder_id })`가 호출되어 루트 목록에서 빠지고 선택이 해제된다
  - `ADM-LST-12.4` 발행본이 있는 글이 포함된 일괄 `휴지통으로`는 확인 다이얼로그를 거친 뒤 각 글에 `trash.move({ id })`를 호출한다
  - `ADM-LST-12.5` 한 행을 선택한 뒤 다른 행의 체크박스를 `Shift + 클릭`하면 두 행 사이의 모든 행(폴더 및 글)이 함께 선택되고, `고르기 풀기`로 선택을 모두 해제한다

</details>

<details>
<summary><strong><code>ADM-LST-28</code></strong> <code>[story]</code> 빈 폴더에 들어가도 표와 상위 폴더 행이 남아 위로 돌아갈 수 있다</summary>

- **전제**: `posts` 컬렉션에 하위 폴더와 글이 모두 없는 빈 폴더 `빈 폴더`가 있다
- **행동**: `목록` 보기에서 `빈 폴더`로 들어가 빈 안내와 `상위 폴더로` 행을 확인한 뒤, `시트` 보기로 전환해 `상위 폴더로` 타일을 클릭해 루트로 돌아간다
- **결과**:
  - `ADM-LST-28.1` `목록` 보기의 빈 폴더에서 표 헤더, `상위 폴더로` 행, `아직 글이 없어요` 안내가 함께 표시된다
  - `ADM-LST-28.2` `시트` 보기에서도 `상위 폴더로` 타일과 `아직 글이 없어요` 안내가 표시되고 `상위 폴더로` 클릭 시 루트 목록으로 돌아간다

</details>

<details>
<summary><strong><code>ADM-LST-31</code></strong> <code>[story]</code> 목록 화면에서 언어를 바꾸면 열려 있는 상태 줄 플러그인 팝업의 맥락도 함께 바뀐다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트에 현재 `collection`과 `locale`을 표시하는 `배포` 플러그인이 등록되어 있고, `posts` 목록(`ko`)에서 `배포` 팝업이 열려 있다
- **행동**: 하단 상태 줄의 언어 메뉴에서 `English`를 선택한다
- **결과**:
  - `ADM-LST-31.1` `배포` 팝업이 닫히지 않고 열린 채 유지된다
  - `ADM-LST-31.2` `배포` 팝업에 표시된 컬렉션이 `"posts"`이다
  - `ADM-LST-31.3` `배포` 팝업에 표시된 언어가 `"en"`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-LST-32</code></strong> <code>[story]</code> 본문이 없는 컬렉션 목록은 상태 표시와 상태 필터에 공개됨을 쓴다</summary>

- **전제**: `body: false`인 `tags` 컬렉션에 발행된 항목과 초안 항목이 있다
- **행동**: `tags` 컬렉션 목록에서 `상태` 열 헤더 필터 단추를 클릭한다
- **결과**:
  - `ADM-LST-32.1` 발행된 항목 행의 상태가 `공개됨`으로 표시된다
  - `ADM-LST-32.2` 열린 `상태` 필터 팝오버에 `공개됨` 선택지가 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-33</code></strong> <code>[story]</code> 본문이 없는 컬렉션 목록의 더보기 메뉴에서 공개를 누르면 항목을 공개한다</summary>

- **전제**: `body: false`인 `tags` 컬렉션에 초안 항목이 있다
- **행동**: 초안 항목 행의 `…` 메뉴를 열어 `공개`를 클릭한다
- **결과**:
  - `ADM-LST-33.1` `entries.publish({ id, locale, expected_version, expected_published_version })`가 해당 행의 검토 버전으로 호출된다
  - `ADM-LST-33.2` 항목 행의 상태가 `공개됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-LST-34</code></strong> <code>[story]</code> 본문이 없는 컬렉션 목록에서 항목을 고르면 일괄 작업 막대에 공개와 공개 취소를 보여 준다</summary>

- **전제**: `body: false`인 `tags` 컬렉션에 초안 항목과 공개된 항목이 있다
- **행동**: 초안 항목과 공개된 항목의 체크박스를 차례로 클릭한다
- **결과**:
  - `ADM-LST-34.1` 하단 일괄 작업 막대에 `공개` 단추가 표시된다
  - `ADM-LST-34.2` 하단 일괄 작업 막대에 `공개 취소` 단추가 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-35</code></strong> <code>[story]</code> 본문이 없는 컬렉션 목록에서 공개된 항목의 공개 취소는 확인 창을 거쳐 실행한다</summary>

- **전제**: `body: false`인 `tags` 컬렉션에 `공개됨` 상태의 항목이 있다
- **행동**: 해당 항목 행의 `…` 메뉴에서 `공개 취소`를 눌러 열린 확인 창을 확정한다
- **결과**:
  - `ADM-LST-35.1` 확인 창의 제목이 `공개를 취소할까요?`로 표시된다
  - `ADM-LST-35.2` 확정 전에는 `entries.unpublish`가 호출되지 않는다
  - `ADM-LST-35.3` 확정 시 확인 창을 열 때 검토한 `id`·`locale`·`expected_version`·`expected_published_version`으로 `entries.unpublish`가 호출된다
  - `ADM-LST-35.4` 항목 행의 상태가 `초안`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-LST-36</code></strong> <code>[story]</code> 남은 글이 있으면 목록 하단으로 스크롤할 때 다음 묶음을 자동으로 이어 불러온다</summary>

- **전제**: `posts` 컬렉션 루트에 글 65편(`글 1`~`글 65`)과 폴더 `안내`가 있다
- **행동**: 첫 묶음 50편이 표시된 목록을 아래로 스크롤한다
- **결과**:
  - `ADM-LST-36.1` `entries.list`가 `limit: 50`, `offset: 50`으로 호출된다
  - `ADM-LST-36.2` 첫 묶음 50편 뒤에 나머지 15편이 이어 붙어 총 65편의 글 행이 표시된다
  - `ADM-LST-36.3` 표 상단의 `안내` 폴더 행이 사라지지 않고 그대로 표시된다
  - `ADM-LST-36.4` 모든 글을 불러온 뒤에는 이어 불러오기 영역이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-39</code></strong> <code>[story]</code> 원문이 바뀐 번역 글은 제목이 아닌 상태 열에 발행 상태와 원문 바뀜을 함께 표시한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 원문이 `ko`이고 `en`이 `발행됨`이며 `translationStatus.list`의 `outdated_count: 2`인 글(`원문 바뀐 발행 글`)과, 원문이 `ko`이고 `en`이 `발행됨`이며 `outdated_count: 0`인 글(`최신 발행 글`)이 있고 `en` 언어로 목록이 열려 있다
- **행동**: `원문 바뀐 발행 글` 행의 `…` 메뉴를 연다
- **결과**:
  - `ADM-LST-39.1` `원문 바뀐 발행 글` 행의 `상태` 칸에 `발행됨`과 `원문 바뀜`이 함께 표시되고 `제목` 칸에는 `원문 바뀜`이 표시되지 않는다
  - `ADM-LST-39.2` `최신 발행 글` 행에는 `원문 바뀜`이 표시되지 않는다
  - `ADM-LST-39.3` 열린 `…` 메뉴에 `발행 취소`가 표시된다
  - `ADM-LST-39.4` 열린 `…` 메뉴에 `발행`은 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-40</code></strong> <code>[story]</code> 시트 보기에서도 원문이 바뀐 번역 글 타일의 상태 줄에 원문 바뀜을 함께 표시한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 원문이 `ko`이고 `outdated_count: 1`인 `en` 번역 글(`원문 바뀐 글`)과 원문이 `ko`이고 `outdated_count: 0`인 `en` 번역 글(`최신 글`)이 있으며 `monti.admin.listView`가 `view: "sheet"`로 설정되어 있다
- **행동**: `en` 언어로 `posts` 목록을 연다
- **결과**:
  - `ADM-LST-40.1` `원문 바뀐 글` 시트 타일의 상태 줄에 `원문 바뀜`이 함께 표시된다
  - `ADM-LST-40.2` `최신 글` 시트 타일에는 `원문 바뀜`이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-45</code></strong> <code>[story]</code> 열 순서를 바꿔도 폴더 이름은 제목 열에만 서고 폴더와 글을 함께 골라 일괄 이동·휴지통 이동을 실행한다</summary>

- **전제**: `posts` 컬렉션 루트에 폴더 `안내` · `대상`과 초안 글 `첫 글`이 있고, 열 순서가 `상태` → `제목` → `생성일`로 설정되어 있다
- **행동**: 폴더 `안내` 행의 열 위치를 확인한 뒤 `안내` 폴더와 `첫 글`의 체크박스를 함께 선택해 일괄 `폴더로 옮기기`(`대상`)를 실행하고, 이어서 `대상` 폴더를 선택해 일괄 `휴지통으로`를 확인 다이얼로그로 확정한다
- **결과**:
  - `ADM-LST-45.1` `안내` 폴더 행에서 `상태` 열과 `생성일` 열 칸은 비어 있고 `제목` 열 칸에만 `안내`가 표시된다
  - `ADM-LST-45.2` `안내`와 `첫 글` 선택 시 일괄 `폴더로 옮기기` 모달에서 선택된 `안내` 폴더가 비활성화되고 `대상` 선택 시 `folders.update`와 `entries.update`가 각각 호출된다
  - `ADM-LST-45.3` 폴더가 포함된 일괄 `휴지통으로`는 확인 다이얼로그를 거친 뒤 `trash.move`를 호출한다

</details>

<details>
<summary><strong><code>ADM-LST-46</code></strong> <code>[story]</code> 시트 보기에서도 폴더 타일을 체크박스로 선택하고 목록 보기로 전환해도 선택이 유지된다</summary>

- **전제**: `posts` 컬렉션 루트에 폴더 `안내`와 초안 글 `첫 글`이 있고 `monti.admin.listView`가 `view: "sheet"`로 설정되어 있다
- **행동**: `안내` 폴더 타일과 `첫 글` 시트 타일의 체크박스를 선택한 뒤 보기 전환에서 `목록 보기`를 클릭한다
- **결과**:
  - `ADM-LST-46.1` `시트` 보기에서 하단 일괄 작업 막대에 `2개 선택`이 표시된다
  - `ADM-LST-46.2` `목록` 보기로 전환한 뒤에도 `안내` 폴더 행과 `첫 글` 행이 선택된 채 `2개 선택`이 유지된다

</details>

<details>
<summary><strong><code>ADM-LST-42</code></strong> <code>[story]</code> 주소로 주어진 필터와 정렬을 복원하고 필터나 정렬을 바꾸면 주소에 함께 반영한다</summary>

- **전제**: `posts` 컬렉션에 태그(`소식`)와 초안·발행됨 글들이 있고 초기 주소 조건으로 `status: ["draft"]`, `where: { tags: ["소식 id"] }`, `sort: "title"`, `order: "asc"`가 주어진 목록이 열려 있다
- **행동**: `생성일` 열 헤더를 클릭해 정렬을 바꾼 뒤 활성 필터 바에서 `초안` 상태 칩의 `×` 해제 단추를 클릭한다
- **결과**:
  - `ADM-LST-42.1` 초기 조회 시 `entries.list`가 `publication: ["draft"]`, `where: { tags: { in: ["소식 id"] } }`, `sort: "title"`, `order: "asc"`로 호출된다
  - `ADM-LST-42.2` 표 위의 활성 필터 바에 `초안` 상태 칩이 표시된다
  - `ADM-LST-42.3` 표 위의 활성 필터 바에 `소식` 태그 칩이 표시된다
  - `ADM-LST-42.4` `생성일` 열 헤더 클릭 시 `onSearchChange`가 `status: ["draft"]`, `where: { tags: ["소식 id"] }`, `sort: "created_at"`, `order: "asc"`를 담아 호출된다
  - `ADM-LST-42.5` `초안` 상태 칩 해제 클릭 시 `onSearchChange`가 `status` 없이 기존 `where: { tags: ["소식 id"] }`를 유지해 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-LST-13</code></strong> <code>[story]</code> 조회 응답 지연 중 로딩 상태를 보여 주고 응답 도착 후 목록으로 전환한다</summary>

- **전제**: `entries.list` 응답이 지연(`delayMs`)되도록 설정된 클라이언트가 있다
- **행동**: `posts` 컬렉션 목록을 열어 응답 전후 화면을 확인한다
- **결과**:
  - `ADM-LST-13.1` 응답 도착 전 로딩 표시가 나타난다
  - `ADM-LST-13.2` 응답 도착 후 글 목록이 표시된다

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
<summary><strong><code>ADM-LST-20</code></strong> <code>[story]</code> 목록에서 보는 범위를 바꾸면 전에 골라 둔 글 선택이 남지 않는다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 루트 글들과 폴더 `안내`가 있다
- **행동**: 매번 글 하나를 선택한 뒤 폴더 진입(이후 루트 복귀) → 언어 전환 → 검색어 실행을 차례로 수행한다
- **결과**:
  - `ADM-LST-20.1` 폴더 진입 · 언어 전환 · 검색어 실행 시 기존 체크박스 선택이 모두 초기화되고 일괄 작업 바가 닫힌다

</details>

<details>
<summary><strong><code>ADM-LST-37</code></strong> <code>[story]</code> 항목을 선택한 상태에서 다음 묶음을 이어 불러와도 새로 추가된 글은 자동 선택되지 않는다</summary>

- **전제**: `posts` 컬렉션 루트에 글 65편이 있고 첫 번째 글부터 세 번째 글까지 `Shift + 클릭`으로 `3개 선택` 상태다
- **행동**: 목록을 끝까지 스크롤해 다음 묶음을 불러온다
- **결과**:
  - `ADM-LST-37.1` 하단 일괄 작업 막대의 선택 수가 `3개 선택`으로 유지된다
  - `ADM-LST-37.2` 마지막 묶음으로 이어 불러온 `65번째` 글의 체크박스는 선택되지 않은 상태다

</details>

<details>
<summary><strong><code>ADM-LST-38</code></strong> <code>[story]</code> 다음 묶음 불러오기가 실패하면 자동 재요청을 멈춰 기존 목록을 유지하고 다시 시도로 이어 불러온다</summary>

- **전제**: `posts` 컬렉션 루트에 글 65편이 있고, `offset: 50`에 대한 첫 `entries.list` 호출만 `INTERNAL_ERROR`로 실패하고 다음 호출은 성공한다
- **행동**: 목록을 끝까지 스크롤해 실패를 확인한 뒤 하단의 `다시 시도` 단추를 클릭한다
- **결과**:
  - `ADM-LST-38.1` 스크롤 후 첫 실패 시 기존 50편의 글 행이 화면에 그대로 유지된다
  - `ADM-LST-38.2` 오류 알림이 표시된다
  - `ADM-LST-38.3` `다시 시도` 단추가 표시된다
  - `ADM-LST-38.4` `다시 시도` 클릭 시 나머지 15편이 이어 붙어 총 65편의 글 행이 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-41</code></strong> <code>[story]</code> 번역 상태 집계 조회가 실패해도 글 목록은 정상 표시된다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `posts` 컬렉션에 글이 있고 `translationStatus.list` 호출이 `INTERNAL_ERROR`로 실패한다
- **행동**: `en` 언어로 `posts` 목록을 연다
- **결과**:
  - `ADM-LST-41.1` 오류 화면으로 전환되지 않고 글 행들이 정상 표시된다
  - `ADM-LST-41.2` 어떤 글 행에도 `원문 바뀜`이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-LST-30</code></strong> <code>[story]</code> 다른 컬렉션으로 옮기면 이전 컬렉션의 필터·정렬·선택이 따라오지 않는다</summary>

- **전제**: `posts` 목록에 상태 필터와 제목 정렬이 걸려 있고, 글 하나가 선택되어 있다
- **행동**: `tags` 컬렉션으로 전환한다
- **결과**:
  - `ADM-LST-30.1` `entries.list`가 `tags`를 `publication` 없이 `sort: "created_at"`, `order: "desc"`로 조회한다
  - `ADM-LST-30.2` 표 위의 활성 필터 바가 표시되지 않는다
  - `ADM-LST-30.3` 하단 일괄 작업 바가 표시되지 않는다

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

<details>
<summary><strong><code>ADM-LST-47</code></strong> <code>[story]</code> 글 메뉴를 열어 둔 동안 다른 곳에서 고치면 예전 내용으로 발행하지 않는다</summary>

- **전제**: 글의 발행 메뉴가 열려 있고, 그 뒤 다른 편집기가 해당 언어의 작업본을 바꾸어 목록이 다시 갱신되는 상황이다.
- **행동**: 열린 메뉴에서 `발행`을 누른다.
- **결과**:
  - `ADM-LST-47.1` 메뉴를 열 때의 해당 행 검토 버전으로 발행 요청이 한 번 호출된다.
  - `ADM-LST-47.2` 다른 곳에서 바뀌어서 발행하지 못했다는 안내가 표시된다.
  - `ADM-LST-47.3` 최신 목록에서 해당 글의 실제 상태가 표시된다.

</details>

<details>
<summary><strong><code>ADM-LST-48</code></strong> <code>[story]</code> 발행 취소 확인 창을 열어 둔 사이 공개 글이 바뀌면 그 공개 글을 내리지 않는다</summary>

- **전제**: 해당 언어 글이 발행된 목록에서 취소 확인 창을 열었고 그 뒤 다른 편집기가 공개본을 다시 발행해 목록이 갱신된다.
- **행동**: 열어 둔 발행 취소 확인 창을 확정한다.
- **결과**:
  - `ADM-LST-48.1` 확인 창을 열 때의 `id`·언어·작업본과 발행본 버전으로 취소 요청이 한 번 호출된다.
  - `ADM-LST-48.2` 다른 곳에서 바뀌어 취소하지 못했다는 안내가 표시된다.
  - `ADM-LST-48.3` 갱신한 목록에서 해당 글의 실제 발행 상태가 유지된다.

</details>

<details>
<summary><strong><code>ADM-LST-49</code></strong> <code>[story]</code> 일괄 발행에서 검토한 뒤 바뀐 글만 건너뛰고 나머지는 발행한다</summary>

- **전제**: 같은 선택 언어에 발행 가능한 초안 두 글을 골랐고 그중 한 글만 다른 편집기가 수정한 뒤 목록이 갱신된다. 원문 대체로 표시된 미번역 글도 선택에 포함된다.
- **행동**: 하단 일괄 `발행`을 누른다.
- **결과**:
  - `ADM-LST-49.1` 발행 대상 두 글의 요청에 각각 선택할 때 검토한 해당 언어의 작업본·발행본 버전이 담긴다.
  - `ADM-LST-49.2` 미번역 대체 글에 대한 발행 요청은 없다.
  - `ADM-LST-49.3` 발행 결과 성공 1건·실패 1건이 안내된다.
  - `ADM-LST-49.4` 갱신한 목록에서 정상 글만 발행됨이며 바뀐 글은 최신 상태 그대로이다.
  - `ADM-LST-49.5` 실패한 글의 발행을 자동으로 재호출하지 않는다.

</details>

<details>
<summary><strong><code>ADM-LST-50</code></strong> <code>[story]</code> 일괄 취소에서 확인 중 바뀐 공개 글만 건너뛰고 나머지는 취소한다</summary>

- **전제**: 선택 언어의 발행 글 두 편을 선택해 일괄 취소 확인 창을 열었다. 그 뒤 한 글의 공개본만 다른 편집기가 변경하고 목록이 갱신된다.
- **행동**: 열린 일괄 취소 확인 창을 확정한다.
- **결과**:
  - `ADM-LST-50.1` 두 글의 취소 요청 각각에 확인 창을 열 때 보존한 해당 글·언어의 작업본 및 발행본 버전이 전달된다.
  - `ADM-LST-50.2` 취소 결과 성공 1건·실패 1건이 안내된다.
  - `ADM-LST-50.3` 갱신한 목록에서 정상 글만 초안이고 바뀐 공개 글은 최신 발행 상태 그대로이다.
  - `ADM-LST-50.4` 실패한 글의 취소를 자동으로 다시 호출하지 않는다.

</details>

<details>
<summary><strong><code>ADM-LST-51</code></strong> <code>[story]</code> 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다</summary>

- **전제**: `schema.get` · `folders.list` · `entries.list`의 정상 응답으로 하위 폴더의 글 목록이 표시되어 있다
- **행동**: 화면 전체의 쿼리를 백그라운드에서 다시 조회하면서 `entries.list`, `schema.get`, `folders.list`를 각각 단독으로 실패시킨 뒤 다음 전체 재조회에서 변경된 정상 응답을 받는다
- **결과**:
  - `ADM-LST-51.1` 각 실패 후에도 기존 글 목록과 폴더 위치를 유지하며 초기 불러오기 오류 · 로딩 화면으로 덮이지 않는다
  - `ADM-LST-51.2` 다음 재조회가 성공하면 변경된 정상 목록이 표시된다

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-LST-22</code></strong> <code>[unit]</code> 스키마로 컬렉션의 기본 열 목록과 정렬·필터 가능 여부를 결정한다</summary>

- **전제**: `body: true`이고 `title` · `summary` · `cover(media)` · `tags(relation many)` · `series(relation)` 필드를 가진 `posts` 스키마와, `body`가 없고 `name` 필드만 가진 `tags` 스키마, 그리고 `conditional` · `select` · `number` · `boolean` 필드를 가진 커스텀 스키마가 있다
- **행동**: 각 컬렉션 스키마로 기본 열 목록 계산 함수를 호출한다
- **결과**:
  - `ADM-LST-22.1` 모든 컬렉션에 대표 제목 열(`title` 또는 `name`, 숨김 불가·정렬 가능)이 첫 번째로 서고 그 뒤에 `status`(필터 가능, 정렬 불가), 기본 표시 `created_at`(정렬 가능), 선택 표시 `updated_at`(정렬 가능)이 포함되며 별도 `locales` 열은 포함하지 않는다
  - `ADM-LST-22.2` `posts`에서는 `media` 필드는 기본 열에서 제외되고 `tags` · `series`(필터 가능, 정렬 불가)가 포함된다
  - `ADM-LST-22.3` `body`가 없고 추가 스칼라/관계 필드가 없는 `tags`에서는 `slug`(정렬 가능)가 기본 열에 포함된다
  - `ADM-LST-22.4` `conditional` 필드는 기본 열·필터·정렬 대상에서 제외되고, `select` · `boolean`은 필터·정렬 가능(`many: true` `select`는 필터만 가능), `number` · `date` · `text`는 정렬 가능(헤더 필터 없음)으로 표시된다

</details>

<details>
<summary><strong><code>ADM-LST-23</code></strong> <code>[unit]</code> 저장된 열 설정을 스키마 변경과 합쳐 보이는 열 순서와 숨김을 계산한다</summary>

- **전제**: 기본 열 목록(`title`, `status`, `tags`, `series`, `created_at`)과, 삭제된 열 키(`obsolete`)·새로 추가된 열(`series` 누락)·숨김 불가 열(`title`)이 섞여 저장된 사용자 열 설정이 있다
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

- **전제**: 컬렉션, 선택 언어, 현재 폴더 ID(루트 `null` 또는 폴더 ID), 검색어, 상태 필터, 단건(`series`)·다건(`tags`) 필드 필터, 정렬, 묶음 크기(`limit`)와 시작 위치(`offset`), 사이트 다국어 정보가 있다
- **행동**: 루트 기본 조회, 루트·폴더 안 검색/필터 조회, 다국어 사이트 조회, 단일 언어 사이트 조회 조합으로 쿼리 빌더를 호출한다
- **결과**:
  - `ADM-LST-25.1` 항상 `draft: true`를 포함하고 주어진 `limit`(기본 `50`)과 `offset`(기본 `0`)을 채운다
  - `ADM-LST-25.2` 다국어 사이트(`locales.length > 1`)에서는 `locale`과 `fallback: true`를 함께 넘기고, 단일 언어 사이트에서는 `fallback`을 생략한다
  - `ADM-LST-25.3` 검색어가 없으면 열 필터 여부와 무관하게 `folder_id`로 현재 폴더(`null` 또는 폴더 ID)를 넘겨 현재 폴더 안에서 조회하고, 검색어가 있으면 위치와 무관하게 `folder_id`를 생략해 컬렉션 전체에서 찾는다
  - `ADM-LST-25.4` `where`에서 단건 필드는 `{ eq }`로, 다건 필드(`many: true`)는 `{ in: [...] }`로 조립하고 `publication` · `search`(앞뒤 공백 제거) · `sort` · `order`를 core 계약 모양에 맞게 채운다

</details>

<details>
<summary><strong><code>ADM-LST-26</code></strong> <code>[unit]</code> Shift 구간 선택과 선택 집합의 일괄 작업 대상을 계산한다</summary>

- **전제**: 표시 순서 배열 `["f1", "e1", "e2", "e3", "e4"]`, 현재 불러온 글 4편(선택 언어 기준 초안 1편, 발행됨 1편, 바뀜 1편, 미번역 1편), 기존 선택 집합이 있다
- **행동**: `Shift` 구간 선택 계산 함수와 발행본 포함 여부, 일괄 발행·일괄 발행 취소 대상 계산 함수를 호출한다
- **결과**:
  - `ADM-LST-26.1` 마지막 기준 항목과 현재 클릭 항목 사이의 표시 순서 구간(역방향 포함)을 목표 체크 상태로 일괄 반영하고 구간 밖 기존 선택은 유지한다
  - `ADM-LST-26.2` 선택된 글 중 어느 언어라도 `"published"` 또는 `"changed"`가 있으면 `hasPublishedSelection`이 `true`, 모두 `"draft"`뿐이면 `false`이다
  - `ADM-LST-26.3` 일괄 발행 대상은 선택 언어의 상태가 `"draft"` 또는 `"changed"`인 글만 추린다(미번역·이미 발행됨 제외)
  - `ADM-LST-26.4` 일괄 발행 취소 대상은 선택 언어의 상태가 `"published"` 또는 `"changed"`인 글만 추린다(미번역·초안 제외)

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-LST-27</code></strong> <code>[unit]</code> 공백 검색어와 길이 초과 검색어를 안전하게 정규화한다</summary>

- **전제**: 공백만 있는 검색어 `"   "`와 205자 검색어가 있다
- **행동**: 검색어 정규화 함수를 호출한다
- **결과**:
  - `ADM-LST-27.1` 공백만 있는 검색어는 `undefined`로 정규화해 `search` 키를 생략하게 한다
  - `ADM-LST-27.2` 200자를 넘는 검색어는 앞 200자로 잘라 core `searchInput` 상한을 넘지 않게 한다

</details>

<details>
<summary><strong><code>ADM-LST-43</code></strong> <code>[unit]</code> 이어 불러온 묶음을 합칠 때 이미 있는 항목 ID는 중복 없이 한 번만 남긴다</summary>

- **전제**: 첫 묶음(`[첫 글, 둘째 글, 셋째 글]`)과 일부 겹치는 다음 묶음(`[셋째 글, 넷째 글]`)이 있다
- **행동**: 묶음 병합 함수를 호출한다
- **결과**:
  - `ADM-LST-43.1` 먼저 등장한 순서를 유지한 채 `[첫 글, 둘째 글, 셋째 글, 넷째 글]` 네 개만 돌려준다

</details>

<details>
<summary><strong><code>ADM-LST-44</code></strong> <code>[unit]</code> 주소에서 들어온 허용되지 않은 필터와 정렬 값은 core가 거절하지 않도록 걸러 내고 기본 정렬로 보정한다</summary>

- **전제**: `title`(정렬 가능, 필터 불가) · `tags`(`many: true` 관계, 필터 가능·정렬 불가) · `cover`(`media`, 필터·정렬 불가) 열이 있는 단일 언어(`isMultilingual: false`) `posts` 열 정의와, 알 수 없는 열·필터 불가 열이 섞인 `where: { unknown: ["x"], title: ["안녕"], cover: ["m1"], tags: [] }` · `status: ["untranslated", "draft"]` · 정렬 불가 `sort: "tags"`(또는 없는 열 `sort: "unknown"`)가 있다
- **행동**: 쿼리 빌더(`buildListQuery`)를 호출한다
- **결과**:
  - `ADM-LST-44.1` 스키마에 없거나 정렬할 수 없는 `sort`는 기본 정렬(`sort: "created_at"`, `order: "desc"`)로 보정한다
  - `ADM-LST-44.2` 스키마에 없거나 필터링할 수 없는 키와 빈 값 배열은 제외되어 유효한 필터가 없으면 `where` 키 자체를 생략한다
  - `ADM-LST-44.3` 단일 언어 사이트에서는 `"untranslated"`를 걸러 내고 `publication: ["draft"]`만 남긴다

</details>
