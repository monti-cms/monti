# `@monti-cms/shared-ui`

Monti 관리자 디자인 시스템(차세대, 임시 이름. 나중에 `@monti-cms/ui`를 대체한다). 디자인 토큰과 순수 기본 부품을 담는다.

디자인 시스템은 `docs/acceptance`에서 제외된다(owner 결정). 그래서 인수 조건이 없다.

## 토큰

`tokens/tokens.json`이 유일한 원천이다(DTCG 비슷한 모양: `$type`, `$value`, `$description`). 색 값은 `{ "light": ..., "dark": ... }`, 별칭은 `"{gray-1}"`로 쓴다. `scripts/build-tokens.ts`가 결정적으로 다음을 만든다.

- `styles/tokens.css`: light/dark `--monti-*` 변수(dark 블록에는 dark 값이 다른 토큰만 들어간다).
- `src/tokens.generated.ts`: 풀어 쓴 값의 타입 상수(`color`, `space`, `radius`, `text` ...).

```sh
pnpm --filter @monti-cms/shared-ui tokens:build   # 두 파일을 다시 만든다
pnpm --filter @monti-cms/shared-ui tokens:check   # CI: 산출물이 최신인지, 파랑이 AI 전용인지
```

```ts
import { cssVar, color } from "@monti-cms/shared-ui";
import "@monti-cms/shared-ui/tokens.css";

cssVar("bg-page"); // "var(--monti-bg-page)"
```

## 파랑은 AI 전용

`ai-*`, `fg-ai`, `bg-ai-muted`(와 이를 별칭으로 가리키는 토큰)가 AI 색이며 `"$extensions": { "monti": { "ai": true } }`를 달고, 이 표시는 정확히 이 토큰들에만 있어야 한다. `scripts/check-ai-color.ts`는 다음에 1로 끝나며 `file:line`과 이유를 적는다.

1. AI가 아닌 토큰이 AI 토큰을 가리키거나 파랑 값(색상 200~260도, 채도 20% 이상, 불투명)을 가질 때.
2. `tokens/ai-usage.json`의 스캔 대상이면서 `allow`(`src/ai/**`, `ai-*`, `*.ai.*`)에 없는 파일이 AI 토큰(CSS 변수, Tailwind 클래스, 따옴표 친 이름, `AiColorName`)을 쓸 때.
3. 스캔 대상 어느 파일이든(허용 파일 포함) 파랑 색 리터럴(hex, `rgb()`, `hsl()`)이 있을 때: 토큰을 쓴다.

## 부품

앱에서 `@monti-cms/shared-ui/components.css`를 한 번 가져오고 의미를 담은 부품 속성을 쓴다. 머리 없는 상호작용은 Base UI로 처리하고, 일반 `mt-` CSS는 토큰 변수만 쓴다. 공개 API는 `className`이나 `style`을 받지 않는다.

현재 기본 부품에는 버튼, 필드, 선택 컨트롤, 메뉴, 탭, 팝오버, 상태 부품, 툴팁, 배치 부품(Box, Stack, Inline, Grid), 의미 글자(Text, Heading), 아이콘, 오류 메시지와 이들을 받치는 작은 부품이 있다. 상태 부품에는 `EntryStatus`(글의 초안 · 발행됨 · 바뀜 표시와 이름)와 `LocaleCodes`(목록의 언어 칸: 들어가는 만큼 코드를 적고 나머지는 세며, 바뀐 언어에 점)가 있다. `SearchBox`는 찾을 곳(`targets`)과 폴더(`scopes`)를 고르는 칩을 앞에 둘 수 있다. Storybook과 happy-dom을 쓰는 Vitest 동작 테스트도 이 패키지에 있다.

## 패턴

`src/patterns/`에는 화면을 짜는 조합 부품이 있다. 기본 부품과 같은 규칙(의미 속성, 말은 prop이나 `UiLabelsProvider`, `className`/`style` 없음)을 따르고 배치 수치를 안에 둔다: 시작 선 하나, 행 양 끝 12px 안쪽, 각진 가리킴 · 고름 행, 줄을 바꾸는 라벨과 잘리는 값(잘렸을 때만 툴팁).

- 표: `Table`(고정 레이아웃, `columns` 너비, 열이 많으면 가로 스크롤, 붙박이 끝 열), `TableHeader`, `ColumnHeader`(정렬, 메뉴, 이름 자리의 필터 칩), `SelectAll`, `HeadEnd`, `TableBody`, `TableRow`, `TableCell`, `RowCheck`, `RowTitle`(행 전체 링크, 먼저 줄어드는 주소), `RowActions`, `RowMore`, `NoMatchRow`; 잘리는 값은 모두 `CutText`.
- 필터: `FilterButton`과 `FilterChip`(한 짜임: 필터가 켜져도 이름의 x와 y가 그대로, 점 없음).
- 제목 있는 목록: `ListSection`, `ListSectionRow`.
- 페이지 머리와 상태: `PageHeader`(`ruled`: 36px 제목 행과 그 아래 16px의 monti 잉크 선. 동작이 있든 없든 같은 높이. `bar`: 개편의 한 줄 머리), `PagePath`(제목 자리의 폴더 길. 위 폴더는 버튼, 연 폴더 이름은 잘리고, 깊은 길은 ⋯로 접힌다), `Empty`와 `EmptyStep`, `BannerArea`(화면 맨 위의 라이브 띠 자리)와 `PageBanner`(페이지가 제 `Banner`를 그 자리에 보낸다).
- 설정과 속성: `Section`(`flow`, 또는 200px 제목 열의 `grid`. 마지막 · stacked · dense 절은 선이 없다), `SettingRow`(앞 표시, 이름, 풀이, 컨트롤. `tone="danger"`는 테두리 있는 위험 상자), `DescriptionList` / `DescriptionItem` / `CountRow`, `PropertyGroup`.
- 오버레이(Base UI dialog, alert dialog): `Dialog`(화면 가운데, 420/480/560/680px, 필드 안의 Enter가 알약을 누르는 폼, 열리면 첫 글 입력 칸이나 창 자체에 포커스), `AlertDialog`(자기 버튼이나 Esc로만 닫힘, 세 답은 `wide` 520px), `DialogFormFooter`(취소와 알약 하나. `lockWhileBusy`는 취소 · Esc · 창 밖 누르기를 막는다), `Sheet`와 `SheetSection`(오른쪽의 520px, 48px 머리, 스크롤하는 본문, 발 왼쪽 끝의 홀로 선 위험 동작). `OverlayStage`는 열린 창을 상자 안에 펼친다(개요가 쓴다).
- 배치(`src/layout/`, 사이드바는 `src/patterns/`): `Sidebar`(232px 도구 바탕, 52px 머리, `SidebarGroup`, `depth`로 폴더 행을 그리는 `SidebarItem`, 이름이 숨고 툴팁이 말하는 48px 레일, `SidebarScreenMode`), `NavLink`(사이드바와 종이 위가 함께 쓰는 32px 행 하나), `Frame`(사이드바, 띠 자리, 스크롤하는 페이지, 그 옆의 사이드 패널), `PageColumn`(`content` 880, `list` 1200까지, `full`), `SidePanel`(24px 끝 선에서 끝나는 48px 머리, 발)과 `PropertyPanel`(머리 대신 탭 바).
- 페이지 도구: `Toolbar`(`page` 48px, 또는 열 이름 줄 자리의 `head` 36px), `BulkBar`(`head`는 머리 줄 자리를 같은 높이로 대신하고 `float`는 페이지 아래에 뜬다. Esc로 푼다), `Pagination`(늘 같은 너비의 7칸이라 쪽을 넘겨도 너비가 그대로), `PageSizeMenu`, `ListFooter`.

패턴마다 상태와 극단 사례(200자 제목, 끊김 없는 120자 주소, 빈 목록, 200행, 많은 열)의 스토리가 있고, 묶음마다 개요 스토리(`Overview/*`, 1440px, 밝은 테마와 어두운 테마)가 있다.

## 글자

글자 역할(`display`, `page`, `heading`, `subheading`, `reading`, `title`, `body`, `label`, `note`, `caption`, `micro`, `code`, 모두 12개)은 의미 색이 팔레트에서 나오듯 기본 눈금에서 만든다. `tokens.json`의 `font-scale`이 눈금이고, 각 역할(`text`)은 단계를 별칭으로 가리킨다: `"size": "{size.14}"`, `"line": "{line.20}"`, `"weight": "{weight.400}"`, `"tracking": "{tracking.normal}"`, `"family": "{family.sans}"`. 역할이나 변형이 없는 단계를 가리키면 빌드가 던진다.

- 눈금 변수(light 블록, dark도 같다): `--monti-font-size-<11|12|13|14|16|17|19|22|32>`, `--monti-font-line-<14|16|18|20|22|24|28|30|40>`, `--monti-font-weight-<400|500|600|700>`, `--monti-font-tracking-<normal|tight|tighter>`, 글꼴 `--monti-font-sans` / `--monti-font-mono`. TS: `fontScale`, `font`.
- 역할 변수는 눈금을 가리킨다: `--monti-text-body-size: var(--monti-font-size-14)`, `-line`, `-weight`, `-tracking`도 같다. TS의 `text`는 풀어 쓴 값(`"14px"`)을 그대로 둔다.
- 변형(`text-variant`)은 역할 위에 얹는 정해진 이름 붙은 변경이며 줄 높이를 마음대로 덮어쓰는 길이 아니다: `multiline`(`--monti-text-multiline-line`, 줄 높이 24px)과 `mono`(`--monti-text-mono-family`, mono 글꼴). TS: `textVariant`. 예전 `prose`는 `body` + `multiline`(14/24), 예전 `editor-code`는 `body` + `multiline` + `mono`(mono 14/24)다.

없앤 것: 역할 `prose`, `editor-code`. 색 `bg-block`(`bg-muted`를 쓴다), `bg-danger-emphasis`(`fg-danger`), `fg-disabled`(`fg-faint`), 팔레트 `gray-4`.

## 화면은 역할만 쓴다

`scripts/check-type-usage.ts`(`tokens:check`의 일부)는 `tokens/type-usage.json`을 읽는다: `screens`(역할과 이름 붙은 변형만 쓸 수 있는 경로. 글로브는 `../admin/src/screens/**`처럼 패키지 밖도 가리킬 수 있다), `components`(눈금을 써도 되는 shared-ui 부품 소스), `exclude`. 어느 쪽에도 안 맞는 파일은 본 체 않는다. 다음에 1로 끝나며 `file:line`과 이유를 적는다.

1. 화면 파일이 눈금 변수(`--monti-font-size-*`, `-line-*`, `-weight-*`, `-tracking-*`)나 Tailwind 크기 이름(`text-xs`, `text-sm`, `text-lg` ...)을 쓸 때.
2. 검사하는 어느 파일이든(화면, 부품) 날 크기 값을 가질 때: `text-[15px]`, `leading-[28px]`, `tracking-[0.02em]`, `font-size: 15px`, `fontSize: "15px"`.
3. 검사하는 어느 파일이든 없앤 역할(`text-prose`, `text-editor-code`, `--monti-text-prose-*`, `--monti-text-editor-code-*`)을 쓸 때.
