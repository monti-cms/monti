# `pages/editor/` 슬라이스 1 (기본 편집 · 필드 · 저장 · 발행 · 충돌) 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 1·2·5절, [`docs/acceptance/core/entries.md`](../../../core/entries.md), [`docs/acceptance/core/rich-text.md`](../../../core/rich-text.md), [`docs/acceptance/admin/README.md`](../../README.md) 및 브랜드 시안([`editor-brand.html`](../../../../design/admin/mockups/editor-brand.html))을 바탕으로 정한 순수 에디터 1차 슬라이스의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 진입 · 레이아웃 · 새 글 | `AdminFrame` 안에서 사이드바 상태와 하단 몬티 바텀바를 그대로 유지하며 전체 높이 본문 도화지 위에 떠 있는 상단 모서리 막대(`EditorTopbar`), 중앙 제목·본문(TipTap), 우측 토글 `글 설정` 패널로 글을 연다. `id: "new"`는 `?template`·`?folder`·`?locale`을 이어받아 첫 저장으로 생성하고, `body: false` 컬렉션은 목록 화면 오른쪽 상세 패널의 필드 폼으로 편집한다 | 로딩 표시, 없는 글(`NOT_FOUND`) 안내, 조회 실패 재시도, 새 글 생성 중 중복 요청 차단 |
| 본문 · 스키마 필드 편집 | `/` 슬래시 메뉴로 문단·제목(H1~H3)·목록·인용·코드 블록·구분선을 넣고, 선택 서식 막대로 굵게·기울임·밑줄·취소선·인라인 코드·링크를 적용한다. `글 설정` 패널에서 슬러그와 스키마 필드(`text`·`number`·`boolean`·`date`·`select`·`relation`·`conditional`·`media` 미리보기/제거)를 편집한다 | 위험한 링크 URL(`javascript:`, `//host`, `/\host`, 제어 문자) 거절, 왕복 변환 시 기존 블록 `id`·`orderedList.start` 및 확장·커스텀 블록(`checklist`·`image`·`table`·`file`·`footnote`·`callout`)·인라인(`hardBreak`·`footnoteRef`)·마크(`sup`·`sub`) 보존, 중복 블록 `id` 정규화 |
| 저장 · 발행 · 충돌 | 입력 멈춤 후 자동 저장과 상단바 `저장` 버튼 즉시 저장(`expected_version` 포함), 블로그 미리보기 연결(`onPreview`), 발행본 읽기 전용 전환·발행본으로 되돌리기, `발행하기`(새 글 포함)·`발행 취소`·`복제`·`휴지통으로`(`body: false` 컬렉션은 `공개하기`·`공개됨`·`공개 취소`·`공개본 보기`·`복제`)를 제공한다 | 저장 직렬화(자동 저장·즉시 저장 경합 차단), 슬러그·필수 필드 누락 및 서버 발행 거절(`BAD_REQUEST`·`CONFLICT`) 안내, `CONFLICT` 시 동시 수정 비교 vs 슬러그 중복 구분, 편집 중 글 삭제(`NOT_FOUND`)·저장 실패 시 미저장 보존, 미저장 이탈 확인, 발행 중 중복 클릭 차단, 작업본·발행본 검토 버전 불일치 시 미저장 여부에 따른 기존 충돌 복구 |

> **공통 계약**:
> - **순수 에디터 범위 (AI · 커스텀 단축키 제외)**: AI 도크·제안 카드·인라인 diff와 커스텀 키보드 단축키(`Cmd/Ctrl+S` 등)는 이 문서에 포함하지 않는다. 저장은 자동 저장과 상단바 `저장` 버튼으로 수행한다. 미디어 피커와 이미지·표·각주 편집은 [`blocks.md`](blocks.md), 블록 핸들·슬래시·서식·되돌리기는 `interaction.md`, 다국어 번역·원문 비교는 `translation.md`에서 다룬다.
> - **core `entries` 계약 일치**:
>   - **비교 버전과 표시 날짜 분리**: 작업본 `version`과 발행본 `published_version`(미발행은 `null`)은 코어의 글별 비교 버전으로 전달한다. `updated_at`·`published_updated_at`·`published_at`은 날짜 표현과 기존 정렬에 사용하며 동시성 비교의 입력으로 쓰지 않는다. 발행 응답의 발행본 버전으로 작업본 버전을 대신하지 않는다. 이전 조회가 같은 편집 세션의 발행·취소 완료 후 늦게 도착해 실제 완료 상태를 되돌리지 않게 하며, 이후 실제 조회로 확인된 새로운 상태 변경은 반영한다.
>   - **제목 필드**: 컬렉션의 제목은 `titleFieldKey`(스키마에서 `type === "text"`인 `title` → `name` → 첫 최상위 `text` 필드 순으로 고르며, 모두 없으면 `"title"`)에 저장한다.
>   - **기존 글 열기**: `entries.get({ id, locale, draft: true })`로 작업본을 조회한다. `발행본` 판으로 전환할 때만 `entries.get({ id, locale, draft: false })`를 읽기 전용으로 조회한다.
>   - **새 글(`id === "new"`)**: 초기 언어는 `?locale`(없으면 `schema.locales[0]`)이며 원문 언어가 된다. `?template`이 있으면 `templates.get` 본문으로 시작하고 `?folder`를 초기 폴더로 둔다. 첫 저장(자동 저장·`저장` 버튼·발행·복제 직전 저장)에서 `entries.create({ collection, locale, slug, folder_id, fields, body })`를 호출해 실제 `id`를 발급받고 주소(`#/c/:collection/:id`, `replace: true`)를 교체한다.
>   - **저장 직렬화**: 저장은 한 번에 하나씩만 실행한다. 저장 중 새 변경이 들어오면 진행 중인 저장이 끝난 뒤 최신 `version`을 `expected_version`으로 담아 한 번만 이어서 저장한다(`body: false` 컬렉션은 `body` 생략). 기존 글 저장(`entries.update`)은 `folder_id`를 보내지 않는다(폴더 이동은 목록 화면에서만 수행).
>   - **기존 글 저장 응답 불명과 복구**: 기존 글 `entries.update`를 보냈으나 성공 여부를 확인할 수 없으면 보낸 글·언어·`expected_version`을 기억한다. 실제 전송 연결 오류, 해석할 수 없는 성공 응답 및 원인을 확인할 수 없는 내부 오류는 서버의 명시적 거절과 구분한다. 응답을 확인하지 못한 동안에는 편집 값이 예전 저장본과 같아져도 `저장됨`으로 처리하지 않고 기존 `저장` 단추와 미저장 이탈 확인으로 지킨다. 확인된 저장 성공 응답을 받거나 기존 충돌 선택을 완료한 때에만 이 미확인 상태를 정리한다. 조회가 같은 버전을 돌려주는 것은 먼저 보낸 쓰기의 종료를 보장하지 않는다.
>     - 자동 저장의 **전송 연결 오류**에 한해 같은 편집 세션에서 지연된 복구 조회를 최대 세 번 진행한다. 명시적 서버 거절은 기존 안내를 따르고, 연결 오류로 분류되지 않은 응답 불명에는 자동 재쓰기를 하지 않는다. HTTP 어댑터 자체를 재시도하지 않으며 `ADM-API-13`의 안전한 오류와 1회 호출 규칙을 지킨다.
>     - 복구 확인 또는 미확인 상태의 직접 저장·작업 앞의 저장은 원래 글과 언어의 작업본(`entries.get({ id, locale, draft: true })`)을 읽는다. 읽은 버전과 현재 저장 기준이 원래 보낸 `expected_version`과 같을 때만 최신 편집 값으로 원래 버전을 담아 `entries.update`를 할 수 있다. 현재 입력이 예전 저장본과 같으면 자동 복구는 그 값으로 별도 쓰기를 시작하지 않고 미확인 상태를 남긴다. 이때 직접 `저장` 단추 또는 작업 앞의 명시적 저장에서는 같은 값이어도 원래 버전을 담아 `entries.update`를 호출해 먼저 보낸 요청과의 버전 경쟁을 확정한다. 조회가 실패하면 쓰지 않는다. 버전이 달라지면 내용이 같아도 저장 성공이나 자기 저장으로 보지 않고 기존 충돌 비교로 처리한다. 확인 뒤 다른 편집이 먼저 저장되더라도 원래 버전으로 거절되며, 새로운 버전으로 자동 재쓰지 않는다.
>     - 복구 확인과 그 뒤의 쓰기는 기존 저장 줄 하나에서 진행한다. 복구하는 동안 입력이 들어와도 확인 한도를 새로 시작하지 않는다. 세션이 끝났거나 입력을 버렸거나 자동 저장이 정지된 동안에는 뒤늦은 확인 결과로 자동 쓰기를 시작하지 않는다. 확인 제한이 끝나면 입력과 직접 저장·이탈 확인을 남긴다. 이 복구 규칙은 새 글 생성, 발행·취소·복제와 같은 동작의 자동 재실행을 추가하지 않는다.
>   - **블로그 미리보기 (`onPreview`)**: 미리보기는 관리자 내부 가짜 뷰가 아니라 실제 블로그(`draftMode` 등 호스트 사이트) 렌더링으로 연다. `onPreview`가 연결된 경우에만 상단바에 미리보기 버튼을 표시하며, 누르면 미저장 변경을 먼저 저장한 뒤 저장된 글로 `onPreview(entry)`를 호출한다.
  - **발행 · 발행 취소 · 되돌리기 · 복제 · 휴지통**:
>     - `발행하기`는 미저장 변경(또는 새 글)을 먼저 저장한 뒤 `entries.publish({ id, locale, expected_version, expected_published_version })`를 호출한다. 발행을 시작할 때 화면에서 검토한 `id`·`locale`·`expected_published_version`을 유지한다. 같은 편집 세션에서 검토한 작업본을 기준으로 줄에 선 자기 저장이 성공했다면 그 마지막 응답의 `version`을 `expected_version`에 넣는다. 새 글은 자기 생성 응답으로 받은 `id`·`locale`·작업본 `version`을 기준으로 같은 규칙을 따르고 `expected_published_version: null`을 쓴다. 발행 시각을 지정하는 메뉴도 같은 계약을 따른다. 화면의 필수값·슬러그 누락 확인은 `글 설정` 패널을 열어 안내하는 입력 보조이며, 기존 서버 거절은 사유를 알리고 초안 상태를 유지한다.
>     - `발행 취소`는 확인 창을 열 때 검토한 해당 글의 `id`·`locale`·`expected_published_version`을 보존해 확정 시 `entries.unpublish`를 호출한다. 이미 줄에 선 같은 편집 세션의 자기 저장이 끝날 때까지 기다린 뒤 위의 작업본 버전 규칙을 적용하되, 아직 저장되지 않은 변경을 취소를 위해 새로 저장하지 않는다. 다른 편집의 작업본이나 발행본 변경, 최신본 불러오기, 글 또는 언어 변경으로 검토했던 작업본과 자기 저장의 연속성이 끊긴 경우 이전 검토 버전을 새 값으로 대체하지 않는다. 발행과 취소 모두 이미 검토한 `expected_published_version`은 바꾸지 않으며, 본문 없는 상세 패널의 공개·공개 취소도 이 계약을 따른다.
>     - `발행본으로 되돌리기`는 확인 후 발행본(`entries.get({ id, locale, draft: false })`)의 `slug`·`fields`·`body`로 `entries.update`를 호출해 작업본을 덮어쓴다.
>     - `복제`는 미저장 변경이 있으면 먼저 저장한 뒤 `entries.duplicate({ id })`를 호출하고 복제된 글로 이동한다.
>     - `휴지통으로`는 목록 화면(`ADM-LST-11`)과 같은 기준으로 발행 이력이 없는 초안이면 확인 없이 즉시 `trash.move({ id })`를 호출하고, 발행 이력이 있으면 확인 대화창 승인 후 `trash.move({ id })`를 호출해 목록으로 돌아간다.
> - **본문 엔진(TipTap) ↔ Monti `Doc` 양방향 어댑터**: `pages/editor/model/`의 순수 변환 함수가 Monti `Doc`(`{ blocks: Block[] }`)과 TipTap JSON을 왕복 변환한다. 기존 블록의 `id`, `orderedList.attrs.start`, 확장·커스텀 블록(`checklist`·`image`·`table`·`file`·`footnote`·미등록 블록)과 미지 속성, 인라인(`hardBreak`·`footnoteRef`), 마크(`sup`·`sub`)를 손실 없이 보존한다.
> - **`CONFLICT` 구분 (동시 수정 vs 슬러그 중복)**: `entries.update`가 `CONFLICT`로 실패하면 최신 작업본(`entries.get({ id, locale, draft: true })`)을 다시 조회해 `version`을 보낸 `expected_version`과 비교한다.
>   - `version`이 달라졌으면 **동시 수정 충돌**로 보고 `내 수정본`과 `최신본`을 나란히 비교하는 대화창을 연다(`내 수정본 유지`는 최신 `version`으로 재저장, `최신본 불러오기`는 미저장 변경을 버리고 교체).
>   - `version`이 같으면 **슬러그 중복 충돌**로 보고 비교 대화창 대신 슬러그 중복 안내를 표시하며 `글 설정` 패널을 연다.
>   - 발행·취소가 `CONFLICT`로 실패하면 최신 작업본 조회의 작업본·발행본 버전을 그 요청에 담은 값과 비교한다. 두 값이 같고 발행 슬러그가 중복되면 기존 오류를 표시한다. 검토 버전이 달라졌으면 미저장 변경이 없는 화면에는 다른 곳에서 바뀌어 발행/취소하지 못했다는 토스트를 보이고 최신 작업본·발행 상태·시각을 반영한다. 미저장 내용이 있는 화면에는 기존 `내 수정본`·`최신본` 비교창을 열고 기존 선택 동작을 사용한다. 실패한 발행·취소를 자동으로 재실행하지 않는다. 최신본 조회 자체가 실패해도 기존 편집 입력과 저장 기준을 잃지 않는다.
> - **시각 · 촉감 검증**: 여백·크기·색·모션 감각은 이 문서에 적지 않고 [`docs/refactor/admin.md`](../../../../refactor/admin.md) 6절의 브라우저 3단계 검수와 오너 `agentation` 리뷰에서 확인한다.

---

## 화면 구성

시각 배치는 [`editor-brand.html`](../../../../design/admin/mockups/editor-brand.html)을 따르며 AI 제안 카드·하이라이트 없이 순수 편집기를 `AdminFrame`(사이드바 상태 유지 · 하단 몬티 바텀바) 안에 배치한다.

- **상단 모서리 막대 (`EditorTopbar`)와 하단 상태 줄**:
  - 본문 도화지(`DocumentCanvas` · `SourceSplit`)는 가로 상단 띠로 잘리지 않고 흰 판(`block`) 맨 위부터 전체 높이를 쓰며, `EditorTopbar`는 가운데를 비운 채 좌상단·우상단 모서리 위에 겹쳐 선다. 좌상단에는 글 제목·폴더 브레드크럼·상태 알약 없이 돌아가기 아이콘 단추(`40×40`) 하나만 두고, 현재 글의 발행 상태와 발행 시각(발행본 보기에서는 발행 시각)은 본문 도화지 제목 바로 위 메타 줄에 조용히 둔다. 스크롤 맨 위에서는 바탕·그림자 없이 평평하게 놓이고 본문을 스크롤하면 불투명 캡슐(`popover` 바탕 + `shadow-float`)로 떠오른다.
  - 초안 편집: 좌상단에 `< 글 목록` 버튼, 우상단에 `되돌리기`/`다시 실행` 아이콘 버튼(`body: true` 초안 편집 시) · 구분선 · 저장 상태 겸용 `저장` 아이콘 버튼(미저장 변경 시 활성, 스크린 리더용 라이브 상태 안내 포함, 기본 자동 저장 대기 `3500ms`) · (번역 글에서 원문 칸을 닫았을 때만) `원문` 열기 아이콘 버튼 · 미리보기 아이콘 버튼(`onPreview`가 있을 때만 표시) · 글 설정 패널 아이콘 토글(`PanelRight`) · `발행하기`(`변경 발행`) `SplitButton`(이미 `발행됨`이고 미저장 변경이 없으면 주 버튼만 비활성화하고 메뉴 단추는 유지; 메뉴: `바뀜` 글에서 `발행본 보기`·`발행본으로 되돌리기`, 발행 이력이 있으면 `현재 시각으로 다시 발행`·`발행 취소`, 공통 `복제`·`휴지통으로`). 하단 공통 `StatusBar`(`StatusBarHost`) 왼쪽에는 (다국어 사이트의 저장된 글일 때) 언어 메뉴만 두고, 언어 수와 무관하게 오른쪽(`Monti` 앞)에 등록된 플러그인 단추들과 `"확인할 일 N"` 플로팅 팝업 단추(항목이 1건 이상일 때)를 둔다.
  - 발행본 보기(`바뀜` 글의 `발행본 보기` 진입 시): 전용 읽기 모서리 막대로 전환해 좌상단에 `< 초안으로` 버튼, 우상단에 (번역 글에서 원문 칸을 닫았을 때만) `원문` 열기 아이콘 버튼 · 글 설정 토글 · `이 버전으로 되돌리기` · `초안으로 돌아가기`를 두고, 도화지 제목 바로 위에 발행 시각을, 하단 공통 `StatusBar` 왼쪽에 언어 메뉴(다국어일 때)를 표시한다.
- **본문 영역**:
  - `body: true` 컬렉션: 중앙에 제목 입력과 TipTap 리치 텍스트 편집기(`발행본` 판에서는 별도 상단 배너 없이 읽기 전용 본문).
  - `body: false` 컬렉션: 목록 화면 오른쪽 상세 패널(`FloatingPanel`)에서 슬러그와 스키마 필드를 직접 편집하며, 푸터의 `저장` 단추는 저장하지 않은 변경이 있거나 저장 중일 때만 보이고 저장할 것이 없으면 `저장됨`만 표시한다(저장이 끝나 `저장` 단추가 사라질 때 초점이 그 단추에 있었으면 패널로 옮긴다). 패널은 열리면 초점을 받고, 안에서 `Escape`를 누르면 닫기(`×`)와 똑같이 닫히며 초점은 패널을 연 항목으로 돌아간다(미저장 변경이 있으면 이탈 확인, 한글 조합 중이거나 안에서 연 메뉴·고르기·확인 창이 쓴 `Escape`는 제외). 상태 배지와 푸터 분할 단추·보조 메뉴·확인 창에서 `발행` 대신 `공개` 어휘(`공개됨`, `공개하기`/`변경 공개`, `공개 및 항목 작업`, `현재 시각으로 다시 공개`, `공개본 보기`, `공개본으로 되돌리기`, `공개 취소`, `복제`)를 쓴다.
- **오른쪽 `글 설정` 패널 (`body: true` 컬렉션, 토글)**: 상단 `글 설정` 제목 + 닫기(`×`), 아래로 `주소`(prefix 없는 슬러그 입력칸 + 입력칸 안 오른쪽 끝 `제목으로 만들기` 아이콘 버튼) · 컬렉션 스키마의 나머지 필드(제목 필드 제외, 폴더 이동은 목록 화면에서만 수행).

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-EDT-1</code></strong> <code>[story]</code> 기존 글을 열면 상단바, 본문, 글 설정 패널이 현재 글 값으로 표시된다</summary>

- **전제**: 폴더 `안내` 안에 속한 `바뀜` 상태의 `posts` 글이 `fields.title`, 본문, 슬러그, 요약, 태그와 함께 있다
- **행동**: 해당 글을 편집 화면으로 열고 `글 설정` 패널 토글을 클릭한다
- **결과**:
  - `ADM-EDT-1.1` 상단 모서리 막대에 목록 돌아가기 버튼, `저장됨` 표시, 발행 분할 버튼이 표시되고 본문 도화지 제목 바로 위에 `바뀜` 상태 배지가 표시되며 상단에 글 제목과 폴더 경로 브레드크럼은 표시되지 않는다
  - `ADM-EDT-1.2` 본문 영역에 `fields.title` 값과 기존 문단 내용이 표시된다
  - `ADM-EDT-1.3` `글 설정` 패널에 현재 슬러그, 요약, 태그 값이 표시된다

</details>

<details>
<summary><strong><code>ADM-EDT-2</code></strong> <code>[story]</code> 새 글 화면에서 템플릿과 폴더를 이어받아 첫 저장으로 글을 만든다</summary>

- **전제**: `posts` 컬렉션에 폴더 `안내`와 템플릿 `공지 틀`이 있고 기본 언어는 `ko`다
- **행동**: `id: "new"`, `template: <공지 틀 id>`, `folder: <안내 id>`로 편집 화면을 열어 제목 `새 공지`를 입력하고 상단바 `저장` 버튼을 누른다
- **결과**:
  - `ADM-EDT-2.1` 화면이 열릴 때 템플릿 `공지 틀`의 본문이 채워져 있다
  - `ADM-EDT-2.2` `entries.create`가 `collection: "posts"`, `locale: "ko"`, `folder_id: <안내 id>`, `fields.title: "새 공지"`와 본문으로 호출된다
  - `ADM-EDT-2.3` 생성 후 발급된 글 `id`로 주소 교체 콜백이 `replace: true`로 호출되고 상태가 `저장됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-3</code></strong> <code>[story]</code> 내용을 고치면 잠시 뒤 자동으로 저장된다</summary>

- **전제**: 저장된 `posts` 글이 편집 화면에 열려 있다
- **행동**: 제목을 `자동 저장 제목`으로 고치고 자동 저장 디바운스 시간이 지나기를 기다린다
- **결과**:
  - `ADM-EDT-3.1` 입력 직후 상태가 `저장 안 됨`으로 바뀐다
  - `ADM-EDT-3.2` 디바운스 후 `entries.update`가 `fields.title: "자동 저장 제목"`과 직전 `expected_version`으로 자동 호출되고 상태가 `저장됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-4</code></strong> <code>[story]</code> 저장 버튼으로 변경된 내용을 기다리지 않고 즉시 저장한다</summary>

- **전제**: 저장된 `posts` 글이 편집 화면에 열려 있다
- **행동**: 본문 문단을 고친 직후 상단바 `저장` 버튼을 누른다
- **결과**:
  - `ADM-EDT-4.1` 디바운스를 기다리지 않고 `entries.update`가 수정된 `body`와 `expected_version`으로 즉시 호출된다
  - `ADM-EDT-4.2` 저장 완료 후 상태가 `저장됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-5</code></strong> <code>[story]</code> 슬래시 메뉴로 본문 블록 종류를 바꾼다</summary>

- **전제**: `posts` 글이 편집 화면에 열려 있다
- **행동**: 빈 문단에 `/`를 입력해 슬래시 메뉴를 열고 `제목 2`를 선택한 뒤 `둘째 장`을 입력하고 저장한다
- **결과**:
  - `ADM-EDT-5.1` `/` 입력 시 블록 선택 메뉴가 열린다
  - `ADM-EDT-5.2` 저장 시 호출된 `entries.update`의 `body.blocks`에 `type: "heading"`, `attrs.level: 2`, 텍스트 `둘째 장` 블록이 포함된다

</details>

<details>
<summary><strong><code>ADM-EDT-6</code></strong> <code>[story]</code> 글자를 선택해 서식 막대로 굵게와 링크를 적용한다</summary>

- **전제**: 본문에 일반 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 문단 안 단어 하나를 선택해 서식 막대에서 `굵게`를 누르고 이어서 링크 입력에 `https://example.dev`를 적용한 뒤 저장한다
- **결과**:
  - `ADM-EDT-6.1` 글자 선택 시 인라인 서식 막대가 표시된다
  - `ADM-EDT-6.2` 저장 시 호출된 `entries.update`의 `body` 텍스트 노드에 `bold` 마크와 `{ type: "link", href: "https://example.dev" }` 마크가 포함된다

</details>

<details>
<summary><strong><code>ADM-EDT-7</code></strong> <code>[story]</code> 글 설정 패널에서 슬러그와 스키마 필드를 수정해 저장한다</summary>

- **전제**: `text`, `number`, `boolean`, `date`, `select`, `relation`, `conditional` 필드가 정의된 컬렉션의 글이 열려 있다
- **행동**: `글 설정` 패널에서 슬러그와 `text`·`number`·`boolean`·`date`·`select`·`relation` 값(기존 항목 선택 및 본문 없는 대상 컬렉션의 인라인 새 값 생성 포함), 조건부 분기·하위 필드를 수정하고 저장한다
- **결과**:
  - `ADM-EDT-7.1` `entries.update`에 변경된 `slug`가 전달된다
  - `ADM-EDT-7.2` `entries.update`의 `fields`에 변경된 `text`·`number`·`boolean`·`select`·`relation` 값과 오프셋이 포함된 ISO `date` 문자열, `{ option, fields }` 형태의 조건부 필드 값이 전달된다
  - `ADM-EDT-7.3` 다중 `relation` 드롭다운에서 목록에 없는 이름을 입력해 새로 만들기를 고르면 대상 컬렉션에 `entries.create`가 호출되고 반환된 `id`가 즉시 `fields` 선택 목록에 합쳐져 저장된다

</details>

<details>
<summary><strong><code>ADM-EDT-8</code></strong> <code>[story]</code> 글 설정 패널에서 연결된 미디어 필드를 미리 보고 제거한다</summary>

- **전제**: `media` 타입 `cover` 필드에 이미지 파일이 연결된 `posts` 글이 열려 있다
- **행동**: `글 설정` 패널을 열어 연결된 대표 이미지를 확인하고 제거 버튼을 누른 뒤 저장한다
- **결과**:
  - `ADM-EDT-8.1` `글 설정` 패널에 연결된 이미지 파일의 미리보기와 파일명이 표시된다
  - `ADM-EDT-8.2` 제거 후 저장 시 `entries.update`의 `fields`에서 `cover`가 비워져 전달된다

</details>

<details>
<summary><strong><code>ADM-EDT-9</code></strong> <code>[story]</code> 본문이 없는 컬렉션은 목록 오른쪽 상세 패널의 필드 폼으로 편집한다</summary>

- **전제**: `body: false`인 `tags` 컬렉션의 글 하나가 있다
- **행동**: 해당 `tags` 글을 오른쪽 상세 패널(`EntrySideEditor`)로 열어 `이름`을 `업데이트`로 고치고 저장한다
- **결과**:
  - `ADM-EDT-9.1` 본문 리치 텍스트 편집기가 표시되지 않고 상세 패널 폼에 슬러그와 `이름` 입력칸이 표시된다
  - `ADM-EDT-9.2` 저장 시 `entries.update`가 `body` 없이 `fields.name: "업데이트"`로 호출된다

</details>

<details>
<summary><strong><code>ADM-EDT-10</code></strong> <code>[story]</code> 미리보기가 연결된 경우 변경을 저장한 뒤 실제 블로그 미리보기를 연다</summary>

- **전제**: `onPreview` 콜백이 연결된 편집 화면에 저장된 `posts` 글이 열려 있다
- **행동**: 제목을 고친 뒤 상단바의 미리보기 버튼을 누른다
- **결과**:
  - `ADM-EDT-10.1` 미저장 변경이 먼저 `entries.update`로 저장된다
  - `ADM-EDT-10.2` 저장이 끝난 글 객체로 `onPreview` 콜백이 호출된다

</details>

<details>
<summary><strong><code>ADM-EDT-11</code></strong> <code>[story]</code> 발행 이력이 있는 글에서 발행본을 읽기 전용으로 확인한다</summary>

- **전제**: 발행본(`옛 제목`)과 다른 초안(`고친 제목`)을 가진 `바뀜` 상태의 `posts` 글이 열려 있다
- **행동**: 발행 분할 메뉴에서 `발행본 보기`를 선택한다
- **결과**:
  - `ADM-EDT-11.1` `entries.get({ id, locale, draft: false })`가 호출된다
  - `ADM-EDT-11.2` 전용 발행본 헤더(`이 버전으로 되돌리기` · `초안으로 돌아가기`)와 함께 발행본의 `옛 제목`과 본문이 읽기 전용으로 표시되고 편집 입력이 비활성화된다

</details>

<details>
<summary><strong><code>ADM-EDT-12</code></strong> <code>[story]</code> 바뀐 초안을 발행본 내용으로 되돌린다</summary>

- **전제**: 발행본(`옛 제목`)과 다른 초안(`고친 제목`)을 가진 `바뀜` 상태의 `posts` 글이 열려 있다
- **행동**: 발행 분할 메뉴의 `발행본으로 되돌리기`를 눌러 확인 대화창을 승인한다
- **결과**:
  - `ADM-EDT-12.1` 발행본의 슬러그·필드·본문으로 `entries.update`가 호출된다
  - `ADM-EDT-12.2` 초안 편집 화면의 제목이 `옛 제목`으로 바뀌고 상태가 `저장됨`이 된다

</details>

<details>
<summary><strong><code>ADM-EDT-13</code></strong> <code>[story]</code> 미저장 변경이 있는 초안을 발행하면 저장 후 발행한다</summary>

- **전제**: 슬러그와 필수 필드가 채워진 `초안` 상태의 `posts` 글이 열려 있다
- **행동**: 제목을 고친 뒤 저장을 기다리지 않고 `발행하기`를 누른다
- **결과**:
  - `ADM-EDT-13.1` `entries.update`로 변경분이 먼저 저장된 뒤, 같은 편집 세션에서 이어진 마지막 자기 저장 응답의 작업본 `version`과 발행 시작 시 검토한 발행본 `published_version`을 각각 `expected_version`, `expected_published_version`으로 넣은 `entries.publish({ id, locale, expected_version, expected_published_version })`가 순서대로 호출된다
  - `ADM-EDT-13.2` 발행 완료 후 상태 배지가 `발행됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-14</code></strong> <code>[story]</code> 저장하지 않은 새 글에서 바로 발행하면 생성 후 발행한다</summary>

- **전제**: `id: "new"`로 `posts` 새 글 화면이 열려 있다
- **행동**: 제목과 슬러그를 입력한 뒤 저장을 기다리지 않고 `발행하기`를 누른다
- **결과**:
  - `ADM-EDT-14.1` `entries.create`가 먼저 호출되고 반환된 `id`·`locale`·`version` 및 `expected_published_version: null`로 `entries.publish`가 이어서 호출된다
  - `ADM-EDT-14.2` 주소가 새 글 `id`로 교체(`replace: true`)되고 상태 배지가 `발행됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-15</code></strong> <code>[story]</code> 발행된 글의 발행을 확인 후 취소한다</summary>

- **전제**: `발행됨` 상태의 `posts` 글이 열려 있다
- **행동**: 발행 분할 메뉴에서 `발행 취소`를 눌러 확인 대화창을 승인한다
- **결과**:
  - `ADM-EDT-15.1` 확인 전에는 호출되지 않고, 승인 후 확인 창을 열 때 검토한 `id`·`locale`·`expected_published_version` 및 그때의 작업본 버전(연속된 자기 저장이 성공했으면 마지막 자기 저장 응답의 `version`)을 `expected_version`으로 담은 `entries.unpublish`가 호출된다
  - `ADM-EDT-15.2` 상태 배지가 `초안`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-16</code></strong> <code>[story]</code> 미저장 변경이 있는 글을 복제하면 저장 후 복제본으로 이동한다</summary>

- **전제**: 저장된 `posts` 글이 편집 화면에 열려 있다
- **행동**: 제목을 고친 뒤 발행 분할 메뉴에서 `복제`를 선택한다
- **결과**:
  - `ADM-EDT-16.1` 미저장 변경을 먼저 `entries.update`로 저장한 뒤 `entries.duplicate({ id })`가 호출된다
  - `ADM-EDT-16.2` 복제된 새 글 id로 이동 콜백이 호출된다

</details>

<details>
<summary><strong><code>ADM-EDT-17</code></strong> <code>[story]</code> 발행 이력 여부에 따라 휴지통 이동을 즉시 실행하거나 확인 후 실행한다</summary>

- **전제**: 어느 언어에도 발행본이 없는 `초안` 글과 발행 이력이 있는 `발행됨` 글이 각각 주어진다
- **행동**: 각 글의 발행 분할 메뉴에서 `휴지통으로`를 선택하고, 확인 대화창이 뜨면 승인한다
- **결과**:
  - `ADM-EDT-17.1` `초안` 글은 확인 대화창 없이 즉시 `trash.move({ id })`가 호출되고 목록 돌아가기 콜백이 실행된다
  - `ADM-EDT-17.2` `발행됨` 글은 확인 대화창이 열리고 승인 후 `trash.move({ id })`와 목록 돌아가기 콜백이 실행된다

</details>

<details>
<summary><strong><code>ADM-EDT-39</code></strong> <code>[story]</code> 발행 이력이 있는 글에서 현재 시각으로 다시 발행하면 미저장 변경을 저장한 뒤 발행 시각을 갱신한다</summary>

- **전제**: 발행 이력이 있는 `바뀜` 상태의 `posts` 글이 편집 화면에 열려 있다
- **행동**: 제목을 고친 뒤 발행 분할 메뉴에서 `현재 시각으로 다시 발행`을 선택한다
- **결과**:
  - `ADM-EDT-39.1` 미저장 변경이 먼저 `entries.update`로 저장된 뒤, 그 저장 응답의 작업본 `version`과 발행 시작 시 검토한 발행본 버전 및 지정한 ISO 8601 `published_at`을 담아 `entries.publish`가 호출된다
  - `ADM-EDT-39.2` 완료 후 상태 배지가 `발행됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-40</code></strong> <code>[story]</code> 글 설정의 주소 칸에서 <code>제목으로 만들기</code>를 누르면 제목으로 만든 주소로 바꾸고 입력칸을 전체 선택한다</summary>

- **전제**: 제목이 `"제주 여행 2026"`이고 기존 주소가 `"old-slug"`인 `posts` 글이 편집 화면에 열려 있다
- **행동**: `글 설정` 패널을 열어 `제목으로 만들기` 버튼을 누른 뒤 저장한다
- **결과**:
  - `ADM-EDT-40.1` 주소 입력칸 값이 로마자 슬러그(`"jeju-yeohaeng-2026"`)로 바뀌고 입력칸 텍스트가 전체 선택되며, 이미 같은 주소가 들어 있거나 제목이 비어 있으면 버튼이 비활성화된다
  - `ADM-EDT-40.2` 저장 시 `entries.update`에 새 `slug`가 전달된다

</details>

<details>
<summary><strong><code>ADM-EDT-42</code></strong> <code>[story]</code> 본문이 없는 컬렉션 상세 패널에서 공개하기를 누르면 항목을 공개하고 공개됨으로 표시한다</summary>

- **전제**: `body: false`인 `tags` 컬렉션에 주소와 이름이 채워진 `초안` 항목이 상세 패널(`EntrySideEditor`)로 열려 있다
- **행동**: 패널 푸터의 `공개하기` 단추를 클릭한다
- **결과**:
  - `ADM-EDT-42.1` 검토한 작업본·발행본의 버전 입력을 포함한 `entries.publish({ id, locale, expected_version, expected_published_version })`가 호출된다
  - `ADM-EDT-42.2` 패널 헤더의 상태 배지가 `공개됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-43</code></strong> <code>[story]</code> 본문이 없는 컬렉션 상세 패널에서 바뀐 항목의 공개 메뉴는 공개 어휘와 복제 항목을 보여 준다</summary>

- **전제**: 단일 언어(`ko`) 사이트의 `body: false`인 `tags` 컬렉션에 발행본과 다른 초안을 가진 `바뀜` 상태의 항목이 상세 패널(`EntrySideEditor`)로 열려 있다
- **행동**: 패널 푸터의 `공개 및 항목 작업` 분할 메뉴 단추를 클릭한다
- **결과**:
  - `ADM-EDT-43.1` 푸터 주 단추가 `변경 공개`로 표시된다
  - `ADM-EDT-43.2` 열린 메뉴의 항목 목록이 `현재 시각으로 다시 공개`, `공개본 보기`, `공개본으로 되돌리기`, `공개 취소`, `복제`, `휴지통으로` 순서이다

</details>

<details>
<summary><strong><code>ADM-EDT-44</code></strong> <code>[story]</code> 본문이 없는 컬렉션 상세 패널에서 공개된 항목의 공개 취소는 확인 창을 거쳐 실행한다</summary>

- **전제**: `body: false`인 `tags` 컬렉션에 `공개됨` 상태의 항목이 상세 패널(`EntrySideEditor`)로 열려 있다
- **행동**: 패널 푸터의 `공개 및 항목 작업` 메뉴에서 `공개 취소`를 눌러 열린 확인 창을 확정한다
- **결과**:
  - `ADM-EDT-44.1` 확인 창의 제목이 `공개를 취소할까요?`로 표시된다
  - `ADM-EDT-44.2` 확정 전에는 `entries.unpublish`가 호출되지 않는다
  - `ADM-EDT-44.3` 확정 시 확인 창을 열 때 검토한 `id`·`locale`·`expected_published_version` 및 그때의 작업본 버전(연속된 자기 저장이 성공했으면 마지막 자기 저장 응답의 `version`)을 `expected_version`으로 담은 `entries.unpublish({ id, locale, expected_version, expected_published_version })`가 호출된다
  - `ADM-EDT-44.4` 패널 헤더의 상태 배지가 `초안`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-45</code></strong> <code>[story]</code> 본문을 스크롤하면 상단 모서리 막대가 떠 있는 캡슐로 전환되고 맨 위로 올리면 다시 평평해진다</summary>

- **전제**: 스크롤할 만큼 긴 본문을 가진 저장된 `posts` 글이 편집 화면에 열려 있다
- **행동**: 본문 스크롤을 아래로 내린 뒤 다시 맨 위로 올린다
- **결과**:
  - `ADM-EDT-45.1` 스크롤을 내리면 상단 모서리 막대가 떠 있는 캡슐 상태가 된다
  - `ADM-EDT-45.2` 다시 맨 위로 스크롤하면 떠 있는 캡슐 상태가 풀린다

</details>

<details>
<summary><strong><code>ADM-EDT-46</code></strong> <code>[story]</code> 편집 화면의 상태 줄 플러그인은 열린 글의 스키마와 서버 상태와 미저장 여부를 받는다</summary>

- **전제**: 발행된 `posts` 글이 편집 화면에 열려 있고, `context.collectionSchema`, `context.entry`, `context.isDirty`를 표시하는 상태 줄 플러그인이 등록되어 있다
- **행동**: 상태 줄 플러그인 팝업을 연 뒤 제목 입력칸에 글자를 입력한다
- **결과**:
  - `ADM-EDT-46.1` 팝업에 열린 컬렉션의 `collectionSchema`가 전달된다
  - `ADM-EDT-46.2` 팝업에 열린 글의 `entry.updated_at`, `entry.published_at`, `entry.locales`가 전달된다
  - `ADM-EDT-46.3` 제목을 고치기 전에는 `isDirty`가 `false`이고 고친 뒤에는 `true`가 된다

</details>

<details>
<summary><strong><code>ADM-EDT-47</code></strong> <code>[story]</code> 상태 줄 플러그인이 편집 중인 글을 교체하면 초안 보기로 돌아오며 새 내용이 즉시 반영된다</summary>

- **전제**: 발행된 `posts` 글이 편집 화면의 `발행본` 보기에 열려 있고, 버튼 클릭 시 `api.replaceEntry`로 현재 글·언어의 새 제목과 슬러그를 돌려주는 상태 줄 플러그인이 등록되어 있다
- **행동**: 상태 줄 플러그인 팝업을 열어 글 교체 버튼을 클릭한다
- **결과**:
  - `ADM-EDT-47.1` 편집 화면이 `초안` 보기로 돌아온다
  - `ADM-EDT-47.2` 제목 입력칸이 교체된 제목으로 바뀐다
  - `ADM-EDT-47.3` 상단 저장 상태가 `저장됨`이 된다

</details>

<details>
<summary><strong><code>ADM-EDT-48</code></strong> <code>[story]</code> 상태 줄 플러그인이 다른 글이나 다른 언어를 돌려주면 열려 있는 편집기 내용은 바뀌지 않는다</summary>

- **전제**: 저장된 `posts` 글이 편집 화면에 열려 있고, 버튼 클릭 시 `api.replaceEntry`에서 다른 글 ID의 글을 돌려주는 상태 줄 플러그인이 등록되어 있다
- **행동**: 상태 줄 플러그인 팝업을 열어 글 교체 버튼을 클릭한다
- **결과**:
  - `ADM-EDT-48.1` 열려 있는 편집기의 제목 입력칸이 원래 제목 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-EDT-49</code></strong> <code>[story]</code> 편집기 저장이 진행 중일 때 플러그인이 글 교체를 요청하면 저장이 끝난 뒤 최신 시점으로 이어서 실행된다</summary>

- **전제**: 저장된 `posts` 글이 편집 화면에 열려 있고, 첫 번째 `entries.update` 요청이 수동으로 완료될 때까지 보류되며, 플러그인은 `api.replaceEntry(write)` 안에서 `expectedUpdatedAt`을 받아 새 제목으로 교체된 글을 돌려준다
- **행동**: 제목을 고쳐 저장을 시작한 직후(저장이 끝나기 전에) 플러그인의 글 교체 버튼을 클릭한 뒤 보류된 저장을 완료한다
- **결과**:
  - `ADM-EDT-49.1` 진행 중이던 저장이 완료되기 전에는 플러그인의 쓰기 콜백이 실행되지 않는다
  - `ADM-EDT-49.2` 저장이 완료된 뒤 쓰기 콜백이 저장 후 새 `version`을 받아 실행되고 편집기 제목이 교체된 제목으로 반영된다

</details>

<details>
<summary><strong><code>ADM-EDT-50</code></strong> <code>[story]</code> 편집기 상단 메뉴에서 플러그인 전체 화면 모드를 열고 초안으로 돌아올 수 있다</summary>

- **전제**: 저장된 `posts` 글이 편집 화면에 열려 있고, `editorViews` 항목 `발행 이력`을 가진 플러그인이 등록되어 있다
- **행동**: 상단 `발행 및 글 작업` 메뉴에서 `발행 이력`을 클릭한 뒤, 열린 전체 화면 모드 안에서 `초안으로 돌아가기` 버튼을 클릭한다
- **결과**:
  - `ADM-EDT-50.1` `발행 이력`을 클릭하면 플러그인의 전체 화면 모드가 표시된다
  - `ADM-EDT-50.2` `초안으로 돌아가기`를 클릭하면 원래 초안 편집 화면으로 돌아온다

</details>

<details>
<summary><strong><code>ADM-EDT-51</code></strong> <code>[story]</code> <code>placement: "topbar"</code>인 플러그인 전체 화면 모드는 편집기 우상단 막대에서 열고 닫을 수 있으며 하단 상태 줄과 발행 메뉴에는 중복 표시되지 않는다</summary>

- **전제**: `posts` 편집 화면에 `placement: "topbar"`인 `MDX로 보기`(`mdx:source`) 플러그인과 기본 `placement`인 `발행 이력`(`revisions:history`) 플러그인이 함께 등록되어 있다
- **행동**: 편집기 우상단 막대와 하단 상태 줄 및 `발행 및 글 작업` 메뉴를 확인한 뒤, 우상단 막대의 `MDX로 보기` 단추를 클릭해 전체 화면 모드를 열고 `초안으로 돌아가기`로 닫는다
- **결과**:
  - `ADM-EDT-51.1` `MDX로 보기` 단추는 편집기 우상단 막대에 표시되고 하단 상태 줄과 `발행 및 글 작업` 메뉴에는 나타나지 않는다(`발행 이력`은 기존처럼 하단 상태 줄과 메뉴에 남는다)
  - `ADM-EDT-51.2` 우상단 `MDX로 보기` 단추를 클릭하면 플러그인 전체 화면 모드가 열리고, 닫으면 초안 편집 화면으로 돌아오며 초점이 우상단 `MDX로 보기` 단추로 복귀한다

</details>

<details>
<summary><strong><code>ADM-EDT-52</code></strong> <code>[story]</code> 공개 <code>DocEditor</code>는 별도 미디어 래퍼 없이 본문 편집과 지정 폴더 이미지 업로드를 수행한다</summary>

- **전제**: 메모리 클라이언트에 실제 미디어 폴더 `"folder-inbox"`가 미리 존재하고, `MediaWorkspace`로 감싸지 않은 공개 `DocEditor`가 `uploadFolderId: async () => "folder-inbox"`와 `onChange` 스파이를 연결해 마운트되어 있다
- **행동**: 문단에 글자를 입력해 `onChange`를 확인한 뒤 PNG 이미지 파일을 본문에 드롭한다
- **결과**:
  - `ADM-EDT-52.1` 별도 `MediaWorkspace` 없이도 입력한 글자가 `onChange`의 `Doc`에 반영된다
  - `ADM-EDT-52.2` 이미지 드롭 시 `media.startUpload` → 전송 뒤 `media.create`가 `folder_id: "folder-inbox"`로 호출되고 본문에 새 `image` 블록이 추가된다

</details>

<details>
<summary><strong><code>ADM-EDT-41</code></strong> <code>[unit]</code> 제목을 주소로 바꾸는 함수가 한글 로마자 변환과 영문·숫자·하이픈 정규화를 수행한다</summary>

- **전제**: 한글 제목(`"제주 여행"`), 영문·기호 혼합 제목(`"Hello, Monti CMS 2026!"`), 기호·공백뿐인 제목(`"   ---   "`)이 있다
- **행동**: 각 제목에 `slugFromTitle`을 호출한다
- **결과**:
  - `ADM-EDT-41.1` 한글 제목은 소문자 로마자·하이픈 슬러그를, 영문·기호 혼합 제목은 소문자 영문·숫자·하이픈(`"hello-monti-cms-2026"`)을 반환한다
  - `ADM-EDT-41.2` 유효한 영문·숫자가 남지 않는 제목에는 `null`을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-EDT-18</code></strong> <code>[story]</code> 글을 불러오는 동안 로딩을 표시하고 없는 글이면 안내한다</summary>

- **전제**: 글 조회가 지연되는 경우와 `NOT_FOUND`를 반환하는 경우가 주어진다
- **행동**: 지연 상태와 `NOT_FOUND` 상태를 각각 연다
- **결과**:
  - `ADM-EDT-18.1` 조회 지연 중에는 로딩 표시가 나타나고 본문 입력이 노출되지 않는다
  - `ADM-EDT-18.2` `NOT_FOUND`이면 없는 글 안내와 목록 돌아가기 버튼이 표시된다

</details>

<details>
<summary><strong><code>ADM-EDT-19</code></strong> <code>[story]</code> 글 조회에 실패하면 오류 안내를 띄우고 다시 시도로 복구한다</summary>

- **전제**: 첫 `entries.get`이 `INTERNAL_ERROR`로 실패하고 다음 호출은 성공하도록 설정되어 있다
- **행동**: 편집 화면을 열어 오류 화면에서 `다시 시도` 버튼을 누른다
- **결과**:
  - `ADM-EDT-19.1` 조회 실패 시 오류 안내와 `다시 시도` 버튼이 표시된다
  - `ADM-EDT-19.2` `다시 시도`를 누르면 다시 조회해 편집기가 정상 열린다

</details>

<details>
<summary><strong><code>ADM-EDT-20</code></strong> <code>[story]</code> 슬러그나 필수 필드가 비어 있으면 발행을 막고 글 설정 패널을 연다</summary>

- **전제**: 슬러그가 비어 있고 `글 설정` 패널이 닫힌 `초안` 상태의 `posts` 글이 열려 있다
- **행동**: `발행하기` 버튼을 누른다
- **결과**:
  - `ADM-EDT-20.1` `entries.publish`가 호출되지 않는다
  - `ADM-EDT-20.2` 누락 원인 안내가 표시되고 `글 설정` 패널이 자동으로 열린다

</details>

<details>
<summary><strong><code>ADM-EDT-21</code></strong> <code>[story]</code> 서버가 발행을 거절하면 사유를 알리고 초안 상태를 유지한다</summary>

- **전제**: 슬러그와 필수 필드가 채워진 `초안` 글에서 `entries.publish`가 `BAD_REQUEST`(휴지통 참조 등)로 실패하도록 설정되어 있다
- **행동**: `발행하기` 버튼을 누른다
- **결과**:
  - `ADM-EDT-21.1` 발행 거절 오류 안내가 표시된다
  - `ADM-EDT-21.2` 상태 배지가 `초안`으로 유지된다

</details>

<details>
<summary><strong><code>ADM-EDT-22</code></strong> <code>[story]</code> 저장 중 동시 수정 충돌이 나면 나란히 비교해 최신본을 불러온다</summary>

- **전제**: `entries.update`가 `CONFLICT`를 반환하고 다시 조회한 최신 작업본의 `version`이 보낸 `expected_version`과 다르며, 내 작업본과 최신 작업본에는 값이 다른 표 칸과 이미지 설명이 있다
- **행동**: 내용을 고쳐 상단바 `저장` 버튼으로 저장해 충돌 대화창을 연 뒤 `최신본 불러오기`를 누른다
- **결과**:
  - `ADM-EDT-22.1` 충돌 대화창에 `내 수정본`과 `최신본`의 변경 내용이 나란히 표시된다
  - `ADM-EDT-22.2` `최신본 불러오기`를 누르면 대화창이 닫히고 에디터가 최신본 내용과 `저장됨` 상태로 교체된다
  - `ADM-EDT-22.3` 본문 비교의 양쪽 칸에는 각 작업본의 표 칸 값과 이미지 설명 글자가 표시된다
  - `ADM-EDT-22.4` 최신본을 불러와 비교 창을 닫는 동안 직전에 표시한 두 작업본의 비교 내용이 그대로 보이며 닫힌 뒤 제거된다.

</details>

<details>
<summary><strong><code>ADM-EDT-23</code></strong> <code>[story]</code> 저장 중 동시 수정 충돌에서 내 수정본 유지를 고르면 최신 기준으로 다시 저장한다</summary>

- **전제**: 첫 `entries.update`가 `CONFLICT`를 반환하고 최신 작업본의 `version`이 다르며, 최신 `version`을 담아 재요청하면 성공한다
- **행동**: 내용을 고쳐 상단바 `저장` 버튼으로 저장해 충돌 대화창을 연 뒤 `내 수정본 유지`를 누른다
- **결과**:
  - `ADM-EDT-23.1` 재시도된 `entries.update`에 최신 작업본의 `version`이 `expected_version`으로 전달된다
  - `ADM-EDT-23.2` 대화창이 닫히고 내 수정 내용이 유지된 채 `저장됨` 상태가 된다

</details>

<details>
<summary><strong><code>ADM-EDT-24</code></strong> <code>[story]</code> 저장 중 슬러그가 다른 글과 겹치면 비교창 없이 슬러그 중복을 알린다</summary>

- **전제**: `entries.update`가 `CONFLICT`를 반환하고 다시 조회한 작업본의 `version`이 보낸 `expected_version`과 같다
- **행동**: `글 설정`에서 슬러그를 바꾸고 상단바 `저장` 버튼으로 저장한다
- **결과**:
  - `ADM-EDT-24.1` 동시 수정 비교 대화창이 열리지 않는다
  - `ADM-EDT-24.2` 슬러그 중복 오류 안내가 표시되고 `저장 안 됨` 상태가 유지된다

</details>

<details>
<summary><strong><code>ADM-EDT-25</code></strong> <code>[story]</code> 저장에 실패하거나 편집 중 글이 사라지면 안내하고 입력 내용을 보존한다</summary>

- **전제**: `entries.update`가 `INTERNAL_ERROR` 또는 `NOT_FOUND`로 실패하도록 설정된 `posts` 글이 열려 있다
- **행동**: 제목을 고쳐 상단바 `저장` 버튼으로 저장을 시도한다
- **결과**:
  - `ADM-EDT-25.1` 오류 안내 토스트가 표시된다
  - `ADM-EDT-25.2` 입력한 제목이 사라지지 않고 `저장 안 됨` 상태가 유지된다

</details>

<details>
<summary><strong><code>ADM-EDT-26</code></strong> <code>[story]</code> 저장하지 않은 변경이 있을 때 나가려 하면 확인 대화창으로 막는다</summary>

- **전제**: 저장되지 않은 변경이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 상단바 뒤로가기 버튼을 눌러 확인 대화창에서 `취소`를 누른 뒤, 다시 뒤로가기 후 `나가기`를 누른다
- **결과**:
  - `ADM-EDT-26.1` 첫 뒤로가기 시 이탈 확인 대화창이 열리고 `취소`를 누르면 목록 이동 콜백이 호출되지 않는다
  - `ADM-EDT-26.2` 다시 뒤로가기 후 `나가기`를 누르면 목록 이동 콜백이 호출된다

</details>

<details>
<summary><strong><code>ADM-EDT-27</code></strong> <code>[story]</code> 서식 막대에 위험한 링크 주소를 입력하면 거절한다</summary>

- **전제**: 본문에 일반 문단이 있는 `posts` 글이 편집 화면에 열려 있다
- **행동**: 단어를 선택해 서식 막대 링크 입력에 `javascript:alert(1)`을 넣고 적용을 누른 뒤, `/docs/start`로 고쳐 다시 적용한다
- **결과**:
  - `ADM-EDT-27.1` `javascript:alert(1)` 입력 시 허용되지 않는 링크 주소 안내가 표시되고 링크 마크가 적용되지 않는다
  - `ADM-EDT-27.2` `/docs/start`로 고쳐 적용하면 링크 마크가 정상 적용된다

</details>

<details>
<summary><strong><code>ADM-EDT-28</code></strong> <code>[story]</code> 새 글 생성이 진행 중일 때 다시 저장해도 중복 생성하지 않는다</summary>

- **전제**: `entries.create` 응답이 지연되도록 설정된 `id: "new"` 새 글 화면이 열려 있다
- **행동**: 제목을 입력하고 상단바 `저장` 버튼을 연속으로 두 번 누른다
- **결과**:
  - `ADM-EDT-28.1` `entries.create`가 1회만 호출된다
  - `ADM-EDT-28.2` 생성 완료 후 상태가 `저장됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-29</code></strong> <code>[story]</code> 저장이 진행되는 동안 다시 저장해도 직전 응답 기준으로 차례대로 저장한다</summary>

- **전제**: 첫 `entries.update` 응답이 지연되도록 설정된 `posts` 글이 열려 있다
- **행동**: 제목을 고쳐 상단바 `저장` 버튼을 누른 직후 응답 전에 제목을 한 번 더 고쳐 상단바 `저장` 버튼을 누른다
- **결과**:
  - `ADM-EDT-29.1` 첫 `entries.update`가 끝나기 전에는 두 번째 `entries.update`가 호출되지 않는다
  - `ADM-EDT-29.2` 두 번째 `entries.update`는 첫 응답이 돌려준 새 `version`을 `expected_version`으로 담아 호출된다

</details>

<details>
<summary><strong><code>ADM-EDT-30</code></strong> <code>[story]</code> 발행이 진행 중일 때 발행 버튼과 분할 메뉴를 비활성화한다</summary>

- **전제**: `entries.publish` 응답이 지연되도록 설정된 `초안` 글이 열려 있다
- **행동**: `발행하기` 버튼을 누르고 응답이 오기 전 버튼 상태를 확인한다
- **결과**:
  - `ADM-EDT-30.1` `발행하기` 버튼과 분할 메뉴 열기 버튼이 비활성화된다
  - `ADM-EDT-30.2` 응답이 끝나면 분할 메뉴 버튼이 다시 활성화되고 상태 배지가 `발행됨`으로 바뀐다

</details>

<details>
<summary><strong><code>ADM-EDT-53</code></strong> <code>[story]</code> 공개 <code>DocEditor</code>에 <code>readOnly</code>를 주면 편집 영역이 잠겨 수정할 수 없다</summary>

- **전제**: `MediaWorkspace`로 감싸지 않은 공개 `DocEditor`가 `readOnly: true`로 마운트되어 있다
- **행동**: 편집 영역의 상태를 확인한다
- **결과**:
  - `ADM-EDT-53.1` 편집 영역이 `contenteditable="false"`로 유지된다

</details>

<details>
<summary><strong><code>ADM-EDT-54</code></strong> <code>[story]</code> <code>DocEditor</code>의 비동기 업로드 폴더 해석이 실패하거나 취소되면 최상위 폴더로 잘못 올리지 않고 안전하게 중단한다</summary>

- **전제**: 메모리 클라이언트에 실제 미디어 폴더 `"folder-inbox"`가 있고, 공개 `DocEditor`의 `uploadFolderId`가 ① 첫 호출에서는 실패하고 재시도 호출에서는 `"folder-inbox"`를 돌려주는 상태와, ② 지연된 Promise로 대기 중인 상태가 준비되어 있다
- **행동**: ① 첫 실패 상태에서 PNG 이미지 파일을 드롭해 실패 카드와 `media.startUpload` 미호출을 확인한 뒤 `다시 시도`를 클릭하고, ② 지연 대기 상태에서 두 번째 PNG 파일을 드롭한 뒤 해석 완료 전에 업로드 카드의 취소(`닫기`)를 누르고 지연된 폴더 Promise를 완료한다
- **결과**:
  - `ADM-EDT-54.1` 폴더 해석 실패 시 최상위(`folder_id: null`)로 `media.startUpload`·`media.create`가 호출되지 않고 실패·재시도 카드가 표시된다
  - `ADM-EDT-54.2` `다시 시도` 클릭 시 `"folder-inbox"`로 정상 업로드되어 `image` 블록이 삽입된다
  - `ADM-EDT-54.3` 폴더 해석 중 취소하면 뒤늦게 폴더 Promise가 완료되어도 `media.startUpload`가 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-EDT-55</code></strong> <code>[story]</code> 편집기 슬래시 메뉴에서 플러그인 항목을 고르면 커서 아래 선택 창에서 본문에 블록을 삽입하고 <code>api.openStatusBar</code>는 전환된 화면에서 팝업을 연다</summary>

- **전제**: `editorSlash` 항목과 `statusBar` 팝업을 등록한 플러그인이 연결된 편집기가 열려 있다
- **행동**: ① 상태 줄 맥락 전환과 함께 `api.openStatusBar`로 등록된 팝업을 열고, ② 본문에서 `/`를 쳐 플러그인 슬래시 항목을 고른 뒤 커서 아래 열린 선택 창에서 블록을 삽입한다
- **결과**:
  - `ADM-EDT-55.1` 입력한 `/…` 텍스트가 지워지고 선택 창이 넘긴 블록이 본문에 삽입된다
  - `ADM-EDT-55.2` `api.openStatusBar` 호출로 대상 상태 줄 팝업이 열린다

</details>

<details>
<summary><strong><code>ADM-EDT-56</code></strong> <code>[story]</code> 새 글을 처음 저장하면 플러그인이 생긴 글을 알게 되고, 편집 화면의 이름은 첫 저장을 지나도 그대로다</summary>

- **전제**: `onEntryCreated`와 상태 줄 맥락의 `editorSessionId`를 기록하는 플러그인이 등록된 저장하지 않은 새 `posts` 글이 열려 있다
- **행동**: 제목을 적어 저장하고, 제목을 고쳐 한 번 더 저장한 뒤, `글 복제`로 다른 글을 연다
- **결과**:
  - `ADM-EDT-56.1` `onEntryCreated`가 생긴 글의 `collection` · `entryId`와 저장 전 맥락의 `editorSessionId`로 한 번만 호출된다
  - `ADM-EDT-56.2` 저장 뒤 맥락의 `entryId`는 생긴 글이고 `editorSessionId`는 저장 전과 같다
  - `ADM-EDT-56.3` 복제한 글을 열면 `editorSessionId`가 바뀌고 `onEntryCreated`는 다시 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-EDT-57</code></strong> <code>[story]</code> 플러그인이 기다렸다 넣는 본문은 넣으려던 글에만 들어간다</summary>

- **전제**: 저장하지 않은 새 `posts` 글에서, 누를 때의 `editorSessionId`로 `api.insertBodyBlocks`를 늦게 부르는 플러그인이 등록되어 있다
- **행동**: ① 넣기를 시작하고 첫 저장이 끝난 뒤 블록을 넣고, ② 넣기를 다시 시작하고 `글 복제`로 다른 글을 연 뒤 블록을 넣는다
- **결과**:
  - `ADM-EDT-57.1` ① 첫 저장을 지나도 같은 글이라 본문에 들어가고 `true`를 돌려준다
  - `ADM-EDT-57.2` ② `false`를 돌려주고 복제한 글의 본문은 그대로이며 저장할 변경이 생기지 않는다

</details>

<details>
<summary><strong><code>ADM-EDT-58</code></strong> <code>[story]</code> 플러그인이 넣은 글이 <code>/</code>로 끝나도 슬래시 메뉴가 열리지 않는다</summary>

- **전제**: `api.insertBodyBlocks`로 `"https://example.com/post/"` 문단을 넣는 플러그인이 등록되어 있다
- **행동**: ① 블록을 넣고 `Enter`를 누르고, ② 한 번 더 넣고 글자를 이어 친 뒤, ③ 한 번 더 넣고 `/`를 친다
- **결과**:
  - `ADM-EDT-58.1` ① 메뉴가 열리지 않고 `Enter` 뒤에도 주소 끝의 `/`가 남는다
  - `ADM-EDT-58.2` ② 이어 친 글자로도 메뉴가 열리지 않는다
  - `ADM-EDT-58.3` ③ 직접 친 `/`에는 메뉴가 열린다

</details>

<details>
<summary><strong><code>ADM-EDT-59</code></strong> <code>[story]</code> 편집 화면을 떠나면 보내던 첫 저장까지 끝난 뒤 플러그인에 한 번 알린다</summary>

- **전제**: `onEntryCreated`와 `onEditorSessionEnd`를 기록하는 플러그인이 등록된 저장하지 않은 새 `posts` 글이 열려 있고 `entries.create`의 답이 늦게 온다
- **행동**: 제목을 적어 저장을 누르고, 답이 오기 전에 편집 화면을 떠난 뒤 답을 받는다
- **결과**:
  - `ADM-EDT-59.1` 답이 오기 전에는 `onEditorSessionEnd`가 호출되지 않는다
  - `ADM-EDT-59.2` 답이 오면 `onEntryCreated`, `onEditorSessionEnd` 차례로 같은 `editorSessionId`로 한 번씩 호출된다

</details>

---

<details>
<summary><strong><code>ADM-EDT-60</code></strong> <code>[story]</code> 내 변경을 저장한 뒤 발행하려는 사이 다른 편집기가 고치면 최신 글을 보여 주고 발행하지 않는다</summary>

- **전제**: `posts` 편집기에서 제목 편집 후 발행을 누르면 자기 저장이 성공하고, 그 직후 다른 편집기가 제목·본문을 수정해 저장한다. 발행 응답은 해당 버전 불일치 `CONFLICT`, 다시 조회한 값은 다른 편집기의 최신 작업본과 현재 발행 상태이다. 자기 저장 뒤 화면에 추가 미저장 변경은 없다.
- **행동**: 제목을 고친 뒤 `발행하기`를 누르고 요청 결과를 기다린다.
- **결과**:
  - `ADM-EDT-60.1` 발행 요청의 `expected_version`은 자기 저장 응답의 것, `expected_published_version`은 발행 시작 시 검토한 값이다.
  - `ADM-EDT-60.2` 다른 곳에서 바뀌어 발행하지 못했다는 토스트가 표시된다.
  - `ADM-EDT-60.3` 에디터의 제목·본문이 최신 작업본과 일치한다.
  - `ADM-EDT-60.4` 상태 배지 및 발행 시각이 최신 조회와 일치한다.
  - `ADM-EDT-60.5` 발행 요청이 한 번뿐이다.
  - `ADM-EDT-60.6` 충돌 비교창은 열리지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-61</code></strong> <code>[story]</code> 취소 확인 창을 열어 둔 사이 공개 글이 바뀌면 취소하지 않고 최신 공개 상태를 알려 준다</summary>

- **전제**: 깨끗한 `posts` 편집기의 이미 발행된 글에서 취소 확인 창을 열었으며, 그 사이 다른 편집기가 해당 발행본을 현재 시각으로 다시 발행해 발행일이 바뀐다. 작업본 버전은 같다.
- **행동**: 열어 둔 `발행 취소` 확인 창을 확정한다.
- **결과**:
  - `ADM-EDT-61.1` `entries.unpublish`는 확인 창을 열 때의 두 버전을 담아 한 번 호출된다.
  - `ADM-EDT-61.2` 다른 곳에서 바뀌어 취소하지 못했다는 토스트가 표시된다.
  - `ADM-EDT-61.3` 최신 작업본과 공개 상태 배지·발행 시각이 화면에 반영된다.
  - `ADM-EDT-61.4` 자동으로 새 취소를 제출하지 않는다.
  - `ADM-EDT-61.5` 기존 확인 창은 닫힌다.

</details>

<details>
<summary><strong><code>ADM-EDT-62</code></strong> <code>[story]</code> 발행 요청 중 이어서 고친 글이 있다면 다른 편집기의 변경과 비교할 수 있다</summary>

- **전제**: `posts` 편집기에서 발행 요청을 진행하는 동안 다른 편집기가 작업본을 저장했고, 그 요청은 검토본 불일치 `CONFLICT`로 끝나도록 보류하였다. 최신 작업본은 제목·본문이 다르다.
- **행동**: 발행 요청 결과가 도착하기 전에 제목을 고치고, 충돌 비교창에서 `최신본 불러오기`를 고른다.
- **결과**:
  - `ADM-EDT-62.1` 기존 비교창에 내 미저장 제목·내용과 최신 작업본이 나란히 표시된다.
  - `ADM-EDT-62.2` 선택 후 편집기의 작업본과 상태 배지는 최신 조회 값으로 바뀐다.
  - `ADM-EDT-62.3` 처음 실패한 발행 요청 이외 자동 재발행 호출이 없다.

</details>

<details>
<summary><strong><code>ADM-EDT-63</code></strong> <code>[story]</code> 공개 취소 중 다른 편집기가 공개본을 바꾸어도 내 미저장 항목을 비교해 저장할 수 있다</summary>

- **전제**: 본문 없는 `tags` 상세 패널에 이미 발행된 항목이 열려 있고 이름에 미저장 변경이 있다. 공개 취소 확인 창을 연 뒤 다른 편집기가 그 공개본을 다시 발행한다. 취소 호출은 검토본 불일치 `CONFLICT`이고 다시 조회한 작업본·공개 상태가 있다.
- **행동**: 열어 둔 `공개 취소` 확인 창을 확정하고 기존 충돌 비교창에서 `내 수정본 유지`를 고른다.
- **결과**:
  - `ADM-EDT-63.1` 내 미저장 이름과 최신 작업본을 기존 비교창에서 확인할 수 있다.
  - `ADM-EDT-63.2` 내 수정본 유지에 따른 `entries.update`는 다시 조회한 작업본의 `version`을 `expected_version`으로 보낸다.
  - `ADM-EDT-63.3` 편집 화면에 내 이름이 저장된 상태로 남는다.
  - `ADM-EDT-63.4` 처음 실패한 공개 취소 요청 외 자동 취소 호출이 없다.
  - `ADM-EDT-63.5` 최신 공개 상태가 유지된다.

</details>

<details>
<summary><strong><code>ADM-EDT-64</code></strong> <code>[story]</code> 발행 취소 확인을 기다리는 동안 내 자동 저장이 끝나도 다시 묻지 않고 취소한다</summary>

- **전제**: `posts` 편집기에 발행된 글이 열려 있다. 제목을 고치고 자동 저장이 완료되기 전에 발행 취소 확인 창을 열었다. 그 창을 연 뒤 같은 편집 세션의 자동 저장이 성공했으며 다른 편집에서 작업본이나 발행본을 바꾸지 않았다.
- **행동**: 열린 `발행 취소` 확인 창을 확정한다.
- **결과**:
  - `ADM-EDT-64.1` `entries.unpublish`가 한 번 호출되고, `expected_version`은 성공한 자기 저장 응답의 값, `expected_published_version`은 처음 확인 창에서 검토한 값이다.
  - `ADM-EDT-64.2` 편집 화면의 제목은 저장한 제목 그대로다.
  - `ADM-EDT-64.3` 상태 배지가 `초안`으로 바뀐다.
  - `ADM-EDT-64.4` 다른 곳에서 바뀌어 취소하지 못했다는 토스트가 나타나지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-65</code></strong> <code>[story]</code> 내 저장이 두 번 기다리고 있어도 마지막 변경까지 저장한 뒤 발행한다</summary>

- **전제**: 슬러그와 필수 필드가 채워진 `posts` 초안에서 첫 제목의 자기 저장 요청이 진행 중이며, 이어서 고친 두 번째 제목의 자기 저장이 줄에 서 있다. 다른 편집은 없다.
- **행동**: 두 자기 저장이 끝나기 전에 `발행하기`를 누른다.
- **결과**:
  - `ADM-EDT-65.1` 두 자기 저장이 순서대로 성공한 뒤 `entries.publish`가 한 번 호출되고, `expected_version`은 마지막 자기 저장 응답의 값, `expected_published_version`은 발행을 시작할 때 검토한 값이다.
  - `ADM-EDT-65.2` 발행본에 두 번째 제목이 들어 있다.
  - `ADM-EDT-65.3` 상태 배지가 `발행됨`으로 바뀐다.
  - `ADM-EDT-65.4` 다른 곳에서 바뀌어 발행하지 못했다는 토스트가 나타나지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-66</code></strong> <code>[story]</code> 발행 전 경고를 확인할 때 내 저장 두 번이 끝났다면 그대로 발행한다</summary>

- **전제**: 발행 전에 확인할 본문 경고가 있는 `posts` 초안에서 발행을 눌러 경고 확인 창을 열었다. 그때 줄에 서 있던 두 자기 저장이 성공해 최종 제목을 저장했다. 다른 편집은 없으며 확인할 본문과 번역 연결 상태는 바뀌지 않았다.
- **행동**: 열린 발행 전 경고 확인 창에서 발행을 확정한다.
- **결과**:
  - `ADM-EDT-66.1` `entries.publish`가 한 번 호출되고, `expected_version`은 마지막 자기 저장 응답의 값, `expected_published_version`은 처음 발행을 시작할 때 검토한 값이다.
  - `ADM-EDT-66.2` 발행본에 마지막으로 저장한 제목이 들어 있다.
  - `ADM-EDT-66.3` 상태 배지가 `발행됨`으로 바뀐다.
  - `ADM-EDT-66.4` 같은 경고의 확인 창이 다시 열리지 않는다.
  - `ADM-EDT-66.5` 다른 곳에서 바뀌어 발행하지 못했다는 토스트가 나타나지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-69</code></strong> <code>[story]</code> 기존 글의 자동 저장 응답을 확인할 수 없었던 뒤 서버가 다시 응답하면 원래 저장 기준으로 저장을 이어 간다</summary>

- **전제**: 기존 `posts` 글 또는 본문 없는 `tags` 항목을 편집 중이다. 자동 `entries.update` 요청이 연결 오류 또는 성공 여부를 알 수 없는 응답으로 실패했고 서버에 적용되지 않았다. 글과 언어의 작업본 버전은 그대로다.
- **행동**: 오류 안내를 확인하고 서버가 다시 응답한 뒤 직접 `저장`을 누르지 않고 기다린다. 복구 조회를 끝내기 전에 추가 입력을 하는 경우도 확인한다.
- **결과**:
  - `ADM-EDT-69.1` 처음 실패한 뒤 기존 오류 안내와 입력이 유지된다.
  - `ADM-EDT-69.2` 해당 글·언어의 작업본 확인 조회가 먼저 이루어진다.
  - `ADM-EDT-69.3` 확인 조회 후 추가 `entries.update` 한 건이 최초 요청의 `expected_version`과 그때의 최신 편집 값으로 호출된다.
  - `ADM-EDT-69.4` 추가 저장의 성공 응답을 받은 뒤 `저장됨`이 표시된다.

</details>

<details>
<summary><strong><code>ADM-EDT-70</code></strong> <code>[story]</code> 자동 저장 응답을 확인하지 못한 사이 작업본 버전이 바뀌었으면 내용이 같아도 자동으로 저장하지 않는다</summary>

- **전제**: 기존 글의 자동 저장 응답을 확인할 수 없었으나 서버가 해당 요청을 적용했거나 다른 편집기가 저장하여 작업본 버전이 바뀌었다. 조회된 새 작업본 내용이 현재 입력과 같은 경우와 다른 경우를 준비한다.
- **행동**: 연결 회복 뒤 복구 확인 조회를 끝낸다.
- **결과**:
  - `ADM-EDT-70.1` 기존 비교창에 `내 수정본`·`최신본`이 표시되고 서로 다른 값만 비교 줄에 나타난다(내용이 같으면 비교 줄 없음). 현재 편집 입력은 그대로 유지된다.
  - `ADM-EDT-70.2` 자동 `entries.update`가 추가로 호출되지 않는다.
  - `ADM-EDT-70.3` `저장됨`으로 바뀌지 않고 기존 충돌 선택을 기다린다.

</details>

<details>
<summary><strong><code>ADM-EDT-71</code></strong> <code>[story]</code> 기존 글의 처리 중 저장 응답을 잃고 입력을 예전 값으로 되돌려도 저장됐다고 표시하거나 확인 없이 나가지 않는다</summary>

- **전제**: 기존 글의 중간 편집 값을 `entries.update`로 보냈고 서버에는 적용됐다. 응답은 아직 대기 중이다. 편집 화면의 값을 보내기 전 저장본과 같게 돌린다.
- **행동**: 연결 오류 또는 해석할 수 없는 성공 응답으로 요청을 실패시키고, 확인 조회가 완료되지 않은 상태에서 나가기를 시도한 뒤 취소한다. 이어 직접 `저장` 단추를 누르고 확인 조회에서 바뀐 작업본을 받는다.
- **결과**:
  - `ADM-EDT-71.1` 응답을 확인하지 못한 동안 `저장됨`으로 표시하지 않는다.
  - `ADM-EDT-71.2` 직접 `저장` 단추가 활성 상태로 남는다.
  - `ADM-EDT-71.3` 나가기 시 기존 미저장 이탈 확인 창이 열린다.
  - `ADM-EDT-71.4` 취소 시 되돌린 입력과 화면이 유지된다.
  - `ADM-EDT-71.5` 직접 저장 뒤 기존 충돌 비교창이 열리고 그때까지 작업본 쓰기는 더 호출되지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-75</code></strong> <code>[story]</code> 플러그인 본문 삽입은 기존 블록을 쪼개거나 지우지 않고 공용 삽입 위치를 따른다</summary>

- **전제**: 원래 ID와 속성을 가진 코드 블록·이미지·글이 든 문단과 빈 문단이 있는 편집기에, 기존 블록 ID와 겹치는 문단 둘(각주 참조와 주소 문자열 포함) 및 대응 각주를 `api.insertBodyBlocks`로 넣는 플러그인이 연결되어 있다.
- **행동**: 코드 블록의 앞·중간·끝에 커서를 놓고 각각 삽입한 뒤 한 번씩 되돌린다. 이미지를 블록 선택한 경우와 문단 글자 일부를 선택한 경우에도 삽입하고 되돌린다. 마지막으로 빈 문단에 삽입하고 주소 문자열에 글자를 이어 친다.
- **결과**:
  - `ADM-EDT-75.1` 코드의 어느 위치에서든 원래 코드 블록의 ID·속성·글자 전체가 그대로 하나 남고, 삽입한 본문 블록들은 그 바로 아래에 차례대로 놓인다.
  - `ADM-EDT-75.2` 선택한 이미지의 ID·속성은 그대로이고 삽입한 블록들은 공용 위치 규칙대로 이미지 앞에 놓인다. 글자 일부를 선택한 문단도 원래 ID와 글자 전체가 그대로이며 삽입한 블록들은 그 문단 뒤에 놓인다.
  - `ADM-EDT-75.3` 삽입된 블록·각주에는 기존과 겹치지 않는 새 ID가 있고 참조는 그 새 각주를 가리킨다. 각 삽입 동작은 되돌리기 한 번으로 원래 본문과 각주로 복구된다.
  - `ADM-EDT-75.4` 선택한 빈 문단은 삽입한 블록으로 대체되고, 마지막의 주소 문단 끝에 커서가 놓여 이어 친 글자가 그 주소에 붙는다.

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-EDT-31</code></strong> <code>[unit]</code> Monti <code>Doc</code>과 TipTap JSON을 왕복 변환해도 지원 블록, 마크, 기존 블록 id가 유지된다</summary>

- **전제**: `paragraph`, `heading`, `bulletList`, `orderedList`(`attrs.start: 3` 포함), `quote`, `codeBlock`, `divider`와 `bold`·`italic`·`underline`·`strike`·`code`·`link` 마크가 담긴 Monti `Doc`이 있다
- **행동**: `docToTiptap`으로 변환한 뒤 새 문단 하나를 추가해 `tiptapToDoc`으로 되돌린다
- **결과**:
  - `ADM-EDT-31.1` 기존 블록의 `id`, `type`, `attrs`, 인라인 `marks`가 변환 전과 동일하게 유지된다
  - `ADM-EDT-31.2` 새로 추가된 문단 블록에는 비어 있지 않고 기존 `id`와 겹치지 않는 새 문자열 `id`가 부여된다

</details>

<details>
<summary><strong><code>ADM-EDT-32</code></strong> <code>[unit]</code> 직접 편집하지 않는 블록, 인라인, 마크도 왕복 변환에서 손실 없이 보존한다</summary>

- **전제**: `checklist`, `image`, `table`, `file`, `footnote`, 커스텀 블록(`callout`)과 문단 안의 `hardBreak`·`footnoteRef`, `sup`·`sub` 마크, `href` 없이 `entryId`만 가진 `link` 마크가 담긴 Monti `Doc`이 있다
- **행동**: `docToTiptap`과 `tiptapToDoc`을 차례로 실행한다
- **결과**:
  - `ADM-EDT-32.1` `checklist`, `image`, `table`, `file`, `footnote`, 커스텀 블록의 `id`·`type`·`attrs`·`content`·`children`이 원형 그대로 보존된다
  - `ADM-EDT-32.2` 문단 안 `hardBreak`·`footnoteRef`의 순서·`id`와 텍스트의 `sup`·`sub` 마크가 그대로 보존된다
  - `ADM-EDT-32.3` `href`가 없는 `link` 마크의 `entryId`가 그대로 보존된다

</details>

<details>
<summary><strong><code>ADM-EDT-33</code></strong> <code>[unit]</code> 발행 전 검증이 슬러그, 필수 필드, 조건부 필수 하위 필드의 누락을 찾아낸다</summary>

- **전제**: 필수 `text`·`number`·`boolean` 필드와 필수 하위 필드를 가진 `conditional` 필드가 있는 컬렉션 스키마가 있다
- **행동**: 누락된 상태와 `0`·`false`를 포함한 채워진 상태로 발행 전 검증 함수를 실행한다
- **결과**:
  - `ADM-EDT-33.1` 슬러그가 비어 있으면 `"slug"` 누락을 포함한다
  - `ADM-EDT-33.2` 비어 있는 최상위 필수 필드와 선택된 조건부 분기의 비어 있는 필수 하위 필드 경로를 모두 돌려준다
  - `ADM-EDT-33.3` 숫자 `0`과 불리언 `false`를 채운 완전한 글에서는 빈 목록을 돌려준다

</details>

<details>
<summary><strong><code>ADM-EDT-34</code></strong> <code>[unit]</code> 충돌 비교 모델이 내 수정본과 최신본의 달라진 슬러그, 필드, 본문 차이를 계산한다</summary>

- **전제**: 같은 슬러그와 일부 다른 필드·본문 문단을 가진 `mine`과 `latest` 스냅샷이 있으며, 중첩 본문 블록의 표 칸과 이미지 설명만 바뀐 스냅샷도 있다
- **행동**: 충돌 비교 함수를 실행한다
- **결과**:
  - `ADM-EDT-34.1` 값이 같은 슬러그·필드는 제외하고 값이 달라진 필드만 변경 목록에 포함한다
  - `ADM-EDT-34.2` 본문이 달라졌을 때 `mine`과 `latest`의 텍스트 줄 목록을 함께 돌려준다
  - `ADM-EDT-34.3` 중첩 블록의 표는 행별 칸 값과 빈 칸의 위치를 구분할 수 있고, 이미지 설명도 읽는 순서대로 반환한다. 다른 내용이 같아도 표 칸이나 설명만 바뀌면 양쪽 텍스트 줄 목록이 구별된다

</details>

<details>
<summary><strong><code>ADM-EDT-35</code></strong> <code>[unit]</code> 미저장 변경 판정이 기준 스냅샷과 현재 편집 상태의 차이를 정확히 판별한다</summary>

- **전제**: 기준 스냅샷과 동일한 편집 상태, 필드가 바뀐 상태, 바꿨다가 원래대로 되돌린 상태가 있다
- **행동**: 각 상태에 미저장 변경 판정 함수를 실행한다
- **결과**:
  - `ADM-EDT-35.1` 기준과 동일하거나 원래 값으로 되돌린 상태에서는 `false`를 돌려준다
  - `ADM-EDT-35.2` 슬러그, 필드, 본문 중 하나라도 다르면 `true`를 돌려준다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-EDT-36</code></strong> <code>[unit]</code> 링크 주소 검증이 안전한 스킴만 허용하고 위험한 주소와 제어 문자를 거절한다</summary>

- **전제**: 안전한 주소(`https:`, `http:`, `mailto:`, `/` 상대 경로, `#` 조각)와 위험한 주소(`javascript:`, `data:`, `//host`, `/\host`, 제어 문자 포함, 빈 문자열) 목록이 있다
- **행동**: 각 주소에 링크 주소 검증 함수를 실행한다
- **결과**:
  - `ADM-EDT-36.1` `https://example.dev`, `http://example.dev`, `mailto:a@b.dev`, `/docs/start`, `#top`은 `true`를 돌려준다
  - `ADM-EDT-36.2` `javascript:alert(1)`, `data:text/html,x`, `//evil.dev`, `/\evil.dev`, `/a\tb`, `""`은 모두 `false`를 돌려준다

</details>

<details>
<summary><strong><code>ADM-EDT-37</code></strong> <code>[unit]</code> 조건부 필드 분기를 바꾸거나 비우면 이전 분기 하위 값이 남지 않는다</summary>

- **전제**: 분기 `external`에 하위 필드 값이 들어 있는 조건부 필드 값이 있다
- **행동**: 분기를 `internal`로 바꾸고, 이어서 분기를 비운다
- **결과**:
  - `ADM-EDT-37.1` 분기를 `internal`로 바꾸면 `{ option: "internal", fields: {} }`가 되어 이전 `external` 하위 값이 사라진다
  - `ADM-EDT-37.2` 분기를 비우면 필드 값이 `undefined`가 된다

</details>

<details>
<summary><strong><code>ADM-EDT-38</code></strong> <code>[unit]</code> 빈 문서나 중복 블록 id가 들어와도 유효한 Monti <code>Doc</code>으로 정규화한다</summary>

- **전제**: 블록 배열이 비어 있는 문서와 같은 `id`를 가진 블록 둘이 들어 있는 TipTap JSON이 있다
- **행동**: `tiptapToDoc`으로 변환한다
- **결과**:
  - `ADM-EDT-38.1` 빈 입력은 비어 있지 않은 `id`를 가진 `paragraph` 블록 1개로 정규화된다
  - `ADM-EDT-38.2` 중복된 `id`가 있으면 앞 블록의 `id`는 유지하고 뒤 블록에는 겹치지 않는 새 `id`를 부여한다

</details>

<details>
<summary><strong><code>ADM-EDT-67</code></strong> <code>[unit]</code> 다른 편집의 변경 뒤에 내 저장을 이어도 이전 발행 검토를 새 작업본으로 바꾸지 않는다</summary>

- **전제**: 발행된 글의 편집 세션에서 발행할 작업본과 발행본을 검토했다. 자기 저장이 성공하고 다른 편집기의 최신 작업본을 받아들인 뒤, 그 위에 다시 자기 저장을 성공했다. 이전에 검토한 발행본은 그대로다.
- **행동**: 처음 검토한 발행 입력으로 편집 세션의 발행 작업을 실행한다.
- **결과**:
  - `ADM-EDT-67.1` `entries.publish`가 한 번 호출되며 `id`·`locale`·`expected_version`·`expected_published_version` 모두 처음 검토한 값이다.
  - `ADM-EDT-67.2` 검토본 불일치로 거절되고 다른 곳에서 바뀌어 발행하지 못했다는 안내(`publishStale`)를 보낸다.
  - `ADM-EDT-67.3` 편집 세션의 작업본은 마지막 자기 저장의 내용으로 남는다.
  - `ADM-EDT-67.4` 기존 발행본은 그대로 유지된다.

</details>

<details>
<summary><strong><code>ADM-EDT-68</code></strong> <code>[unit]</code> 이전 조회가 방금 완료한 발행·취소 상태를 되돌리지 않는다</summary>

- **전제**: 편집기가 작업본을 다시 읽는 동안 같은 세션의 발행 또는 취소가 완료된다. 작업본의 내용·`version`·`updated_at`은 그대로이고 공개본의 존재 여부가 바뀐다(발행 전에서 발행, 발행에서 미발행 두 경우).
- **행동**: 먼저 시작한 조회 결과를 작업 완료 뒤 늦게 전달한 후 실제 이후의 조회에서 공개본 상태가 다시 바뀐 결과를 전달한다.
- **결과**:
  - `ADM-EDT-68.1` 이전 조회는 완료된 해당 글의 발행 상태와 검토 기준을 되돌리지 않는다.
  - `ADM-EDT-68.2` 이후 현재 조회로 확인한 실제 상태 변경을 반영하며 미저장 입력과 기존 충돌 처리 규칙을 유지한다.

</details>


<details>
<summary><strong><code>ADM-EDT-72</code></strong> <code>[unit]</code> 기존 글 자동 저장 복구는 서버가 다시 응답할 때까지 간격을 두고 확인하되 명시적 거절·세션 수명을 지킨다</summary>

- **전제**: 기존 글 자동 저장 응답을 확인할 수 없어 확인 조회가 계속 실패하는 경우, 저장 실패 응답(연결 오류, 내부 서버 오류, 해석할 수 없는 성공 응답), 확인 조회가 보류된 경우, 명시적 서버 거절, 직접 저장 실패, 새 글 최초 생성 오류를 준비한다.
- **행동**: 여러 길이의 서버 중단(5초·12초·30초·120초) 동안 실패한 확인 조회와 추가 입력을 진행한다. 복구 쓰기가 다시 응답 불명으로 실패하거나 연결 복귀 알림이 오는 경우도 확인한다. 직접 저장의 응답을 확인하지 못한 뒤 자동 저장 상태에서 새 입력을 하는 경우와 자동 저장 정지 상태도 확인한다. 확인 조회 보류 중 자동 저장 정지·입력 버리기·세션 종료를 각각 실행한 후 늦은 확인 응답을 완료한다.
- **결과**:
  - `ADM-EDT-72.1` 자동 저장 응답을 확인하지 못한 뒤 첫 확인을 1초 후 실행하고, 세션이 활성이고 미확인 저장이 남아 있는 동안 실패한 확인은 2·4·8·15·30초 간격으로 이어지며 이후에도 30초 간격을 유지한다. 추가 입력 또는 다시 응답 불명인 복구 쓰기 때문에 대기를 처음으로 되돌리거나 조회를 겹쳐 보내지 않는다.
  - `ADM-EDT-72.2` 실패한 확인 조회 뒤에는 추가 `entries.update`가 호출되지 않는다.
  - `ADM-EDT-72.3` 명시적 서버 거절에서는 자동 복구 조회·쓰기가 시작되거나 이어지지 않는다. 이미 미확인인 저장은 거절만으로 저장 완료로 판단하지 않는다.
  - `ADM-EDT-72.4` 내부 서버 오류나 해석할 수 없는 성공 응답도 연결 오류와 같은 확인 절차를 거친다. 서버가 유효한 원래 버전을 돌려주고 현재 입력이 저장본과 다를 때에만 최초 요청의 `expected_version`으로 최신 입력을 저장한다. 더 새 버전이면 기존 충돌 비교를 기다린다.
  - `ADM-EDT-72.5` 자동 저장 정지·입력 버리기·세션 종료 또는 저장 성공·충돌 확인 뒤에는 대기 중인 확인을 중단하고 늦게 완료된 확인은 새로운 자동 쓰기를 시작하지 않는다.
  - `ADM-EDT-72.6` 새 글 최초 생성 오류는 기존 글 자동 저장 복구의 확인·재쓰기 대상이 아니다.
  - `ADM-EDT-72.7` 자동 복구가 진행 중 연결 복귀 알림을 받으면 예약된 다음 확인을 즉시 한 건으로 합쳐 진행하며 진행 중인 확인이나 쓰기와 겹치지 않는다.
  - `ADM-EDT-72.8` 응답을 확인하지 못한 직접 저장은 자동으로 다시 시작하지 않는다. 자동 저장이 켜진 상태에서 그 뒤 새 입력을 하면 같은 확인 절차를 시작할 수 있으며 자동 저장 정지 상태에서는 자동 확인·쓰기를 보내지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-73</code></strong> <code>[unit]</code> 저장 응답을 잃은 뒤 재확인하는 동안 다른 편집이 끼어들어도 원래 저장 기준을 바꾸지 않는다</summary>

- **전제**: 기존 글 자동 저장 응답이 불명확해 작업본을 다시 읽었으며 원래 요청과 같은 버전이 돌아왔다. 이후 다른 편집기가 같은 글을 수정해 버전이 바뀌었다. 앞서 저장하던 결과와 동일한 내용을 가진 일반 조회 응답이 도착하는 경우도 준비한다.
- **행동**: 복구 저장의 차례를 진행하고 서버의 버전 불일치 거절을 받는다.
- **결과**:
  - `ADM-EDT-73.1` 추가 `entries.update`를 시작하는 경우에는 최초 요청의 `expected_version`을 사용하며 일반 조회의 새 버전을 대신 담지 않는다.
  - `ADM-EDT-73.2` 버전 불일치 뒤 최신 버전으로 자동 재쓰기하거나 같은 내용이라는 이유로 자기 저장 성공으로 처리하지 않는다.
  - `ADM-EDT-73.3` 다른 편집기가 저장한 작업본은 그대로이고 기존 충돌 비교를 기다린다.

</details>

<details>
<summary><strong><code>ADM-EDT-74</code></strong> <code>[unit]</code> 응답을 잃은 저장이 아직 서버에서 진행 중일 때 예전 버전을 읽어도 되돌린 값의 저장 완료로 판단하지 않는다</summary>

- **전제**: 기존 글의 중간 편집 값을 담은 최초 `entries.update`가 서버에서 진행 중인 채 응답을 받지 못했고 현재 입력은 예전 저장본과 같게 돌렸다. 복구 확인 조회 당시 작업본 버전·내용은 최초 요청 전에 보던 그대로다.
- **행동**: 먼저 자동 복구 확인을 완료한다. 이어 직접 `저장`을 눌러 원래 버전을 확인한 뒤 저장을 진행한다. 먼저 보낸 서버 쓰기가 직접 저장보다 앞서 적용되는 경우와 직접 저장이 먼저 적용되는 경우를 각각 실행한다.
- **결과**:
  - `ADM-EDT-74.1` 자동 확인 조회가 예전 버전을 반환해도 동일한 값으로 자동 `entries.update`를 추가 호출하지 않는다.
  - `ADM-EDT-74.2` 자동 확인 조회만으로 미확인 저장 상태를 지우거나 `저장됨`으로 바꾸지 않으며 기존 직접 저장과 미저장 이탈 확인을 유지한다.
  - `ADM-EDT-74.3` 직접 저장은 현재 입력이 예전 저장본과 같아도 최초 요청의 `expected_version`을 담아 일반 `entries.update`를 호출한다.
  - `ADM-EDT-74.4` 직접 저장이 먼저 성공하면 그 응답 뒤 `저장됨`으로 바뀌며 이전 요청은 버전 불일치로 현재 값을 바꿀 수 없다.
  - `ADM-EDT-74.5` 먼저 보낸 쓰기가 적용되어 직접 저장이 거절되면 기존 충돌 비교를 기다리고 서버 작업본을 자동으로 덮어쓰지 않는다.

</details>

<details>
<summary><strong><code>ADM-EDT-76</code></strong> <code>[unit]</code> 공용 블록 위치 계산은 여러 삽입 블록을 한 곳에 놓고 기존 중첩 블록을 보존한다</summary>

- **전제**: 실제 편집기 스키마와 ProseMirror 문서·트랜잭션에 인용문·번호 목록의 첫 항목과 뒤쪽 항목, 자식 종류가 제한된 맞춤 블록, 하단 각주가 있다. 함께 넣을 블록 배열에는 모두 같은 맞춤 블록에 들어갈 수 있는 경우와 일부만 들어갈 수 있는 경우, 어디에도 함께 넣을 수 없는 자식 전용 블록을 포함한 경우가 있다.
- **행동**: 인용문과 번호 목록 안의 글 중간, 맞춤 블록 안, 각주 본문을 기준으로 공용 삽입 연산을 실행한다. 넣을 수 없는 묶음도 시도한다.
- **결과**:
  - `ADM-EDT-76.1` 인용문과 번호 목록 안에서도 기존 글줄·목록 항목은 쪼개지지 않고, 컨테이너만 필요한 경계에서 갈라져 넣을 블록들은 함께 본문에 선다. 앞쪽 기존 컨테이너 ID와 기존 자식 ID·내용은 유지되고 뒤 번호 목록은 번호가 이어진다.
  - `ADM-EDT-76.2` 맞춤 블록이 모든 삽입 블록을 허용하면 그 안에 차례대로 넣고, 일부만 허용하면 공통으로 허용하는 바깥 위치에 배열 전체를 함께 넣는다. 허용하는 위치가 없으면 삽입을 실패로 알리고 편집기 문서·선택을 바꾸지 않는다.
  - `ADM-EDT-76.3` 각주 본문에서의 삽입은 하단 각주 영역을 가르거나 그 안에 본문 블록을 넣지 않고 바로 앞 본문에 들어간다.

</details>
