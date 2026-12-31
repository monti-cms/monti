# `@monti-cms/admin` 리팩토링 이관 기록

상태: 이관 범위·프론트엔드 계층 및 검증 아키텍처 합의(2026-12-12). 기존 메인 체크아웃의 초안을 바탕으로 [core.md](core.md)의 최신 경계와 UI 하네스 설계를 반영했다.

## 1. core에서 받는 일

- 목록의 열 너비·숨김·순서·보기 방식, 최근 본 항목, 안내 닫기, 관리자 표시 언어 등 개인 UI 상태는 브라우저 `localStorage`에서 관리한다. `list.savePrefs`, `admin.setPreference`와 이를 위한 서버 저장을 복원하지 않는다.
- 관리자 표시 언어는 admin·Next 연결 쪽의 브라우저 설정으로 관리한다. core의 `MontiConfig.language`와 사이트 공통 표시 언어 설정은 제거한다(2026-11-18, 소유자와 정함). 미설정 시 선택할 기본 언어와 `localStorage` 키는 이 패키지의 테스트 계획 전에 정한다. 콘텐츠 언어 목록인 `schema.locales`와 연결하거나 중복 저장하지 않는다.
- 공통 사이트 설정·컬렉션·필드 라벨과 배치는 core가 읽는 `monti.config.ts`·`monti.schema.ts`의 값이다. 개인 보기 상태와 섞어 저장하지 않는다.
- `kind: "screen"`으로 정의하던 `screen.openEntry`, `list.show`, `list.select`는 화면과 AI가 주고받는 UI 도구로 옮긴다. DB Operation으로 만들지 않는다.
- 설정 탭, 툴바, 입력 부품, 미리보기, 상태바와 팝오버는 `AdminPlugin` 등 화면 확장으로 제공한다. core의 서버 `Plugin`에 UI 슬롯을 만들지 않는다.
- 맞춤법·문장 길이·금지어 등 글쓰기 보조 진단은 에디터와 화면 확장에서 담당한다. 필수값·참조·본문 구조처럼 저장·발행의 데이터 무결성 검증은 core Operation에 남는다. 화면 진단으로 서버 검증을 대신하지 않는다.
- `MontiError.code`와 `details`를 화면 언어에 맞는 메시지로 표시한다. HTTP 상태 응답은 [http.md](http.md)의 책임이다.

## 2. AI 도구 승인과 실행 취소 (플러그인 분리, 2026-12-27 합의)

- **AI UI의 `@monti-cms/ai/admin` 플러그인 분리 (소유자, 2026-12-27 합의)**: 서버에서 `@monti-cms/ai`가 `plugins: [ai()]` 선택 플러그인인 것과 대칭되도록, AI 관리자 화면(`에이전트` 페이지 · 하단 상태 줄 `Monti` 팝업 · `설정 > AI` 탭 · 편집기 인플레이스 수정 제안 공급)도 `@monti-cms/ai/admin`(`defineAdminPlugin`) 플러그인으로 분리한다. `@monti-cms/admin` 본체는 순수 CMS 화면과 `AdminPlugin` 호스트만 담당하며 하드코딩된 `/agent` 경로·사이드바 `에이전트` 항목·하단 `MontiLauncher`·임시 `entities/ai` 스텁을 두지 않는다(`@monti-cms/ui`의 AI·제안 UI 부품은 `@monti-cms/ai/admin`과 다른 플러그인이 공유하도록 그대로 유지한다).
- AI 쓰기 실행 승인은 [ai.md](ai.md)의 AI SDK v7 표준 `toolApproval` 흐름을 따른다. 별도 서버 `proposals` 테이블이나 상시 제안함·독립 일괄 검토 화면은 두지 않는다.
- **새 글 생성 · 발행 · 삭제 · 폴더 이동(`entries_move`) 등 일반 쓰기·외부 효과 작업**: 채팅 안에서는 제안 하나에 승인 카드 하나를 두고 카드에서 바로 승인·거절한다. 대기 중인 승인이 남은 상태에서 새 메시지를 보내면 기존 승인 요청은 자동으로 거절된다(소유자, 2026-12-14).
- **기존 글 내용 수정 제안(글 설정 필드·슬러그·본문, 소유자 2026-12-15 합의)**:
  - 글이 미리 열려 있든, 목록 등에서 제안을 받은 뒤 그 글로 이동하든 기존 글 내용 수정은 항상 **승인 대기 없는 수정 제안**으로 통일한다([ai.md](ai.md) 7절). 제안 생성 시 턴이 즉시 완료되므로, 일부 항목만 다시 요청해도 나머지 제안이 자동 거절되지 않는다.
  - 제안은 글 설정의 경우 **필드(칸)당 최대 1개**, 본문의 경우 **고칠 곳(블록)당 최대 1개**만 유지한다. 같은 위치에 새 제안이 오면 그 위치만 교체하고 다른 제안은 그대로 남기며, 사용자가 직접 수정한 항목의 제안은 제거한다.
  - 미확정 수정 제안은 서버 DB에 저장하지 않고 클라이언트(`AiDock` + `sessionStorage`)에서 보관해 **새로고침 시에는 유지하고, 탭을 닫으면 초기화**한다. `AiDock`이 라우터 바깥에 있으므로 같은 세션 안에서 목록 ↔ 편집기를 오가도 제안이 유지된다.
  - 수락 시 편집기가 열려 있으면 편집기 상태를 거쳐 저장하고, 열려 있지 않으면 수락한 항목만 현재 글에 합쳐 `entries.update`로 바로 저장한다.
  - 다음 메시지를 보낼 때 남아 있는 제안과 수락·직접 수정 상태는 `ai.run`의 `context`로 함께 전달한다.
  - 채팅 카드(`ProposalCard`)와 글 설정·본문은 같은 제안 하나를 함께 보므로, 어느 쪽에서 답해도 양쪽에 반영된다. 채팅에는 글마다 카드 하나를 두고 설정과 본문을 함께 담으며, 줄마다 체크박스로 골라 일부만 수락하거나 거절할 수 있다.
  - 편집기에 열려 있는 글의 제안은 글 설정의 칸과 본문 안에 투영해 그 자리에서 바로 비교하고 수락·거절할 수 있게 한다(편집자가 그사이 직접 저장한 내용을 덮어쓰지 않도록 최신 `updated_at` 충돌 여부 확인 방식을 어드민·AI 연결 설계에서 맞춘다).
  - 본문의 바뀐 글이나 글 설정의 고리를 누르면 그 제안 하나를 두고 대화하는 창(`SuggestionCard`)이 뜬다. `‹ ›`로 본문과 글 설정의 제안을 이어서 넘기고, 닫힌 글 설정이나 그것을 덮은 Monti 창 때문에 칸이 안 보이면 보이게 한다.
  - 남은 제안의 수는 하단 바의 Monti 버튼에 띄운다.
  - 저장할 때 주의할 점: `entries.update`의 `fields`는 준 필드만이 아니라 **필드 값 전체를 교체**한다. 요약만 수락해도 다른 필드의 지금 값을 함께 보내야 한다.
  - 본문 제안의 세부 패치 형식은 화면 AC에서 확정한다.
- 편집기 동시 수정 충돌은 core의 `expected_updated_at` 거절(`CONFLICT`) 시 최신본을 다시 불러와 브라우저에서 나란히 비교(diff)하는 화면으로 처리한다.
- 에디터 실행 취소, 발행본 기준 초안 되돌리기, `trash.restore`를 이용한 복원은 서로의 목적에 맞게 제공한다. 활동 기록 화면과 core의 30일 활동 스냅샷 타임머신을 되살리지 않는다.

## 3. 외부 기능 연결

- 구조·설정 편집 UI는 core가 제공하는 실제 `dev` 판정을 따른다. 기본값은 `NODE_ENV === "development"`이고 명시적 설정으로 덮어쓸 수 있다. 코드 파일 반영은 core의 커밋 이후 규칙을 따른다.
- 브라우저 요청은 `@monti-cms/http`([http.md](http.md))의 REST 입구를 사용한다. 화면에서 DB나 별도 저장 규칙을 만들지 않는다. Next.js 전용 연결(`AdminPage`, `adminRoute` 래퍼, `draftMode` 미리보기, `onEvent` 기반 `revalidatePath`·`after` 캐시 갱신)은 `@monti-cms/admin/next` 서브패스로 제공한다([next.md](next.md)에서 이관).
- 어시스턴트 답변의 Markdown 읽기는 [mdx.md](mdx.md)의 외부 변환기를 사용한다. `@monti-cms/core/markdown`을 다시 만들지 않는다.
- 본문 표시와 코드 블록의 표현은 [rendering.md](rendering.md)·[blocks.md](blocks.md)를 사용한다. 실제 패키지·export 위치는 해당 작업에서 정한다.

## 4. 이 패키지의 테스트 계획 전에 정할 것

- `localStorage` 키와 수명, 화면 도구와 AI의 연결 계약.
- `AdminPlugin`(`defineAdminPlugin`)과 플러그인 UI 확장 · 하단 `StatusBar` 표준 계약(2026-12-22 합의, 2026-12-26 확장):
  - **패키징과 무설정 연결**: 서버 코드를 admin 브라우저 번들에 넣지 않도록 각 플러그인 패키지는 `./admin` 서브패스(`export default defineAdminPlugin(...)`)와 선택적 `./admin.css`(`@source`)를 내보낸다. 사용자는 `monti.config.ts`에 플러그인을 한 번만 등록하고, Next.js 설정 파일(`next.config.mjs`·`next.config.ts`)에서 Node가 직접 로드할 수 있는 순수 ESM 진입점 `@monti-cms/admin/next/config`(`withMonti`, React·TSX·`next/*` 미포함, `jiti`로 `monti.config.ts` 로드) 또는 CLI(`monti prepare`, `next`·`@monti-cms/admin` 화면 모듈 미의존)로 `.monti/admin-plugins.ts` · `.monti/admin.css`를 생성한다. `withMonti`는 `@monti-cms/admin/plugins`와 `@monti-cms/admin/styles.css`를 생성 파일로 연결(내부 기본 스타일은 비별칭 export `@monti-cms/admin/base.css`)해 `<AdminPage />`가 수동 래퍼·수동 플러그인 CSS 없이 플러그인 UI와 스타일을 자동 마운트하게 한다. `<MontiAdmin>`은 순수 `plugins` prop 호스트를 유지한다. `AdminPlugin.name`은 패키지 스코프(`@monti-cms/...`)가 아니라 `"inbox"` · `"seo"` 같은 짧은 경로 안전 식별자를 쓰며, 플러그인 UI 패키지는 관리자와 같은 `@tanstack/react-query` 인스턴스(`peerDependencies`)를 공유하고 쿼리 키의 첫 세그먼트를 리소스 이름(예: `["inbox", "list"]`)으로 맞춘다.
  - **`AdminCall` 단일 호출 계층과 `AdminPluginApi`**: 메모리 어댑터(`memoryCall`)와 추후 HTTP 어댑터(`httpCall`)가 동일한 `AdminCall` 인터페이스(`(target, input?, options?: { signal?, dryRun? }) => Promise<unknown>`)를 구현하며, 응답은 HTTP JSON 규약(`Jsonified`)을 따르고 공통 정규화 계층이 `AdminErrorCode`(`BAD_REQUEST`·`UNAUTHORIZED`·`FORBIDDEN`·`NOT_FOUND`·`CONFLICT`·`INTERNAL_ERROR`)만 보존하고 나머지 오류는 `INTERNAL_ERROR` `AdminClientError`로 바꾸며 취소 오류는 원래 객체 그대로 전파한다. 보호 호출 `UNAUTHORIZED` 감지도 같은 계층에서 공유한다. 플러그인은 `api.language`(`"ko" | "en"`), `api.resource<T>(name)`(인증 리소스 `"session"`·`"admin"`은 `FORBIDDEN`, 잘못된 이름·`.`·`..`은 `BAD_REQUEST`, 프로토타입/예약 속성 조회는 `undefined`), `api.invalidate(...scopes)`(`"session"`·빈 범위 무시), 그리고 편집 화면에 글이 열려 있을 때 편집 세션의 단일 쓰기 줄 안에서 초안을 교체하는 `api.replaceEntry(write)`를 통해 서버·편집기와 통신한다.
  - `AdminFrame`(`StatusBarHost`)이 앱 전체에서 하단 40px `StatusBar`와 우하단 플로팅 팝업 자리(`FloatingPanel surface="floating"`, 내용 맞춤 높이 최대 640px)를 단일 인스턴스로 소유해 화면(목록 ↔ 편집기 ↔ 미디어 ↔ 플러그인 페이지)을 옮겨도 상태바와 열려 있는 플러그인 팝업이 끊기지 않는다.
  - 하단바의 모든 팝업 단추(`StatusBarButton`)는 동일한 32px 규격 모양(`[아이콘 + 이름 + 선택적 배지]`, 활성 시 `bg-selected`)을 쓰며 한 번에 팝업 하나만 열린다(다른 단추를 누르면 그 팝업으로 전환되고, 현 화면에서 숨겨지는 항목의 열린 팝업은 자동 닫힘). AI 상태 줄 단추(`Monti`)도 `@monti-cms/ai/admin` 플러그인이 등록한다.
  - `@monti-cms/admin` 루트 엔트리에서 `defineAdminPlugin`과 관련 타입을 export하고 `<MontiAdmin plugins={...} />`로 주입한다:
    - `AdminPlugin`: `{ name: string; pages?: readonly AdminPluginPage[]; toolsTabs?: readonly AdminPluginToolsTab[]; settingsTabs?: readonly AdminPluginSettingsTab[]; statusBar?: readonly AdminStatusBarItem[]; editorViews?: readonly AdminPluginEditorView[]; diagnoseEntry?: (ctx: AdminDiagnoseContext) => readonly AdminDiagnostic[] }`.
    - `AdminPluginPage`: `{ id: string; label: string; icon?: LucideIcon; useBadge?: (api: AdminPluginApi) => number | undefined; Component: ComponentType<AdminPluginPageProps> }` (사이드바에 등록 순서대로 표시되며 `/p/$plugin/$page`에 마운트된다. 등록되지 않은 경로는 오류 안내 화면을 보이고 상태 줄 맥락을 `{ screen: "other" }`로 초기화한다).
    - `AdminPluginToolsTab`: `{ id: string; label: string; icon?: LucideIcon; Component: ComponentType<AdminPluginPageProps> }` (도구 화면 탭 줄에 내장 탭(`API 키` · `템플릿`) 뒤로 등록 순서대로 표시되며 `/tools/$plugin/$tab`에 마운트된다. 대소문자 무시로 내장 도구 이름(`keys` · `templates`)을 쓰는 플러그인과 경로 세그먼트로 안전하지 않은 항목은 제외한다).
    - `AdminPluginSettingsTab`: `{ id: string; label: string; icon?: LucideIcon; Component: ComponentType<AdminPluginPageProps> }` (설정 화면 탭 줄에 내장 탭(`사이트` · `언어` · `컬렉션` · `관리자`) 뒤로 등록 순서대로 표시되며 `/settings/$plugin/$tab`에 마운트된다. 대소문자 무시로 내장 설정 이름(`site` · `languages` · `collections` · `admin`)을 쓰는 플러그인과 경로 세그먼트로 안전하지 않은 항목은 제외한다. 플러그인 설정 탭의 저장·되돌리기 액션은 `PageSection`의 `actions` 슬롯(구역 우측 상단, `primary` 버튼)으로 통일한다).
    - `AdminStatusBarItem`: `{ id: string; icon?: LucideIcon; label: string | ((ctx: AdminPluginContext) => string); useBadge?: (api: AdminPluginApi, ctx: AdminPluginContext) => number | undefined; when?: (ctx: AdminPluginContext) => boolean; frame?: "panel" | "none"; Popup: ComponentType<AdminPluginPopupProps> }` (`frame`의 기본값 `"panel"`은 호스트가 이름과 닫기 단추가 있는 창에 `Popup`을 담고, `"none"`은 `Popup`이 제 창을 통째로 그린다. 기본 순서는 `plugins` 등록 순서를 따르며, 상태 줄 드래그 정렬 순서(`order`)만 `localStorage`의 `monti.admin.statusBarTools`에 저장한다. 이전 버전이 남긴 `hidden` 필드가 있어도 무시해 숨겨진 도구가 영구 고립되지 않게 하고 기존 `order`만 보존한다).
    - `AdminPluginEditorView`: `{ id: string; icon?: LucideIcon; label: string | ((ctx: AdminPluginContext) => string); menuLabel?: string; placement?: "statusBar" | "topbar"; useBadge?: (api: AdminPluginApi, ctx: AdminPluginContext) => number | undefined; when?: (ctx: AdminPluginContext) => boolean; Component: ComponentType<AdminPluginEditorViewProps> }` (기본 `placement: "statusBar"`는 편집 화면의 `발행 및 글 작업` 메뉴와 하단 상태 줄 단추에서 열고, `placement: "topbar"`는 하단 상태 줄과 보조 메뉴 대신 초안 편집기 우상단 막대의 `미리보기` · `글 설정` 옆 단추에서 열어 편집기 전체 화면 전용 모드를 마운트한다. 열려 있는 동안 편집기 자동 저장을 잠시 멈추고, `api.replaceEntry` 완료 또는 `onClose` 시 초안 편집과 원래 진입 단추 초점으로 돌아간다).
    - 플러그인 화면이 관리자와 같은 모양으로 글을 읽고 두 글을 견주도록 `ReadingDoc`(읽기 전용 본문, `components`로 블록 · 서식의 그림을 더할 수 있다) · `diffWords`(낱말 비교) · `representativeTextFieldKey`(대표 제목 필드 키)도 함께 export한다.
    - `AdminPluginContext`: `{ screen: "list" | "editor" | "media" | "other"; collection?: string; collectionSchema?: CollectionSchema; entryId?: string; locale?: string; entry?: EntryJson; isDirty?: boolean; draft?: { slug: string | null; fields: Record<string, unknown>; body?: Doc } }`, `AdminPluginPopupProps`: `{ context: AdminPluginContext; api: AdminPluginApi; onClose: () => void }`, `AdminPluginEditorViewProps`: `{ context: AdminPluginContext; api: AdminPluginApi; onClose: () => void }`, `AdminPluginPageProps`: `{ api: AdminPluginApi }`.
    - `AdminDiagnoseContext`: `{ collection: string; collectionSchema: CollectionSchema; entryId: string; locale: string; sourceLocale: string; slug: string | null; fields: Record<string, unknown>; body?: Doc }` (초안 편집 중에만 호출), `AdminDiagnostic`: `{ id: string; label: string; detail?: string; tone?: "neutral" | "warning"; target?: { kind: "field" | "block"; id: string } }`.
    - 고유 키는 `${plugin.name}:${item.id}`이며 경로 매칭·오류 경계 키는 콜론(`:`) 충돌을 막기 위해 인코딩된 경로 쌍(`routeKey`)을 사용한다. 중복 `plugin.name`·중복 항목/페이지/도구 탭/설정 탭 `id`는 먼저 등록한 항목만 유지하고, `when`·`label`·`diagnoseEntry` 동기 예외는 격리해 해당 항목만 건너뛴다. `useBadge`·`Popup`·페이지·도구 탭·설정 탭 `Component`의 런타임 렌더 예외는 `PluginErrorBoundary`로 격리해 `useBadge` 오류는 배지만 숨기고, 본문 오류는 해당 영역 안에만 오류 안내와 `다시 시도` 버튼을 띄운다. 블록 슬롯은 해당 화면/패키지 단계에서 확장한다.
- **에디터 ↔ 블로그 공유 커스텀 블록 계약 (2026-12-30 합의, 1단계: 커스텀 블록 · 2단계: 커스텀 마크 + `@monti-cms/blocks` 기본 UI)**:
  - **중복 설정 없는 단일 주입 (`<MontiAdmin blocks marks components>`)**: 사이트가 `monti.config.ts`에 넘기는 `blocks?: readonly BlockDefinition[]` · `marks?: readonly MarkDefinition[]`와 `<MontiDoc />`에 넘기는 `components?: RenderComponents`를 공개 `<MontiAdmin>`(및 `MontiAdminApp`)에 그대로 전달한다.
  - **재렌더 안정성**: 동일 연결 설정에서 `blocks` · `marks` · `components` · `editorComponents` 참조가 바뀌어도 세션·라우터·쿼리 캐시를 초기화하지 않는다. `components` · `editorComponents` 변경과 구조(`type`·`holds`·`children`)가 같은 `blocks` · 같은 `type` 목록의 `marks` 새 참조는 TipTap 인스턴스를 재생성하지 않고 즉시 최신 컴포넌트를 반영한다. `blocks` 구조나 등록된 `marks` 종류가 실제로 바뀌면 최신 미저장 초안 문서를 보존한 채 스키마를 갱신한다.
  - **공유 컨텍스트와 `ReadingDoc` 상속**: `shared/`의 컨텍스트로 `blocks` · `marks` · `components`를 앱 전체에 공급한다. `ReadingDoc`은 `{ ...contextComponents, ...adminComponents, ...(paragraph/heading/codeBlock), ...extra }` 순서로 병합해, 관리자 안전 내장 기본(`image`·`file`·`link`·`table`)을 지키면서 사이트의 커스텀 블록·커스텀 마크·`codeBlock` 컴포넌트를 자동 상속한다(명시적 `extra`가 최우선). `발행본` 보기는 `BodyEditor readOnly`를 사용해 커스텀 블록의 공유 컴포넌트 렌더링을 유지하고 쓰기 컨트롤을 모두 숨긴다.
  - **에디터 본문(`BodyEditor`)의 커스텀 블록 지원 (1단계 범위)**:
    - 등록된 커스텀 `blocks`(내장 13종 제외, 중복 `type`은 `core`의 `blockDefinitions`와 같이 뒤 정의 우선, 프로토타입 키·빈 이름·공백 포함 이름 무시)마다 충돌 없는 내부 TipTap 노드를 동적으로 생성하고 `BlockIdExtension`이 동적 커스텀 노드에도 고유 `blockId` 부여·복제 시 신규 ID 발급을 적용한다.
    - **`holds`·`children` 규칙**: `holds: "nothing"`은 원자 노드, `holds: "text"`는 인라인 편집 노드, `holds: "blocks"`는 `children` 미지정 시 `block+`를 허용한다. `children`이 지정된 컨테이너는 실제 스키마에 등록된 허용 자식만 반영한 `0개 이상(*)` 콘텐츠 식을 사용해 기존 문서의 빈 `children: []`도 손실 없이 열고, 허용 자식이 하나도 등록되지 않았거나 허용되지 않은 자식이 이미 들어 있는 블록은 `montiRawBlock`으로 손실 없이 폴백한다.
    - **공유 뷰 렌더링 계약과 폴백**: React `NodeView`가 `components[type]`(자체 속성 `Object.hasOwn` 조회)에 표준 `BlockRenderProps`(`kind: "block"`, `type`, `attrs`, `children`, `block`, 안전한 `isSafeUrl` 통과 `media`·`mediaList`)를 넘긴다. `holds: "blocks"` · `"text"`는 편집 가능한 단일 `<NodeViewContent />`를 `children`으로 전달하므로, `{children}`을 그대로 렌더링하는 동기 React 컴포넌트는 블로그와 동일하게 동작한다. 비동기(Promise 반환) 컴포넌트·클라이언트 렌더 예외를 던지는 컴포넌트는 `ErrorBoundary`로 격리해 한국어 안내(스택 비노출)와 함께 `holds: "blocks"`/`"text"`의 `<NodeViewContent />` 편집 영역·속성 편집·지우기를 계속 유지한다. `components[type]`이 없는 등록 블록은 블록 `type`·속성 요약·편집 영역을 담은 기본 카드로 그린다. 미등록 블록은 `montiRawBlock`으로 원형 보존하되 `components[type]`이 있으면 오류 경계 안에서 읽기 전용으로 표시한다.
    - **Zod 스키마 기반 자동 속성 편집 & `/` 삽입 & 자식 관리**: `def.attrs`(Zod v4 `z.object`, `.optional()`/`.nullable()`/`.default()`/`.readonly()`/`.refine()` 래퍼 포함)에서 편집 필드(`enum` → `Select`, `boolean` → `Switch`, `number` → 숫자 `Input`, `string` → `Input`, `holds: "nothing"`의 `source` 문자열 → `Textarea`)를 자동 추출한다. 속성 수정 시 `def.attrs.safeParse(candidate)`로 검증하되 `parsed.data`가 추가 키를 지우지 않도록 기존 `attrs`에 변경 키만 병합해 예약 속성(`mediaId`·`mediaIds`)과 미지원/추가 속성을 손실 없이 유지한다.
    - **유효 초기값 보장**: `/` 삽입 전 초기 기본 속성에 `def.attrs.safeParse`를 실행해 ① 바로 유효하면 즉시 삽입하고, ② 자동 편집 가능한 필수 필드가 비어 무효하면 삽입 전 속성 입력 팝오버를 먼저 열어 유효한 값이 채워진 뒤에만 본문에 삽입하며(자동 저장 거절 차단), ③ 자동 편집 불가능한 필수 중첩 필드가 있으면 `/` 삽입 목록에서 제외한다(기존 문서의 블록은 그대로 유지). 제한 컨테이너를 `/`로 삽입할 때는 허용 자식 중 즉시 유효(`ready`)한 첫 자식 타입으로 기본 자식 1건을 함께 생성하고, `ready`인 허용 자식이 없으면 빈 `children: []`로 삽입한다. 다른 등록 블록의 `children`에만 속하는 자식 전용 블록(`tab`, `column` 등)은 루트 `/` 메뉴에서 숨기고, 컨테이너의 `+ 추가`로 자식을 추가하며(추가할 자식이 `needs-input`이면 동일하게 입력 팝오버를 거쳐 삽입하고, `unsupported`이면 `+ 추가`를 숨긴다) 개별 자식 삭제와 전체 컨테이너 삭제·1회 `되돌리기`를 지원한다. 한글 IME 조합 중(`isComposingKey`) `Enter`/`Escape` 오동작을 막는다.
    - **보안 · 경계**: 32단계(`MAX_DEPTH`) 초과 중첩은 `montiRawBlock`으로 보존하며, 붙여넣기 검증은 **삽입 대상 위치의 현재 중첩 깊이(`baseDepth`)**를 합산해 최종 깊이가 32를 넘거나 등록 `def.attrs`·예약 속성(`mediaId`·`mediaIds`)을 위반하는 커스텀 블록을 거절한다. 정상 붙여넣기·복제에서는 원본 블록의 `id`를 유지하고 삽입된 커스텀 블록과 그 중첩 자식에 겹치지 않는 새 `id`를 부여한다.
  - **2A단계 (공개 에디터 뷰 오버라이드 · 커스텀 마크 · `monti.blocks.tsx` 자동 연결 · 컨테이너 번역 단위 정렬, 2026-12-30 합의)**:
    - **공개 에디터 뷰 오버라이드 (`editorComponents`)**: 숨겨진 내부 TipTap API 없이 투명한 공개 계약을 제공한다. `@monti-cms/admin`에서 `EditorBlockViewProps<TAttrs>`(`kind: "block"`, `type`, `attrs`, `setAttrs: (patch: Partial<TAttrs>) => boolean`, `children`, `block`, 안전한 `media`/`mediaList`, `readOnly`, `selected`, `childAt?: number | null`, `focusChild?: (index: number) => boolean`, `addChild?: (type?: string, attrs?: Record<string, unknown>, ownPatch?: Partial<TAttrs>) => boolean`, `setChildAttrs?: (index: number, patch: Record<string, unknown>, ownPatch?: Partial<TAttrs>) => boolean`, `removeChild?: (index: number, ownPatch?: Partial<TAttrs>) => boolean`, `remove: () => void`, `selectOuter?: () => void`), `EditorBlockComponents`(bivariant), `EditorBlockComponentsFor<TBlocks>`를 내보내고 `<MontiAdmin>`·`MontiAdminApp`에 `editorComponents?: EditorBlockComponents` prop을 추가한다. `BodyEditor`는 `editorComponents[type]`(자체 속성 조회)이 있으면 `components[type]` 대신 이를 `SiteFrame`(오류 경계 + `syncOnly` 비동기 폴백, 본문 편집·속성 편집·지우기 유지) 안에서 렌더링하며 정상 렌더된 `editorComponents`에서는 호스트 하단 `+ 추가` 중복 버튼을 숨긴다(폴백 카드와 일반 블로그 `components`에서는 유지). `setAttrs`는 Zod 검증·예약(`mediaId`/`mediaIds`) 및 추가 속성 보존 병합 후 커밋하고(무효하거나 `readOnly`이면 문서를 바꾸지 않고 `false`), 컨테이너 블록의 `setChildAttrs`·`removeChild`·`addChild`는 자식 변경과 선택적 부모 `ownPatch`를 **단일 ProseMirror 트랜잭션**(양쪽 Zod 검증 + 추가 속성 보존, 어느 한쪽이라도 무효하거나 범위 밖·허용 외 자식 타입·`readOnly`이면 커밋 없이 `false`, 성공 시 1회 `되돌리기`)으로 원자 처리한다. `addChild`는 `attrs`를 생략하고 대상 자식이 입력 필요(`needs-input`)이면 기존 `ADM-CBL-15`와 동일하게 입력 팝오버를 열어 요청 수락(`true`)을 반환하고, `attrs`를 명시했거나 즉시 삽입(`ready`)이면 검증 통과 시 바로 원자 커밋(`true`)·실패 시 무변경(`false`, 팝오버 미표시)으로 동작한다. 내장 `codeBlock`을 허용 자식으로 두는 컨테이너(`codeExplorer` 등)에서도 `addChild("codeBlock", attrs?, ownPatch?)`와 `setChildAttrs(index, patch, ownPatch?)`가 동작한다. 기존 `doc-adapter.ts` 왕복 형식과 동일하게 `language`는 `codeBlock` 노드 속성(`string | null`; `undefined`나 `""`로 지정하면 `null`로 비움, 그 외 비문자열은 거절)에, `title` 등 나머지 키는 `extraAttrs`에 병합 저장해 `EditorBlockViewProps.block.children[].attrs`로 복원한다. 평범한 객체가 아닌 입력·함수·심볼·비유한 숫자·프로토타입 키(`__proto__`·`constructor`·`prototype`)·예약 미디어 위반(`isSavableAttrs`)·`MAX_DEPTH`(32)를 넘는 자식 추가·무효한 부모 `ownPatch`는 모두 커밋 없이 `false`를 반환하고, 유효한 경우에만 자식과 부모 속성을 단일 트랜잭션·1회 되돌리기로 원자 반영한다. `childAt`은 현재 선택/커서가 놓인 직계 자식 인덱스(없거나 `readOnly`면 `null`), `focusChild(index)`는 직계 자식 `index`의 편집 위치로 선택·초점을 옮긴다(범위 밖·`readOnly`면 `false`). `발행본 보기`(`readOnly: true`)에서는 `addChild`·`setChildAttrs`·`removeChild`·`focusChild`를 생략하고 `setAttrs`/`remove`를 무효화한다. `ReadingDoc`은 항상 블로그 `components`만 사용한다. `editorComponents` 참조 변경 시에도 세션·라우터·미저장 본문을 유지하고 즉시 반영한다.
    - **커스텀 마크 (`marks`) 서식 툴바 · 공유 렌더링 · 편집**: 등록된 `marks`(내장 8종 제외, 중복 `type` 뒤 정의 우선, 빈 이름·공백·프로토타입 키 무시)마다 충돌 없는 전용 TipTap 마크 확장을 동적으로 생성한다. 각 전용 마크는 같은 마크 타입의 중복 중첩만 방지해(다른 마크와 공존, 속성 수정 시 기존 값 교체) `renderHTML`·`parseHTML`(원형 보존 경로 `montiRawMark`와 붙여넣은 블록 안 마크 포함, 등록 `def.attrs` 검증 통과 시 전용 마크로 복원)로 복사·붙여넣기 왕복을 보장하고, `addMarkView`에서 `ReactMarkViewRenderer` + `<MarkViewContent />`로 본문 안에서 사이트 `components[mark.type]`(`MarkRenderProps`: `{ kind: "mark", type, attrs, children, mark }`)을 `SiteFrame` 격리(오류·비동기(`memo`/`forwardRef` 등 래퍼 포함)·미등록 시 평문 `<MarkViewContent />` 유지) 아래 직접 그린다(마크 제거·수정·IME 중 편집기 종료 시 분리된 React 포털·렌더러가 누수되지 않도록 `destroy` 정리를 보장한다). `FormattingToolbar`에는 자동 편집 가능하거나 전용 `Editor`가 있는 커스텀 마크(미지원 필수 중첩 필드가 있고 `Editor`도 없는 마크는 툴바에서 제외하되 기존 문서에서는 보존, 마크 속성에서는 `mediaId`/`mediaIds`도 일반 편집 필드로 허용)를 내장 서식과 동일한 **28×28 아이콘 단추**(호버 시 툴팁으로 표시 이름)로만 배치해 영문 코드 이름이 막대 레이아웃을 깨지 않게 한다. 선택적 공개 옵션 `editorMarks?: EditorMarkConfigs`(`{ icon?: LucideIcon; label?: string; Editor?: ComponentType<EditorMarkEditorProps<TAttrs>> }`, `EditorMarkEditorProps`·`EditorMarkConfigsFor<TMarks>` 공개 export)로 마크별 아이콘·표시 이름·전용 속성 편집 UI를 지정할 수 있으며, 미지정 시 기본 마크 아이콘(`Highlighter`)과 마크 `type`을 폴백으로 사용한다. 본문 폭을 넘는 커스텀 마크는 `더 보기`(⋯) 팝오버에 `[아이콘 + 이름]` 목록으로 모아 좁은 화면(`900×800`)에서도 잘림 없이 접근할 수 있다. 속성 없는 마크는 `Editor`가 있어도 클릭 즉시 토글하고, 속성이 있는 마크(와 내장 `링크`)는 서식 막대 아래에 별도 팝오버를 겹쳐 띄우지 않고 서식 막대 그 자리에서 상단 제목 없는 편집 카드(`FloatingCard`, `role="dialog"` · `aria-label` 유지, 같은 `Anchored` 위치)로 교체되어 열린다(`더 보기`(⋯)에서 속성 있는 마크를 고를 때도 목록을 닫고 서식 막대 자리의 편집 카드로 전환하며, `더 보기` 목록 팝오버는 `align="end"`로 맞춘다; 편집 카드에서 `Escape`를 누르면 편집만 닫아 세션을 종료하고 서식 막대와 본문 초점으로 돌아가며 다시 `Escape`를 누르면 서식 막대가 닫힌다). 속성 있는 마크의 편집 카드는 ① 전용 `Editor`가 있으면 `Editor`를(`attrs`는 `Partial<TAttrs>`이며(`TAttrs`는 스키마의 입력 타입이라 파싱 결과가 아닌 저장된 원본을 넘기고 `.catch()`로만 통과한 값은 뺀다) 저장된 속성이 스키마에 맞지 않으면 맞는 속성만 넘기고, `apply(patch, options?)`는 선택/마크 조각별 Zod 검증·추가 속성 보존 병합 후 커밋하며 무효하면 `false` — `options?.removeEmpty`가 참이고 `patch`의 모든 값이 `undefined`(속성 비우기)일 때는 각 조각의 병합 결과가 스키마를 통과하면 그 조각에 마크를 병합 유지하고, 통과하지 못할 때 스키마에 선언된 속성 키(추가 속성 제외)가 모두 `undefined`로 비워진 조각에서만 해당 마크를 제거하며, 선언된 속성 키가 남아 있는데도 스키마 검증에 실패한 조각이 하나라도 있으면 전체 변경을 취소하고 `false`를 반환해 단일 트랜잭션·1회 되돌리기를 보장하며, 창이 닫히는 순간부터 `apply`는 `false`를 돌려주고 `remove`는 무시하며, 렌더 예외·비동기 Promise 반환은 격리해 기본 자동 폼 또는 안전한 안내로 폴백), ② 없으면 단일 한 줄 문자열 속성 마크(예: `tooltip`)는 `LinkForm`과 동일한 컴팩트 한 줄 입력(`[ 입력칸 ] [ ↵ ]`, 활성 시 제거 단추)으로, 다중·비문자열 속성 마크는 상단 제목 없는 컴팩트 자동 폼(`AttrFields`, `Enter` 제출, `isComposingKey` 가드, 검증 실패 시 첫 오류 필드 초점 + `role="alert"`, 활성 시 `제거` 버튼, 조각별 병합 검증 및 추가 속성 보존)으로 편집한다. 또한 초안 편집기(`readOnly` 제외)에서 커서(`selection.empty`)가 속성이 있는 커스텀 마크 위에 놓이면 `BodyLinkCard`와 같은 흐름으로 말풍선 카드(링크와 겹치면 링크 카드 우선; 아이콘·이름/값 요약 + `수정`·`제거`, 편집 UI가 없는 마크는 `제거`만)를 띄우고, `수정`을 누르면 그 자리에서 해당 마크 범위의 편집 UI로 전환하며 `제거`와 `Escape` 동작도 `BodyLinkCard`와 일관되게 맞춘다. 모든 적용·수정·제거는 1회 `되돌리기`를 따르며 `hasFormat`·`clearFormat`(`서식 지우기`)에 커스텀 마크도 포함된다(링크는 유지).
    - **코드 블록 에디터 호스트 계약 (`codeEditor` · `EditorMarkConfig.scope`)**: `@monti-cms/admin`은 `shiki`나 `@monti-cms/blocks`에 의존하지 않고 `EditorCodeBlockConfig` · `EditorCodeBlockProps` · `CodeDecoration` 공개 타입과 `SiteBlocks.codeEditor`(및 `MontiAdminProps.codeEditor` · `monti.blocks.tsx` 자동 연결 `prepare.mjs`)를 제공한다. `codeEditor`가 연결되면 `CodeView`가 초안·`발행본 보기`(`readOnly: true`)·`SourceBlockPreview` 양쪽에서 `SiteFrame` 오류 경계 안에 `codeEditor.Editor`를 렌더링한다(미연결·오류 시 기존 경량 `CodeView` 폴백 및 해당 블록 장식 즉시 정리). `docToTiptap`·`tiptapToDoc`과 `codeBlock` 노드는 허용 코드 마크(`bold`, `italic`, `strike`, `underline`, `scope: "code" | "both"` 등록 마크, `link` 제외 원형 보존 마크)를 손실 없이 왕복하고 문단↔코드 양방향 붙여넣기·`FormattingToolbar`·`BodyMarkCard` 범위 격리를 보장하며 `schemaKeyOf`에 마크 `scope`를 포함해 변경 시 최신 미저장 초안을 보존한 채 스키마를 갱신한다. ProseMirror `appendTransaction`은 `history$`·내부 스킵 메타가 없는 실제 텍스트 편집 `ReplaceStep`만 단계별로 `codeEditor.onTextEdit`에 전달(예외·무효 패치 격리, `changeCodeAttrs` 검증)해 같은 이력 이벤트(1회 되돌리기·다시 실행)로 병합하고, 마크가 없던 `codeBlock`의 첫 `AddMarkStep`에서 `codeEditor.onFirstMark`를 동일하게 격리 호출하며, `materialize`로 원시 펜스 블록의 첫 구조화 전환을 단일 트랜잭션으로 처리하고, 데코레이션 플러그인은 정수 오프셋 보정·엄격 화이트리스트(`data-token`, `data-effect`, `data-code-hidden`, `data-code-wavy`, 안전한 Shiki `style`)·`{ code, language }` 수명 검증 후 `Decoration.inline`으로 적용한다.
    - **본문 전역 작업 · 맞춤 마크 카드/초안·읽기 뷰 · 발행 전 진단 (`EditorBodySession` · `EditorMarkConfig` 확장)**: `EditorMarkConfig`는 선택적 `available`(`SiteBlocks` 기준 툴바 노출 동적 제어, `try/catch` 격리) · `onAction`(서식 막대와 `더 보기` 클릭 시 기본 편집 카드 대신 실행, 동기 예외·Promise 거절 격리) · `Card`(초안 커서 카드 `BodyMarkCard` 커스텀 교체, `SiteFrame` 격리, 닫힘 후 늦은 쓰기 차단) · `DraftView`(초안 인라인 마크 래퍼, `SiteFrame` 격리) · `ReadView`(읽기 전용 `발행본 보기`·`SourcePane`에서 `blockLinks`·`scope`를 받는 래퍼, `SiteFrame` 격리) · `diagnose`({ `doc`, `blockLinks?`, `blockLinksLoaded` } → `BodyDiagnostic[]`, `try/catch` 격리 및 반환 스키마 검증·평문 출력)를 지원한다. `BodyEditor`는 `EditorBodySession`(`scope` 인스턴스별 `data-code-scope` 격리, `doc`, `blockLinks`, `marksOf`, `closeHistory`로 앞선 이력과 분리된 단일 트랜잭션 1회 되돌리기 `applyEdit` — `readOnly`·무효 `codeBlocks`/중복 ID/프로토타입 키·무효 `mark`/범위 위반 시 원자 거절 및 각 `codeBlock` 동적 위치 재조회, 현재 편집기 DOM 한정 `revealBlock` — 내부 `[data-slot="code-editor-frame"]` 우선 발신·비정지 버블링 `monti:reveal` 후 다음 프레임 스크롤, `ModeBar` 연동 `startMode("pick-target" | "pick-prose")`·`endMode` — 어떤 `tr.docChanged`·번역 `linking`·`readOnly`·글 전환에서도 즉시 자동 취소(원인 편집 유지·링크 미추가) 및 `Escape` 초점 복귀)을 `onAction`·`Card`·`codeEditor.Editor`에 제공한다. `diagnose` 결과는 `useEditorStatusBar`가 `확인할 일`에 포함해 해당 블록으로 바로 가기를 제공하고, 발행 경계는 `busy()`·업로드 대기·필수 필드 검증·번역 상태 조회 완료 후 `warnOnPublish: true` 항목이 있으면 `@monti-cms/ui` `ConfirmDialog`로 확인(`돌아가서 확인` 시 첫 문제 블록으로 이동)을 받으며 `session.publish` 큐에서 실제 `ensureSaved()` 직전 스냅샷 대조로 대기 중 초안·`blockLinks` 변경 시 재진단한다(본문 없는 `EntrySideEditor`는 미적용).
    - **`monti.blocks.tsx` 자동 연결 (`@monti-cms/admin/next/config`, `prepare.mjs`, `AdminApp`)**: 프로젝트 루트(`cwd`)에 선택적 `monti.blocks.tsx`(또는 `monti.blocks.ts`, 둘 다 있으면 `.tsx` 우선; 심볼릭 링크로 루트 밖을 가리키면 거절)가 있으면 `prepare()`가 같은 원자적 잠금 안에서 `.monti/admin-blocks.ts`를 생성한다(출력 파일 심볼릭 링크 거절 · 무변경 시 `mtime` 유지 · 동시 실행 시 3파일 일관성 보장). `monti.blocks.*`는 named export(`blocks`, `marks`, `components`, `editorComponents`, `editorMarks`, `codeEditor`)와 `default` export 객체(`{ blocks?, marks?, components?, editorComponents?, editorMarks?, codeEditor? }`)를 모두 지원하며(named export 우선), `prepareAdminPlugins` 결과에는 프로젝트 루트 기준 파일명 `blocks: "monti.blocks.tsx"`(또는 `"monti.blocks.ts"`)를 포함한다. `monti.blocks.*`가 없으면 `.monti/admin-blocks.ts`를 생성하지 않고(이전에 생성된 `.monti/admin-blocks.ts`가 남아 있으면 같은 잠금 안에서 삭제) 기존 2파일 출력과 반환 모양(`{ outDir, plugins, css }`)을 그대로 유지한다. `withMonti`는 `monti.blocks.*`가 있을 때 `@monti-cms/admin/blocks` 별칭(Turbopack·Webpack)을 `.monti/admin-blocks.ts`로 연결하고 `transpilePackages`에 `@monti-cms/blocks`를 포함한다. `<AdminApp />`은 `@monti-cms/admin/blocks`(기본 export `{}`)에서 `blocks`·`marks`·`components`·`editorComponents`·`editorMarks`·`codeEditor`를 읽어 `<MontiAdmin>`에 자동 주입하므로 Next.js 사용자는 `<AdminPage />`를 수정하지 않는다.
    - **컨테이너 커스텀 블록 번역 단위 정렬**: `buildTranslationSkeleton`·`linkableUnitIds`·메모리 어댑터(`memory/translation-status.ts`)와 편집기 번역 시작·연결 호출부(`translation-start.ts`, `use-editor-translation.ts`)가 등록된 `blocks` 정의를 받아 `holds: "blocks"` 커스텀 블록은 코어(`bodyUnits`)와 동일하게 컨테이너(안쪽 리프 블록만 번역 단위; 자식이 빈 `tabs` 같은 유효한 빈 컨테이너도 구조·속성을 유지)로, `holds: "text"` 커스텀 블록은 글자 블록(`pendingLinks`)으로, `holds: "nothing"` 커스텀 블록은 복제(`immediateLinks`)로 처리한다.
  - **2B단계 (후속 PR)**: `@monti-cms/blocks` 기본 React 디자인 컴포넌트 세트(`@monti-cms/blocks/react` 및 특수 블록용 `editorComponents`).
- REST 클라이언트·이벤트 알림의 연결, 외부 변환기·렌더러의 소비 경로.

화면의 상세 동작은 이관 기록만으로 구현하지 않고 관리자 설계 문서와 소유자 검토를 거쳐 정한다.

## 5. 프론트엔드 계층 · 상태 · 검증 아키텍처 (2026-12-12 합의)

서버 패키지가 계층 설계와 `dependency-cruiser` · Biome 가드로 품질을 고정하듯, 프론트엔드 2개 패키지(`@monti-cms/ui`, `@monti-cms/admin`)도 같은 원칙으로 경계를 잠근다. 기존 임시 패키지 `@monti-cms/shared-ui`는 `@monti-cms/ui`로 통합했다.

### 5.1 패키지 2층 경계 (`@monti-cms/ui` ← `@monti-cms/admin`)

```text
@monti-cms/ui          디자인 시스템 전체 (Storybook :6007, 도메인·네트워크·저장소 모름)
  ├─ styles/theme.css        단일 원본 Tailwind v4 테마 · 의미 토큰 (밝게 · 어둡게 · 깊이 L0/L1/L2)
  ├─ src/components/ui/      Base UI 기반 원자 부품 (primitives · patterns 역참조 금지)
  ├─ src/primitives/         Monti 기초 부품과 브랜드 모션 (patterns 역참조 금지)
  └─ src/patterns/           어드민 조립 부품 (Sidebar, AiChatPanel, Dialog, InlineDiff — 순수 props)

@monti-cms/admin       관리자 앱 (Storybook :6008, @monti-cms/ui를 import해 화면 조립)
```

- `packages/admin`은 `@base-ui/react` · `@shadcn/react`를 직접 import하지 않고 `@monti-cms/ui`만 통한다(`dependency-cruiser`로 강제).
- `packages/ui` 내부는 `components/ui` → `primitives` → `patterns` 순서로 상위 조각만 하위 조각을 `import`하며, `lint:deps`, `lint:unused`, `lint:dup`와 Biome 규칙을 모두 적용한다.

### 5.2 `@monti-cms/admin` 내부 4계층 (경량 FSD)

정통 FSD(6층)에서 `@monti-cms/ui`와 겹치는 `widgets` · `features`를 덜어내고, 표준 FSD 용어(`shared / entities / pages / app`)와 슬라이스 내부 세그먼트(`model / api / ui`)만 유지한다.

- **`shared`(0층)가 가장 아래 단순 기반층**이고, 위로 갈수록 아래층을 `import`해 더 큰 단위를 조립한다: `shared(0층)`를 `entities(1층)`가 쓰고, 그 둘을 `pages(2층)`가 쓰고, 전부 `app(3층)`이 조립한다.

```text
packages/admin/src/
├─ shared/       [0층 · 가장 아래] 도메인 모르는 공통 기반 (HTTP 클라이언트 · 픽스처 어댑터, i18n, localStorage prefs, toast, 단축키, reading-doc)
├─ entities/     [1층] 여러 화면이 함께 쓰는 도메인 슬라이스 (entry, folder, media, plugin, schema, session, trash)
│   └─ <entity>/
│       ├─ model/      순수 TypeScript 로직 (React · DOM · @monti-cms/ui import 금지)
│       └─ api/        @tanstack/react-query 훅 · 쿼리 키
├─ pages/        [2층] 화면별 슬라이스 (list, editor, media, trash, tools, settings, sign-in)
│   └─ <page>/
│       ├─ model/      이 화면 전용 순수 TypeScript 로직 (React · DOM · @monti-cms/ui import 금지)
│       └─ ui/         얇은 화면 뷰 컴포넌트 (파일당 300줄 상한; 저수준 DOM/Selection 엔진은 별도 모듈로 격리)
└─ app/          [3층 · 가장 위] MontiAdmin 진입점과 routes.tsx 조립만 담당 (비즈니스 로직 0)
```

- **의존 규칙 (`dependency-cruiser` 강제)**:
  1. 위층이 아래층만 `import`한다 (`app(3층)` → `pages(2층)` → `entities(1층)` → `shared(0층)`).
  2. `pages/` 안의 서로 다른 화면 폴더끼리 직접 `import`하지 않는다(공유할 코드는 `entities/` 또는 `shared/`로 내린다).
  3. 어느 층이든 `**/model/**` 폴더는 순수 TS만 담는다. 화면 코드(`.tsx`), `ui/` · `api/` 조각, `app/`, `shared/settings/`를 `import`하지 않고, 바깥 패키지는 허용 목록(`zod`, `es-hangul`, `vitest`, `@monti-cms/core` 타입)만 쓴다. 새 패키지는 그 목록에 이유와 함께 더한다. 전역 브라우저 API(`window`, `localStorage`)는 `import`가 없어 이 규칙이 잡지 못한다.
  4. `@monti-cms/core`는 타입으로만 가져온다(`core-is-types-only`). Node에서 도는 단위 테스트(`*.test.ts`)는 브라우저 번들에 들어가지 않으므로 이 규칙에서 빠지고, `*.browser.test.ts`는 묶인다.
  5. 모든 패키지의 규칙은 루트 `dependency-cruiser.base.cjs`를 `extends`한다. 이 공통 설정은 작업 공간 패키지를 `exports`로 풀고 경로를 `node_modules/@monti-cms/<이름>/…`로 남긴다. 풀지 못한 `import`는 어느 규칙에도 걸리지 않으므로 그 자체를 오류(`no-unresolvable-imports`)로 본다.
- **서버 상태 관리**: `@tanstack/react-query`를 표준으로 사용해 목록 · 편집기 · 미디어 · 사이드바 개수의 로딩 · 오류 · 재시도 · 캐시 무효화를 `useEffect` 없이 처리한다.
- **어댑터 일원화**: 화면은 지금이 데모 픽스처인지 실제 서버인지 모른다. `shared/`의 동일한 비동기 클라이언트 계약 아래 메모리 픽스처 어댑터와 실제 `@monti-cms/http/client`를 교체해 끼운다.
- **이관 단계**: `src/shared/` · `src/entities/` 기반 구축과 레거시 `src/screens/**` · `useFixtures` 임시 브리지 제거를 완료했다. 앞으로 모든 화면은 `docs/acceptance/admin/`에 AC를 먼저 합의해 잠근 뒤 `src/pages/<name>/`에 백지에서 구현한다.

### 5.3 기계적 가드 (파일 길이 · 함수 길이 · 테스트 경계)

- **파일 길이 상한**: 프론트엔드는 한 파일 안에 하위 컴포넌트를 여러 개 쌓아 함수 길이 제한을 우회하기 쉽다. Biome `nursery/noExcessiveLinesPerFile`(`maxLines: 300`, `skipBlankLines: true`)를 `ui/src/**`와 `admin`의 전체 계층(`src/shared/**`, `src/entities/**`, `src/pages/**`, `src/app/**`)에 `error`로 적용한다(`*.stories.*`, `*.test.*`, `i18n/**`, `fixtures/**`, JSON 에셋 제외).
- **`model/` 함수 길이 상한**: 서버와 동일하게 모든 `admin/src/**/model/**`에 Biome `complexity/noExcessiveLinesPerFunction`(`maxLines: 30`, `skipBlankLines: true`)을 적용한다.
- **정적 디자인 린트 (`agent-guard/design-lint.mjs`)**: `packages/admin/src/` 전체에서 ① 직접 페인팅 유틸리티(`bg-*`, `border*`, `rounded*`, `ring*`/`inset-ring*`, `divide-*`, `outline*`, `shadow*`, `backdrop-blur*`, `state-layer`, 색상 투명도 `/NN`, `leading-*`, `tracking-*`, 생 글자 크기 `text-xs`…`text-9xl`, 변수 추출 우회 포함)와 `data-monti-surface` 선언·새 CSS 파일 생성을 전면 차단해 모든 시각 표면을 `@monti-cms/ui` 부품으로 강제하고, ② 토큰 영역 Tailwind 임의 값(`p-[13px]`, `text-[13px]`, `z-[...]`), ③ JSX `style={{ ... }}`의 페인팅 속성 및 `var(--monti-*)` 외 생값, ④ 생 HTML `<button>`·`<input>`(`type="file"` 제외)·`<select>`·`<textarea>`, ⑤ CSS 생 색상을 AST와 CSS 스캔으로 차단한다. 또 `packages/admin/src`와 `packages/ui`(`src` · `styles` · `.storybook`, 스토리 포함) 전체의 글자를 그대로 훑어 ⑥ 지운 토큰 이름(옛 모서리 단계 `rounded-xs`…`rounded-4xl`과 `--monti-radius-*`, `--monti-gray-*` · `--monti-rose-*`, 그림자 `shadow-1` · `shadow-2` · `shadow-card`, `primary-soft*`, `status-*-bg`, `surface-0/1/2/subtle`, `data-monti-level`, 색 이름 `label` · `muted` · `border` · `divider` · `control-ring` · `segment-active`)이 되살아나지 못하게 한다. 감싸는 면이 안쪽 크기 + 여백 규칙(`rounded-around-*` · `rounded-inside-*`) 대신 손으로 고른 모서리(`rounded-control` 등)를 쓰는지는 이 린트가 알아내지 못한다.
- **런타임 레이아웃 린트 (`packages/admin/.storybook/layout-lint.ts`)**: `pnpm test:stories` 실행 시 모든 `admin` 스토리 종료 직후 실제 Chromium DOM에서 가로 넘침(말줄임표·의도적 스크롤·미세 코너 배지 제외), 세로 잘림, 뷰포트 이탈, 4px 그리드 이탈(`@monti-cms/ui` 내부 `[data-slot]`만 2px·동심원 광학 보정 허용, 테두리 있는 부품은 1px 테두리 + 여백으로 셈), 최소 클릭 영역(`< 24px`, `::after` · `[data-slot="touch-target"]` 투명 히트 영역 포함 측정), 여러 줄 행간 비율, 글꼴 패밀리·크기 난립, `console.error` 발생을 자동 차단한다.
- **CI의 스토리 검사**: `.github/workflows/ci.yml`의 `stories` job이 `ui` · `admin` · `render`, 의존성 파일, `.github/`가 바뀐 push에서 `ui`와 `admin`의 `pnpm test:stories`를 돌린다. 갈래 push는 `dev`와 갈라진 곳부터 본다. 실패한 스토리의 스크린샷(`.vitest/attachments/failure-screenshots/`)은 job 산출물로 남는다.
- **계층별 테스트 lint 잠금**: `packages/ui/biome.json`과 `packages/admin/biome.json`의 `style/noRestrictedImports`로 모든 테스트·스토리에서 `react-dom/server`, `react-dom/client`, `happy-dom`, `jsdom`, `@testing-library/react` `import`를 차단한다. 또한 `knip`과 Vitest `unit` 프로젝트는 `.test.ts`만 허용해 뷰 폴더에 `.test.tsx` 단위 테스트를 만드는 것을 거절한다.

### 5.4 테스트 체계 (가짜 DOM 완전 제거)

무거운 브라우저 조작(복잡한 드래그앤드롭 포인터 경로 시뮬레이션, 하드코딩된 `setTimeout` 대기)을 자동 테스트로 억지 구현하지 않고, 검증 대상에 따라 4곳으로 명확히 나눈다. `happy-dom`과 `renderToStaticMarkup` 문자열 테스트는 완전히 제거했다.

1. **복잡한 로직 · 상태 전이 → `**/model/**` 순수 Node `unit` 테스트 (`pnpm test`)**: 열 순서 변경 계산, 이어 불러오기 묶음 병합·오프셋 계산, 발행 검증, 충돌 diff, 블록 트리 분할/병합, 잠금 규칙은 React/DOM 없이 순수 함수로 빼서 빠르게 검증한다.
2. **브라우저 필수 동작 · 접근성 → Storybook 브라우저 스토리 테스트 (`pnpm test:stories`, `@storybook/addon-vitest` + `@storybook/addon-a11y` + Playwright Chromium)**: 실제 렌더 크래시, axe 접근성, 팝오버/모달 열림·ESC 닫힘·포커스 이동 등 짧고 결정적인 `play`만 검증한다. 브라우저 API 도우미(`localStorage`, `matchMedia`)는 `*.browser.test.ts`로 실제 Chromium에서 실행한다. 작업 중에는 `npx storybook tools test run --changed`로 변경 영향 스토리만 돌리고, 전체는 CI의 `stories` job이 돌린다(5.3). 시험 페이지는 웹 글꼴(Pretendard)이 실리지 않으면 멈춘다.
3. **실서버 통합 흐름 → Playwright E2E (실제 HTTP/AI 서버 연동 시 추가)**: 로그인 · 저장 · 발행 · 새로고침 · 휴지통 복원 · AI 승인 등 핵심 골든 패스 5~10개만 실제 서버+DB 위에서 검증한다.
4. **시각 완성도 · 촉감 · 드래그 실사용감 · 상식적 UX → 실제 브라우저 눈 검수 (`chrome-devtools-mcp` / `ui-review` + 오너 확인)**: 자동 테스트 코드로 억지 구현하지 않는다.

테스트에 빈 곳이 있는지는 두 도구로 본다. 시험하기 쉽게 하려고 React 상태(`useState`, react-query)를 없애지 않는다.

- **돌연변이 테스트 (`pnpm test:mutation`, Stryker)**: 1번의 순수 로직만 본다(`**/model/**`, `shared/lib`, 편집 세션 실행기, 올리기 순서). 러너는 Node `unit`이고, 훅 · 화면 · 데모용 메모리 서버는 빼 둔다. 살아남은 돌연변이는 `AGENTS.md`의 4가지로 나눠 처리한다. 모듈을 읽을 때 정해지는 값(상수 목록 등)은 시험을 더해도 증분 캐시가 옛 결과를 남기므로, 시험을 고친 뒤에는 `--force`로 다시 잰다.
- **분기 커버리지 (`pnpm test:coverage`, Vitest V8)**: `unit`과 스토리를 함께 돌려 훅과 화면에서 한 번도 지나지 않은 분기를 찾는다. 합격 기준 수치는 두지 않는다. 오류 처리와 경계처럼 깨지면 위험한 분기만 골라 회귀 시험을 더한다.

## 6. 화면 작업 · 검수 절차 (2026-12-13 합의)

구조·린트 가드만으로는 사용성 디테일 누락과 시각·촉감 완성도를 보장할 수 없으므로, 화면 하나를 만들거나 개편할 때는 아래 4단계를 순서대로 거친다.

1. **화면 AC 합의 (개발 전, `docs/acceptance/admin/`)**: 구현 전에 FSD 경로에 1:1 대응하는 AC 문서(`docs/acceptance/admin/pages/<name>.md` 등)를 작성해 소유자 승인을 받고 커밋으로 잠근다([`docs/acceptance/admin/README.md`](../acceptance/admin/README.md)).
   - AC 문서에는 자동 검증할 `[unit]`(`model/*.test.ts`)과 `[story]`(`ui/*.stories.tsx`) 항목만 적고 `agent-guard/fence.mjs`로 1:1 매칭을 강제한다(테스트·스토리 남용 차단).
   - 시각 · 촉감 · 레이아웃 감각은 AC 문서에 적지 않고 아래 브라우저 검수(3~4단계)에서 확인한다.
2. **FSD 계층 구현**: `pages/<name>/{model,ui}/` 구조로 구현하고(파일 ≤300줄, `model/` 함수 ≤30줄), A 계약에 대응하는 순수 unit 테스트와 핵심 스토리만 작성한다.
3. **별도 모델 브라우저 3단계 검수 (Evaluator)**: 자기 평가 편향을 막기 위해 구현 세션과 분리된 세션/모델이 `chrome-devtools-mcp`로 실제 화면을 띄워 조작·스크린샷 확인하며 순서대로 점검한다.
   - **① 누락 점검 (`break-ui`)**: AC의 6상태(`?delay`, `?scenario=extreme`, `failOn`), 긴 텍스트·좁은 화면 오버플로, 키보드·포커스 이동, 콘솔 오류 0 확인.
   - **② 위계 · 사용성 · 덜어내기 (`impeccable` `critique` · `distill` + 블라인드 과업 수행)**: 코드를 보지 않고 핵심 과업 2~3개를 실제 브라우저에서 직접 수행해 헛클릭·되돌아가기·멈칫한 지점을 기록하고, `critique-rubric.md`(인지 부하·닐슨 10 휴리스틱·위계)로 진단한 뒤 `distill.md`로 카드 중첩·과한 테두리·중복 배지·노이즈를 덜어낸다.
   - **③ 촉감 · 마감 (`web-design-guidelines`, `emil-design-eng`)**: 진입 100~200ms `ease-out`(고빈도 액션 모션 0), 팝오버 `scale(0.95~0.97)` + 앵커 `transform-origin`, 버튼 눌림 피드백, 숫자 `tabular-nums`, 타이포 위계, 여백·정렬, 다크모드 균형을 점검하고 `Before / After / Why` 표로 수정한다.
4. **오너 마감 리뷰 (`agentation`)**: 소유자가 로컬 개발 서버(`pnpm --filter @monti-cms/admin dev`)에서 화면을 직접 써보며 `agentation` 툴바로 핀을 꽂아 피드백한다(`agentation-mcp` 또는 마크다운 복사). 에이전트는 핀 단위로 즉시 수정해 마감한다.
