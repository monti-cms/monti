# `@monti-cms/admin` 인수 조건 (AC)

`@monti-cms/admin`의 AC 체계는 다음 목적을 따른다:
1. 소유자가 AI의 개발 흐름과 핵심 화면 규칙을 한눈에 이해하기 위한 문서
2. 승인되지 않은 기능 추가(과설계) 방지 및 핵심 AC 테스트 누락을 기계적으로 차단
3. 리뷰·버그 수정에서 발견된 비동기·상태 조합 회귀는 AC 문서를 비대화하지 않고 별도 회귀 테스트·스토리로 즉시 고정

`@monti-cms/ui`는 도메인 규칙이 없는 디자인 시스템 카탈로그이므로 이 펜스 대상에서 제외한다.

## FSD 경로 1:1 매핑 (`agent-guard/fence.mjs`)

`docs/acceptance/admin/` 아래에 AC 문서를 두면, 정확히 대응하는 `packages/admin/src/` FSD 폴더만 펜스로 잠근다(`docs/acceptance/` 전체는 작업 에이전트에게 읽기 전용).

- `docs/acceptance/admin/pages/list.md` ↔ `packages/admin/src/pages/list/`
- `docs/acceptance/admin/pages/editor/*.md` ↔ `packages/admin/src/pages/editor/` (큰 화면은 주제별로 파일 분할 가능)
- `docs/acceptance/admin/app.md` ↔ `packages/admin/src/app/` (화면 간 이동 · AI 도크 · 사이드바 등 크로스-페이지 흐름)
- `docs/acceptance/admin/entities/<name>.md` ↔ `packages/admin/src/entities/<name>/` (공통 도메인 규칙)

문서가 아직 없는 폴더(`shared/`, 기존 `entities/`, 이관 전 `screens/`)는 건드리지 않으므로 슬라이스 단위로 점진적으로 잠글 수 있다.

## 문서 구성 순서

모든 화면 AC 문서는 읽는 흐름이 섞이지 않도록 **항상 두 부로 나누고**, 각 부 안에서 서버 AC([`docs/acceptance/README.md`](../README.md))와 같은 기준으로 `### 핵심 요구사항`과 `### 경계 · 방어 검증`을 구분한다.

1. **`## 1. 화면 흐름 ([story])`**: 사용자가 화면에서 직접 겪는 흐름을 위에서 아래로 적는다.
   - `### 핵심 요구사항`: 사용설명서에 적히는 정상 동작(조회·로딩·빈 상태·검색·정렬·페이지네이션·주요 액션)
   - `### 경계 · 방어 검증`: 조회/쓰기 실패 복구, 입력 검증 거절, 중복 클릭 차단, 화면 전환 초기화, 키보드·포커스 경계
2. **`## 2. 순수 계산 규칙 ([unit])`**: React·브라우저 없이 검증하는 `model/` 순수 함수를 `### 핵심 요구사항` / `### 경계 · 방어 검증`으로 나눠 적는다.

## 태그 규칙 (`[unit]` · `[story]`)

이 폴더의 모든 AC는 자동 검증 대상만 적으며, 제목 줄에 검증 수단 태그를 반드시 하나 명시한다.

- **`<code>[unit]</code>`**: `model/*.test.ts` (또는 `*.browser.test.ts`)의 `it("ADM-... ...")` + 각 `expect` 위 `// ADM-x.y` 주석과 1:1 매칭한다.
- **`<code>[story]</code>`**: `ui/*.stories.tsx`의 스토리 `name: "ADM-... ..."` + `play` 안 각 `expect`(또는 단일 `waitFor(() => expect(...))`) 위 `// ADM-x.y` 주석과 1:1 매칭한다.
- **시각 · 촉감 · 레이아웃 감각은 AC 문서에 적지 않는다.** 그것은 모든 화면 공통 검수 절차([`docs/refactor/admin.md`](../../refactor/admin.md) §6: 별도 모델 브라우저 3단계 검수 + 오너 `agentation` 리뷰)에서 확인한다.

## 금지 사항 (자동 거절)

- AC에 적힌 번호·결과 항목(`ADM-...`)의 테스트/스토리 누락 또는 존재하지 않는 `ADM-...` 번호 사용
- `[unit]` AC를 스토리로, 또는 `[story]` AC를 unit 테스트로 잘못 연결
- AC 테스트/스토리 안의 결과 번호 없는 `expect`, 빈 테스트/스토리(`expect` 없음), `play` 없는 스토리, `.skip`/`.only`/`.each`
- 잠긴 슬라이스 안의 억제 주석(`biome-ignore`, `@ts-expect-error` 등)

> **회귀 테스트 허용**: AC 번호(`ADM-...`)로 시작하지 않는 추가 회귀 `it()` / Storybook 스토리(`play` + `expect` 필수)는 AC 문서를 불리지 않고 자유롭게 추가할 수 있다.
