# `@monti-cms/mdx/admin` 관리자 UI 인수 조건

[`docs/refactor/mdx.md`](../../refactor/mdx.md) 3절의 `@monti-cms/mdx/admin` 플러그인 인수 조건이다. 순수 계산은 Node `unit` 테스트로, 편집기 전체 화면 보기(`MdxView`)는 Playwright Chromium 브라우저 테스트(`*.browser.test.tsx`)로 검증한다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 플러그인 등록 (`createMdxAdminPlugin`) | `name: "mdx"`, 편집기 전체 화면 `"MDX로 보기"`(`editorViews`), 미변환 블록 진단(`diagnoseEntry`)을 등록하고 기본 내보내기(`default`)를 제공한다 | 본문이 없는 컬렉션이나 편집기 밖 화면에서는 `"MDX로 보기"` 숨김, `@monti-cms/core` 런타임 미의존 |
| 글쓰기 진단 (`diagnoseEntry`) | 본문에 보존된 미변환 MDX·HTML 블록마다 고유 ID와 라벨을 가진 비차단 경고(`tone: "warning"`)를 반환하고 해당 블록 ID(`target: { kind: "block", id }`)로 연결한다 | 본문 없음·미변환 블록 없음·비정상 블록 구조·32단계 초과 중첩에서 예외 없이 안전하게 빈 배열(또는 깊이 내 진단) 반환 |
| MDX 보기 화면 (`MdxView`) | 편집기 도화지(`DocumentCanvas`)에 실제 글 제목과 현재 초안 본문(`context.draft.body`)의 실시간 MDX 원문을 프런트매터·별도 테두리 박스 없이 바로 보여 주고, 복사 단추로 클립보드에 복사하며 닫기 단추로 편집기로 돌아간다 | 빈 본문 안전 표시, 복사 성공/실패 피드백(하단 상태 줄 비겹침 · 원문 오류·비밀값 비노출), `api.language` 기반 `ko`/`en` 내부 화면 언어 전환 |

---

## 1. 플러그인 등록과 글쓰기 진단 (`[unit]`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-ADM-1</code></strong> `createMdxAdminPlugin`은 `name: "mdx"` 플러그인을 반환하고 본문이 있는 컬렉션의 편집 화면에서만 MDX 보기를 표시하며 코어 런타임에 의존하지 않는다</summary>

- **전제**: `body: true`인 `posts` 컬렉션 스키마와 `body: false`인 `tags` 컬렉션 스키마가 있다
- **행동**: 기본 내보내기 플러그인의 `editorViews[0].when`을 ① `posts` 편집 화면(`screen: "editor"`), ② `posts` 목록 화면(`screen: "list"`), ③ `tags` 편집 화면(`screen: "editor"`) 맥락으로 각각 호출하고, `src/admin/index.ts`에서 도달하는 모든 내부 모듈의 전이 런타임 import 그래프를 검사한다
- **결과**:
  - `MDX-ADM-1.1` 플러그인의 `name`이 `"mdx"`이고 `editorViews` 1개(`id: "source"`, `label: "MDX"`, `menuLabel: "MDX로 보기"`, `placement: "topbar"`)와 `diagnoseEntry`를 가진다
  - `MDX-ADM-1.2` `when`은 `posts` 편집 화면에서만 `true`를 반환하고 목록 화면과 `tags` 편집 화면에서는 `false`를 반환한다
  - `MDX-ADM-1.3` `./admin` 진입점에서 전이적으로 도달하는 어떤 모듈도 `@monti-cms/core`를 런타임 값으로 import하지 않는다(`import type`만 허용)

</details>

<details>
<summary><strong><code>MDX-ADM-2</code></strong> `diagnoseEntry`는 본문에 남아 있는 `kept: true` 미변환 MDX·HTML 블록마다 고유 ID와 해당 블록 대상을 가진 경고 진단을 반환한다</summary>

- **전제**: `<Tweet id="1" />`(`{ language: KEPT, kept: true }`, id `"b-1"`)과 `<div>raw</div>`(`{ language: KEPT_HTML, kept: true }`, id `"b-2"`), `kept` 없는 일반 `monti-mdx-kept`·`monti-html-kept` 코드 블록 및 일반 문단이 든 `body`와, 미변환 블록이 없는 `body`가 있다
- **행동**: 두 맥락에 `diagnoseEntry`를 각각 호출한다
- **결과**:
  - `MDX-ADM-2.1` 첫 호출에서 일반 `monti-mdx-kept`·`monti-html-kept` 코드 블록은 제외하고 `tone: "warning"`, `target: { kind: "block", id: "b-1" }`·`"b-2"`인 진단 2건이 반환된다
  - `MDX-ADM-2.2` 두 진단의 `id`가 서로 다르고 비어 있지 않으며, 첫 진단 `label`에 컴포넌트 이름 `"Tweet"`이 포함된다
  - `MDX-ADM-2.3` 미변환 블록이 없는 본문에서는 빈 배열을 반환한다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MDX-ADM-3</code></strong> `diagnoseEntry`는 본문이 없거나 비정상 블록 구조·32단계 초과 중첩에서도 예외 없이 빈 배열을 반환한다</summary>

- **전제**: ① `body: undefined` 맥락, ② `blocks`가 배열이 아닌 비정상 `body` 맥락, ③ 미변환 블록이 없는 40단계 중첩 `quote` 본문 맥락이 있다
- **행동**: 세 맥락에 `diagnoseEntry`를 호출한다
- **결과**:
  - `MDX-ADM-3.1` 세 경우 모두 예외를 던지지 않고 빈 배열(`[]`)을 반환한다

</details>

---

## 2. 편집기 MDX 보기 화면 (`[browser]`)

### 핵심 요구사항

<details>
<summary><strong><code>MDX-ADM-4</code></strong> 편집기 MDX 보기 화면은 실제 글 제목과 본문 MDX(커스텀 블록 기본 JSX 및 `syntax: "directive"` 선택)를 프런트매터 없이 실시간으로 표시하고 닫기를 누르면 편집기로 돌아간다</summary>

- **전제**: `title: "첫 글"`과 문단·코드 블록(일반 `monti-mdx-kept`·`monti-html-kept` 펜스 포함)·커스텀 `callout` 블록·`{ language: KEPT, kept: true }` 미변환 `<Tweet id="1" />` 블록이 담긴 `context.draft`와 `onClose` 스파이를 연결한 브라우저 하네스가 준비되어 있다
- **행동**: 기본 플러그인으로 `MdxView`를 열어 제목과 출력된 MDX를 확인한 뒤 초안의 문단 내용을 변경하고 상단 닫기 단추를 클릭한다. 또한 `createMdxAdminPlugin({ syntax: "directive" })`로 같은 초안을 열어 출력 문법을 확인한다
- **결과**:
  - `MDX-ADM-4.1` 기본 `MdxView`의 제목 영역에 실제 글 제목 `"첫 글"`이 표시되고, 본문 영역에는 프런트매터(`---`) 없이 본문 Markdown, `<Callout ...>` JSX 커스텀 블록, 코드 펜스 없이 원문 `<Tweet id="1" />`, 그리고 일반 `monti-mdx-kept`·`monti-html-kept` 코드 블록이 코드 펜스로 감싸 표시된다(제목·굵게·코드·태그·기호 서식이 구분되어 보이며 MDX로 파싱되지 않는 보존 HTML이 섞여도 나머지 문서 서식이 유지된다)
  - `MDX-ADM-4.2` 초안을 바꾸면 열린 화면의 MDX 출력이 즉시 갱신된다
  - `MDX-ADM-4.3` 닫기 단추를 누르면 `onClose`가 1회 호출된다
  - `MDX-ADM-4.4` `syntax: "directive"` 옵션으로 생성한 플러그인의 `MdxView`에서는 `callout` 블록이 `:::callout` 지시자로 표시된다

</details>

<details>
<summary><strong><code>MDX-ADM-5</code></strong> 복사 단추를 누르면 현재 본문 MDX 문자열을 클립보드에 복사하고 완료 상태를 알린다</summary>

- **전제**: 클립보드 쓰기를 가로채 기록하는 대역과 `api.language: "ko"` 맥락이 준비되어 있다
- **행동**: `MdxView`를 열고 복사 단추를 클릭한다
- **결과**:
  - `MDX-ADM-5.1` 클립보드에 프런트매터 없는 현재 본문 MDX 문자열이 정확히 전달된다
  - `MDX-ADM-5.2` 복사 완료 상태가 화면에 표시된다(좁은 폭 아이콘 단추에서는 호버 툴팁으로도 확인 가능)

</details>

<details>
<summary><strong><code>MDX-ADM-7</code></strong> 관리자 표시 언어(`api.language`)가 영어이면 MDX 보기 화면의 단추·안내 문구가 영어로 표시된다</summary>

- **전제**: `api.language`가 `"en"`인 `posts` 편집 맥락(제목 없는 빈 초안과 본문이 있는 초안)이 준비되어 있다
- **행동**: `MdxView`를 연다
- **결과**:
  - `MDX-ADM-7.1` 화면의 복사 단추, 닫기 단추, 빈 본문 안내가 영어 문구로 표시된다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>MDX-ADM-6</code></strong> 본문이 비어 있거나 클립보드 복사가 거절되어도 화면이 깨지지 않고 원문 오류나 비밀값을 노출하지 않는다</summary>

- **전제**: ① 필드에 제목이 있더라도 본문이 비어 있는(`body: { blocks: [] }`, `fields: { title: "초안" }`) 맥락과 ② 클립보드 쓰기가 `"secret-clipboard-err"` 오류로 실패하는 맥락이 준비되어 있다
- **행동**: ①을 열어 빈 상태를 확인하고, ②에서 복사 단추를 클릭한다
- **결과**:
  - `MDX-ADM-6.1` 빈 본문에서도 글 제목과 `MDX` 메타를 유지한 채 예외 없이 빈 상태 안내가 표시된다
  - `MDX-ADM-6.2` 클립보드 실패 시 사용자 안내가 표시되고 화면이 유지되며 DOM 어디에도 `"secret-clipboard-err"`가 노출되지 않는다

</details>
