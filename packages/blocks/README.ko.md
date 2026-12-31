# `@monti-cms/blocks`

Monti 문서에 더해 쓰는 확장 블록과 마크입니다. 블록 정의 10종과 마크 정의 2종, 그리고 바로 쓸 수 있는 React 컴포넌트와 편집 UI를 내보냅니다.

| 진입점 | 담긴 것 |
|---|---|
| `@monti-cms/blocks` | 순수 데이터: 정의(`type`, `holds`, `children`, `attrs`)와 허용 값 상수. `zod`만 필요해 `monti.config.ts`와 서버에서 가져올 수 있습니다 |
| `@monti-cms/blocks/chart` | 차트 글의 문법만 따로: 읽고 검사하는 순수 함수. React도 DOM도 쓰지 않습니다 |
| `@monti-cms/blocks/react` | 위의 둘에 더해, 블록을 사이트에 그리는 컴포넌트. `react`와 `lucide-react`가 필요합니다. `katex`와 `mermaid`는 패키지에 딸려 옵니다 |
| `@monti-cms/blocks/admin` | 위의 모든 것에 더해, 블록과 마크를 관리자에서 고치는 편집 UI. `@monti-cms/ui`로 만들어 `monti.blocks.tsx`에서만 가져옵니다 |
| `@monti-cms/blocks/styles.css` | 그 컴포넌트들의 스타일. KaTeX의 스타일도 들어 있습니다 |

## 사용법

### 1. 정의 등록

`monti.config.ts`에서 필요한 정의만, 또는 `blocks`와 `marks` 전체를 import합니다:

```ts
import { blocks, marks } from "@monti-cms/blocks";
import type { MontiConfig } from "@monti-cms/core";

export default {
	name: "내 블로그",
	blocks,
	marks,
} satisfies MontiConfig;
```

### 2. 컴포넌트 연결

`monti.config.ts` 옆의 `monti.blocks.tsx`에 두 줄을 적으면 관리자가 블록을 그리고 본문에서 바로 고칩니다:

```tsx
import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";
```

사이트에는 `@monti-cms/ui`를 끌어오지 않는 `@monti-cms/blocks/react`에서 같은 `components`를 가져와 넘깁니다:

```tsx
import { components } from "@monti-cms/blocks/react";
import "@monti-cms/blocks/styles.css";
import { MontiDoc } from "@monti-cms/render";

<MontiDoc doc={doc} components={components} />;
```

하나만 바꾸려면 `components`를 펼치고 그 위에 직접 만든 것을 얹습니다. `RenderComponentsFor`가 `attrs` 타입을 추론합니다:

```tsx
import type { blocks, marks } from "@monti-cms/blocks";
import { components as base } from "@monti-cms/blocks/react";
import type { RenderComponentsFor } from "@monti-cms/render";

const components = {
	...base,
	callout: ({ attrs, children }) => <aside data-tone={attrs.tone ?? "note"}>{children}</aside>,
} satisfies RenderComponentsFor<typeof blocks, typeof marks>;
```

스타일은 `.dark`와 `[data-theme="dark"]`를 따르고, 사이트가 이것도 `.light` / `[data-theme="light"]`도 정하지 않았으면 시스템의 화면 모드를 따릅니다. 색은 `--monti-callout-<tone>`, `--monti-color-<이름>`, `--monti-background-<이름>`, `--monti-chart-1`부터 `--monti-chart-5`까지를 덮어써 바꿉니다. 사이트에 `--chart-1`부터 `--chart-5`까지가 있으면 차트는 그 색을 씁니다.

### 3. 정의 확장

정의는 동결되어 있으므로 복사해서 바꿉니다:

```ts
import { callout } from "@monti-cms/blocks";
import { z } from "zod";

const myCallout = { ...callout, attrs: callout.attrs.extend({ badge: z.string().optional() }) };
```

## 블록

| export | 담는 것 | `attrs` |
|---|---|---|
| `callout` | 모든 블록 | `tone?`(`CALLOUT_TONES`), `title?` |
| `tabs` | `tab` | `defaultValue?` |
| `tab` | 모든 블록 | `label` |
| `columns` | `column` | `widths?` |
| `column` | 모든 블록 | |
| `collapsible` | 모든 블록 | `title?`, `defaultOpen?` |
| `codeExplorer` | `codeBlock` | `open?` |
| `math` | 없음 | `source` |
| `mermaid` | 없음 | `source` |
| `chart` | 없음 | `source` |

### 코드 탐색기

자식 `codeBlock` 하나가 파일 하나이고, `title`이 경로(`src/app/page.tsx`)입니다. `open`은 처음 보일 파일이며, 맞는 것이 없으면 코드가 있는 첫 파일입니다. 파일 트리는 접을 수 있고, 640px보다 좁으면 접힌 채 시작합니다. 쓸 수 없는 경로(빈 경로, `..`이 든 경로, 이미 있는 경로)의 파일은 탐색기 아래에 보입니다.

### 차트

`source`는 짧은 글입니다. 첫 줄은 `chart`와 종류(`bar`, `line`, `area`, `pie`)입니다.

```text
chart bar
x month
series visits | 방문 | chart-1
series signups | 가입 | chart-2
show-values
data
month | visits | signups
1월 | 120 | 40
2월 | 180 | 62
```

- `x <열>`: 가로축으로 쓸 열.
- `series <열> | <이름> | <색>`: 계열마다 한 줄. 색은 `chart-1`부터 `chart-5`까지입니다.
- `show-values`, `hide-grid`, `hide-y-axis`, `y-range <최소> <최대>`: 필요할 때만 적습니다.
- `data`: 이 줄 아래에 표를 적습니다. 첫 줄은 열 이름입니다.
- `pie`는 `x`와 `series` 대신 `label <열>`과 `value <열>`을 쓰고, 옵션은 받지 않습니다.

틀린 곳은 줄 번호와 함께 알려 줍니다.

### 수식

`source`는 LaTeX이고 KaTeX로 그립니다. 링크를 만들거나 파일을 불러올 수 있는 명령은 꺼져 있고, 상한은 20,000자입니다. 그리지 못한 수식은 적힌 그대로 보입니다.

### Mermaid

`source`는 Mermaid 다이어그램입니다. Mermaid는 다이어그램이 있는 페이지에서만 내려받습니다. `securityLevel: "strict"`와 50,000자 상한으로 그리고, 사이트의 `--background`, `--foreground`, `--primary`, `--border`나 둘레 글의 색을 따릅니다.

## 마크

| export | `attrs` |
|---|---|
| `tooltip` | `text`(빈 문자열 불가) |
| `color` | `color?`, `background?`(`COLOR_NAMES`), 둘 중 하나는 필수 |

## 그 밖의 export

- `blocks` / `marks`: 위 순서대로 담은 블록 정의 전체와 마크 정의 전체.
- `CALLOUT_TONES` / `CalloutTone`: `note`, `tip`, `info`, `warning`, `danger`.
- `COLOR_NAMES` / `ColorName`: `gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`.

`@monti-cms/blocks/chart`에 있고, `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`에서도 가져올 수 있는 것:

- `parseChartDsl(source)`: 글을 적힌 대로 읽습니다. `normalizeChartDsl(parsed)`가 그것을 검사해, 그릴 `{ spec }`이나 `line`과 `code`가 든 `errors`를 돌려줍니다.
- `chartErrorMessage(error)`: 오류의 한국어 문장.
- `CHART_TYPES`, `CHART_THEME_TOKENS`, `chartColor(token)`: 차트의 종류, 색 이름, 색의 CSS 값.

`@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`에 있는 것:

- `components`: 블록 10종과 마크 2종의 컴포넌트. 하나씩도 내보냅니다: `Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`.
- `parseColumnWidths(value, count)`: `columns`의 `widths`에 적힌 비율(`"60,40"` → `[60, 40]`). 0보다 큰 수가 `count`개가 아니면 `null`입니다.
- `columnsGridTemplate(widths, count)`: 그 비율의 `grid-template-columns` 값. 비율을 쓸 수 없으면 같은 너비의 `count`열입니다.
- `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`: 코드 탐색기의 경로와 파일 트리.

`@monti-cms/blocks/admin`에만 있는 것:

- `editorComponents`: 블록 10종을 본문에서 바로 고치는 컴포넌트. `chart`, `math`, `mermaid`는 실시간 미리보기 아래에서 소스를 고칩니다.
- `editorMarks`: `tooltip`과 `color`의 아이콘, 이름, 편집 UI.

[`@monti-cms/mdx`](../mdx)를 쓸 때는 같은 정의를 `readMarkdown(source, { blocks, marks })`에 넘겨야 `toMdx`가 쓴 것을 그대로 다시 읽습니다. 설계는 [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md)에 있습니다.
