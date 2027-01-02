# `@monti-cms/blocks`

Monti 문서에 더해 쓰는 확장 블록과 마크입니다. 블록 정의 10종과 마크 정의 5종, 코드 블록 엔진, 그리고 바로 쓸 수 있는 React 컴포넌트와 편집 UI를 내보냅니다.

| 진입점 | 담긴 것 |
|---|---|
| `@monti-cms/blocks` | 순수 데이터: 정의(`type`, `holds`, `children`, `attrs`)와 허용 값 상수. `zod`만 필요해 `monti.config.ts`와 서버에서 가져올 수 있습니다 |
| `@monti-cms/blocks/chart` | 차트 글의 문법만 따로: 읽고 검사하는 순수 함수. React도 DOM도 쓰지 않습니다 |
| `@monti-cms/blocks/code` | 코드 블록 엔진: 줄 효과와 규칙을 검사하고, 코드 펜스를 읽고 쓰고, Shiki로 색칠하고, 코드 연결이 가리키는 줄을 찾습니다. React도 DOM도 쓰지 않습니다 |
| `@monti-cms/blocks/react` | 정의와 차트 문법에 더해, 블록과 코드를 사이트에 그리는 컴포넌트. `react`와 `lucide-react`가 필요합니다. `katex`와 `mermaid`, `shiki`는 패키지에 딸려 옵니다 |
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

### 3. 서버에서 코드 색칠

`components`는 이미 코드 블록을 그리고, 그 페이지가 쓰는 언어만 불러와 브라우저에서 색칠합니다. 서버에서 색칠한 HTML을 보내려면 하이라이터로 컴포넌트를 만듭니다. 모듈 맨 위에서 한 번만 부릅니다:

```tsx
import { codeHighlighter } from "@monti-cms/blocks/code";
import { createComponents } from "@monti-cms/blocks/react";

const code = await codeHighlighter({
	languages: ["ts", "tsx", "bash"],
	themes: { light: "github-light", dark: "github-dark" },
});
const components = createComponents({ code });
```

`createComponents`는 한 페이지에 있는 여러 문서의 코드 연결을 가르는 이름 `scope`와, 원문 블록의 `id`를 번역본 블록의 `id`로 잇는 `blockLinks`도 받습니다. `createCodeBlock(code, scope)`는 코드 블록만 만듭니다.

### 4. 공개 문구를 언어별로 지정하기

사이트가 페이지 언어에 맞는 컴포넌트 묶음을 고릅니다. 문구는 함수가 아닌 문자열이고 생략한 값은 기존 한국어 문구를 사용합니다. 작성자가 입력한 제목·탭 이름·설명·코드는 번역하지 않습니다.

```tsx
import { createComponents, type BlockLabels } from "@monti-cms/blocks/react";
import { MontiDoc } from "@monti-cms/render";

const en: BlockLabels = {
	copy: "Copy code",
	copied: "Copied",
	copyFailed: "Copy failed",
	collapsibleTitle: "Expand",
	tab: "Tab {number}",
	fileTree: "Files",
	expandFileTree: "Show file tree",
	collapseFileTree: "Hide file tree",
	codeNotes: "Code notes",
	expandFold: "Expand folded text",
	collapseFold: "Collapse text",
	linkedCode: "Linked code",
	viewCode: "View full code",
	closePreview: "Close",
	returnToReading: "Return to reading",
	barChart: "Bar chart",
	lineChart: "Line chart",
	areaChart: "Area chart",
	pieChart: "Pie chart",
	emptyChart: "No data to display",
	lineProblem: "Line {line}: {message}",
	chartErrors: { first_line: "Expected chart type" },
	mermaidFailed: "Unable to render diagram",
	mermaidTooLong: "Diagram exceeds 50,000 characters",
};
const localized = { ko: createComponents(), en: createComponents({ labels: en }) };

<MontiDoc doc={doc} components={localized[locale === "en" ? "en" : "ko"]} />;
```

`chartErrors`는 Chart DSL 오류 코드별 기존 값 자리표시자(예: `{type}`)를 사용할 수 있습니다. 지정하지 않은 오류는 한국어 기본 문구를 표시하며 Mermaid 자체의 오류 원문은 그대로 둡니다. `createCodeBlock(code, scope, labels)`에도 같은 문구를 넘길 수 있습니다.

### 5. 정의 확장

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

### 코드 블록

`codeBlock`은 Monti에 원래 있는 블록이고, `components`가 제목 표시줄과 줄 번호, 줄 효과, 복사 버튼을 갖춰 그립니다. 펜스 안에 적습니다:

````md
```ts title="src/app.ts" showLineNumbers
const old = 1; // [!code --]
const next = 2; // [!code ++]
// @line anchor id="load"
await load(next);
// @line collapse
console.log("start");
console.log("end");
// @line collapse end
```
````

- 줄 끝에는 `[!code ++]`, `--`, `highlight`, `focus`, `warning`, `error`를 적습니다. 여러 줄이면 `:<줄 수>`를 붙입니다. `[!code word:<글자>]`는 그 글자를 굵게 합니다.
- 따로 한 줄에는 다음 줄에 걸리는 `@line <효과>`, 줄을 접는 `@line collapse`부터 `@line collapse end`까지, `codeRef`가 가리킬 줄에 이름을 붙이는 `@line anchor id="…"`를 적습니다.
- `@char <효과> {<시작>-<끝>}`은 다음 줄의 글자에, `@document <효과> {re:/…/}`는 코드에서 찾은 모든 글자에 걸립니다. 효과는 `bold`, `italic`, `strike`, `underline`, `codeFold`, `codeTip`입니다.

관리자에서는 블록 위의 도구 행에서 같은 것을 고칩니다. 언어, 파일 이름, 줄 번호, 줄 효과, 규칙이 있고, 글자를 고르면 툴팁과 접기가 나옵니다. 줄은 줄 번호를 누르거나 끌어서 고릅니다. 펜스는 처음 이렇게 고칠 때까지 적힌 그대로 있다가, 그때 주석이 데이터로 바뀝니다. 되돌리기 한 번이면 주석이 돌아옵니다.

주석은 그 코드의 언어대로(`#`, `--`, `<!-- -->` 등) 적습니다. 데이터에 이미 `lines`나 `rules`, 마크가 있는 블록에서는 이런 주석도 코드로 남습니다.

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
| `codeRef` | `block`, `anchor`: 코드 블록의 `id`와 그 블록의 `anchor` 줄 효과에 적은 `id` |
| `codeTip` | `text`(빈 문자열 불가) |
| `codeFold` | `open?`(`true`만) |

`marks`에는 다섯 가지가 모두 들어 있습니다. `codeTip`과 `codeFold`는 관리자의 코드 편집기에서 코드에 걸고, `codeRef`는 글에 겁니다. `codeMarks`는 뒤의 세 가지만 담은 것입니다.

마크를 일부만 등록하면 코드 편집기는 빠진 마크를 내놓지 않습니다. `codeTip`이나 `codeFold`가 빠졌으면 `@char` 툴팁이나 접기가 적힌 펜스는 처음 고칠 때 그것이 빠집니다.

`codeRef`는 글을 코드 줄에 잇습니다. 마우스를 올리면 그 줄이 화면에 보일 때는 강조하고, 보이지 않을 때는 미리보기를 띄웁니다. 미리보기에서 코드로 옮겨 갔다가 읽던 곳으로 돌아올 수 있습니다. 가리키는 줄이 없으면 일반 글자입니다.

관리자에서는 글자를 고르고 **코드 연결**을 눌러 줄 번호를 고르거나, 줄 메뉴의 **본문 글자와 연결**을 누르고 글자를 고릅니다. 줄의 이름은 저절로 붙고, 되돌리기 한 번으로 연결 전체가 취소됩니다. 연결 위에 뜨는 카드에서 코드로 이동하거나, 다시 연결하거나, 연결을 해제합니다. 가리키는 줄이 없는 연결은 빨간 점선 밑줄로 보이고 **확인할 일**에 나오며, 발행하기 전에 한 번 더 묻습니다. `createCodeEditor({ tools: { links: false } })`로 연결을 만드는 단추를 모두 숨깁니다.

## 그 밖의 export

- `blocks` / `marks` / `codeMarks`: 위 순서대로 담은 블록 정의 전체와 마크 정의 전체, 그리고 `marks` 가운데 코드 블록과 함께 쓰는 세 가지.
- `CALLOUT_TONES` / `CalloutTone`: `note`, `tip`, `info`, `warning`, `danger`.
- `COLOR_NAMES` / `ColorName`: `gray`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`.

`@monti-cms/blocks/chart`에 있고, `@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`에서도 가져올 수 있는 것:

- `parseChartDsl(source)`: 글을 적힌 대로 읽습니다. `normalizeChartDsl(parsed)`가 그것을 검사해, 그릴 `{ spec }`이나 `line`과 `code`가 든 `errors`를 돌려줍니다.
- `chartErrorMessage(error)`: 오류의 한국어 문장.
- `CHART_TYPES`, `CHART_THEME_TOKENS`, `chartColor(token)`: 차트의 종류, 색 이름, 색의 CSS 값.

`@monti-cms/blocks/code`에 있는 것:

- `codeHighlighter(config?, { lazy? })`: 라이트와 다크 테마로 색칠하는 하이라이터. 언어를 먼저 모두 불러오고, `lazy`면 `load(language)`로 하나씩 불러옵니다. 이미 있는 Shiki 하이라이터는 `colorsOf`로 감쌉니다.
- `readFence({ lang, meta, value })`와 `writeFence(block)`: 코드 펜스를 블록으로 읽고 다시 씁니다. `readMeta`와 `writeMeta`는 언어 뒤의 글을 맡습니다.
- `resolveCodeBlock(block)`: 그릴 것. 표기를 뺀 코드와 제목, 줄 번호, 효과, 규칙입니다.
- `CodeBlockAttrsShape`와 `codeProblems(block)`: 코드 블록을 검사합니다. 문제는 한국어 문장입니다.
- `ruleRegex(rule)`와 `ruleRanges(rule, code)`: 규칙의 패턴과 그것이 찾은 자리. 너무 오래 걸릴 수 있는 패턴은 거절합니다.
- `moveLineEffects`와 `moveLineRules`: 코드를 고쳐도 효과와 규칙이 제 줄에 남게 합니다.
- `ensureAnchor(effects, range, reserved?)`, `nextAnchorId(effects, reserved?)`, `removeAnchor(effects, id)`: 코드 연결이 가리킬 줄에 이름(`c1`, `c2`, …)을 붙이고 뗍니다.
- `codeBlocksByRef`, `resolveCodeRef`, `brokenCodeRefs`, `codeLineId`: 코드 연결이 가리키는 줄과, 가리키는 줄이 없는 연결을 찾습니다.
- `codeBlockSettings(config)`: 사이트의 테마와 언어, 도구, 줄 효과에 기본값을 채웁니다.

`@monti-cms/blocks/react`와 `@monti-cms/blocks/admin`에 있는 것:

- `components`: 블록 10종과 마크 5종, 그리고 `codeBlock`의 컴포넌트. 하나씩도 내보냅니다: `Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`, `CodeBlock`, `CodeRef`.
- `createComponents({ code?, blockLinks?, scope?, labels? })` / `createCodeBlock(code?, scope?, labels?)`: 하이라이터를 넣은 같은 컴포넌트들, 또는 코드 블록만.
- `parseColumnWidths(value, count)`: `columns`의 `widths`에 적힌 비율(`"60,40"` → `[60, 40]`). 0보다 큰 수가 `count`개가 아니면 `null`입니다.
- `columnsGridTemplate(widths, count)`: 그 비율의 `grid-template-columns` 값. 비율을 쓸 수 없으면 같은 너비의 `count`열입니다.
- `parsePath`, `normalizePath`, `buildTree`, `filesOf`, `ancestorsOf`: 코드 탐색기의 경로와 파일 트리.

`@monti-cms/blocks/admin`에만 있는 것:

- `editorComponents`: 블록 10종을 본문에서 바로 고치는 컴포넌트. `chart`, `math`, `mermaid`는 실시간 미리보기 아래에서 소스를 고칩니다.
- `editorMarks`: `tooltip`과 `color`의 아이콘, 이름, 편집 UI, `codeRef`의 연결 단추 · 카드 · 발행 전 검사, 그리고 `codeTip`과 `codeFold`의 아이콘과 이름.
- `codeEditor`: 기본 설정의 코드 블록 편집기.
- `createCodeEditor(config?)`: 사이트의 `languages`, `themes`, `tools`, 줄 효과를 넣은 같은 편집기. 만든 것을 `monti.blocks.tsx`에서 `codeEditor`로 내보냅니다.

[`@monti-cms/mdx`](../mdx)를 쓸 때는 같은 정의를 `readMarkdown(source, { blocks, marks })`에 넘겨야 `toMdx`가 쓴 것을 그대로 다시 읽습니다. 설계는 [`docs/refactor/blocks.md`](../../docs/refactor/blocks.md)에 있습니다.
