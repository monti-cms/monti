# `@monti-cms/inbox/admin` 인수 조건 (3단계)

[`docs/refactor/inbox.md`](../../refactor/inbox.md) 7절과 [`docs/refactor/admin.md`](../../refactor/admin.md) 4절을 바탕으로 정한 `@monti-cms/inbox` 어드민 UI 플러그인(`./admin`, `./admin.css`)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 인박스 목록 · 배지 · 필터 | 사이드바 `인박스` 페이지(`id: "inbox"`, `useBadge`로 `status: "inbox"` 건수 표시)에서 `inbox.list` · `inbox.tags`를 불러와 메이슨리(기본) · 리스트 보기를 전환(보기 전환 순서: 좌측 리스트 · 우측 메이슨리, `localStorage` 저장)하고, 상단 머리의 제목 메뉴(`인박스 ∨`/`보관됨 ∨`) 상태 전환 · 검색(`search`) · 태그 필터 · 이어 불러오기를 제공한다. 고정한 조각이 있으면 두 보기 모두 `고정됨`과 `기타`로 나눈다. `api.language`에 따라 한국어·영어를 전환한다 | `inbox` 0건 시 배지 숨김, 인박스 빈 상태와 검색/필터 결과 없음 구분, 목록 조회 실패 시 오류 안내와 `다시 시도` 복구 |
| Keep식 확장 캡처 카드 · 미디어 폴더 | 가운데 정렬된 1줄 캡처 카드를 눌러 펼치면 제목(선택) · 여러 줄 메모 · `http://`·`https://` URL 입력 시 `inbox.fetchLink` 인라인 미리보기(메모·태그 함께 입력 가능, URL은 `link`와 함께 `body`에도 링크 문단으로 남기고, `link.title`을 최상위 `title`에 중복 복사하지 않음) · 태그(글 설정과 같은 `MultiSelect`로 쓰던 태그를 고르거나 새로 만듦) · 파일 업로드를 입력하고, 별도 제출 단추 없이 `닫기` · 바깥 클릭 · `Cmd/Ctrl+Enter` · `Esc`로 자동 저장한다. 이미지·일반 파일 선택/드롭 시 루트 `mediaFolder`(기본 `"inbox"`, 옵션 변경 가능) 폴더를 찾아(없으면 생성, `CONFLICT` 시 재조회) `api.uploadMedia` → `inbox.create`로 `image`/`file` 블록 조각을 만든다 | `fetchLink` 실패 시에도 URL만으로 저장, `storage` 미설정 사이트에서는 파일 선택·드롭 비활성화 및 안내, 빈 입력·중복 제출·한글 IME 조합 중(`isComposingKey`) `Enter`/`Esc` 오동작 차단, 업로드·생성 실패 시 입력을 유지한 채 오류 안내 |
| 두 구역 상세 모달 · 미디어 사용처 | 카드 클릭(또는 `?item=<id>` 쿼리)으로 760px 모달을 열어 왼쪽 본문 구역(모든 조각이 제목 → `DocEditor`, 링크가 있으면 그 아래 가로 링크 띠, `uploadFolderId` → `mediaFolder`)과 오른쪽 정리 구역(`초안에 담기` 토글 · `상단 고정` · `보관`/`복원` · `삭제` · `×`, `정보`(`모은 날` · `상태` · 저장 상태 · 변경 시 `저장`) · `태그` · `연결된 글`)에서 편집·저장하고, `이전 조각`/`다음 조각` 단추와 `←`/`→`로 목록의 앞뒤 조각으로 넘기며, 확인 창을 거친 삭제를 수행한다. `mediaUses`(`kind: "inbox"`)로 미디어 상세 패널 `쓰는 곳`에 조각 제목과 `/p/inbox/inbox?item=<id>` 링크를 제공한다 | 안전하지 않은 `link.url`·`link.image` 차단, 상세 조회 실패(`INTERNAL_ERROR` 재시도 · `NOT_FOUND` 닫기), 미저장 변경 중 닫기·넘기기·이탈 시 `useUnsavedGuard` 확인 창으로 보호, 보내는 중인 저장은 끝나기를 기다린 뒤 판단하고 확인 창이 열린 뒤에 끝나도 남은 변경이 없으면 그대로 진행, 동시 수정 `CONFLICT` 안내, 삭제 확인 창 필수 |
| 다중 선택 · 하단 `BulkActionBar` | 메이슨리 카드 안 좌상단 둥근 `Checkbox` · 리스트 좌측 `Checkbox` · `Cmd/Ctrl+클릭`으로 여러 조각을 선택하면 하단 `BulkActionBar`가 열려 `초안에 담기` · `일괄 보관`/`일괄 복원`(`inbox.update`) · 확인 창을 거친 `일괄 삭제`(`inbox.delete`)를 실행한다. 카드·행 본체 클릭은 선택 중에도 상세 모달을 연다 | `Escape`로 선택 해제, 보관·삭제 진행 중 선택 변경 및 중복 클릭 차단, 실패 시 오류 안내 및 선택 유지 |
| 초안 바구니 · 참고 자료 기반 `초안 만들기` | 상세 모달 · 우클릭 메뉴 · 하단 막대의 `초안에 담기`로 글감을 모으고, 상단 `초안 바구니` 단추로 여는 우측 `FloatingPanel`에서 열어 보기 · 개별 빼기 · `비우기` · `초안 만들기`를 한다. 담은 조각은 상태 전환·검색·필터·보기 전환·화면 이동에도 남는다. `초안 만들기`는 대상 컬렉션·언어를 골라 빈 초안(`body: { blocks: [] }`)을 만들고 담은 조각을 모두 참고 자료로 연결한 뒤 새 글 편집기로 이동하며 우하단 `자료` 패널을 자동으로 연다(경고가 있으면 경고 확인 창에서 `초안 열기` 후 이동·열기). 적은 글이나 그림이 있는 조각 하나면 `"본문 내용을 초안에 담아 시작"`을 고를 수 있다 | 50개 초과 시 앞의 50개만 담고 안내, 영구 삭제한 조각 자동 제외, 승격 중 중복 클릭 차단, 실패 시 오류 안내 및 바구니 유지, 성공 시 비움 |
| 글 편집기 `자료` 패널 · `/인박스` 슬래시 명령 | 글 편집 화면(`screen === "editor"`, 저장하지 않은 새 글 포함)에서만 상태 줄 `자료` 단추와 연결 조각 수 배지를 표시하고, `frame: "none"` 전용 `FloatingPanel`의 단일 헤더(`자료 N` / 하위 화면 `←` 아이콘 + 조각 이름·`찾기` + `×`)와 균일 여백 아래 카드 틀 없는 자료 줄(제목 · 메모 요약 · 도메인이나 그림, 가리키면 `본문에 넣기` · `사용함으로 표시` · `⋯` 메뉴)과 접을 수 있는 `사용함 N` 묶음, 바닥에 도구 줄을 고정한 패널 내 전문 읽기와 찾기 화면을 제공한다. 본문 `/` 메뉴의 `/인박스`(별칭 `자료`·`inbox`)로 커서 아래에서 연결/검색 조각을 바로 본문에 넣고 미연결 조각은 자동 연결한다. 본문에 넣은 자료는 그 글에서 사용함이 된다. 저장하지 않은 새 글의 자료는 브라우저에 담아 두었다가 첫 저장 때 잇는다 | 다른 화면 숨김, 저장하지 않고 떠난 새 글의 자료는 버림, 첫 저장 때 잇지 못하면 안내와 `다시 시도`, 연결 0건 시 배지 숨김, 연결·해제 진행 중 중복 클릭 차단 및 실패(`CONFLICT` 등) 시 오류 안내 |
| 순수 계산 규칙 (`src/admin/model/`) | `mediaFolder` 옵션 정규화·검증, 캡처 입력(제목·메모·URL·태그) 파싱, 안전 외부 URL 판별, 목록 요청(`search`) 조립, 다음 오프셋, 업로드 파일 블록 생성(`image`/`file`), 다중 선택 토글, 초안 바구니 담기·빼기, 조각 종류 판별, 목록에서의 앞뒤 조각, 고정 묶음 나누기, 목록에서 삭제한 조각 빼기, 조각→삽입용 블록 변환, 루트 미디어 폴더 찾기(정확 일치 우선), 승격 경고 3종 문구 변환, 편집기 `자료` 표시 조건, 조각의 글 연결 · 사용 표시 계산, `localStorage` 보기 모드 복원을 순수 함수로 제공한다 | 빈 `mediaFolder` 거절, 비정상 URL·제어 문자 차단, 하위 폴더 제외, 손상된 저장소 값 기본값 복구 |

---

## 1. 인박스 목록 · 배지 · 필터 흐름

### 핵심 요구사항

<details>
<summary><strong><code>INB-ADM-1</code></strong> 사이드바 인박스 배지는 미보관 조각 건수를 표시하고 0건이면 숨긴다</summary>

- **전제**: `status: "inbox"` 조각이 4건인 상태와 0건인 상태가 각각 주어진다
- **행동**: 각 상태에서 `inboxAdmin`의 `pages` 항목 `useBadge(api)`를 평가한다
- **결과**:
  - `INB-ADM-1.1` 조각이 4건이면 배지 숫자 `4`가 반환된다
  - `INB-ADM-1.2` 조각이 0건이면 `undefined`가 반환되어 배지가 숨겨진다

</details>

<details>
<summary><strong><code>INB-ADM-2</code></strong> 인박스 화면은 목록과 태그를 불러와 메이슨리와 리스트 보기를 전환하고 브라우저에 기억한다</summary>

- **전제**: `inbox` 상태 조각 25건(첫 묶음 `limit: 20`, 다음 묶음 5건, 태그 `"설계"`·`"AI"` 포함)이 있다
- **행동**: 인박스 화면을 열어 초기 메이슨리 목록을 확인한 뒤 보기 전환(좌측 `리스트` · 우측 `메이슨리`)에서 `리스트`를 클릭하고 이어 불러오기를 실행한다
- **결과**:
  - `INB-ADM-2.1` 초기 진입 시 `inbox.list({ status: "inbox", limit: 20, offset: 0 })`와 `inbox.tags({ status: "inbox" })`가 호출되어 메이슨리 카드가 표시된다
  - `INB-ADM-2.2` `리스트` 클릭 시 목록 레이아웃으로 바뀌고 `localStorage`에 `"list"`가 저장된다
  - `INB-ADM-2.3` 이어 불러오기 실행 시 `offset: 20`으로 호출되어 25건이 모두 표시된다

</details>

<details>
<summary><strong><code>INB-ADM-3</code></strong> 상태·태그·검색 필터로 인박스 목록을 좁혀 조회한다</summary>

- **전제**: 고정한 조각이 있는 `inbox` 상태 조각(태그 `"설계"` 포함)과 `archived` 상태 조각이 있다
- **행동**: ① `태그 필터` 메뉴에서 `설계`와 `AI`를 함께 선택하고, ② 상단 헤더 검색창에 `"시스템"`을 입력해 검색한 뒤, ③ 제목 메뉴 `인박스 ∨`에서 `보관됨`을 고른다
- **결과**:
  - `INB-ADM-3.1` 다중 태그 선택 시 `inbox.list`가 `{ status: "inbox", tags: ["설계", "AI"], limit: 20, offset: 0 }`으로 호출된다
  - `INB-ADM-3.2` 검색어 입력 시 `inbox.list`가 `search: "시스템"` 조건으로 호출된다
  - `INB-ADM-3.3` `보관됨` 전환 시 `inbox.list`와 `inbox.tags`가 `status: "archived"`로 호출되고 제목이 `보관됨`으로 바뀐다
  - `INB-ADM-3.4` `보관됨` 목록의 응답이 오기 전에도 앞 화면의 조각과 `고정됨` 묶음이 보이지 않는다

</details>

<details>
<summary><strong><code>INB-ADM-4</code></strong> 관리자 표시 언어가 영어이면 인박스 화면의 주요 버튼과 상태 문구가 영어로 표시된다</summary>

- **전제**: `api.language`가 `"en"`이고 `inbox` 조각 1건이 있다
- **행동**: 인박스 화면을 연다
- **결과**:
  - `INB-ADM-4.1` 제목 메뉴(`Inbox` · `Archived`)와 보기 전환(`List` · `Masonry`) 문구가 영어로 표시된다

</details>

<details>
<summary><strong><code>INB-ADM-40</code></strong> 메이슨리 카드는 링크를 제목과 도메인으로 보여 주고 본문에 남긴 주소는 다시 보이지 않는다</summary>

- **전제**: 본문이 주소뿐인 링크 조각(`link.site_name` 있음)과, 주소 아래에 메모를 적은 링크 조각, 200자가 넘는 주소 아래에 메모를 적은 링크 조각이 있다
- **행동**: 메이슨리 보기에서 카드들을 확인하고, 메모 있는 카드의 링크 띠를 클릭한다
- **결과**:
  - `INB-ADM-40.1` 주소뿐인 조각의 카드에는 링크 제목과 주소의 도메인(앞의 `www.` 제외)만 보인다
  - `INB-ADM-40.2` 메모 있는 조각의 카드에는 메모, 링크 제목, 도메인 차례로 보인다
  - `INB-ADM-40.3` 링크 띠를 누르면 그 조각의 상세 모달이 열린다
  - `INB-ADM-40.4` 주소가 200자를 넘어도 그 아래 적은 메모가 카드에 보인다
  - `INB-ADM-40.5` 주소뿐인 카드의 호버 막대는 `원문`, `상단 고정` 차례다

</details>

<details>
<summary><strong><code>INB-ADM-41</code></strong> 자주 보는 조각을 위로 고정해 따로 모아 보고 보관하면 고정이 풀린다</summary>

- **전제**: 고정하지 않은 `inbox` 상태 조각 셋과 `archived` 상태 조각 하나가 있다
- **행동**: 카드에 마우스를 올리면 나오는 `상단 고정` 단추로 셋째를, 상세 모달의 `상단 고정` 단추로 둘째를 고정하고, 리스트 보기로 바꿔 우클릭 메뉴의 `고정 해제`로 둘째를 푼 뒤, 셋째를 보관하고 `보관됨`으로 옮긴다
- **결과**:
  - `INB-ADM-41.1` 고정한 조각이 없을 때는 묶음 이름이 보이지 않고, 셋째를 고정하면 `고정됨`에 셋째가, `기타`에 나머지가 선다
  - `INB-ADM-41.2` 둘째를 고정하면 모달 단추의 `aria-pressed`가 `"true"`가 되고 `고정됨`이 둘째, 셋째 차례가 된다
  - `INB-ADM-41.3` 리스트 보기에서도 `고정됨`과 `기타`로 나뉘고, 둘째를 풀면 `고정됨`에 셋째만 남는다
  - `INB-ADM-41.4` 셋째를 보관하면 묶음 이름이 사라지고, `보관됨`에는 묶음 이름과 고정 단추 · 메뉴 항목이 없다

</details>

<details>
<summary><strong><code>INB-ADM-42</code></strong> 내가 누른 고정끼리나 내 편집과는 부딪치지 않고 다른 곳에서 먼저 고친 것은 막는다</summary>

- **전제**: `inbox` 상태 조각 둘이 있고, 고정을 보낸 `inbox.update`의 응답이 늦게 온다
- **행동**: ① 첫째를 카드에서 고정하고 응답이 오기 전에 상세 모달을 열어 제목을 고쳐 저장하고, ② 같은 일을 하되 응답이 오기 전에 다른 곳에서 그 조각을 고치고, ③ 상세 모달을 연 사이 다른 곳에서 고친 조각의 고정을 풀고, ④ 첫째의 모달에서 고정을 누른 뒤 응답이 오기 전에 다음 조각으로 넘겨 고정한다
- **결과**:
  - `INB-ADM-42.1` ①은 고정과 고친 제목이 충돌 안내 없이 모두 저장된다
  - `INB-ADM-42.2` ②는 다른 곳의 변경을 덮지 않고 동시 수정 충돌 안내를 보인다
  - `INB-ADM-42.3` ③은 충돌 안내와 `새로 불러오기`를 보이고, 누르면 최신 내용에서 고정을 풀 수 있다
  - `INB-ADM-42.4` ④는 둘째도 고정된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-ADM-5</code></strong> 목록 조회에 실패하면 오류 안내와 다시 시도 단추를 보여 주고 재시도로 복구하며 빈 상태를 구분해 안내한다</summary>

- **전제**: 첫 `inbox.list` 요청이 `INTERNAL_ERROR`로 실패하고, 재시도 시 빈 목록 `{ items: [], total: 0 }`을 돌려준다
- **행동**: 인박스 화면을 열어 오류를 확인한 뒤 `다시 시도` 단추를 클릭한다
- **결과**:
  - `INB-ADM-5.1` 오류 안내와 `다시 시도` 단추가 표시된다
  - `INB-ADM-5.2` `다시 시도` 클릭 후 인박스 빈 상태 안내가 표시된다

</details>

<details>
<summary><strong><code>INB-ADM-6</code></strong> 검색 결과가 없으면 빈 인박스와 구분되는 결과 없음 안내를 보여 주고 필터 초기화로 복구한다</summary>

- **전제**: 인박스에 조각 1건이 있으나 `search: "없는키워드"` 요청에는 빈 목록을 돌려준다
- **행동**: 상단 헤더 검색창에 `"없는키워드"`를 입력해 결과를 확인한 뒤 `필터 지우기`를 클릭한다
- **결과**:
  - `INB-ADM-6.1` 검색 결과 없음 안내와 `필터 지우기` 단추가 표시된다
  - `INB-ADM-6.2` `필터 지우기` 클릭 시 검색어가 비워지고 원래 조각이 다시 표시된다

</details>

---

<details>
<summary><strong><code>INB-ADM-55</code></strong> 백그라운드 목록 재조회에 실패해도 기존 목록을 유지한다</summary>

- **전제**: 같은 검색 · 필터 조건에서 `inbox.list`의 정상 응답으로 조각 목록이 표시되어 있다
- **행동**: 목록을 백그라운드에서 재조회하고 오류 응답이 도착한 뒤 오류 안내의 다시 시도를 눌러 변경된 정상 응답을 받는다
- 별도로 다음 묶음이 남은 목록에서 목록 자체의 재조회에 실패한 뒤 목록 끝까지 스크롤하고 오류 안내의 다시 시도를 누른다
- **결과**:
  - `INB-ADM-55.1` 실패 후에도 기존 목록의 조각이 표시되며 초기 불러오기 오류 화면으로 덮이지 않으며 이전 목록임을 알리는 안내와 다시 시도를 표시한다
  - `INB-ADM-55.2` 다시 시도는 실패한 목록 조회만 호출하며 변경된 정상 목록이 표시되고 안내가 사라진다
  - `INB-ADM-55.3` 앞서 읽은 묶음은 그대로 유지되고 다음 묶음이 남아 있으면 목록 끝의 이어 불러오기 자리에서도 이전 목록임을 알리는 오류와 다시 시도가 표시된다. 그 다시 시도는 실패한 목록 자체를 먼저 다시 읽고, 읽기에 성공할 때까지 다음 묶음 요청은 시작되지 않는다. 성공 뒤에만 이어 불러오기를 재개한다.

</details>

<details>
<summary><strong><code>INB-ADM-57</code></strong> 변경에 성공했지만 목록을 다시 읽지 못하면 읽기만 다시 시도한다</summary>

- **전제**: 인박스 목록에 항목 두 개가 표시되어 있다
- **행동**: 조각을 보관한다. 서버는 변경을 성공시키고 뒤따르는 목록 재조회만 실패시키며, 사용자가 오류 안내의 다시 시도를 누르면 읽기에 성공한다
- **결과**:
  - `INB-ADM-57.1` 서버의 변경은 성공했으며 기존 성공 결과를 유지하고, 이전 목록과 이전 목록임을 알리는 안내가 표시된다
  - `INB-ADM-57.2` 다시 시도는 실패한 읽기만 다시 호출한다. 변경을 다시 실행하지 않으며, 보관한 조각이 목록에서 사라지고 남은 항목이 표시되며 안내가 사라진다

</details>

<details>
<summary><strong><code>INB-ADM-56</code></strong> 가리킬 수 없는 터치 화면에서도 조각을 바로 고르거나 고정하고 원문을 열 수 있다</summary>

- **전제**: 가리킬 수 없는 터치 입력 환경이고, 인박스에 아직 고르거나 고정하지 않은 미리보기 그림 없는 링크 조각과 메모 조각이 있으며 메이슨리 보기를 사용한다
- **행동**: 카드에 초점을 주지 않은 상태에서 고르기 표시·원문·상단 고정 단추를 확인하고 고정 단추와 고르기 표시를 직접 누른 뒤 선택을 해제하고 리스트 보기로 바꾼 뒤 원문 단추를 누른다
- **결과**:
  - `INB-ADM-56.1` 메이슨리의 고르기 표시·원문·상단 고정 단추가 보인다
  - `INB-ADM-56.2` 상단 고정 단추를 누르면 해당 조각이 고정된다
  - `INB-ADM-56.3` 고르기 표시를 누르면 조각이 선택되고 상세 모달은 열리지 않는다
  - `INB-ADM-56.4` 리스트 보기에서는 조각의 원문 단추가 가리키지 않은 상태에서도 보인다
  - `INB-ADM-56.5` 원문 단추를 누르면 저장된 안전한 원문 주소가 새 탭으로 열리고 상세 모달은 열리지 않는다
  - `INB-ADM-56.6` 그림 없는 링크·메모 조각 카드의 텍스트는 고르기 표시와 도구 막대에 가려지지 않으며, 고르기 전후 카드 안에서 텍스트의 위치가 같다

</details>

<details>
<summary><strong><code>INB-ADM-59</code></strong> 태그를 다시 읽지 못해도 이전 필터 목록을 유지한다</summary>

- **전제**: 열린 태그 팝오버의 정상 목록(0건 또는 1건)을 읽었다
- **행동**: 태그 재조회가 실패한 뒤 안내의 다시 시도를 누른다
- **결과**:
  - `INB-ADM-59.1` 이전 태그 또는 태그 없음 상태와 이전 목록임을 알리는 안내 및 다시 시도가 표시되며 고른 필터는 그대로이다
  - `INB-ADM-59.2` 다시 시도는 태그 조회만 호출하고 성공 시 갱신 태그와 안내 제거를 확인한다

</details>

## 2. Keep식 확장 캡처 카드 · 미디어 폴더 흐름

### 핵심 요구사항

<details>
<summary><strong><code>INB-ADM-7</code></strong> 확장 캡처 카드에 제목·메모·태그를 입력하고 닫으면 조각을 자동 저장하고 목록과 배지를 갱신한다</summary>

- **전제**: 인박스 화면이 열려 있고 캡처 카드는 1줄로 접혀 있다
- **행동**: 캡처 카드를 클릭해 펼친 뒤 메모 칸에 `"새 아이디어 메모"`를 입력하고, 태그 칸에서 보관한 조각의 태그 `"설계"`를 고르고 `"새 태그"`를 새로 만든 뒤 `닫기` 단추로 닫는다. 이어 카드를 다시 펼쳐 메모와 새 태그를 적고 `Cmd/Ctrl+Enter`를 누른다
- **결과**:
  - `INB-ADM-7.1` `inbox.create`가 `"새 아이디어 메모"` 문단 블록을 담은 `body`와 `tags: ["설계", "새 태그"]`로 호출된다(`title`은 생략)
  - `INB-ADM-7.2` 입력이 비워지고 카드가 접히며 `inbox` 쿼리 캐시가 무효화되어 새 조각이 목록에 나타난다
  - `INB-ADM-7.3` 태그 칸에 적던 새 태그는 `Cmd/Ctrl+Enter`를 누르면 `inbox.create`의 `tags`에 담긴다

</details>

<details>
<summary><strong><code>INB-ADM-8</code></strong> 확장 캡처 카드에 URL을 입력하면 링크 미리보기를 보여 주고 본문에도 그 주소를 링크로 남겨 저장하며 미리보기를 읽지 못해도 저장한다</summary>

- **전제**: ① `inbox.fetchLink`가 `{ url, title: "로컬 퍼스트", description: "요약", image: null, site_name: "inkandswitch.com" }`를 돌려주는 URL과, ② `inbox.fetchLink`가 `BAD_REQUEST`로 실패하는 URL이 준비되어 있다
- **행동**: ①을 펼친 캡처 카드에 입력해 미리보기 표시를 확인한 뒤 `닫기`로 저장하고, 이어 ②를 입력해 실패 상태를 확인한 뒤 `닫기`로 저장한다. 끝으로 `inbox.fetchLink`가 적은 것과 다른 최종 주소를 돌려주는 URL을 메모 두 줄 사이에 적어 저장한다
- **결과**:
  - `INB-ADM-8.1` ①에서 `inbox.fetchLink`로 제목·도메인 미리보기가 표시되고, 저장 시 `inbox.create`가 채워진 `link`와, URL에 `link` 마크(`href`는 그 URL)를 붙인 `paragraph` 블록의 `body`로 호출되며 `link.title`을 최상위 `title`에 중복 복사하지 않는다
  - `INB-ADM-8.2` ②에서 `fetchLink`가 실패해도 막히지 않고 `link: { url }`과 같은 링크 문단의 `body`로 `inbox.create`가 정상 호출된다
  - `INB-ADM-8.3` `body`에 메모와 링크 문단이 적은 차례대로 들어가고, 링크 문단의 글자와 `href`가 저장한 `link.url`(최종 주소)과 같다

</details>

<details>
<summary><strong><code>INB-ADM-9</code></strong> 이미지와 일반 파일을 올리면 설정된 루트 미디어 폴더에 업로드하고 파일 유형에 맞는 블록 조각을 만든다</summary>

- **전제**: `createInboxAdminPlugin({ mediaFolder: "scraps" })`로 만든 인박스 화면에 저장소가 설정되어 있고(`config.get`에 `storage` 존재), 처음에는 루트 `"scraps"` 폴더가 없으며 첫 `folders.create`가 `CONFLICT`를 돌려준 뒤 재조회된 `folders.list`에 루트 `"scraps"` 폴더가 포함되어 있다
- **행동**: PNG 이미지 파일과 PDF 파일을 차례로 선택해 올린다
- **결과**:
  - `INB-ADM-9.1` `folders.list({ scope: "media" })` 조회 후 `folders.create({ scope: "media", name: "scraps", parent_id: null })`가 시도되고, `CONFLICT` 시 재조회한 루트 `"scraps"` 폴더 ID로 `api.uploadMedia`가 호출된다
  - `INB-ADM-9.2` PNG는 `{ type: "image", attrs: { mediaId } }` 블록 본문으로, PDF는 `{ type: "file", attrs: { mediaId } }` 블록 본문으로 각각 `inbox.create`가 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-ADM-10</code></strong> 파일 저장소가 설정되지 않은 사이트에서는 파일 업로드와 드롭을 비활성화하고 안내한다</summary>

- **전제**: `config.get` 응답에 `storage`가 없는 사이트에서 인박스 화면이 열려 있다
- **행동**: 상단 옴니바의 파일 올리기 단추 상태를 확인하고 PNG 파일을 화면에 드롭한다
- **결과**:
  - `INB-ADM-10.1` 파일 올리기 단추가 비활성화되고 저장소 미설정 안내가 제공된다
  - `INB-ADM-10.2` 파일을 드롭해도 `api.uploadMedia`와 `inbox.create`가 호출되지 않는다

</details>

<details>
<summary><strong><code>INB-ADM-11</code></strong> 빈 입력·한글 조합 중 단축키·저장 진행 중 중복 제출을 막고 생성이나 업로드 실패 시 입력을 유지한 채 오류를 안내한다</summary>

- **전제**: `inbox.create`가 첫 호출에서 지연 뒤 `INTERNAL_ERROR`로 실패하도록 설정된 인박스 화면이 열려 있다
- **행동**: ① 카드를 펼쳐 공백만 입력하고 `닫기`를 누르고, ② 다시 펼쳐 텍스트를 입력한 상태에서 IME 조합 중(`isComposing: true`) `Escape`를 누른 뒤, ③ `닫기`를 연속 두 번 클릭해 실패 응답을 기다린다
- **결과**:
  - `INB-ADM-11.1` 공백 입력 닫기와 IME 조합 중 `Escape`에서는 `inbox.create`가 호출되지 않는다
  - `INB-ADM-11.2` 저장 진행 중 중복 제출이 차단되어 `inbox.create`가 1회만 호출되고, 실패 후 카드가 열린 채 오류 안내가 표시되며 입력 내용이 유지된다

</details>

<details>
<summary><strong><code>INB-ADM-51</code></strong> 태그 목록을 연 채 단축키로 저장해도 화면 낭독기가 초점을 잃지 않는다</summary>

- **전제**: 캡처 카드의 태그 칸에 새 태그를 적어 목록이 열려 있다. `inbox.create`의 답은 늦게 온다
- **행동**: `Cmd/Ctrl+Enter`를 눌러 저장하고 카드가 접힐 때까지 기다린다
- **결과**:
  - `INB-ADM-51.1` 적던 태그를 담아 `inbox.create`가 호출되고 카드가 접힌다
  - `INB-ADM-51.2` 초점이 있는 요소나 그 바깥 요소가 `aria-hidden="true"`가 되지 않는다(Chromium의 `Blocked aria-hidden` 경고가 나는 상태)

</details>

---

## 3. 두 구역 상세 모달 · 미디어 사용처 흐름

### 핵심 요구사항

<details>
<summary><strong><code>INB-ADM-12</code></strong> 카드를 클릭하면 상세 모달이 열리고 제목·본문·태그 편집과 본문 안 이미지 업로드를 저장한다</summary>

- **전제**: 제목, 안전한 링크(`https://typesafe.ai/jev`), 본문, 태그 `["AI"]`, 연결된 글 1건을 가진 조각과 루트 `"inbox"` 미디어 폴더가 있다
- **행동**: 카드를 클릭해 모달을 연 뒤 제목을 고치고 태그 칸에서 쓰던 태그 `"설계"`를 고르고 `"새 태그"`를 새로 만든 뒤 `Escape`를 누르고, `DocEditor` 본문에 PNG 파일을 드롭한 다음 명시적 `저장` 단추를 클릭한다
- **결과**:
  - `INB-ADM-12.1` `inbox.get({ id })`가 호출되어 모달에 제목, `원문 ↗` 외부 링크(`rel="noopener noreferrer"`), `DocEditor`, 태그 칩, 연결된 글이 표시된다
  - `INB-ADM-12.2` 모달 안 `DocEditor`에 드롭한 이미지가 최상위가 아닌 루트 `"inbox"` 폴더로 업로드된다
  - `INB-ADM-12.3` `저장` 클릭 시 최신 `expected_updated_at`과 수정된 내용으로 `inbox.update`가 호출되고 반환된 새 `updated_at`으로 상태가 갱신된다
  - `INB-ADM-12.4` 태그 목록이 열린 채 `Escape`를 누르면 목록만 닫히고 모달은 남는다

</details>

<details>
<summary><strong><code>INB-ADM-13</code></strong> 상세 모달에서 자동 저장이 끝나면 최신 수정 시각이 반영되어 뒤이은 수동 저장이나 보관이 충돌하지 않는다</summary>

- **전제**: 상세 모달이 열려 있고 `inbox.update`가 저장마다 새 `updated_at`을 돌려준다
- **행동**: 제목을 고쳐 자동 저장 완료를 기다린 뒤 모달에서 `보관` 단추를 클릭한다
- **결과**:
  - `INB-ADM-13.1` 자동 저장으로 `inbox.update`가 호출되고 미저장 상태가 해제된다
  - `INB-ADM-13.2` 뒤이은 `보관` 호출의 `expected_updated_at`에 자동 저장이 돌려준 최신 `updated_at`이 전달된다

</details>

<details>
<summary><strong><code>INB-ADM-14</code></strong> 상세 모달에서 조각을 보관하고 보관된 조각을 다시 인박스로 복원할 수 있다</summary>

- **전제**: `inbox` 상태 조각과 `archived` 상태 조각이 각각 있다
- **행동**: ① `inbox` 조각 모달에서 `보관`을 클릭하고, ② `archived` 조각 모달에서 `복원`을 클릭한다
- **결과**:
  - `INB-ADM-14.1` `보관` 클릭 시 `inbox.update({ id, status: "archived", expected_updated_at })`가 호출된다
  - `INB-ADM-14.2` `복원` 클릭 시 `inbox.update({ id, status: "inbox", expected_updated_at })`가 호출된다

</details>

<details>
<summary><strong><code>INB-ADM-15</code></strong> 상세 모달에서 삭제는 확인 창을 거쳐 실행하고 담은 조각 하나로 만든 초안은 새 초안 편집기로 이동하며 자료 패널을 연다</summary>

- **전제**: 조각 둘과 `posts`(`ko`) 컬렉션이 있고, 단건 `inbox.promote`가 경고 없이 새 글 초안을 돌려준다
- **행동**: ① 첫 조각 모달에서 `삭제`를 눌러 열린 확인 창에서 삭제를 확정하고, ② 둘째 조각 모달에서 `초안에 담기`를 누르고 모달을 닫은 뒤 초안 바구니의 `초안 만들기`에서 `posts`·`ko`를 골라 실행한다
- **결과**:
  - `INB-ADM-15.1` `삭제` 확인 창 확정 전에는 `inbox.delete`가 호출되지 않고 확정 뒤에만 `inbox.delete({ id })`가 호출되어 모달이 닫힌다
  - `INB-ADM-15.2` 단건 `초안 만들기` 시 기본 빈 본문(`body: { blocks: [] }`)으로 `inbox.promote`가 호출되고 `api.navigate("/c/posts/<entryId>?locale=ko")`와 `api.openStatusBar("inbox:references")`가 호출된다

</details>

<details>
<summary><strong><code>INB-ADM-16</code></strong> 쿼리 문자열로 조각을 지정해 진입하면 상세 모달이 바로 열리고 미디어 사용처 확장점이 제목과 이동 링크를 제공한다</summary>

- **전제**: 제목이 있는 조각(`"영감 메모"`), 제목 없는 이미지 조각(`title: null`), 삭제된 조각(`NOT_FOUND`)이 있다
- **행동**: ① `search: "?item=<영감 메모 ID>"`로 인박스 페이지를 열고, ② 모달에서 `다음 조각`을 누르고, ③ `inboxAdmin.mediaUses`의 `kind: "inbox"` 렌더러로 세 조각을 각각 해석한다
- **결과**:
  - `INB-ADM-16.1` 인박스 페이지 진입 즉시 해당 조각의 상세 모달이 열린다
  - `INB-ADM-16.2` 제목 있는 조각과 제목 없는 이미지 조각 모두 `/p/inbox/inbox?item=<id>` 이동 링크가 담긴 결과를 반환하고(무제 조각은 대체 라벨 사용), 삭제된 조각은 `null`을 반환한다
  - `INB-ADM-16.3` `다음 조각` 뒤 `api.navigate("/p/inbox/inbox?item=<다음 조각 ID>", { replace: true })`가 호출된다

</details>

<details>
<summary><strong><code>INB-ADM-38</code></strong> 상세 모달은 어떤 조각이든 제목 다음에 본문을 보이고 링크는 본문 아래에 붙인다</summary>

- **전제**: 링크가 있는 조각, 링크 없이 본문이 이미지로 시작하는 조각, 글만 적은 조각이 있다
- **행동**: 세 조각의 상세 모달을 차례로 연다
- **결과**:
  - `INB-ADM-38.1` 링크 조각은 제목, 본문, 원문 링크 띠 차례로 보인다
  - `INB-ADM-38.2` 이미지 조각은 제목이 본문보다 위에 보인다
  - `INB-ADM-38.3` 글만 적은 조각은 제목이 본문보다 위에 보인다

</details>

<details>
<summary><strong><code>INB-ADM-36</code></strong> 상세 모달을 닫지 않고 목록의 앞뒤 조각으로 넘길 수 있다</summary>

- **전제**: `inbox` 상태 조각 셋이 목록에 있다
- **행동**: 첫 조각의 상세 모달을 열어 `→` 글쇠와 `이전 조각` · `다음 조각` 단추로 넘기고, 제목 칸과 본문에서도 `←` · `→`를 누른 뒤, 제목을 고친 채 `다음 조각`을 누른다
- **결과**:
  - `INB-ADM-36.1` 모달에 목록에서의 자리(`1 / 3`)가 보이고, 첫 조각에서는 `이전 조각`이, 마지막 조각에서는 `다음 조각`이 비활성화된다
  - `INB-ADM-36.2` `→` 글쇠와 단추를 누르면 모달이 닫히지 않고 앞뒤 조각의 내용으로 바뀐다
  - `INB-ADM-36.3` 제목 칸과 본문에서 누른 `←` · `→`로는 조각이 바뀌지 않는다
  - `INB-ADM-36.4` 저장하지 않은 변경이 있으면 이탈 확인 창이 열리고 `취소` 시 입력이 유지되며 `나가기` 시 다음 조각으로 바뀐다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-ADM-17</code></strong> 상세 모달에 저장하지 않은 변경이 있을 때 닫으려 하면 이탈 확인 창으로 보호하고 동시 수정 충돌 시 안내를 표시한다</summary>

- **전제**: ① 정상 상태에서 제목을 고친 상세 모달과, ② `inbox.update`가 `CONFLICT`를 돌려주는 상세 모달이 준비되어 있다
- **행동**: ①에서 닫기를 눌러 확인 창에서 `취소`한 뒤 다시 닫아 `나가기`를 누르고, ②에서 `저장`을 클릭한다
- **결과**:
  - `INB-ADM-17.1` 미저장 닫기 시 `useUnsavedGuard` 확인 창이 열리고 `취소` 시 모달과 입력이 유지되며 `나가기` 시 모달이 닫힌다
  - `INB-ADM-17.2` `CONFLICT` 응답 시 동시 수정 충돌 안내가 표시되고 모달이 닫히지 않는다

</details>

<details>
<summary><strong><code>INB-ADM-18</code></strong> 상세 조회 실패나 사라진 조각 진입을 안전히 복구하고 안전하지 않은 링크 주소는 차단한다</summary>

- **전제**: ① 첫 `inbox.get`이 `INTERNAL_ERROR`로 실패하고 재시도 시 성공하는 조각, ② `NOT_FOUND`를 돌려주는 `?item=` 진입, ③ `link.url: "javascript:alert(1)"`과 `link.image: "javascript:alert(2)"`를 담은 조각이 준비되어 있다
- **행동**: ①에서 오류 확인 후 `다시 시도`를 클릭하고, ②를 확인한 뒤 모달을 닫으며, ③의 카드와 상세 모달을 확인한다
- **결과**:
  - `INB-ADM-18.1` ①은 오류 안내 후 `다시 시도`로 정상 본문이 열리고, ②는 사라진 조각 안내를 보여 주고 닫을 수 있다
  - `INB-ADM-18.2` ③의 카드와 모달에는 `javascript:` `href` 링크와 `javascript:` `<img>` 요소가 렌더되지 않는다

</details>

<details>
<summary><strong><code>INB-ADM-37</code></strong> 저장하는 중에 상세 모달을 떠나면 저장 결과를 기다렸다가 남은 변경이 있을 때만 묻는다</summary>

- **전제**: `저장`을 눌러 `inbox.update`의 응답을 기다리는 상세 모달이 있고, 그 조각에 연결된 글이 있다
- **행동**: 응답이 오기 전에 `다음 조각`, `Esc`, `닫기`, `연결된 글`의 글을 각각 누른다
- **결과**:
  - `INB-ADM-37.1` 저장이 성공하고 더 고친 것이 없으면 이탈 확인 창 없이 다음 조각으로 바뀌거나 모달이 닫힌다
  - `INB-ADM-37.2` 저장이 실패하거나 그사이 더 고쳤으면 이탈 확인 창이 열린다
  - `INB-ADM-37.3` 응답이 오지 않으면 2초 뒤 이탈 확인 창이 열린다
  - `INB-ADM-37.4` 이탈 확인 창이 열린 뒤에 저장이 성공하고 더 고친 것이 없으면 확인 창이 저절로 닫히고 모달도 닫힌다
  - `INB-ADM-37.5` `연결된 글`의 글을 누르면 저장이 끝난 뒤에 그 글의 편집 화면으로 이동한다

</details>

---

## 4. 다중 선택 · 하단 일괄 작업 막대 · 초안 바구니 · 참고 자료 기반 `초안 만들기` 흐름

### 핵심 요구사항

<details>
<summary><strong><code>INB-ADM-19</code></strong> 체크박스로 고른 여러 카드를 초안에 담아 초안 만들기를 실행하면 빈 초안을 만들고 담은 조각을 연결한 뒤 자료 패널을 연다</summary>

- **전제**: `inbox` 상태 조각 셋과 `posts`(`ko`) 컬렉션이 있고, `inbox.promote`가 새 글 초안과 `dropped_reference` 경고 1건을 돌려준다
- **행동**: ① 첫 카드와 둘째 카드의 체크박스를 누르고 셋째 카드 본체를 클릭해 열린 상세 모달을 닫고, 첫 조각의 상세 모달에서 제목을 고쳐 저장한 뒤, ② 하단 `BulkActionBar`의 `초안에 담기`를 누르고 초안 바구니의 `초안 만들기`로 열린 창에서 `posts`·`ko`로 `만들기`를 클릭하고, ③ 열린 경고 안내에서 `초안 열기`를 누른다
- **결과**:
  - `INB-ADM-19.1` 선택 중에도 셋째 카드 본체 클릭으로 상세 모달이 열리고, 닫은 뒤 하단 `BulkActionBar`의 선택은 2건 그대로다
  - `INB-ADM-19.2` `만들기` 클릭 시 `inbox.promote`가 담은 `ids`와 빈 본문(`body: { blocks: [] }`)으로 호출된다
  - `INB-ADM-19.3` 경고가 있을 때는 즉시 언마운트하지 않고 경고 문구를 먼저 표시하며, `초안 열기` 클릭 시 `api.navigate("/c/posts/<entryId>?locale=ko")`와 `api.openStatusBar("inbox:references")`가 호출된다
  - `INB-ADM-19.4` 초안 바구니에는 첫 조각이 고친 제목으로 담긴다

</details>

<details>
<summary><strong><code>INB-ADM-20</code></strong> 하단 일괄 작업 막대에서 일괄 보관·복원과 확인 창을 거친 일괄 삭제를 실행하고 Escape로 선택을 해제한다</summary>

- **전제**: 조각 둘이 선택되어 하단 `BulkActionBar`가 열려 있다
- **행동**: ① `Escape`로 선택 해제를 확인한 뒤, ② 다시 둘을 선택해 `일괄 보관`을 누르고, ③ 보관된 둘을 선택해 `일괄 삭제` 확인 창에서 확정한다
- **결과**:
  - `INB-ADM-20.1` `Escape` 시 선택이 모두 해제되고 하단 `BulkActionBar`가 닫힌다
  - `INB-ADM-20.2` `일괄 보관` 시 `inbox.update({ ids, status: "archived" })`가 호출되고 선택이 해제된다
  - `INB-ADM-20.3` `일괄 삭제`는 확인 창 확정 뒤에만 `inbox.delete({ ids })`가 호출되고 선택이 해제된다

</details>

<details>
<summary><strong><code>INB-ADM-29</code></strong> 읽던 상세 모달에서 조각을 초안에 담고 다시 뺄 수 있다</summary>

- **전제**: `inbox` 상태 조각 1건이 있고 초안 바구니가 비어 있다
- **행동**: 상세 모달의 `초안에 담기`를 누르고, 모달을 닫았다가 다시 열어 한 번 더 누른다
- **결과**:
  - `INB-ADM-29.1` 첫 누름 뒤 모달이 열린 채 단추의 `aria-pressed`가 `"true"`가 되고 상단 `초안 바구니` 단추에 `1`이 표시된다
  - `INB-ADM-29.2` 메이슨리 카드와 리스트 행에 `담김` 표시가 보인다
  - `INB-ADM-29.3` 두 번째 누름 뒤 `aria-pressed`가 `"false"`가 되고 `담김` 표시가 사라진다

</details>

<details>
<summary><strong><code>INB-ADM-30</code></strong> 우클릭 메뉴로 담은 조각을 초안 바구니 패널에서 열어 보고 하나씩 빼거나 모두 비울 수 있다</summary>

- **전제**: `inbox` 상태 조각 셋이 있다
- **행동**: 우클릭 메뉴의 `초안에 담기`로 셋을 담고 `초안 바구니` 패널을 열어 이름 · `빼기` · 우클릭 메뉴의 `초안에서 빼기` · `비우기`를 차례로 누른다
- **결과**:
  - `INB-ADM-30.1` 패널에 담은 차례대로 조각 이름이 보인다
  - `INB-ADM-30.2` 이름을 누르면 그 조각의 상세 모달이 열린다
  - `INB-ADM-30.3` `빼기`와 `초안에서 빼기`는 그 조각만 목록에서 없앤다
  - `INB-ADM-30.4` `비우기` 뒤에는 담은 조각이 없다는 안내가 패널 본문 한가운데에 보인다
  - `INB-ADM-30.5` `비우기`는 패널 바닥에서 `초안 만들기`와 같은 줄의 왼쪽에 있다

</details>

<details>
<summary><strong><code>INB-ADM-31</code></strong> 보관됨 전환 · 검색 · 보기 전환을 하거나 다른 화면에 다녀와도 담은 조각이 남는다</summary>

- **전제**: `inbox` 상태 조각과 `archived` 상태 조각이 각각 있다
- **행동**: `인박스`에서 하나, `보관됨`에서 하나를 담고 보기 방식과 검색어를 바꾼 뒤 다른 화면에 다녀온다
- **결과**:
  - `INB-ADM-31.1` 보기 방식과 검색어를 바꾼 뒤에도 패널에 두 조각이 담은 차례대로 보인다
  - `INB-ADM-31.2` 다른 화면에 다녀온 뒤에도 `초안 바구니` 단추에 `2`가 표시된다

</details>

<details>
<summary><strong><code>INB-ADM-32</code></strong> 영구 삭제한 조각은 초안 바구니에서도 빠지고 보관한 조각은 남는다</summary>

- **전제**: 조각 넷이 초안 바구니에 담겨 있다
- **행동**: 셋을 상세 모달 · 우클릭 메뉴 · `일괄 삭제`로 하나씩 삭제하고(삭제 뒤 `inbox.list` 응답은 늦게 온다) 나머지 하나를 보관한다
- **결과**:
  - `INB-ADM-32.1` 삭제할 때마다 `초안 바구니` 단추의 개수가 하나씩 줄어든다
  - `INB-ADM-32.2` 보관한 조각은 초안 바구니에 남는다
  - `INB-ADM-32.3` 삭제한 조각은 `inbox.list` 응답이 오기 전에도 목록에 보이지 않는다

</details>

<details>
<summary><strong><code>INB-ADM-33</code></strong> 담은 조각이 하나면 그 본문으로 초안을 시작할 수 있고 초안을 만들면 바구니가 빈다</summary>

- **전제**: 본문 있는 조각 하나가 담겨 있고 링크뿐인 조각과 200자가 넘는 주소 아래 메모를 적은 조각이 더 있으며, `inbox.promote`가 첫 번째는 경고 1건과 함께, 두 번째는 경고 없이 새 글 초안을 돌려준다
- **행동**: `초안 만들기` 창에서 `본문 내용을 초안에 담아 시작`을 고르고 `만들기`를 누른다. 경고 창을 닫은 뒤 같은 조각을 다시 담아 한 번 더 만들고, 두 조각을 하나씩만 담아 `초안 만들기` 창을 연다
- **결과**:
  - `INB-ADM-33.1` `inbox.promote`가 `body` 없이 호출된다
  - `INB-ADM-33.2` 경고 창이 열린 동안에는 바구니가 그대로이고 창을 닫으면 빈다
  - `INB-ADM-33.3` 경고가 없으면 초안을 만든 즉시 바구니가 빈다
  - `INB-ADM-33.4` 링크뿐인 조각이면 창에 `본문 내용을 초안에 담아 시작`이 없다
  - `INB-ADM-33.5` 주소가 200자를 넘어도 메모가 있으면 `본문 내용을 초안에 담아 시작`이 있다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-ADM-21</code></strong> 초안 만들기가 진행 중일 때 중복 클릭을 차단하고 실패 시 오류를 알리며 담은 조각을 유지한다</summary>

- **전제**: 조각 둘이 초안 바구니에 담긴 상태에서 `inbox.promote`가 지연 뒤 `INTERNAL_ERROR`로 실패한다
- **행동**: `초안 만들기` 창에서 `만들기` 단추를 연속으로 두 번 클릭하고 실패 응답을 기다린다
- **결과**:
  - `INB-ADM-21.1` 진행 중 단추가 비활성화되어 `inbox.promote`가 1회만 호출된다
  - `INB-ADM-21.2` 실패 후 오류 안내가 표시되고 초안 바구니에 조각 둘이 남아 있다

</details>

<details>
<summary><strong><code>INB-ADM-34</code></strong> 초안에는 조각을 50개까지 담을 수 있다</summary>

- **전제**: `inbox` 상태 조각 51건이 모두 선택되어 있고 초안 바구니가 비어 있다
- **행동**: 하단 `BulkActionBar`의 `초안에 담기`를 누르고, 담지 못한 조각의 상세 모달에서도 `초안에 담기`를 누른다
- **결과**:
  - `INB-ADM-34.1` 앞의 50건만 담기고, 막대와 상세 모달 모두 50개까지 담을 수 있다는 안내를 보인다
  - `INB-ADM-34.2` 담지 못한 1건은 선택된 채로 남는다

</details>

---

## 5. 글 편집기 하단 상태 줄 `자료` 패널 · `/인박스` 슬래시 흐름

### 핵심 요구사항

<details>
<summary><strong><code>INB-ADM-22</code></strong> 저장된 글과 새 글의 편집 화면에서 상태 줄 자료 단추와 연결 조각 수 배지가 표시되고 다른 글로 바뀌면 새 글의 자료로 갱신한다</summary>

- **전제**: 첫 글(`posts`)에는 연결 조각 1건, 둘째 글(`posts`)에는 연결 조각 2건이 있다
- **행동**: 상태 줄 `자료` 항목의 `when`과 `useBadge`를 저장된 글·새 글(`entryId: "new"`)·목록 맥락에서 확인하고, 팝업이 열린 상태에서 맥락을 첫 글에서 둘째 글로, 이어 연결이 없는 글로 바꾼 뒤 `자료 연결하기`를 누른다
- **결과**:
  - `INB-ADM-22.1` `when`은 저장된 글과 새 글의 편집 화면에서만 참이고, `useBadge`는 연결 조각 수(`1`, 0건이면 `undefined`)를 돌려준다
  - `INB-ADM-22.2` 열린 팝업에서 글 맥락이 바뀌면 둘째 글에 연결된 조각 2건으로 목록이 갱신된다
  - `INB-ADM-22.3` 연결한 자료가 없으면 안내와 `자료 연결하기` 단추가 패널 본문 한가운데에 보인다
  - `INB-ADM-22.4` `자료 연결하기`를 누르면 찾기 화면이 열린다

</details>

<details>
<summary><strong><code>INB-ADM-23</code></strong> 자료 패널에서 연결을 해제하고 찾기 화면에서 인박스를 검색해 현재 글에 연결하며 본문에 넣기로 편집기에 삽입한다</summary>

- **전제**: 현재 글에 연결된 조각 1건과 미연결 조각 1건이 있고 `api.insertBodyBlocks` 스파이가 연결되어 있다
- **행동**: ① 연결된 조각의 `본문에 넣기`와 `⋯` 메뉴의 `연결 해제`를 차례로 클릭하고, ② 헤더의 `찾기`를 열어 미연결 조각을 검색해 `연결`을 클릭한다
- **결과**:
  - `INB-ADM-23.1` `본문에 넣기` 시 조각의 블록으로 `api.insertBodyBlocks`가 호출되고 조각이 `사용함`으로 옮겨가며, `연결 해제` 시 현재 글이 빠진 `entries`와 `expected_updated_at`으로 `inbox.update`가 호출된다
  - `INB-ADM-23.2` `연결` 시 `{ collection, entry_id }`가 추가된 `entries`와 `expected_updated_at`으로 `inbox.update`가 호출되고 `inbox` 쿼리 캐시가 무효화된다

</details>

<details>
<summary><strong><code>INB-ADM-43</code></strong> 자료 패널에서 조각을 열면 이름은 머리에, 글은 본문에, 단추는 바닥에 고정되어 보인다</summary>

- **전제**: 패널보다 긴 본문과 링크가 있는 조각이 현재 글에 연결되어 있고, 첫 `inbox.get`이 `INTERNAL_ERROR`로 실패한다
- **행동**: 자료 줄을 눌러 전문 읽기를 열고 `다시 시도`를 누른 뒤, 본문을 끝까지 내려 `본문에 넣기`와 `⋯` 메뉴의 `연결 해제`를 누른다
- **결과**:
  - `INB-ADM-43.1` 읽지 못한 동안 오류 안내와 `다시 시도`가 보이고 `본문에 넣기`와 `복사`는 비활성화된다
  - `INB-ADM-43.2` 조각 이름은 패널 제목으로만 보이고, 본문의 글 아래에 원문 링크 띠가 붙는다
  - `INB-ADM-43.3` 본문을 끝까지 내려도 `본문에 넣기` · `사용함으로 표시` · `복사` · `⋯`가 패널 바닥에 그대로 보인다
  - `INB-ADM-43.4` `본문에 넣기`는 조각의 블록으로 `api.insertBodyBlocks`를 호출하고, `연결 해제`가 끝나면 자료 목록으로 돌아간다

</details>

<details>
<summary><strong><code>INB-ADM-44</code></strong> 글에 쓴 자료는 연결을 남긴 채 사용함으로 모이고 되돌릴 수 있다</summary>

- **전제**: 현재 글에 아직 쓰지 않은 조각 2건(하나는 다른 글에도 연결)과 이미 쓴 조각 1건이 연결되어 있다
- **행동**: ① `자료` 패널을 열고, ② 남은 조각 하나를 `사용함으로 표시`로, 다른 하나를 `본문에 넣기`로 보내고, ③ 처음부터 쓴 조각을 `되돌리기`하고, ④ `사용함` 묶음을 접었다 펴고, ⑤ 쓴 조각의 전문 읽기에서 사용함을 푼다
- **결과**:
  - `INB-ADM-44.1` ① 남은 조각 2건 아래 `사용함` 묶음이 펼쳐진 채 쓴 조각 1건을 보인다
  - `INB-ADM-44.2` `사용함으로 표시`는 현재 글에만 `used: true`를 담은 `inbox.update`를 호출하고 조각을 `사용함`으로 옮긴다
  - `INB-ADM-44.3` 조각이 `사용함`으로 옮겨가도 패널 제목의 수는 연결된 전체 `3` 그대로이다
  - `INB-ADM-44.4` `본문에 넣기`는 본문에 한 번 넣고 조각을 `사용함`으로 옮긴다
  - `INB-ADM-44.5` `되돌리기`는 조각을 남은 자료로 돌려놓는다
  - `INB-ADM-44.6` `사용함` 묶음은 접으면 줄이 사라지고 펴면 다시 보인다
  - `INB-ADM-44.7` 전문 읽기의 `사용함으로 표시`는 쓴 조각에서 눌린 상태이고 누르면 풀린다

</details>

<details>
<summary><strong><code>INB-ADM-46</code></strong> 저장하지 않은 새 글에 연결한 자료는 첫 저장 때 그 글에 이어지고, 저장하지 않고 떠나면 다른 글에 남지 않는다</summary>

- **전제**: 저장하지 않은 새 글이 열려 있고, 인박스에 다른 글과 연결된 조각과 연결 없는 조각이 하나씩 있다
- **행동**: ① 두 조각을 새 글에 연결하고 하나를 `사용함으로 표시`한 뒤, ② 저장하지 않고 다른 새 글을 열었다 돌아와, ③ 조각 하나의 `inbox.update`가 실패하는 채로 `onEntryCreated`를 알리고, ④ `다시 시도`를 누른다
- **결과**:
  - `INB-ADM-46.1` ① 뒤 배지는 `2`, 목록은 남은 자료와 `사용함`에 하나씩이고 `inbox.update`는 호출되지 않는다
  - `INB-ADM-46.2` ②에서 다른 새 글의 자료는 비어 있고, 그 글이 저장되어도 `inbox.update`는 호출되지 않는다
  - `INB-ADM-46.3` ③에서 조각마다 `inbox.update`가 다른 글의 연결을 그대로 둔 채 생긴 글로의 연결과 사용 표시를 담아 호출된다
  - `INB-ADM-46.4` ③에서 실패한 조각은 목록에 남고 연결하지 못했다는 안내가 보인다
  - `INB-ADM-46.5` ④에서 실패한 조각만 다시 보내고, 성공하면 안내가 사라진다
  - `INB-ADM-46.6` ③에서 실패하면 `api.openStatusBar("inbox:references")`가 호출되어 닫혀 있던 `자료` 패널도 열린다

</details>

<details>
<summary><strong><code>INB-ADM-28</code></strong> 편집기 슬래시 명령 <code>/인박스</code>로 조각을 고르면 본문에 블록을 삽입하고 현재 글에 쓴 자료로 연결한다</summary>

- **전제**: 현재 글(`posts`)에 연결된 조각 1건과 미연결 조각 1건이 있고, `inboxAdmin.editorSlash`의 `Picker`에 `insert` 스파이가 연결되어 있다
- **행동**: ① `editorSlash` 항목의 `when` 조건을 저장된 글 · 새 글 · 일반 화면에서 확인하고, ② 열린 `Picker`에서 미연결 조각을 검색해 선택하고, ③ 이미 연결된 조각을 선택하고, ④ 저장하지 않은 새 글에서 미연결 조각을 선택한다
- **결과**:
  - `INB-ADM-28.1` `when`은 저장된 글과 새 글의 편집 화면에서만 참이고, `Picker` 목록에는 연결된 조각이 상단에 먼저 표시된다
  - `INB-ADM-28.2` 미연결 조각 선택 시 `insert`가 조각의 블록 배열로 호출되고, 해당 조각을 현재 글에 `used: true`로 연결하는 `inbox.update`가 호출된 뒤 선택 창이 닫힌다
  - `INB-ADM-28.3` 이미 연결된 조각 선택 시에도 현재 글에 `used: true`를 담은 `inbox.update`가 호출된다
  - `INB-ADM-28.4` 새 글에서는 `insert`가 호출되고 `inbox.update` 없이 창이 닫히며, 그 조각이 새 글의 `사용함`에 보인다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-ADM-24</code></strong> 자료 패널에서 연결·해제 진행 중 중복 클릭을 막고 실패 시 오류를 안내한다</summary>

- **전제**: `자료` 패널의 `연결` 요청이 지연 뒤 `CONFLICT`로 실패한다
- **행동**: 미연결 조각의 `연결` 단추를 연속으로 두 번 클릭하고 실패 응답을 기다린다
- **결과**:
  - `INB-ADM-24.1` 진행 중 단추가 비활성화되어 `inbox.update`가 1회만 호출된다
  - `INB-ADM-24.2` 실패 후 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>INB-ADM-45</code></strong> 본문에 넣은 뒤 사용함으로 표시하지 못해도 넣은 글은 남고 실패를 알린다</summary>

- **전제**: 현재 글에 연결된 조각 1건이 있고, 사용함 표시 요청이 지연 뒤 실패한다
- **행동**: `본문에 넣기`를 연속으로 두 번 클릭하고 실패 응답을 기다린다
- **결과**:
  - `INB-ADM-45.1` 본문에는 넣었지만 사용함으로 표시하지 못했다는 오류 안내가 표시된다
  - `INB-ADM-45.2` `api.insertBodyBlocks`는 1회만 호출된다
  - `INB-ADM-45.3` 조각은 남은 자료에 그대로 있다

</details>

<details>
<summary><strong><code>INB-ADM-49</code></strong> 본문에 넣기를 기다리는 사이 다른 글을 열면 그 글에 들어가지 않는다</summary>

- **전제**: 저장하지 않은 새 글의 `사용함`이 아닌 자료에 조각 1건이 있고, `inbox.get`의 답이 늦게 오며, `api.insertBodyBlocks`는 지금 열린 편집 화면의 `editorSessionId`로 온 것만 받는다
- **행동**: ① `본문에 넣기`를 누르고 답이 오기 전에 그 글을 처음 저장하고, ② 쓰지 않은 것으로 되돌려 다시 `본문에 넣기`를 누른 뒤 답이 오기 전에 다른 글을 연다
- **결과**:
  - `INB-ADM-49.1` ① 저장으로 글이 생긴 뒤 답이 와도 본문에 들어가고, 생긴 글에 `used: true`로 `inbox.update`가 호출된다
  - `INB-ADM-49.2` ② `api.insertBodyBlocks`는 누른 글의 `editorSessionId`로만 호출되어 `false`를 돌려받는다
  - `INB-ADM-49.3` ② `inbox.update`가 더 호출되지 않아 조각은 쓰지 않은 것으로 남는다

</details>

<details>
<summary><strong><code>INB-ADM-53</code></strong> 본문에 넣기를 기다리는 사이 새 글의 첫 저장이 끝나도 본문에는 한 번만 들어가고 사용함으로 표시된다</summary>

- **전제**: 저장하지 않은 새 글의 `사용함`이 아닌 자료에 조각 1건이 있고, `inbox.get`이 첫 저장 전에 읽은 값을 늦게 돌려준다
- **행동**: ① `본문에 넣기`를 누르고, 첫 저장이 그 조각의 연결을 적은 뒤에 답을 받는다. ② 같은 일을 하되 사용함 표시(`inbox.update`)가 계속 `CONFLICT`로 실패한다
- **결과**:
  - `INB-ADM-53.1` ① `api.insertBodyBlocks`는 1회만 호출된다
  - `INB-ADM-53.2` ① 첫 저장 뒤의 `updated_at`과 `used: true`로 `inbox.update`가 호출되어 조각이 `사용함`에 보이고 오류 안내는 없다
  - `INB-ADM-53.3` ② 한 번만 더 시도한 뒤, 본문에는 넣었지만 사용함으로 표시하지 못했다는 안내가 보이고 `api.insertBodyBlocks`는 1회만 호출된다

</details>

<details>
<summary><strong><code>INB-ADM-54</code></strong> 접어 둔 자료 패널은 첫 저장 때 자료를 연결하지 못하면 저절로 펼쳐진다</summary>

- **전제**: 저장하지 않은 새 글에 조각 1건을 연결하고 `자료` 패널을 접어 두었다
- **행동**: ① 그 조각의 `inbox.update`가 실패하는 채로 `onEntryCreated`를 알리고, ② `패널 접기`를 누른다
- **결과**:
  - `INB-ADM-54.1` ① 패널이 펼쳐져 연결하지 못했다는 안내와 `다시 시도`가 보인다
  - `INB-ADM-54.2` ② 패널은 접힌 채로 있다

</details>

<details>
<summary><strong><code>INB-ADM-50</code></strong> 글에 연결한 자료가 200건을 넘어도 모두 꺼내 보고, 이미 연결한 조각은 찾기에 다시 나오지 않는다</summary>

- **전제**: 현재 글에 연결된 조각 201건(가장 오래된 것의 제목 `"가장 오래된 자료"`)과 연결하지 않은 조각 `"가장 새로운 메모"` 1건이 있다
- **행동**: ① `자료` 패널을 열어 `찾기`에서 `"가장"`을 검색하고, ② `/인박스` 선택 창에서 `"가장"`을 검색하고, ③ 패널을 목록으로 돌려 끝까지 내린 뒤 마지막 줄의 `연결 해제`를 누른다
- **결과**:
  - `INB-ADM-50.1` 패널 제목은 `자료 201`이고, ①에서 `"가장 새로운 메모"`만 나온다
  - `INB-ADM-50.2` ②에서 `"가장 오래된 자료"`는 연결한 자료로, `"가장 새로운 메모"`는 인박스 결과로 나온다
  - `INB-ADM-50.3` ③에서 `offset: 200`으로 이어 불러와 201건이 모두 보인다
  - `INB-ADM-50.4` ③의 `연결 해제` 뒤 패널 제목은 `자료 200`이 된다

</details>

<details>
<summary><strong><code>INB-ADM-48</code></strong> 키보드로 자료 줄을 사용함으로 표시하거나 연결을 풀어도 초점이 목록에 남는다</summary>

- **전제**: 현재 글에 연결된 조각 3건이 남은 자료에 있다
- **행동**: 첫째 줄의 `사용함으로 표시`를 키보드로 누르고, 이어 마지막 줄의 `⋯` 메뉴에서 `연결 해제`를 키보드로 고른다
- **결과**:
  - `INB-ADM-48.1` 첫째 줄이 `사용함`으로 옮겨 가면 초점은 그다음 줄에 있다
  - `INB-ADM-48.2` 마지막 줄이 사라지면 초점은 그 앞 줄에 있다

</details>

---

<details>
<summary><strong><code>INB-ADM-58</code></strong> 참고 자료를 다시 읽지 못해도 이전 결과를 유지한다</summary>

- **전제**: 연결한 자료 또는 찾기 결과의 정상 목록(0건 또는 1건)을 읽었다
- **행동**: 자료 재조회가 실패한 뒤 안내의 다시 시도를 누른다
- **결과**:
  - `INB-ADM-58.1` 이전 자료 또는 빈 상태와 연결하기/검색 안내를 유지하고 이전 목록임을 알리는 안내 및 다시 시도를 표시한다
  - `INB-ADM-58.2` 다시 시도는 실패한 자료 조회만 호출하고 성공 시 갱신 목록과 안내 제거를 확인한다

</details>

<details>
<summary><strong><code>INB-ADM-60</code></strong> <code>/인박스</code>에서 자료 조회에 실패하면 실패한 목록만 다시 읽을 수 있다</summary>

- **전제**: 슬래시 선택 창의 연결 자료와 검색 자료 목록 중 하나 또는 둘이 첫 조회 또는 정상 응답 후 다시 읽기에 실패한다
- **행동**: 읽기 오류 안내의 `목록 다시 시도`를 누른다
- **결과**:
  - `INB-ADM-60.1` 정상적으로 읽었거나 이전에 읽은 자료를 그대로 보여 주고, 읽지 못한 결과를 빈 목록으로 표시하지 않으며 읽기 오류 안내와 다시 시도를 표시한다. 재조회 실패는 이전 결과임을 알린다
  - `INB-ADM-60.2` 다시 시도는 실패한 연결 자료 및 검색 자료 조회만 호출한다. 본문 삽입과 `inbox.update`는 호출하지 않는다
  - `INB-ADM-60.3` 다시 읽기에 성공하면 갱신된 자료를 보여 주고 읽기 오류 안내가 사라진다

</details>

## 6. 순수 계산 규칙 (`src/admin/model/`, `[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>INB-ADM-25</code></strong> 캡처 입력 파싱·안전 외부 URL·목록 요청 조립·다음 오프셋·업로드 블록 생성이 정확히 동작한다</summary>

- **전제**: `http://`·`https://` URL, URL + 코멘트, 여러 줄 메모, `javascript:`·제어 문자 URL, 205자 검색어, 이미지/PDF 파일 메타, 목록 페이징 인자가 주어진다
- **행동**: `parseOmniInput`, `extractLinkUrl`, `isSafeExternalUrl`, `captureParagraphs`, `buildInboxListInput`, `nextInboxOffset`, `mediaBlockForUpload`를 호출한다
- **결과**:
  - `INB-ADM-25.1` `parseOmniInput`, `extractLinkUrl`, `isSafeExternalUrl`은 제어 문자 없는 `http:`·`https:`만 허용하고 `javascript:`·`data:`·일반 텍스트를 거절한다
  - `INB-ADM-25.2` `buildInboxListInput`은 공백 검색어를 제외하고 200자를 넘는 검색어를 자른 `search`와 `status`·`tag`·`limit`·`offset`을 조립하며, `nextInboxOffset`은 마지막 페이지에서 `undefined`를 돌려준다
  - `INB-ADM-25.3` `mediaBlockForUpload`는 `image/*`에 `image` 블록을, 그 외 MIME에 `file` 블록을 만든다
  - `INB-ADM-25.4` `captureParagraphs`는 빈 줄을 빼고 적은 차례대로 문단을 만들며, 링크로 뽑은 줄에만 `link` 마크를 붙인다

</details>

<details>
<summary><strong><code>INB-ADM-26</code></strong> 다중 선택 토글·조각 삽입 블록 변환·루트 미디어 폴더 찾기·승격 경고 문구·자료 표시 조건이 정확히 동작한다</summary>

- **전제**: 선택 ID 배열, 제목·링크·본문·안전하지 않은 링크를 가진 조각 상세, 본문에 이미 같은 주소의 링크가 있는 조각 상세, 루트/하위 미디어 폴더 목록(정확 일치 `"inbox"`와 대소문자 다른 `"Inbox"` 공존 포함), 승격 경고 3종, `AdminPluginContext` 조합이 주어진다
- **행동**: `togglePickedId`, `blocksForInsert`, `copyTextOf`, `findRootFolderByName`, `formatPromoteWarning`, `canShowEntryReferences`를 호출한다
- **결과**:
  - `INB-ADM-26.1` `togglePickedId`는 추가·제거 시 나머지 순서를 유지하고, `blocksForInsert`는 안전한 링크와 본문 블록을 새 ID로 변환하며 안전하지 않은 링크 주소는 제외한다
  - `INB-ADM-26.2` `findRootFolderByName`은 `parent_id === null`인 루트 폴더 중 정확 일치를 우선 반환하고 하위 폴더는 무시한다
  - `INB-ADM-26.3` `formatPromoteWarning`은 3종 경고를 `"ko"`·`"en"` 문구로 변환하고, `canShowEntryReferences`는 저장된 글과 새 글의 편집 화면에서만 `true`를 돌려준다
  - `INB-ADM-26.4` `blocksForInsert`는 본문(표 셀 포함)에 `link.url`로 가는 `link` 마크가 이미 있으면 링크 문단을 더하지 않고, `copyTextOf`는 본문 글에 `link.url`이 이미 적혀 있으면 주소 줄을 더하지 않는다

</details>

<details>
<summary><strong><code>INB-ADM-35</code></strong> 초안 바구니에 담기·빼기·토글·고친 값 반영이 정확히 동작한다</summary>

- **전제**: 조각 둘이 담긴 목록과, 겹치는 조각 · 새 조각 · 60건의 조각이 주어진다
- **행동**: `addToTray`, `removeFromTray`, `toggleInTray`, `isInTray`, `refreshTray`를 호출한다
- **결과**:
  - `INB-ADM-35.1` `addToTray`는 겹치는 조각을 빼고 차례대로 뒤에 담으며 50개에서 멈춘다
  - `INB-ADM-35.2` `removeFromTray`와 `toggleInTray`는 나머지 차례를 지키며 빼거나 담고, `isInTray`는 담겼는지를 돌려준다
  - `INB-ADM-35.3` `refreshTray`는 담긴 조각만 그 자리에서 새 값으로 바꾼다

</details>

<details>
<summary><strong><code>INB-ADM-39</code></strong> 링크뿐인 조각 판별과 목록에서의 앞뒤 조각 찾기 · 고정 묶음 나누기 · 삭제한 조각 빼기가 정확히 동작한다</summary>

- **전제**: 링크만 있는 조각, 링크에 제목 · 메모 · 이미지를 더한 조각, 링크 없는 조각, 200자에서 잘린 `excerpt`, 조각 ID 목록, 고정한 조각이 섞인 목록, 두 묶음으로 읽은 목록이 주어진다
- **행동**: `memoOf`, `isLinkOnly`, `neighborsOf`, `pinGroups`, `withoutItems`를 호출한다
- **결과**:
  - `INB-ADM-39.2` `neighborsOf`는 1부터 센 자리와 전체 개수, 앞뒤 조각의 ID를 돌려주고 끝에서는 그쪽 ID를 비운다
  - `INB-ADM-39.3` `neighborsOf`는 목록에 없는 조각이거나 목록이 2건보다 적으면 `undefined`를 돌려준다
  - `INB-ADM-39.4` `memoOf`는 `excerpt`에서 조각의 `link.url`(200자에서 잘린 주소 포함)을 뺀 메모를 돌려주고, 주소뿐이면 `null`을 돌려준다
  - `INB-ADM-39.5` `isLinkOnly`는 링크가 있고 제목 · 메모 · `preview_media_id`가 없을 때만 `true`를 돌려준다
  - `INB-ADM-39.6` `pinGroups`는 `pinned_at`이 있는 조각과 없는 조각을 차례를 지켜 나누고, 고정한 것이 없으면 모두 나머지로 돌려준다
  - `INB-ADM-39.7` `withoutItems`는 지운 조각을 묶음에서 빼고 모든 묶음의 `total`을 뺀 개수만큼 줄인다

</details>

<details>
<summary><strong><code>INB-ADM-47</code></strong> 조각의 글 연결 · 사용 표시 계산은 지금 글의 것만 읽고 바꾼다</summary>

- **전제**: 지금 글 · 다른 글 · 다른 컬렉션의 같은 ID 글로의 연결이 섞인 조각들과 아직 저장하지 못한 연결 목록이 주어진다
- **행동**: `isLinkedTo`, `isUsedIn`, `linksWith`, `splitByUse`, `withPending`, `withoutPending`, `mergeReferences`를 호출한다
- **결과**:
  - `INB-ADM-47.1` `isLinkedTo`와 `isUsedIn`은 컬렉션과 글 ID가 모두 같은 연결만 본다
  - `INB-ADM-47.2` `linksWith`는 다른 글의 연결을 `used` 없이 그대로 두고 지금 글의 연결만 바꾸거나(`null`이면) 뺀다
  - `INB-ADM-47.3` `splitByUse`는 지금 글에 쓴 것과 남은 것을 받은 차례대로 나눈다
  - `INB-ADM-47.4` `withPending`은 같은 조각을 한 번만 담고 사용 표시만 바꾸며, `withoutPending`은 준 ID의 것만 뺀다
  - `INB-ADM-47.5` `mergeReferences`는 서버에 이미 있는 조각은 서버의 것을 쓰고, 나머지를 지금 글의 연결로 더해 고정한 것 · 최근에 모은 것 차례로 세운다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>INB-ADM-52</code></strong> <code>[unit]</code> 새 글에 담아 둔 자료는 쓸 일이 끝나면 버리고, 저장이 나가 있거나 적지 못한 것은 남긴다</summary>

- **전제**: `createPendingReferences()`에 자료를 담은 새 글이 경우마다 하나씩 있다
- **행동**: ① 저장하지 않고, ② 첫 저장과 연결이 모두 끝난 뒤, ③ 첫 저장의 답이 온 직후 연결을 적는 동안, ④ 연결 하나를 적지 못한 채 편집 화면을 끝내고(`ended`), ④의 글을 다시 열어 `retry`한다
- **결과**:
  - `INB-ADM-52.1` ①은 담아 둔 자료가 사라진다
  - `INB-ADM-52.2` ②는 편집 화면이 끝나기 전에는 생긴 글을 알고, 끝나면 잊는다
  - `INB-ADM-52.3` ③은 연결을 끝까지 적은 뒤에 잊는다
  - `INB-ADM-52.4` ④는 적지 못한 자료가 그 글에 남고, 떠난 뒤의 실패라 `api.openStatusBar`는 호출되지 않는다
  - `INB-ADM-52.5` ④에서 `retry`가 성공하면 잊는다

</details>

<details>
<summary><strong><code>INB-ADM-27</code></strong> 미디어 폴더 옵션과 보기 모드 저장값의 잘못된 입력을 안전하게 검증·복구한다</summary>

- **전제**: `mediaFolder` 후보(`undefined`, `" scraps "`, `""`, `"   "`)와 `localStorage` 보기 모드 후보(`null`, `""`, `"grid"`, `"masonry"`, `"list"`)가 주어진다
- **행동**: `normalizeMediaFolder`와 `parseInboxViewMode`를 호출한다
- **결과**:
  - `INB-ADM-27.1` `normalizeMediaFolder`는 `undefined`를 `"inbox"`로, `" scraps "`를 `"scraps"`로 정규화하고 빈 문자열·공백만 있는 값은 오류를 던진다
  - `INB-ADM-27.2` `parseInboxViewMode`는 `"masonry"`와 `"list"`만 유지하고 그 외 손상된 값은 기본값 `"masonry"`로 복구한다

</details>
