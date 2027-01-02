# `@monti-cms/revisions/admin` 인수 조건

[`docs/refactor/revisions.md`](../../refactor/revisions.md) 7절과 [`docs/refactor/admin.md`](../../refactor/admin.md) 4절을 바탕으로 정한 `@monti-cms/revisions` 어드민 UI 플러그인(`./admin`, 전체 화면 이력 모드)의 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 이력 목록 패널 · 배지 | 저장된 글의 편집 화면에서만 상태 줄 `이력` 단추와 발행 이력 개수 배지를 표시한다. 전체 화면 이력 모드를 열면 오른쪽 전체 높이 패널에 최신순 이력 목록이 표시되며 최신 이력이 자동 선택되고, 목록 끝에 가까워지면 다음 묶음을 이어 불러온다. 편집기에서 새 발행이 일어나면 맨 위 버전이 바뀔 때까지 짧게 다시 조회해 목록과 배지를 갱신한다. `api.language`에 따라 한국어·영어를 전환한다 | 이력 0건 시 배지 숨김 및 빈 상태 안내, 조회 실패 시 오류 안내와 `다시 시도` 복구 |
| 문서 도화지 비교 · 복원 · 삭제 | 선택한 이력에 대해 `revisions.get`과 `revisions.restore(..., { dryRun: true })`를 함께 호출해 왼쪽 `DocumentCanvas`에서 실제 문서 폭으로 읽고, `변경 표시`(인라인 `SourceDiff`)와 `원본 보기`를 전환한다. 평소 읽기 화면에는 안내 상자를 띄우지 않고, `이 버전으로 복원`을 눌러 열린 확인 창에서 미발행 작업본 덮어쓰기 안내와 복원 보정 경고(`RestoreWarning[]`)를 미리 보여 준 뒤 확정 시 `api.replaceEntry` 안에서 `revisions.restore`를 실행해 열린 편집기에 반영하고 초안 편집으로 돌아간다. `이력 삭제`는 확인 창 뒤 `revisions.delete`를 실행한다 | 변경 없음 안내, 상세 조회 실패 시 재시도, `dryRun` 실패 시 문서 유지·복원 차단·안내, 복원 `CONFLICT`·`NOT_FOUND`·`BAD_REQUEST` 오류 시 모드 유지 및 편집기 초안 미변경, 삭제 실패 시 오류 안내, 복원·삭제 중 중복 클릭 차단, 다른 글·언어 전환 시 선택 초기화 |
| 순수 계산 규칙 (`src/admin/model/`) | 표시 조건(`canShowRevisions`), 미발행 작업본 판별(`hasUnpublishedDraft`), 이력↔초안 비교(`diffRevision`), 복원 경고 7종 문구 변환(`formatRestoreWarning`), 다음 페이지 계산(`nextRevisionOffset`), 필드 값 포맷(`formatRevisionFieldValue`)을 순수 함수로 제공한다 | 새 글·다른 화면 숨김, 스키마 삭제·추가 필드, 본문 블록 없음/다름, 빈 값·조건부·배열 값, 마지막 페이지 경계 |

---

## 1. 이력 목록 패널 · 배지 흐름

### 핵심 요구사항

<details>
<summary><strong><code>REV-ADM-1</code></strong> 저장된 글의 편집 화면 상태 줄 단추에 발행 이력 개수가 배지로 표시된다</summary>

- **전제**: 저장된 글의 `(entryId, locale)`에 발행 이력이 3건 있는 경우와 0건인 경우가 각각 주어진다
- **행동**: 각 상태에서 `revisionsAdmin`의 `editorViews` 항목 `useBadge(api, ctx)`를 평가한다
- **결과**:
  - `REV-ADM-1.1` 이력이 3건이면 배지 숫자 `3`이 반환된다
  - `REV-ADM-1.2` 이력이 0건이면 `undefined`가 반환되어 배지가 숨겨진다

</details>

<details>
<summary><strong><code>REV-ADM-2</code></strong> 전체 화면 이력 모드를 열면 오른쪽 패널에 발행 이력이 최신순으로 표시되고 목록 끝에 가까워지면 다음 묶음을 이어 불러온다</summary>

- **전제**: 대상 글의 `ko` 언어에 발행 이력이 총 25건(첫 묶음 `limit: 20`, 다음 묶음 5건) 있다
- **행동**: 전체 화면 이력 모드를 열어 목록을 확인한 뒤 다음 묶음을 이어 불러온다
- **결과**:
  - `REV-ADM-2.1` `revisions.list`가 `{ entry_id, locale, order: "desc", limit: 20, offset: 0 }`으로 호출된다
  - `REV-ADM-2.2` 최신 이력(`v25`)에 `최신` 태그와 당시 슬러그가 표시되고 자동 선택된다
  - `REV-ADM-2.3` 이어 불러오기가 `offset: 20`으로 호출되어 `v1`까지 25건이 모두 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-3</code></strong> 발행 이력이 없는 글에서는 빈 상태 안내가 표시된다</summary>

- **전제**: `revisions.list`가 `{ items: [], total: 0 }`을 돌려준다
- **행동**: 전체 화면 이력 모드를 연다
- **결과**:
  - `REV-ADM-3.1` 빈 상태 제목 `아직 발행 이력이 없어요`가 표시된다
  - `REV-ADM-3.2` 발행 시 자동 기록된다는 설명 문구가 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-5</code></strong> 글을 새로 발행한 직후 이력이 조금 늦게 기록되어도 목록과 배지가 자동으로 갱신된다</summary>

- **전제**: 이력이 1건(`v1`)인 글의 이력 화면과 배지가 `entry.locales.ko === "changed"`, `published_at: "2026-12-01T00:00:00.000Z"` 맥락에서 열려 있고, 발행 뒤 첫 `revisions.list` 재조회는 아직 `v1`만 돌려주고 두 번째 재조회부터 `v2`와 `v1`을 돌려준다
- **행동**: 맥락의 `entry`가 `locales.ko === "published"`, `published_at: "2026-12-27T09:00:00.000Z"`로 바뀐다
- **결과**:
  - `REV-ADM-5.1` 짧은 재조회 끝에 이력 목록 맨 위에 `v2`가 표시된다
  - `REV-ADM-5.2` 상태 줄 배지가 `2`로 갱신된다

</details>

<details>
<summary><strong><code>REV-ADM-6</code></strong> 관리자 표시 언어가 영어이면 이력 목록과 문서 상단 버튼 문구가 영어로 표시된다</summary>

- **전제**: `api.language`가 `"en"`이고 발행 이력 1건이 있다
- **행동**: 전체 화면 이력 모드를 연다
- **결과**:
  - `REV-ADM-6.1` 목록의 최신 태그가 `Latest`로 표시된다
  - `REV-ADM-6.2` 상단 복원 버튼이 `Restore this version`으로 표시된다
  - `REV-ADM-6.3` 상단 삭제 버튼이 `Delete revision`으로 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-ADM-4</code></strong> 이력 목록을 불러오지 못하면 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: 첫 `revisions.list` 요청이 `INTERNAL_ERROR`로 실패하고, 다음 요청은 `v1` 이력 1건을 돌려준다
- **행동**: 전체 화면 이력 모드를 열어 오류를 확인한 뒤 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `REV-ADM-4.1` 오류 안내 문구가 표시된다
  - `REV-ADM-4.2` `다시 시도` 버튼이 표시된다
  - `REV-ADM-4.3` `다시 시도`를 누르면 `v1` 이력 항목이 표시된다

</details>

---

<details>
<summary><strong><code>REV-ADM-25</code></strong> 이력을 다시 읽지 못해도 이전 목록과 선택 문서를 유지한다</summary>

- **전제**: 정상적으로 발행 이력을 읽었다(0건 또는 선택한 이력 1건)
- **행동**: 이력 목록 재조회가 실패한 뒤 안내의 다시 시도를 누른다
- **결과**:
  - `REV-ADM-25.1` 빈 이력 안내 또는 이전 목록과 선택 문서를 유지하며 이전 이력임과 다시 시도를 표시한다
  - `REV-ADM-25.2` 다시 시도는 revisions.list만 호출하고 성공 시 갱신 목록과 안내 제거를 확인한다

</details>

## 2. 문서 도화지 비교 · 복원 · 삭제 흐름

### 핵심 요구사항

<details>
<summary><strong><code>REV-ADM-7</code></strong> 오른쪽 목록에서 이력을 고르면 왼쪽 문서 도화지에 달라진 내용이 인라인으로 표시되고 원본 보기로 전환할 수 있다</summary>

- **전제**: 현재 초안은 슬러그 `"new-slug"`, 필드 `title: "새 제목"`, `summary: "같은 요약"`, 본문 `"새 본문"`이고, `v1` 이력은 슬러그 `"old-slug"`, 필드 `title: "옛 제목"`, `summary: "같은 요약"`, 본문 `"옛 본문"`이며, `collectionSchema`에 `title` 라벨 `"제목"`과 `summary` 라벨 `"요약"`이 정의되어 있다
- **행동**: 전체 화면 이력 모드를 열어 `v1`을 확인한 뒤 `원본 보기` 토글을 누른다
- **결과**:
  - `REV-ADM-7.1` `revisions.get({ id })`가 호출된다
  - `REV-ADM-7.2` 기본 `변경 표시` 보기에서 달라진 `슬러그`와 인라인 `SourceDiff` 변경 강조가 표시되고 값이 같은 `요약` 필드 행은 숨겨진다
  - `REV-ADM-7.3` `원본 보기`로 전환하면 값이 같은 `요약`과 스냅샷 본문이 인라인 diff 없이 깨끗하게 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-8</code></strong> 복원하면 빠지거나 유지되는 내용이 있을 때 시험 실행으로 복원 확인 창에 미리 알려 준다</summary>

- **전제**: 발행됨 상태(`locales.ko === "published"`, `isDirty: false`)의 글에 `entry.version`이 `"v1:1:1"`이고, `revisions.restore`의 `dryRun: true` 호출이 `dropped_field`(`legacy`)와 `slug_conflict` 경고를 돌려준다
- **행동**: 전체 화면 이력 모드를 열어 `v1`을 조회한 뒤 `이 버전으로 복원` 버튼을 누른다
- **결과**:
  - `REV-ADM-8.1` `revisions.restore`가 `{ id, expected_version: "v1:1:1" }`, `{ dryRun: true }`로 호출되고 읽기 화면에는 안내 상자를 띄우지 않는다
  - `REV-ADM-8.2` `이 버전으로 복원`을 누르면 열린 복원 확인 창에 `dropped_field`와 `slug_conflict` 경고 문구가 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-20</code></strong> 미저장 변경이나 발행되지 않은 작업본이 있으면 복원 확인 창에서 덮어쓰기 안내를 미리 보여 준다</summary>

- **전제**: `isDirty: false`이지만 `entry.locales.ko === "changed"`인 글이 편집 화면에 열려 있고 `dryRun` 경고는 없다
- **행동**: 전체 화면 이력 모드를 열어 `v1`을 조회한 뒤 `이 버전으로 복원` 버튼을 누른다
- **결과**:
  - `REV-ADM-20.1` 평소 읽기 화면에는 안내 상자를 띄우지 않고, 열린 복원 확인 창에 현재 작업본을 덮어쓴다는 안내 문구가 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-9</code></strong> 이 버전으로 복원은 확인 창을 거쳐 편집 세션의 쓰기 줄 안에서 복원해 초안으로 돌아간다</summary>

- **전제**: 전체 화면 이력 모드에서 `v1`이 선택되어 있고 `api.replaceEntry`가 쓰기 콜백에 최신 `expectedVersion: "v1:1:1"`를 넘겨 실행하며, `revisions.restore`가 복원된 `entry`를 돌려준다
- **행동**: 상단의 `이 버전으로 복원` 버튼을 누른 뒤 열린 확인 창에서 복원을 확정한다
- **결과**:
  - `REV-ADM-9.1` 확인 창 확정 시 `revisions.restore`가 `{ id, expected_version: "v1:1:1" }`로(`dryRun` 없이) 호출된다
  - `REV-ADM-9.2` `api.replaceEntry`가 복원된 `result.entry`를 돌려받으며 완료된다
  - `REV-ADM-9.3` `onClose`가 호출되어 초안 편집으로 돌아간다

</details>

<details>
<summary><strong><code>REV-ADM-10</code></strong> 현재 초안과 달라진 내용이 없는 이력을 열면 변경 없음 안내가 표시된다</summary>

- **전제**: 현재 초안의 슬러그·필드·본문이 `v1` 이력과 완전히 동일하다
- **행동**: 전체 화면 이력 모드를 열어 `v1`을 확인한다
- **결과**:
  - `REV-ADM-10.1` 기본 보기에서 `현재 작업본과 달라진 내용이 없어요` 안내가 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-11</code></strong> 이력 삭제는 확인 창을 거쳐 실행되고 성공하면 목록에서 해당 이력을 지우고 남은 이력으로 전환한다</summary>

- **전제**: `v2`와 `v1` 두 이력이 있는 목록에서 `v1`을 선택한 상태다
- **행동**: `이력 삭제` 버튼을 누른 뒤 열린 확인 창에서 삭제를 확정한다
- **결과**:
  - `REV-ADM-11.1` 확인 창 확정 전에는 `revisions.delete`가 호출되지 않는다
  - `REV-ADM-11.2` 확정 시 `revisions.delete({ id })`가 호출된다
  - `REV-ADM-11.3` 목록이 갱신되어 `v1` 항목이 사라지고 `v2`가 선택된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-ADM-12</code></strong> 복원이 충돌이나 잘못된 요청이나 없는 대상 오류로 실패하면 모드를 유지한 채 오류를 안내하고 편집기 초안을 바꾸지 않는다</summary>

- **전제**: 전체 화면 이력 모드에서 `v1`이 선택되어 있고 실제 `revisions.restore` 호출이 `CONFLICT`, `NOT_FOUND`, `BAD_REQUEST` 오류로 각각 실패하는 경우가 주어진다
- **행동**: 각 오류 조건에서 `이 버전으로 복원` 확인 창을 열어 복원을 확정한다
- **결과**:
  - `REV-ADM-12.1` `CONFLICT` 시 이력 모드가 유지되고 동시 수정 충돌 안내가 표시된다
  - `REV-ADM-12.2` `NOT_FOUND`와 `BAD_REQUEST` 시에도 이력 모드가 유지되고 오류 안내가 표시된다
  - `REV-ADM-12.3` 모든 실패 조건에서 편집기 초안 교체가 완료되지 않고 `onClose`가 호출되지 않는다

</details>

<details>
<summary><strong><code>REV-ADM-13</code></strong> 이력 상세를 불러오지 못하면 문서 도화지에 오류 안내와 다시 시도 버튼을 보여 주고 재시도로 복구된다</summary>

- **전제**: 첫 `revisions.get` 요청이 `INTERNAL_ERROR`로 실패하고 다음 요청은 `v1` 상세 스냅샷을 돌려준다
- **행동**: 전체 화면 이력 모드를 연 뒤 `다시 시도` 버튼을 클릭한다
- **결과**:
  - `REV-ADM-13.1` 문서 도화지에 오류 안내와 `다시 시도` 버튼이 표시된다
  - `REV-ADM-13.2` 상세 조회가 실패한 동안 `이 버전으로 복원` 버튼이 비활성화된다
  - `REV-ADM-13.3` `다시 시도`를 누르면 `v1` 문서 내용이 정상 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-21</code></strong> 복원 시험 실행이 실패하면 문서 내용은 그대로 보여 주고 복원을 막으며 오류를 안내한다</summary>

- **전제**: `revisions.get`은 성공하지만 `revisions.restore(..., { dryRun: true })`가 `CONFLICT` 또는 `BAD_REQUEST`로 실패한다
- **행동**: 전체 화면 이력 모드를 열어 `v1`을 조회한다
- **결과**:
  - `REV-ADM-21.1` 문서의 슬러그·제목·본문 내용은 그대로 표시된다
  - `REV-ADM-21.2` 오류 안내(`CONFLICT`는 글을 다시 열어 확인 안내, 그 외는 다시 시도 버튼 포함)가 표시되고 `이 버전으로 복원` 버튼이 비활성화된다

</details>

<details>
<summary><strong><code>REV-ADM-22</code></strong> 이력 삭제가 실패하면 이력 모드를 유지한 채 오류를 안내하고 진행 중 중복 실행을 막는다</summary>

- **전제**: 전체 화면 이력 모드에서 `v1`이 선택되어 있고 `revisions.delete` 응답이 보류되었다가 `NOT_FOUND` 오류로 실패한다
- **행동**: 확인 창에서 삭제를 확정한 뒤 보류 중에 다시 삭제를 시도하고 실패 응답을 완료한다
- **결과**:
  - `REV-ADM-22.1` 삭제가 진행되는 동안 액션 버튼이 비활성화되어 `revisions.delete`는 1회만 호출된다
  - `REV-ADM-22.2` 삭제가 실패하면 `onClose`가 호출되지 않고 오류 안내가 표시된다

</details>

<details>
<summary><strong><code>REV-ADM-14</code></strong> 복원이 진행 중일 때는 복원과 삭제 버튼을 비활성화해 중복 실행을 막는다</summary>

- **전제**: 전체 화면 이력 모드에서 `v1`이 선택되어 있고 `revisions.restore` 응답이 보류된 상태다
- **행동**: 복원 확인 창에서 확정 버튼을 연속으로 두 번 클릭한다
- **결과**:
  - `REV-ADM-14.1` 복원이 진행되는 동안 `이 버전으로 복원`과 `이력 삭제` 버튼이 비활성화된다
  - `REV-ADM-14.2` 실제 `revisions.restore` 요청은 1회만 나간다

</details>

<details>
<summary><strong><code>REV-ADM-23</code></strong> 다른 글이나 다른 언어로 옮기면 이전 글의 선택을 지우고 새 글의 최신 이력을 불러온다</summary>

- **전제**: `(entryId: "e1", locale: "ko")`의 `v1`을 보고 있는 상태에서 `(entryId: "e1", locale: "en")`과 `(entryId: "e2", locale: "ko")`의 이력 목록이 각각 주어진다
- **행동**: 맥락의 `locale`을 `"en"`으로 바꾼 뒤 이어서 `entryId`를 `"e2"`로 바꾼다
- **결과**:
  - `REV-ADM-23.1` `locale`이 `"en"`으로 바뀌면 영어 최신 이력(`en-slug`)이 자동 선택되어 표시된다
  - `REV-ADM-23.2` `entryId`가 `"e2"`로 바뀌면 새 글 최신 이력(`e2-slug`)이 자동 선택되어 표시된다

</details>

---

## 3. 순수 계산 규칙 (`src/admin/model/`)

### 핵심 요구사항

<details>
<summary><strong><code>REV-ADM-15</code></strong> 저장된 글의 편집 화면에서만 이력 단추를 보여 준다</summary>

- **전제**: 저장된 글 편집 화면, 새 글(`"new"`), 빈 `entryId`, `locale` 누락, 목록·미디어·기타 화면 맥락이 주어진다
- **행동**: 각 맥락으로 `canShowRevisions(context)`를 호출한다
- **결과**:
  - `REV-ADM-15.1` `screen === "editor"`이고 `entryId`가 비어 있지 않으며 `"new"`가 아니고 `locale`이 있을 때만 `true`를 돌려준다
  - `REV-ADM-15.2` 나머지 맥락에서는 모두 `false`를 돌려준다

</details>

<details>
<summary><strong><code>REV-ADM-16</code></strong> 현재 초안과 선택한 이력의 슬러그와 필드와 본문 차이를 계산한다</summary>

- **전제**: 스키마에 정의된 필드, 이력에만 남아 있는 삭제된 필드, 초안에만 새로 추가된 필드, 값이 같은 필드, 그리고 문단·제목·목록·코드·이미지 캡션 블록이 들어 있는 본문 스냅샷과 현재 초안이 주어진다
- **행동**: `diffRevision({ draft, revision, collectionSchema })`를 호출한다
- **결과**:
  - `REV-ADM-16.1` 슬러그 변경 여부(`slug.changed`)와 각 필드의 스키마 라벨(삭제된 필드는 키)·변경 여부(`changed`)가 계산된다
  - `REV-ADM-16.2` 본문 변경 여부(`body.changed`)와 현재 초안·이력 본문의 텍스트 줄 목록(`currentLines`, `revisionLines`)이 계산된다
  - `REV-ADM-16.3` 모든 항목이 같으면 `hasChanges`가 `false`이고 하나라도 다르면 `true`다

</details>

<details>
<summary><strong><code>REV-ADM-17</code></strong> 복원하면 빠지거나 유지되는 내용을 편집자의 언어로 알려 준다</summary>

- **전제**: `title` 라벨 `"제목"`과 `tags` 라벨 `"태그"`를 가진 `collectionSchema`, 그리고 7가지 `RestoreWarning`(`dropped_field: "legacy"`, `incompatible_field: "title"`, `dropped_reference: "tags"`, `dropped_body`, `incompatible_body`, `body_unchanged`, `slug_conflict`)이 주어진다
- **행동**: 각 경고에 대해 `"ko"`와 `"en"`으로 `formatRestoreWarning(warning, language, collectionSchema)`를 호출한다
- **결과**:
  - `REV-ADM-17.1` `"ko"`에서 7종이 각각 `"삭제된 필드(legacy)는 복원하지 않아요."`, `"형식이 바뀐 필드(제목)는 복원하지 않아요."`, `"삭제된 참조(태그)는 복원하지 않아요."`, `"본문이 꺼져 있어 본문은 복원하지 않아요."`, `"현재 본문 규칙에 맞지 않아 지금 본문을 유지해요."`, `"이력에 본문이 없어 지금 본문을 유지해요."`, `"이전 주소가 이미 쓰이고 있어 현재 주소를 유지해요."`로 변환된다
  - `REV-ADM-17.2` `"en"`에서 7종이 각각 `"Removed field (legacy) will not be restored."`, `"Incompatible field (제목) will not be restored."`, `"Deleted reference in 태그 will not be restored."`, `"Body will not be restored because body is disabled."`, `"Current draft body will be kept because the snapshot body is incompatible."`, `"Current draft body will be kept because this revision has no body."`, `"Current slug will be kept because the previous slug is already in use."`로 변환된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>REV-ADM-18</code></strong> 남은 이력이 있을 때만 다음 묶음 오프셋을 계산한다</summary>

- **전제**: `(loaded: 20, total: 25)`, `(loaded: 25, total: 25)`, `(loaded: 0, total: 0)` 입력이 주어진다
- **행동**: 각 입력으로 `nextRevisionOffset(loaded, total)`을 호출한다
- **결과**:
  - `REV-ADM-18.1` `(20, 25)`는 `20`을, `(25, 25)`와 `(0, 0)`은 `undefined`를 돌려준다

</details>

<details>
<summary><strong><code>REV-ADM-19</code></strong> 필드 값을 비교 화면에 알맞은 문자열로 바꾼다</summary>

- **전제**: `undefined`, `null`, `""`, `0`, `false`, `true`, `["a", "b"]`, `{ option: "external", fields: { url: "https://monti.dev" } }`가 주어진다
- **행동**: 각 값으로 `formatRevisionFieldValue(value, language)`를 호출한다
- **결과**:
  - `REV-ADM-19.1` `undefined`·`null`·`""`는 `"—"`, `0`은 `"0"`, `true`/`false`는 `"ko"`에서 `"예"`/`"아니오"`, `"en"`에서 `"Yes"`/`"No"`로 변환된다
  - `REV-ADM-19.2` `["a", "b"]`는 `"a, b"`로, `{ option: "external", fields: { url: "https://monti.dev" } }`는 `"external (url: https://monti.dev)"`로 변환된다

</details>

<details>
<summary><strong><code>REV-ADM-24</code></strong> 미저장 변경이나 발행되지 않은 작업본이 있으면 덮어쓰기 대상으로 판정한다</summary>

- **전제**: `(isDirty: false, status: "published")`, `(isDirty: true, status: "published")`, `(isDirty: false, status: "changed")`, `(isDirty: false, status: "draft")`가 주어진다
- **행동**: 각 입력으로 `hasUnpublishedDraft(isDirty, status)`를 호출한다
- **결과**:
  - `REV-ADM-24.1` `isDirty: false`이고 `status === "published"`일 때만 `false`를 돌려주고 나머지 세 경우는 모두 `true`를 돌려준다

</details>
