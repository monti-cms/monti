# `pages/editor/` 슬라이스 3 (다국어 · 번역 · 원문 비교) 인수 조건

[`docs/refactor/admin.md`](../../../../refactor/admin.md) 1·5절, [`docs/acceptance/core/entries.md`](../../../core/entries.md) 8~10절, [`docs/acceptance/core/translation-status.md`](../../../core/translation-status.md), [`docs/acceptance/admin/README.md`](../../README.md), [`docs/design/admin/design-components.md`](../../../../design/admin/design-components.md) 번역 절을 바탕으로 정한 에디터 다국어·번역 슬라이스의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 진입 · 원문 칸 · 상태 줄 | 다국어 글은 원문·번역 모두 서브바 없이 본문에 집중하며 하단 공통 상태 줄(`StatusBar`) 왼쪽에 언어 메뉴를 고정한다. 번역 글에는 왼쪽 원문 칸(원문 제목 바로 위에 번역 쪽 발행 상태 줄과 같은 높이로 원문 언어를 두고, 우상단 모서리에는 `행 맞춤` · 원문 닫기 단추만 떠 있는 캡슐 배치)과 오른쪽 편집 화면을 같은 흰 판(`block`) 위에 천장부터 바닥까지 이어지는 세로 구분선(`line`)으로 나란히 열고, 원문 칸을 닫았을 때만 상단 모서리 막대에 원문 열기 아이콘 단추를, 하단 상태 줄 오른쪽에 등록된 플러그인 단추들과 `"확인할 일 N"` 단추를 배치한다. 분할 경계 비율은 `localStorage`에 기억하고 원문 칸을 여닫아도 작성 중인 본문과 되돌리기 이력이 유지된다 | 단일 언어 사이트 · 새 글(`id: "new"`)에서 언어 메뉴·번역 확인 항목 숨김, 발행본 보기에서 원문 칸 읽기 유지 및 쓰기 도구·`확인할 일` 숨김, 원문·상태 조회 실패 시 편집 유지 및 원문 칸 재시도, 원문 본문 위험 링크 차단, 깨진 저장 비율 기본값(`0.5`) 복구 |
| 미번역 시작 · 언어 관리 | 미번역 언어로 열면 원문 칸(`body: false` 상세 패널은 읽기 전용 동일 입력 폼과 푸터)과 `번역 시작하기`를 보여 주고 누를 때 원문 슬러그·원문 제목 플레이스홀더와 본문 골격(비텍스트 블록 복제·자동 연결, 텍스트 블록 원문 플레이스홀더 및 입력·저장 시 자동 연결)으로 초안을 만든다. 언어 메뉴에서 언어 전환 · `언어 추가` · 확인 창을 거친 원문 언어 변경 · 언어 삭제를 실행한다 | 원문까지 없는 글 `없는 글` 안내 · 조회 실패 재시도 · 스키마 밖 언어 시작 버튼 숨김, `addLocale` `CONFLICT` 시 기존 번역 열기 또는 빈 주소(`slug: null`) 재시도, 미저장·업로드 중 전환/추가 이탈 확인(취소 시 추가 미호출), 원문 변경 시 미저장 보존, 삭제 시 대기 저장 취소 · 실패 시 편집 유지, 중복 클릭 차단 |
| 원문 블록 연결 · 제외 · 비교 | 미확인 원문 블록의 `연결`로 클릭 연결 모드를 열어 오른쪽 번역 블록을 클릭해 연결하고 `연결 끊기` · `번역 안 함` · `제외 해제`를 기록한다. 모든 상태의 원문 블록에서 원문 그대로 넣기 · 원문으로 덮어쓰기를 지원하고 덮어쓴 직후 되돌리기(`Undo`) 시 확인 기록을 `미확인`으로 되돌리며, 원문 구분선은 상태 없이 제 위치에 그린다. 원문이 바뀐 블록은 비교 카드에서 `확인`하고, 원문이 삭제된 번역 블록은 오른쪽 `원문 삭제` 팝오버에서 `번역 유지` 또는 `번역 삭제`로 정리한다 | 클릭 연결 모드 `취소`/`Esc` 해제, 미저장 새 번역 블록 연결 시 선저장 후 기록(저장 실패 시 연결 미호출), 연결 번역 블록 삭제·저장 시 원문 블록 `미확인` 복귀, 같은 블록 중복 클릭 차단(다른 블록 동시 확인 허용), 실패 시 오류 안내 및 편집 유지 |
| 확인할 일 팝업 · 플러그인 연동 · 상세 패널 | 원문 칸 제목과 `글 설정` 필드 이름 옆에서 미확인·바뀜 원문을 팝오버로 확인하고, 하단 상태 줄 `확인할 일 N` 플로팅 팝업에 내장 번역 확인(`원문 바뀜` · `미확인` · `원문 삭제`)과 `AdminPlugin.diagnoseEntry` 진단을 합산해 표시하며 항목 선택 시 팝업을 유지한 채 대상 블록·필드로 이동한다. `body: false` 상세 패널은 헤더 언어 메뉴와 상단 카운터 없이 필드 옆 배지와 푸터 공개 분할 버튼 보조 메뉴의 언어 관리를 제공한다 | 확인할 항목이 0개이거나 발행본 보기이면 `확인할 일` 단추·팝업 숨김, 이미지가 선택된 미디어 필드로 이동 시 `바꾸기` 단추로 초점 이동, 발행본 보기에서 `FieldSource` · 언어 관리 항목 숨김, 상세 패널 언어 추가 미저장 이탈 확인 및 원문 변경·언어 삭제 확인 창 유지 |

> **공통 계약**:
> - **범위 (AI 제외)**: AI 자동 번역 버튼(`다시 번역` · `MontiEyes`)은 포함하지 않는다.
> - **공용 부품과 공통 `StatusBar` · `"확인할 일"` 플로팅 팝업**:
>   - `@monti-cms/ui`의 `StatusBar`, `StatusBarButton`, `FloatingPanel`(`surface="floating"`), `LocaleMenu`, `SourceSplit`, `DocumentCanvas`, `SourceMargin`, `RemovedSourcePopover`, `SourceDiff`, `FieldSource`를 사용한다(기존 번역 전용 `TranslationSummary`는 폐기한다).
>   - `"확인할 일"` 단추는 [`entities/plugin.md`](../../entities/plugin.md)의 상태 줄 팝업과 동일한 단일 우하단 플로팅 팝업 도크를 공유한다. 내장 번역 확인 항목(`원문 바뀜` · `원문 삭제` · `미확인`)과 등록된 `AdminPlugin.diagnoseEntry` 진단 항목을 합산해 1건 이상일 때만 `확인할 일 N` 단추를 표시하고, 0건이 되면 단추와 열려 있던 팝업을 함께 숨긴다. `원문 바뀜` · `원문 삭제` · `tone: "warning"` 플러그인 진단이 하나라도 있으면 `hasWarning: true`(경고 배지 톤)이고, `미확인`과 `tone: "neutral"` 항목만 있으면 `hasWarning: false`이다. 팝업은 항목을 눌러 대상 블록·필드로 이동해도 열린 채 유지되어 연속 확인·수정이 가능하며 `닫기`(`×`)나 단추 재클릭, 다른 상태 줄 팝업 전환 시 닫힌다.
>   - **`body: false` 오른쪽 상세 패널 (`EntrySideEditor` · `UntranslatedSidePanel`)**: 목록 화면과 한 화면에 함께 서므로 패널 헤더에는 제목(번역 제목이 비어 있으면 원문 제목) · 상태 · 닫기(`×`)만 두고 별도 언어 선택기와 상단 카운터는 두지 않는다(언어 전환은 목록 화면 하단 `StatusBar`의 단일 언어 메뉴를 사용한다). 미번역 언어로 열면 별도 회색 요약 상자 없이 편집 화면과 같은 입력 폼을 비활성으로 그리고(주소는 원문 슬러그, 텍스트 칸은 원문 플레이스홀더) 푸터에 원문 언어 표시와 `번역 시작하기` 단추를 두며, 번역을 시작한 뒤에도 빈 텍스트 칸에 원문 플레이스홀더를 유지한다. 다국어 사이트의 저장된 항목을 초안 편집으로 열었을 때 항목 단위 언어 관리(`언어 추가` 하위 메뉴, 번역 언어에서의 `원문 언어로 바꾸기` · `이 언어 지우기`)는 패널 푸터 공개 분할 버튼(`SplitButton`) 보조 메뉴 안에 두며, 본문 에디터와 동일한 미저장 이탈 확인 및 원문 변경·언어 삭제 확인 창을 거친다.
> - **미번역 글 판정**: `entries.get({ id, locale, draft: true })`가 `NOT_FOUND`이면 원문 작업본(`entries.get({ id, draft: true })`)을 확인한다. 원문이 있고 `locale`이 `schema.locales`에 속하면 미번역 시작 화면을 보여 주며 자동으로 `entries.addLocale`을 호출하지 않는다. 원문도 `NOT_FOUND`이면 기존 `없는 글` 화면을, 다른 오류면 재시도 화면을 보여 준다.
> - **새 번역 초기값과 주소 겹침 복구**: `entries.addLocale({ id, locale })`는 `slug`를 생략해 원문 슬러그를 복사해 초안을 만들고(다른 글과 겹쳐 `CONFLICT` → `get` `NOT_FOUND`이면 `slug: null` 재시도, 이미 추가된 번역이면 그 번역을 열기), 번역 글의 제목이 비어 있는 동안 본문 제목 입력칸(또는 상세 패널 헤더·제목 입력칸)에 원문 제목을 `placeholder`로 표시한다. 새로 생성된 `body: true` 번역이고 원문 본문이 있으면 원문 `Doc`에서 새 블록 `id`로 번역 골격을 만들어 저장한다. 비텍스트 내용 블록(`codeBlock` · `image` · `file`, 휴지통·누락 미디어 제외)은 그대로 복제하고 즉시 `translationStatus.update`로 `{ link }`를 기록해 `확인함` 상태로 시작하며, `divider`는 상태·연결 없이 본문에만 복제한다. 텍스트·표·각주 블록은 구조와 속성을 유지한 빈 블록으로 두고 실제 `Doc` 글자 없이 흐린 원문 플레이스홀더를 표시하며, 내용을 입력해 저장(`entries.update`)되면 자동으로 `translationStatus.update`를 호출해 `{ link }`를 기록한다.
> - **원문 블록 순서와 클릭 연결 · 복제 · 삭제 정리**:
>   - 원문 칸은 번역 편집기와 같은 공용 도화지(`DocumentCanvas`)와 본문 렌더러(`BodyEditor readOnly`)로 원문 `Doc` 전체를 그대로 그리며(컨테이너 · 블록 렌더러를 따로 복제하지 않는다), 서버가 돌려준 `translationStatus.get().blocks`의 `id`와 순서대로 각 `[data-block-id]` 블록 왼쪽 여백에 상태 · 액션(`SourceMargin`)을 대응시킨다. 원문 `divider`는 상태 단위가 아니므로 본문 제자리에 상태 거터 없이 구분선으로만 그려지고, 오른쪽 편집기에서도 클릭 연결 대상에서 제외한다.
>   - 모든 상태(`unseen` · `seen` · `outdated`, `excluded` 포함)의 원문 본문 블록(`SourceMargin`)에 `원문 그대로 넣기`(미연결 시, 대응 위치에 복제 삽입 또는 대기 슬롯 교체 후 선저장 + 자동 `{ link }`)와 `원문으로 덮어쓰기`(연결 시, 거터 및 `바뀜` 카드 바닥에서 연결된 번역 블록 내용을 현재 원문으로 교체 후 선저장 + `{ link }` 확인)를 제공한다(발행본 보기 `readOnly`에서는 숨긴다). `원문으로 덮어쓰기`(또는 대기 슬롯 교체) 단계를 되돌리기(`Undo`)로 취소하면 되돌린 본문을 먼저 저장하고 해당 원문 블록의 확인 기록을 `null`(`미확인`)로 되돌린다.
>   - 미확인 원문 블록의 `연결`을 누르면 클릭 연결 모드가 켜지고 하단 중앙 플로팅 안내 막대(`연결할 번역 블록을 클릭하세요`)가 나타난다. 오른쪽 편집기에서 블록을 클릭하면(또는 커서가 놓인 블록에서 `Enter`를 누르면) 가장 안쪽 말단 블록(인용·목록·체크리스트 안 문단, 각주, 표, 이미지, 코드·파일·맞춤 블록; 컨테이너와 구분선은 제외)의 `id`와 연결된다. `취소` 버튼이나 `Esc` 키로 연결 없이 빠져나온다.
>   - 연결된 번역 블록이 지워지고 저장되면 `translationStatus.get`을 다시 불러 원문 블록이 조용히 `미확인` 상태로 돌아온다.
>   - 원문 블록이 삭제되었으나 연결됐던 번역 블록이 남아 있으면(`translationStatus.get().removed_blocks`), 오른쪽 번역 블록에 `원문 삭제` 단추(`RemovedSourcePopover`)와 오류 톤 표시가 붙고 팝오버에서 삭제된 이전 원문(`seen_value`)을 보며 `번역 유지` 또는 `번역 삭제`를 고른다.
>   - `바뀜` 카드의 `확인`은 기존 기록이 `exclude: true`이면 `{ exclude: true }`, `link`이면 `{ link }`로 `translationStatus.update`를 호출한다.
> - **선저장 후 연결과 상태 갱신**: 아직 저장되지 않은 번역 블록(새로 만든 블록 포함)과 연결하거나 `번역 삭제`를 확정할 때는 `entries.update`를 먼저 완료한 뒤 `translationStatus.update`를 호출한다. 저장이 실패하면 연결/정리를 호출하지 않는다. 번역 본문을 저장(`entries.update`)한 뒤에는 `translationStatus.get`을 다시 불러 상태 변화를 반영한다.
> - **발행본 보기 (읽기 전용)**: 발행본 보기에서도 원문 칸은 여닫고 읽을 수 있게 유지하되, 쓰기 도구(`확인` · `연결` · `연결 끊기` · `번역 안 함` · `제외 해제` · `원문 삭제` · `확인할 일` 단추와 팝업 · `FieldSource` 상태 버튼 · 언어 관리 항목 `언어 추가`/`원문 언어로 바꾸기`/`이 언어 지우기`)는 숨긴다.
> - **시각 · 촉감 검증**: 여백·크기·색·드래그 감각과 `EntrySideEditor` 푸터 메뉴의 언어 관리 배치는 [`docs/refactor/admin.md`](../../../../refactor/admin.md) 6절의 브라우저 검수와 오너 리뷰에서 확인한다.

---

## 1. 화면 흐름 (`[story]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TRN-1</code></strong> <code>[story]</code> 다국어 원문 글에서는 언어 메뉴만 보이고 단일 언어 사이트와 새 글에서는 번역 머리 줄이 보이지 않는다</summary>

- **전제**: 진단 플러그인이 등록되지 않은 상태에서 다국어(`ko`, `en`, `ja`) 사이트의 저장된 `ko` 원문 글(`en` 번역 보유)과 새 글(`id: "new"`), 그리고 단일 언어(`ko`) 사이트의 저장된 글이 있다
- **행동**: 다국어 원문 글을 열어 `LocaleMenu`를 확인한 뒤, 다국어 새 글과 단일 언어 글을 차례로 연다
- **결과**:
  - `ADM-TRN-1.1` 다국어 원문 글에 `LocaleMenu`가 표시되고 `원문 보기` 버튼, `확인할 일` 단추, 원문 칸은 표시되지 않는다
  - `ADM-TRN-1.2` 다국어 원문 글의 `LocaleMenu`에 `한국어`(원문), `English`, `언어 추가`가 표시되고 `원문 언어로 바꾸기`와 `이 언어 지우기`는 표시되지 않는다
  - `ADM-TRN-1.3` 다국어 새 글(`id: "new"`)에서는 `LocaleMenu`와 번역 확인 항목이 표시되지 않는다
  - `ADM-TRN-1.4` 단일 언어 사이트 글에서는 `LocaleMenu`와 번역 확인 항목이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-TRN-2</code></strong> <code>[story]</code> 번역 언어 글을 열면 원문 칸과 편집 화면이 나란히 열리고 여닫아도 작성 내용과 되돌리기 이력이 유지된다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 글에 `ko` 원문(제목, 요약, 문단, 인용 안 문단)과 `en` 번역 작업본이 있고, `translationStatus.get`에 바뀜 1곳·미확인 2곳이 있으며 `translationStatus.list`에 `en`의 `outdated_count: 1`이 있다
- **행동**: 해당 글을 `locale: "en"`으로 열고 번역 본문에 글자를 입력한 뒤 원문 칸 닫기 단추를 눌러 닫았다가 상단바의 원문 열기 단추로 다시 열고 분할 경계에서 오른쪽 화살표 키를 누른다
- **결과**:
  - `ADM-TRN-2.1` `entries.get({ id, locale: "en", draft: true })`와 `entries.get({ id, locale: "ko", draft: true })`가 호출된다
  - `ADM-TRN-2.2` `translationStatus.get({ id, locale: "en" })`와 `translationStatus.list({ id })`가 호출된다
  - `ADM-TRN-2.3` 왼쪽 원문 칸에 원문 제목과 `translationStatus.get().blocks` 순서의 원문 블록이 표시되고, 하단 상태 줄 오른쪽에 합산된 `확인할 일` 단추(배지 `3`)가 표시된다
  - `ADM-TRN-2.4` 원문 칸을 닫았다가 다시 열어도 입력한 글자와 상단바 `되돌리기` 활성 상태가 그대로 유지된다
  - `ADM-TRN-2.5` 분할 경계를 키보드로 조절하면 변경된 비율이 `localStorage`에 저장되어 다시 열 때 복원된다

</details>

<details>
<summary><strong><code>ADM-TRN-3</code></strong> <code>[story]</code> 번역이 없는 언어로 글을 열면 원문 칸과 번역 시작 안내가 보이고 버튼을 눌러 빈 번역 초안을 시작한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 글에 `ko` 원문 작업본(슬러그 `hello-ko`, 제목 `안녕`)만 있고 `en` 번역은 없다
- **행동**: 해당 글을 `locale: "en"`으로 열어 화면을 확인한 뒤 `번역 시작하기` 버튼을 누르고 `글 설정` 패널을 연다
- **결과**:
  - `ADM-TRN-3.1` 진입 직후 `entries.addLocale`은 호출되지 않고 왼쪽 원문 칸과 오른쪽 `번역 시작하기` 안내가 표시되며, 상단바에 `저장`과 `발행하기` 버튼은 표시되지 않는다
  - `ADM-TRN-3.2` `번역 시작하기` 클릭 시 `entries.addLocale({ id, locale: "en" })`가 호출되고 빈 제목·본문의 번역 편집 화면으로 전환된다
  - `ADM-TRN-3.3` 전환 후 `글 설정` 패널의 주소 칸에 원문에서 복사된 슬러그 `hello-ko`가 채워져 있다

</details>

<details>
<summary><strong><code>ADM-TRN-4</code></strong> <code>[story]</code> 언어 메뉴에서 다른 언어로 전환하고 글에 없는 언어를 바로 추가한다</summary>

- **전제**: 다국어(`ko`, `en`, `ja`) 사이트의 글에 `ko` 원문과 `en` 번역이 있고 `ja`는 아직 없다
- **행동**: `ko` 원문 글의 `LocaleMenu`에서 `English`를 선택한 뒤, 다시 `언어 추가` 하위 메뉴에서 `日本語`를 선택한다
- **결과**:
  - `ADM-TRN-4.1` `English` 선택 시 `onOpenEntry({ id, locale: "en" })`이 호출된다
  - `ADM-TRN-4.2` `언어 추가`에서 `日本語` 선택 시 `entries.addLocale({ id, locale: "ja" })`가 호출되고 완료 후 `onOpenEntry({ id, locale: "ja" })`이 호출된다

</details>

<details>
<summary><strong><code>ADM-TRN-5</code></strong> <code>[story]</code> 확인 창을 거쳐 현재 언어를 원문 언어로 바꾼다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 글에 `ko` 원문과 `en` 번역이 있고 `en` 편집 화면에서 제목을 고쳐 `저장 안 됨` 상태다
- **행동**: `LocaleMenu`에서 `원문 언어로 바꾸기`를 눌러 확인 창의 안내를 확인하고 확정한 뒤 `저장` 버튼을 누른다
- **결과**:
  - `ADM-TRN-5.1` 확인 창에 모든 언어의 확인 기록이 초기화된다는 안내가 표시되며, 확정 전에는 `entries.setSourceLocale`이 호출되지 않는다
  - `ADM-TRN-5.2` 확정 시 `entries.setSourceLocale({ id, locale: "en" })`가 호출되어 원문 칸이 닫히고 `en`이 원문 언어로 표시된다
  - `ADM-TRN-5.3` 원문 언어 변경 후에도 미저장 제목 수정 내용이 유지되어 이어진 `저장`이 성공한다

</details>

<details>
<summary><strong><code>ADM-TRN-6</code></strong> <code>[story]</code> 확인 창을 거쳐 현재 번역 언어를 삭제하고 원문 언어로 돌아간다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 글에 `ko` 원문과 발행된 `en` 번역이 있고 `en` 편집 화면에서 본문을 고쳐 자동 저장 대기 중이다
- **행동**: `LocaleMenu`에서 `이 언어 지우기`를 눌러 확인 창의 안내를 확인하고 확정한다
- **결과**:
  - `ADM-TRN-6.1` 확인 창에 이 언어의 발행본도 함께 삭제된다는 안내가 표시되며, 확정 전에는 `entries.removeLocale`이 호출되지 않는다
  - `ADM-TRN-6.2` 확정 시 별도 이탈 확인 창 없이 `entries.removeLocale({ id, locale: "en" })`가 호출되고 `onOpenEntry({ id, locale: "ko", replace: true })`가 호출된다
  - `ADM-TRN-6.3` 삭제 이후 대기 중이던 자동 저장(`entries.update`)은 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-TRN-7</code></strong> <code>[story]</code> 원문 블록에서 클릭 연결 모드로 번역 본문 블록을 연결하거나 연결을 끊는다</summary>

- **전제**: `ko` 원문에 미확인 문단 1개가 있고, `en` 번역 본문에는 인용 블록 안에 문단(`Quoted intro`)이 있는 번역 글이 열려 있다
- **행동**: 원문 문단의 `연결` 버튼을 눌러 클릭 연결 모드를 켠 뒤 오른쪽 인용 안 `Quoted intro` 문단을 클릭해 연결하고, 해당 문단에 커서를 두어 강조를 확인한 뒤 원문 문단의 `연결 끊기` 버튼을 누른다
- **결과**:
  - `ADM-TRN-7.1` `Quoted intro` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [srcId]: { link: innerParagraphId } } })`가 바깥 인용이 아닌 안쪽 문단 `id`로 호출되고 하단 연결 안내 막대가 닫힌다
  - `ADM-TRN-7.2` 연결 후 원문 문단이 `확인함` 상태가 되고 커서가 있는 번역 문단과 연결된 원문 문단이 활성 강조된다
  - `ADM-TRN-7.3` `연결 끊기` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [srcId]: null } })`가 호출되고 원문 문단이 `미확인` 상태로 돌아간다

</details>

<details>
<summary><strong><code>ADM-TRN-8</code></strong> <code>[story]</code> 원문 블록을 번역 안 함으로 제외하거나 제외를 해제한다</summary>

- **전제**: `ko` 원문에 미확인 코드 블록 1개가 있는 `en` 번역 글이 열려 있다
- **행동**: 원문 코드 블록의 `번역 안 함` 버튼을 누른 뒤 이어서 `제외 해제` 버튼을 누른다
- **결과**:
  - `ADM-TRN-8.1` `번역 안 함` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [srcId]: { exclude: true } } })`가 호출되고 원문 블록이 제외 상태가 된다
  - `ADM-TRN-8.2` `제외 해제` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [srcId]: null } })`가 호출되고 원문 블록이 `미확인` 상태로 돌아간다

</details>

<details>
<summary><strong><code>ADM-TRN-9</code></strong> <code>[story]</code> 원문이 바뀐 블록은 비교 카드에서 기존 연결이나 제외를 유지한 채 확인한다</summary>

- **전제**: `en` 번역 글에 원문 내용이 바뀐 연결 블록(`link: targetId`) 1개와 원문 내용이 바뀐 제외 블록(`exclude: true`) 1개가 있다
- **행동**: 연결 블록의 `바뀜` 버튼을 눌러 비교 카드를 열고 `확인`을 누른 뒤, 제외 블록의 `바뀜` 카드를 열어 `확인`을 누른다
- **결과**:
  - `ADM-TRN-9.1` 연결 블록 카드에 이전 원문과 현재 원문의 비교(`SourceDiff`)가 표시되고 `확인` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [linkedSrcId]: { link: targetId } } })`가 호출되어 `확인함` 상태가 된다
  - `ADM-TRN-9.2` 제외 블록 카드에서 `확인` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [excludedSrcId]: { exclude: true } } })`가 호출되어 제외된 `확인함` 상태가 된다

</details>

<details>
<summary><strong><code>ADM-TRN-10</code></strong> <code>[story]</code> 연결한 번역이 지워지면 원문이 미확인으로 돌아오고, 원문이 지워진 번역 블록은 팝오버에서 유지하거나 삭제한다</summary>

- **전제**: `en` 번역 글에 연결된 원문 문단 하나(`첫째 원문` ↔ `First`), 그리고 원문이 이미 삭제되어 `removed_blocks`에 남은 번역 문단 둘(`Orphan keep`, `Orphan delete`)이 있다
- **행동**: 번역 본문에서 `First`를 지우고 `저장`한 뒤, `Orphan keep`의 `원문 삭제` 팝오버에서 이전 원문을 확인하고 `번역 유지`를 누르며, `Orphan delete`의 `원문 삭제` 팝오버에서 `번역 삭제`를 누른다
- **결과**:
  - `ADM-TRN-10.1` 저장 후 `translationStatus.get`이 다시 조회되어 `첫째 원문`이 `미확인` 상태로 돌아온다
  - `ADM-TRN-10.2` `Orphan keep`의 `원문 삭제` 팝오버에 삭제된 이전 원문이 표시되고 `번역 유지` 클릭 시 `translationStatus.update({ id, locale: "en", blocks: { [removedKeepId]: null } })`가 호출되며 번역 문단은 그대로 남는다
  - `ADM-TRN-10.3` `Orphan delete`의 `번역 삭제` 클릭 시 해당 번역 문단이 편집기에서 지워지고 선저장(`entries.update`) 완료 뒤 `translationStatus.update({ id, locale: "en", blocks: { [removedDeleteId]: null } })`가 호출된다

</details>

<details>
<summary><strong><code>ADM-TRN-11</code></strong> <code>[story]</code> 원문 제목과 글 설정 필드의 미확인·바뀜 항목을 확인한다</summary>

- **전제**: `en` 번역 글에서 제목(`title`)이 `unseen`, 요약(`summary`)이 `outdated`(이전 원문과 현재 원문이 다름) 상태다
- **행동**: 원문 칸 맨 위 제목 블록의 `확인` 버튼을 누르고, `글 설정` 패널을 열어 `summary` 이름 옆 `FieldSource`의 `바뀜`을 눌러 비교 카드를 확인한 뒤 `확인` 버튼을 누른다
- **결과**:
  - `ADM-TRN-11.1` 제목 `확인` 클릭 시 `translationStatus.update({ id, locale: "en", fields: { title: true } })`가 호출되고 제목 블록이 `확인함` 상태가 된다
  - `ADM-TRN-11.2` `글 설정` 패널의 `summary` 이름 옆 `바뀜` 클릭 시 원문 변경 비교 카드가 열리며, `확인` 클릭 시 `translationStatus.update({ id, locale: "en", fields: { summary: true } })`가 호출되어 `FieldSource`가 사라진다

</details>

<details>
<summary><strong><code>ADM-TRN-12</code></strong> <code>[story]</code> 확인할 일 팝업에서 원문 블록 항목을 고르면 팝업을 유지한 채 원문 칸의 해당 블록을 연다</summary>

- **전제**: `en` 번역 글에 본문 바뀜 블록 1개가 있고, 원문 칸이 닫힌 상태에서 하단 상태 줄의 `확인할 일` 팝업이 열려 있다
- **행동**: `확인할 일` 팝업에서 본문 바뀜 항목을 클릭한다
- **결과**:
  - `ADM-TRN-12.1` `확인할 일` 팝업이 열린 채 유지된다
  - `ADM-TRN-12.2` 닫혀 있던 원문 칸이 열린다
  - `ADM-TRN-12.3` 해당 본문 바뀜 블록의 비교 카드가 열린다

</details>

<details>
<summary><strong><code>ADM-TRN-13</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 상세 패널은 별도 언어 선택기와 상단 요약 없이 필드 옆 배지로 원문을 확인한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `body: false` 컬렉션(`tags`)에 `ko` 원문과 미확인 `name` 필드를 가진 `en` 번역 항목이 있다
- **행동**: 상세 패널(`locale: "en"`)에서 `name` 필드 옆 `미확인` 단추를 눌러 열린 원문 카드의 `확인`을 클릭한다
- **결과**:
  - `ADM-TRN-13.1` 상세 패널 안에 별도 언어 선택기가 표시되지 않는다
  - `ADM-TRN-13.2` 상세 패널 안에 상단 확인 건수 요약이 표시되지 않는다
  - `ADM-TRN-13.3` `translationStatus.update({ id, locale: "en", fields: { name: true } })`가 호출된다

</details>

<details>
<summary><strong><code>ADM-TRN-14</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 미번역 항목을 상세 패널로 열면 비활성 입력 폼에 원문 주소와 원문 플레이스홀더를 보여 준다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `body: false` 컬렉션(`tags`)에 `ko` 원문(`slug: "design"`, `name: "디자인"`)만 있는 항목이 있다
- **행동**: 항목을 `EntrySideEditor`(`locale: "en"`)로 연다
- **결과**:
  - `ADM-TRN-14.1` `entries.addLocale`이 호출되지 않는다
  - `ADM-TRN-14.2` 패널 헤더 제목이 `"디자인"`으로 표시된다
  - `ADM-TRN-14.3` 패널 헤더에 `미번역` 상태 배지가 표시된다
  - `ADM-TRN-14.4` 비활성 `주소` 입력칸에 `"design"`이 채워져 있다
  - `ADM-TRN-14.5` 비활성 `이름` 입력칸의 `placeholder`가 `"디자인"`이다
  - `ADM-TRN-14.6` 패널 푸터에 원문 언어(`원문 · 한국어`)가 표시된다
  - `ADM-TRN-14.7` 패널 푸터에 `번역 시작하기` 단추가 표시된다

</details>

<details>
<summary><strong><code>ADM-TRN-41</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 미번역 상세 패널에서 번역을 시작하면 빈 텍스트 칸과 헤더에 원문 플레이스홀더를 유지한다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `body: false` 컬렉션(`tags`)에 `ko` 원문(`slug: "design"`, `name: "디자인"`)만 있는 항목이 `EntrySideEditor`(`locale: "en"`)로 열려 있다
- **행동**: 패널 푸터의 `번역 시작하기` 단추를 클릭한다
- **결과**:
  - `ADM-TRN-41.1` `entries.addLocale({ id, locale: "en" })`가 호출된다
  - `ADM-TRN-41.2` 편집 가능한 `이름` 입력칸의 값이 `""`이다
  - `ADM-TRN-41.3` `이름` 입력칸의 `placeholder`가 `"디자인"`이다
  - `ADM-TRN-41.4` 패널 헤더 제목이 `"디자인"`으로 표시된다

</details>

<details>
<summary><strong><code>ADM-TRN-42</code></strong> <code>[story]</code> 번역 글의 제목이 비어 있으면 본문 제목 입력칸에 원문 제목을 플레이스홀더로 보여 준다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 글에 `ko` 원문(`title: "안녕"`)과 제목이 비어 있는(`title: ""`) `en` 번역 작업본이 있다
- **행동**: 해당 글을 `locale: "en"`으로 연다
- **결과**:
  - `ADM-TRN-42.1` 본문 제목 입력칸의 값이 `""`이다
  - `ADM-TRN-42.2` 본문 제목 입력칸의 `placeholder`가 `"안녕"`이다

</details>

<details>
<summary><strong><code>ADM-TRN-30</code></strong> <code>[story]</code> 새 번역을 시작하면 비텍스트 블록은 그대로 복제·연결되고 텍스트 블록은 원문 플레이스홀더로 깔려 입력 후 저장 시 자동 연결된다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 미번역 글에 `ko` 원문 본문으로 문단(`원문 첫 문단`), 구분선, 코드 블록(`const x = 1;`)이 있다
- **행동**: `en` 미번역 화면에서 `번역 시작하기`를 누른 뒤, 원문 플레이스홀더가 보이는 첫 문단에 `First paragraph`를 입력하고 `저장`을 누른다
- **결과**:
  - `ADM-TRN-30.1` 시작 직후 오른쪽 본문에 구분선과 코드 블록(`const x = 1;`)이 복제되어 코드 블록은 즉시 `확인함` 상태이고, 원문 구분선에는 상태 거터 버튼이 없으며, 첫 문단은 실제 본문 글자 없이(`""`) 플레이스홀더로 `원문 첫 문단`을 표시하고 왼쪽 원문 문단은 `미확인` 상태이다
  - `ADM-TRN-30.2` 첫 문단에 `First paragraph`를 입력하고 저장하면 수동 `연결` 클릭 없이 `translationStatus.update`가 해당 문단의 `{ link }`로 자동 호출되어 원문 첫 문단이 `확인함` 상태가 된다

</details>

<details>
<summary><strong><code>ADM-TRN-31</code></strong> <code>[story]</code> 모든 상태의 원문 블록에서 원문을 그대로 넣거나 연결된 번역 블록을 원문으로 덮어쓴다</summary>

- **전제**: `en` 번역 글에 미확인 원문 문단 1개(`새 원문 문단`)와 원문이 바뀐 연결 코드 블록 1개(`const v = 2;` ↔ 기존 번역 `const v = 1;`)가 있다
- **행동**: 미확인 원문 문단의 `원문 그대로 넣기` 버튼을 누르고, 이어서 원문이 바뀐 코드 블록의 `바뀜` 카드를 열어 `원문으로 덮어쓰기` 버튼을 누른다
- **결과**:
  - `ADM-TRN-31.1` `원문 그대로 넣기` 클릭 시 오른쪽 번역 본문에 `새 원문 문단`이 삽입·선저장되고 `translationStatus.update`로 자동 연결되어 `확인함` 상태가 된다
  - `ADM-TRN-31.2` `바뀜` 카드의 `원문으로 덮어쓰기` 클릭 시 기존 연결된 번역 코드 블록의 내용이 `const v = 2;`로 교체·선저장되고 `translationStatus.update`로 같은 번역 블록 `id`가 확인되어 `확인함` 상태가 된다

</details>

<details>
<summary><strong><code>ADM-TRN-44</code></strong> <code>[story]</code> 원문으로 덮어쓴 직후 되돌리기를 실행하면 번역 본문과 확인 상태를 미확인으로 되돌린다</summary>

- **전제**: `en` 번역 글에 원문이 바뀐 블록(`"새 원문"`)과 연결된 번역 문단(`"Old"`)이 있고, 해당 원문 블록에서 `원문으로 덮어쓰기`를 실행해 `"새 원문"`과 `확인함` 상태가 된 직후다
- **행동**: 상단바의 `되돌리기` 단추를 클릭한다
- **결과**:
  - `ADM-TRN-44.1` 번역 문단의 내용이 `"Old"`로 되돌아간다
  - `ADM-TRN-44.2` 선저장(`entries.update`) 뒤에 `translationStatus.update({ id, locale: "en", blocks: { [srcId]: null } })`가 호출된다
  - `ADM-TRN-44.3` 원문 문단이 `미확인` 상태가 된다

</details>

<details>
<summary><strong><code>ADM-TRN-33</code></strong> <code>[story]</code> 확인할 일 팝업에서 글 설정 원문 항목을 고르면 닫혀 있던 글 설정 패널과 비교 카드를 연다</summary>

- **전제**: `en` 번역 글에 `글 설정`의 `summary` 바뀜 항목이 있고, `글 설정` 패널이 닫힌 상태에서 `확인할 일` 팝업이 열려 있다
- **행동**: `확인할 일` 팝업에서 `summary` 바뀜 항목을 클릭한다
- **결과**:
  - `ADM-TRN-33.1` 닫혀 있던 `글 설정` 패널이 열린다
  - `ADM-TRN-33.2` `summary` 필드의 원문 변경 비교 카드가 열린다

</details>

<details>
<summary><strong><code>ADM-TRN-34</code></strong> <code>[story]</code> 편집 화면에서 연 플러그인 팝업은 수정 중인 초안 값을 실시간으로 받는다</summary>

- **전제**: 현재 초안의 `draft.fields.title`을 표시하는 `SEO` 플러그인이 등록되어 있고, 저장된 글의 편집 화면에서 `SEO` 팝업이 열려 있다
- **행동**: 본문 제목 입력칸의 글을 `"새 제목"`으로 수정한다
- **결과**:
  - `ADM-TRN-34.1` 열린 `SEO` 팝업에 `"새 제목"`이 표시된다

</details>

<details>
<summary><strong><code>ADM-TRN-35</code></strong> <code>[story]</code> 플러그인이 내보낸 글쓰기 진단은 확인할 일 팝업에 합류하고 누르면 대상 필드로 초점을 옮긴다</summary>

- **전제**: `글 설정`의 `summary` 필드를 가리키는 글쓰기 진단 1건을 반환하는 플러그인이 등록되어 있고, 원문 글이 `글 설정` 패널이 닫힌 채로 열려 `확인할 일` 팝업(배지 `1`)이 열려 있다
- **행동**: `확인할 일` 팝업에서 해당 플러그인 진단 항목을 클릭한다
- **결과**:
  - `ADM-TRN-35.1` 닫혀 있던 `글 설정` 패널이 열린다
  - `ADM-TRN-35.2` `summary` 입력칸으로 초점이 이동한다

</details>

<details>
<summary><strong><code>ADM-TRN-36</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 상세 패널은 푸터 공개 메뉴에서 없는 언어를 추가한다</summary>

- **전제**: 다국어(`ko`, `en`, `ja`) 사이트의 `body: false` 컬렉션(`tags`)에 `ko` 원문과 `en` 번역만 있는 항목이 상세 패널(`locale: "en"`)로 열려 있다
- **행동**: 패널 푸터 공개 분할 단추의 메뉴에서 `언어 추가` → `日本語`를 선택한다
- **결과**:
  - `ADM-TRN-36.1` `entries.addLocale({ id, locale: "ja" })`가 호출된다
  - `ADM-TRN-36.2` 완료 후 `onOpenEntry({ id, locale: "ja" })`가 호출된다

</details>

<details>
<summary><strong><code>ADM-TRN-37</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 상세 패널은 푸터 공개 메뉴에서 확인 창을 거쳐 원문 언어를 바꾼다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `body: false` 컬렉션(`tags`)에 `ko` 원문과 `en` 번역이 있는 항목이 상세 패널(`locale: "en"`)로 열려 있다
- **행동**: 패널 푸터 공개 분할 단추의 메뉴에서 `원문 언어로 바꾸기`를 눌러 열린 확인 창을 확정한다
- **결과**:
  - `ADM-TRN-37.1` `entries.setSourceLocale({ id, locale: "en" })`가 호출된다

</details>

<details>
<summary><strong><code>ADM-TRN-38</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 상세 패널은 푸터 공개 메뉴에서 확인 창을 거쳐 현재 번역 언어를 지운다</summary>

- **전제**: 다국어(`ko`, `en`) 사이트의 `body: false` 컬렉션(`tags`)에 `ko` 원문과 `en` 번역이 있는 항목이 상세 패널(`locale: "en"`)로 열려 있다
- **행동**: 패널 푸터 공개 분할 단추의 메뉴에서 `이 언어 지우기`를 눌러 열린 확인 창을 확정한다
- **결과**:
  - `ADM-TRN-38.1` `entries.removeLocale({ id, locale: "en" })`가 호출된다
  - `ADM-TRN-38.2` 완료 후 `onOpenEntry({ id, locale: "ko", replace: true })`가 호출된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TRN-15</code></strong> <code>[story]</code> 미번역 조회 시 원문도 없거나 조회가 실패하거나 스키마 밖 언어면 알맞은 오류·안내를 보여 준다</summary>

- **전제**: 존재하지 않는 글 `id`, 원문 조회가 네트워크 오류로 실패하는 글, 그리고 다국어(`ko`, `en`) 사이트의 `ko` 원문 글이 있다
- **행동**: 없는 글과 원문 조회 실패 글을 `locale: "en"`으로 차례로 열고, `ko` 원문 글을 스키마에 없는 `locale: "fr"`로 연다
- **결과**:
  - `ADM-TRN-15.1` 원문도 `NOT_FOUND`인 글은 기존 `없는 글` 안내 화면이 표시된다
  - `ADM-TRN-15.2` 원문 조회가 다른 오류로 실패하면 `다시 시도`가 있는 오류 화면이 표시된다
  - `ADM-TRN-15.3` 스키마에 없는 `locale: "fr"`에서는 `번역 시작하기` 버튼이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-TRN-16</code></strong> <code>[story]</code> 새 번역 시작 시 주소가 다른 글과 겹치면 빈 주소로 시작하고 이미 번역이 생겼으면 그 번역을 연다</summary>

- **전제**: `ko` 원문 슬러그 `hello`를 가진 미번역 글 둘(첫째는 다른 글의 `en` 슬러그 `hello`와 충돌, 둘째는 그사이 다른 탭에서 `en` 번역이 이미 추가됨)이 있다
- **행동**: 두 글의 `en` 미번역 화면에서 각각 `번역 시작하기`를 누른다
- **결과**:
  - `ADM-TRN-16.1` 슬러그 충돌 글은 첫 `addLocale`이 `CONFLICT`로 거절된 뒤 `entries.get({ id, locale: "en", draft: true })`가 `NOT_FOUND`임을 확인하고 `entries.addLocale({ id, locale: "en", slug: null })`로 번역을 시작하며 주소가 비어 있음을 알린다
  - `ADM-TRN-16.2` 이미 번역이 생긴 글은 `CONFLICT` 뒤 `entries.get({ id, locale: "en", draft: true })`로 기존 `en` 번역을 바로 열어 편집 화면으로 전환한다

</details>

<details>
<summary><strong><code>ADM-TRN-17</code></strong> <code>[story]</code> 아직 저장하지 않은 새 번역 블록과 연결하면 먼저 저장한 뒤 연결하고, 저장이 실패하면 연결하지 않는다</summary>

- **전제**: `ko` 원문에 미확인 문단이 있는 `en` 번역 글이 열려 있고 `autosaveDelayMs`가 길게 설정되어 있다
- **행동**: 번역 본문에 새 문단을 입력한 직후 원문 문단의 `연결`을 눌러 성공 흐름을 확인하고, 이어서 `entries.update`가 실패하도록 설정한 상태에서 새 문단을 입력해 `연결`을 누른다
- **결과**:
  - `ADM-TRN-17.1` 정상 저장 시 `entries.update`가 먼저 완료된 뒤 `translationStatus.update`가 새로 저장된 번역 문단의 `id`로 호출되어 `확인함` 상태가 된다
  - `ADM-TRN-17.2` 선저장(`entries.update`)이 실패하면 `translationStatus.update`는 호출되지 않고 원문 블록은 `미확인` 상태로 남는다

</details>

<details>
<summary><strong><code>ADM-TRN-18</code></strong> <code>[story]</code> 클릭 연결 모드에서 취소하거나 Esc 키를 누르면 연결 기록 없이 해제된다</summary>

- **전제**: `en` 번역 글에 미확인 원문 문단 1개가 있다
- **행동**: 미확인 원문 문단의 `연결` 버튼을 눌러 클릭 연결 모드를 연 뒤 하단 안내 막대의 `취소` 버튼을 누르고, 다시 `연결`을 열어 `Escape` 키를 누른다
- **결과**:
  - `ADM-TRN-18.1` `연결` 클릭 시 하단 중앙 플로팅 연결 안내 막대가 표시되고 `취소` 버튼 클릭 시 막대가 닫히며 `translationStatus.update`는 호출되지 않는다
  - `ADM-TRN-18.2` 다시 `연결`을 연 상태에서 `Escape` 키를 누르면 막대가 닫히고 `translationStatus.update`는 호출되지 않는다

</details>

<details>
<summary><strong><code>ADM-TRN-19</code></strong> <code>[story]</code> 미저장 변경이나 파일 업로드 중에 언어를 바꾸거나 추가하려 하면 이탈 확인을 거친다</summary>

- **전제**: `ko` 원문과 `en` 번역이 있는 글(`ja` 미보유)의 `en` 화면에서 제목을 고쳐 `저장 안 됨` 상태인 경우와, 본문에 이미지를 업로드 중인 경우가 있다
- **행동**: 미저장 상태에서 `LocaleMenu`로 `한국어` 전환과 `언어 추가` → `日本語`를 눌러 각각 취소·확정을 시도하고, 업로드 진행 중 상태에서 `한국어` 전환을 누른다
- **결과**:
  - `ADM-TRN-19.1` `한국어` 전환 이탈 확인에서 취소하면 언어가 바뀌지 않고 수정한 제목이 유지되며, 확정하면 `onOpenEntry({ id, locale: "ko" })`이 호출된다
  - `ADM-TRN-19.2` `언어 추가` 이탈 확인에서 취소하면 `entries.addLocale`이 호출되지 않고, 확정 시에만 `entries.addLocale({ id, locale: "ja" })`가 호출된다
  - `ADM-TRN-19.3` 파일 업로드 진행 중 언어 전환 시에도 이탈 확인 창이 열린다

</details>

<details>
<summary><strong><code>ADM-TRN-20</code></strong> <code>[story]</code> 발행본 보기에서는 원문 칸을 읽기 전용으로 유지하고 번역 쓰기 도구는 숨긴다</summary>

- **전제**: `en` 번역의 발행 상태가 `changed`(발행본 보유)이고 미확인 항목이 있는 글이 번역 편집 화면에 열려 있다
- **행동**: 상단바 발행 메뉴에서 `발행본 보기`로 전환한 뒤 `LocaleMenu`를 연다
- **결과**:
  - `ADM-TRN-20.1` 원문 칸의 원문 내용은 계속 읽을 수 있고 원문 블록의 쓰기 버튼(`연결` · `번역 안 함` · `확인`)은 표시되지 않는다
  - `ADM-TRN-20.2` 하단 상태 줄의 `확인할 일` 단추와 `글 설정` 패널의 `FieldSource` 상태 버튼이 표시되지 않는다
  - `ADM-TRN-20.3` `LocaleMenu`에서 `언어 추가`, `원문 언어로 바꾸기`, `이 언어 지우기` 항목이 표시되지 않는다

</details>

<details>
<summary><strong><code>ADM-TRN-21</code></strong> <code>[story]</code> 번역 추가·변경·삭제 요청 중 중복 클릭을 막고 실패 시 오류를 알리며 편집 내용을 유지한다</summary>

- **전제**: 응답이 지연된 뒤 실패하는 `entries.addLocale`(미번역 글), `entries.setSourceLocale`(번역 글), `entries.removeLocale`(미저장 편집이 있는 번역 글)이 있다
- **행동**: 각 화면에서 `번역 시작하기`, `원문 언어로 바꾸기` 확정, `이 언어 지우기` 확정을 연속 두 번 누른다
- **결과**:
  - `ADM-TRN-21.1` 응답 대기 중 두 번째 클릭은 무시되어 세 요청 모두 각 1회만 호출된다
  - `ADM-TRN-21.2` 실패 시 오류 알림이 표시되고, 삭제 실패 후에도 작성 중이던 내용과 자동 저장이 유지된다

</details>

<details>
<summary><strong><code>ADM-TRN-22</code></strong> <code>[story]</code> 같은 원문 블록 확인의 중복 클릭은 막되 다른 블록 확인은 허용하고, 실패 시 편집 내용을 유지한다</summary>

- **전제**: `en` 번역 글에 미확인 원문 문단 둘(첫째, 둘째)이 있고, 첫째 블록의 `translationStatus.update`는 응답 지연 후 `NOT_FOUND`로 실패한다
- **행동**: 첫째 원문 블록의 `번역 안 함`을 연속 두 번 누른 직후 둘째 원문 블록의 `번역 안 함`을 누른다
- **결과**:
  - `ADM-TRN-22.1` 첫째 블록은 1회만 호출되고 둘째 블록의 `translationStatus.update`는 차단되지 않고 호출된다
  - `ADM-TRN-22.2` 첫째 블록이 `NOT_FOUND`로 실패하면 오류 알림이 표시되고 현재 편집 중인 번역 내용은 유지된다

</details>

<details>
<summary><strong><code>ADM-TRN-23</code></strong> <code>[story]</code> 원문이나 번역 상태 조회가 실패해도 번역 편집은 유지되고 원문 칸에서 다시 시도할 수 있다</summary>

- **전제**: `en` 번역 작업본 조회는 성공하지만 원문 `ko` 조회 또는 `translationStatus.get` 조회가 처음에 실패하고 재시도 시 성공하는 글이 있다
- **행동**: `locale: "en"`으로 글을 열어 번역 본문을 편집한 뒤 원문 칸의 `다시 시도` 버튼을 누른다
- **결과**:
  - `ADM-TRN-23.1` 원문·상태 조회가 실패해도 번역 편집 화면이 정상 표시되어 본문을 수정할 수 있다
  - `ADM-TRN-23.2` 원문 칸에 오류 안내와 `다시 시도` 버튼이 표시되고, 누르면 원문과 번역 상태가 불러와진다

</details>

<details>
<summary><strong><code>ADM-TRN-24</code></strong> <code>[story]</code> 원문 본문에 들어 있는 위험한 링크 주소는 클릭할 수 없는 일반 글자로 그린다</summary>

- **전제**: `ko` 원문 문단에 안전한 링크(`https://example.dev`)와 위험한 링크(`javascript:alert(1)`, `//evil.test`)가 포함된 `en` 번역 글이 있다
- **행동**: 해당 글을 `locale: "en"`으로 열어 왼쪽 원문 칸의 링크 요소를 확인한다
- **결과**:
  - `ADM-TRN-24.1` `https://example.dev`만 `href` 속성을 가진 링크로 그려진다
  - `ADM-TRN-24.2` `javascript:alert(1)`과 `//evil.test`는 `href` 없는 일반 글자로 그려진다

</details>

<details>
<summary><strong><code>ADM-TRN-39</code></strong> <code>[story]</code> 본문이 없는 컬렉션의 상세 패널에서 저장하지 않은 채 언어를 추가하려 하면 이탈 확인을 거친다</summary>

- **전제**: 다국어(`ko`, `en`, `ja`) 사이트의 `body: false` 컬렉션(`tags`) 항목이 상세 패널(`locale: "en"`)로 열려 있고 `name` 필드를 수정해 저장되지 않은 상태다
- **행동**: 패널 푸터 공개 분할 단추의 메뉴에서 `언어 추가` → `日本語`를 누른 뒤 이탈 확인 창에서 `취소`를 누른다
- **결과**:
  - `ADM-TRN-39.1` `entries.addLocale`이 호출되지 않는다
  - `ADM-TRN-39.2` 수정 중이던 `name` 입력칸의 값이 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-TRN-43</code></strong> <code>[story]</code> 확인할 일 팝업에서 이미지가 선택된 미디어 필드로 이동하면 바꾸기 단추로 초점을 옮긴다</summary>

- **전제**: `en` 번역 글의 `cover`(`대표 이미지`) 필드에 이미지가 연결되어 있고 원문 `cover`가 바뀐 상태(`outdated`)이며, `글 설정` 패널이 닫힌 채 `확인할 일` 팝업이 열려 있다
- **행동**: `확인할 일` 팝업에서 `대표 이미지` 바뀜 항목을 클릭한다
- **결과**:
  - `ADM-TRN-43.1` 닫혀 있던 `글 설정` 패널이 열린다
  - `ADM-TRN-43.2` `글 설정` 패널 안 `대표 이미지` 필드의 `바꾸기` 단추로 초점이 이동한다

</details>

<details>
<summary><strong><code>ADM-TRN-45</code></strong> <code>[story]</code> 연결된 번역 표의 특정 셀에 커서를 두면 원문 표 전체가 아니라 대응하는 셀만 강조한다</summary>

- **전제**: `en` 번역 글에 원문 2×2 표(`[[가, 나], [다, 라]]`)와 연결된 번역 2×2 표(`[[A, B], [C, D]]`)가 열려 있다
- **행동**: 오른쪽 번역 표의 2행 1열(`C`) 셀을 클릭해 커서를 둔다
- **결과**:
  - `ADM-TRN-45.1` 왼쪽 원문 표의 2행 1열(`다`) 셀에만 활성 셀 표시(`data-source-active-cell`)가 붙는다
  - `ADM-TRN-45.2` 원문 표의 나머지 셀(`가`, `나`, `라`)에는 활성 셀 표시가 붙지 않는다

</details>

---

<details>
<summary><strong><code>ADM-TRN-46</code></strong> <code>[story]</code> 원문 칸 너비 조절을 취소하면 이전 너비와 설정을 보존한다</summary>

- **전제**: 번역 편집 화면에 원문 칸이 열려 있다
- **행동**: 원문 칸 경계를 끌어 너비를 바꿔 보다가 ① Escape를 누르거나 ② 포인터 캡처가 끊기거나 ③ 원문 칸을 닫아 조절 손잡이가 사라져 조작을 취소한다
- **결과**:
  - `ADM-TRN-46.1` 두 칸의 너비가 조작 전과 같아지고 원문 칸을 다시 열어도 원래 너비로 보인다
  - `ADM-TRN-46.2` 이 브라우저에 저장된 원문 칸 너비 설정은 바뀌지 않는다

</details>

<details>
<summary><strong><code>ADM-TRN-47</code></strong> <code>[story]</code> 원문에서 쓸 수 없는 미디어만 제외하고 번역을 시작한다</summary>

- **전제**: 원문에 사용 가능한 이미지·파일, 직접 주소 이미지, 없는 미디어와 휴지통 미디어를 가리키는 이미지·파일 및 문단이 있다. 첫 골격 저장이 거절된 미디어 ID를 담은 참조 검사 오류를 돌려준다.
- **행동**: 번역 시작하기를 눌러 골격 저장과 화면 진입을 확인한다.
- **결과**:
  - `ADM-TRN-47.1` 거절된 ID를 가리키는 내장 이미지·파일 블록만 골격에서 빼고 같은 검토 버전으로 한 번 더 저장한다. 그 외 모든 블록은 기존 골격 규칙대로 보존한다.
  - `ADM-TRN-47.2` 재저장 성공 뒤 남은 복제 블록만 연결하고 빠진 블록은 연결하지 않는다.
  - `ADM-TRN-47.3` 재저장이 성공하면 빠진 원문 블록을 이름 또는 원문 순서·종류로 구별할 수 있는 안내가 표시된다.

</details>

<details>
<summary><strong><code>ADM-TRN-48</code></strong> <code>[story]</code> 미디어를 안전하게 특정할 수 없는 저장 오류로 원문 블록을 지우지 않는다</summary>

- **전제**: 새 번역에 골격을 저장할 때 참조 상세 없는 오류, 문서 검증 오류, 관계 오류 또는 안전하게 통째로 제외할 수 없는 맞춤·복합 미디어 블록의 오류가 각각 발생한다. 별도 경우에는 정확한 미디어 거절로 재저장하나 재저장도 실패한다.
- **행동**: 번역을 시작한다.
- **결과**:
  - `ADM-TRN-48.1` 거절된 ID가 안전하게 특정 가능한 미디어 블록에만 속한다고 확인되지 않으면 골격을 줄여 다시 저장하지 않으며 기존 오류 안내가 표시된다.
  - `ADM-TRN-48.2` 재저장까지 실패하면 오류 안내와 이미 생성된 빈 번역을 열고, 연결 기록 또는 제외 성공을 표시하지 않는다.

</details>

## 2. 순수 계산 규칙 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>ADM-TRN-25</code></strong> <code>[unit]</code> 서버 블록 상태 순서를 따라 원문 본문에서 블록을 찾는다</summary>

- **전제**: 문단, 인용(안의 문단), 목록(항목 둘), 표가 담긴 원문 `Doc`과 `translationStatus.get().blocks` 배열이 있다
- **행동**: 원문 블록 매핑 및 상태 해석 함수를 호출한다
- **결과**:
  - `ADM-TRN-25.1` `translationStatus.get().blocks`의 `id`와 순서대로 원문 `Doc` 안의 해당 블록(중첩된 문단 포함)이 매칭된다
  - `ADM-TRN-25.2` 각 블록의 서버 상태(`unseen`, `seen`, `outdated`)가 그대로 유지된다

</details>

<details>
<summary><strong><code>ADM-TRN-26</code></strong> <code>[unit]</code> 번역 상태와 플러그인 진단을 합쳐 확인할 일 순서와 경고 여부를 계산한다</summary>

- **전제**: 제목(`outdated`), 본문 블록 3개(`seen`, `outdated`, `unseen`), 원문 삭제 블록 1개, 글 설정 필드 2개(`unseen`, `outdated`)가 담긴 번역 상태와 플러그인 진단 항목 1개(`tone: "neutral"`)가 있다
- **행동**: `buildEditorIssues({ status, diagnostics })`를 호출한다
- **결과**:
  - `ADM-TRN-26.1` `items`에 바뀜(제목 · 본문 · 글 설정) → 원문 삭제 → 미확인(본문 · 글 설정) → 플러그인 진단 순서로 7개 항목이 담긴다
  - `ADM-TRN-26.2` 경고 항목이 포함되어 `hasWarning`이 `true`이다

</details>

<details>
<summary><strong><code>ADM-TRN-27</code></strong> <code>[unit]</code> 사이트 언어와 글 상태를 합쳐 언어 메뉴 항목 목록을 만든다</summary>

- **전제**: 사이트 언어 `["ko", "en", "ja"]`, 글 `locales: { ko: "published", en: "changed" }`, `translationStatus.list` 결과(`en` `outdated_count: 2`)가 있다
- **행동**: `LocaleMenuItem` 목록 생성 함수를 호출한다
- **결과**:
  - `ADM-TRN-27.1` 존재하는 언어(`ko` `published`, `en` `changed` + `outdated: 2`)와 없는 언어(`ja`, `status: undefined`)가 사이트 언어 순서로 반환된다

</details>

<details>
<summary><strong><code>ADM-TRN-28</code></strong> <code>[unit]</code> 선택·관계·미디어·조건부 등 원문 필드 값을 읽을 수 있는 문자열로 변환한다</summary>

- **전제**: `boolean`, `number`, `date`, `select`(`many` 포함), `relation`(`many` 포함), `media`(휴지통으로 사라져 목록에 없는 `id` 포함), `conditional`, 빈 값 원문 필드가 있다
- **행동**: 원문 필드 표시 문자열 변환 함수를 호출한다
- **결과**:
  - `ADM-TRN-28.1` 각 필드가 선택지 라벨, 쉼표로 이은 다건 값, 관계 제목, 미디어 파일명, 조건부 선택·하위 값, 날짜·불리언 문구로 변환된다
  - `ADM-TRN-28.2` 목록에 없는 참조(휴지통 미디어 등)는 오류 없이 대체 문구로, 빈 값은 빈 표시로 변환된다

</details>

<details>
<summary><strong><code>ADM-TRN-32</code></strong> <code>[unit]</code> 원문 본문에서 번역 시작용 골격 문서와 즉시 연결·대기 연결 쌍을 만든다</summary>

- **전제**: 제목·문단·목록·인용·표·각주·구분선·코드 블록·이미지 블록이 섞인 원문 `Doc`이 주어진다
- **행동**: 번역 골격 생성 순수 함수를 호출한다
- **결과**:
  - `ADM-TRN-32.1` 모든 블록이 원문과 겹치지 않는 새 `id`를 받고, 텍스트·표·각주 블록은 구조·속성을 유지한 빈 내용으로 비워지며 `pendingLinks`에 원문 블록 `id`와 플레이스홀더 정보가 매핑된다
  - `ADM-TRN-32.2` 코드·이미지·파일 블록은 내용이 그대로 복제되어 `immediateLinks`에 포함되고, 구분선은 본문에 복제되되 `immediateLinks`와 `pendingLinks` 어느 쪽에도 포함되지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>ADM-TRN-29</code></strong> <code>[unit]</code> 저장된 원문 칸 분할 비율이 숫자가 아니면 기본값으로 복구한다</summary>

- **전제**: 저장 문자열 `null`, `"abc"`, `"NaN"`, `"Infinity"`, `"0.4"`가 주어진다
- **행동**: 분할 비율 파싱 함수를 호출한다
- **결과**:
  - `ADM-TRN-29.1` `null`, `"abc"`, `"NaN"`, `"Infinity"`는 기본값 `0.5`를 반환한다
  - `ADM-TRN-29.2` 유효한 유한 숫자 `"0.4"`는 `0.4`를 그대로 반환한다

</details>

<details>
<summary><strong><code>ADM-TRN-40</code></strong> <code>[unit]</code> 바뀜이나 원문 삭제나 경고 진단이 없으면 확인할 일의 경고 표시를 끈다</summary>

- **전제**: 미확인(`unseen`) 본문 블록 1개만 있는 번역 상태와 `tone: "neutral"` 플러그인 진단 1개가 있다
- **행동**: `buildEditorIssues({ status, diagnostics })`를 호출한다
- **결과**:
  - `ADM-TRN-40.1` `items`에 2개 항목이 담긴다
  - `ADM-TRN-40.2` `hasWarning`이 `false`이다

</details>
