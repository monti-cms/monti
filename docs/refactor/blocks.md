# `@monti-cms/blocks` 설계

상태: 1단계 완료 · 2B-1단계 완료 · 2B-2단계 완료 · 3A단계 완료 · 3B-1단계 완료 · 3B-2단계(시각적 코드 링크 · `CodeRefCard` · 발행 전 검사 · `marks` 통합) 설계 (2027-01-01).

## 1. 책임과 경계

`@monti-cms/blocks`는 블로그·기술 문서에서 자주 쓰는 확장 블록 10종과 인라인 마크 5종(`marks`: `tooltip`, `color`, `codeRef`, `codeTip`, `codeFold`; 코드 전용 부분 묶음 `codeMarks`: `codeRef`, `codeTip`, `codeFold`)의 **순수 데이터 계약(`@monti-cms/blocks`)**, 순수 Chart DSL(`@monti-cms/blocks/chart`), **코드 블록 엔진(`@monti-cms/blocks/code`, Shiki JS 엔진)**, 블로그용 **기본 React 컴포넌트(`@monti-cms/blocks/react`, `@monti-cms/blocks/styles.css`)**, 그리고 `@monti-cms/ui` 디자인 시스템으로 만든 **어드민 편집기 UI(`@monti-cms/blocks/admin`)**를 제공하는 일반 npm 패키지다.

- **일반 npm 직접 import**: 예전의 복사 레지스트리(`monti add`, `registry.json`, `blocks/` 폴더)는 폐기한다. 리팩토링된 Monti는 데이터 계약(`@monti-cms/blocks`), 코드 엔진(`@monti-cms/blocks/code`), 블로그 표현(`@monti-cms/blocks/react` + `<MontiDoc />`), 어드민 편집기 UI(`@monti-cms/blocks/admin` + `<MontiAdmin />`)가 역할별로 나뉘어 있다. `monti.config.ts`(서버·CLI)는 React·Shiki 없는 `@monti-cms/blocks`만, 공개 블로그 페이지는 `@monti-cms/ui` 의존이 없는 `@monti-cms/blocks/react`만(서버 사전 하이라이트가 필요하면 `@monti-cms/blocks/code`와 조합), 어드민 `monti.blocks.tsx`는 `@monti-cms/blocks/admin`을 import해 2줄로 연결한다.
- **데이터 계약 진입점 순수성 유지 (`@monti-cms/blocks`)**: 루트 진입점의 블록·서식 정의에는 `@monti-cms/core`의 `BlockDefinition` · `MarkDefinition` 데이터 키(`type`, `holds`, `children`, `attrs` / `type`, `attrs`)만 둔다. 루트 진입점은 `zod`만 런타임 의존성으로 유지하고 `react`, `react-dom`, `next`, `katex`, `mermaid`, `shiki`, `lucide-react`, `@monti-cms/admin`, `@monti-cms/ui`를 import하지 않는다.
- **3A·3B 단계 경계 (`marks` 통합 · 어드민 코드 편집기 · 시각적 코드 링크)**:
  - **3A단계**: `@monti-cms/admin`을 수정하지 않고 순수 코드 엔진(`@monti-cms/blocks/code`)과 블로그 `<MontiDoc />` 컴포넌트(`@monti-cms/blocks/react`)를 완결한다.
  - **3B-1단계**: `@monti-cms/ui` `CodeEditorFrame` 시각 부품 + `@monti-cms/admin` 코드 블록 호스트 계약(`SiteBlocks.codeEditor`, `EditorMarkConfig.scope`, `doc-adapter` 코드 안 마크 보존, `prepare.mjs`의 `codeEditor` 자동 연결) + `@monti-cms/blocks/admin` GUI 코드 블록 편집기(`codeEditor` · `createCodeEditor(config?)`: 실시간 Shiki 색칠 · `FloatingBar` 도구 행 · 검색 가능 언어 선택기 · 파일명 · 줄 번호 드래그 `LineMenu` · 접기 세로선 · `RulesCard` · 코드 안 `codeTip`/`codeFold` 마크 · `발행본 보기` 읽기 전용 뷰)를 도입한다.
  - **3B-2단계**: `codeMarks`(`codeRef`, `codeTip`, `codeFold`)를 루트 `marks` 5종에 최종 통합해 `monti.config.ts`(`blocks, marks`)와 `monti.blocks.tsx` 2줄(`export * from "@monti-cms/blocks/admin"`)만으로 코드 블록 GUI·코드 마크·코드 링크·발행 전 검사가 전부 자동 연결되게 한다(`codeMarks`는 3종 부분 묶음으로 동일 참조를 계속 내보낸다). 또한 2단계 시각 `CodeLinkBanner`(본문→코드·코드→본문, 자동 `c1`/`c2` 앵커 부여·재사용, 단일 트랜잭션 1회 되돌리기) · `CodeRefCard`(이동·다시 연결·연결 해제·미참조 앵커 정리·초안 빨간 점선 끊긴 링크 표시) · 발행 전 끊긴 코드 링크 검사(`확인할 일` 경고 + 발행 전 `ConfirmDialog`)를 추가한다.
  - 코드 펜스(```` ```mermaid ```` 등)는 `@monti-cms/mdx`에서 별도 펜스 매핑 없이 표준 `codeBlock`으로 왕복하며, 블록 계약으로 등록된 `math`·`mermaid`·`chart`는 JSX(`<Math source="..." />`) 또는 지시자(`::math{source="..."}`)로 왕복한다. 구조화 코드 블록의 펜스 직렬화·역직렬화는 `@monti-cms/blocks/code`의 `readFence`·`writeFence`를 사용한다.

---

## 2. 공개 API (`@monti-cms/blocks`)

### 2.1 허용 값 상수 및 타입

```ts
export const CALLOUT_TONES = ["note", "tip", "info", "warning", "danger"] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];

export const COLOR_NAMES = ["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"] as const;
export type ColorName = (typeof COLOR_NAMES)[number];
```

### 2.2 블록 정의 10종 (`BlockDefinition`)

모든 개별 정의는 `@monti-cms/core`의 `BlockDefinition`을 충족하면서 리터럴 `type`과 구체적 Zod `attrs` 스키마 타입을 보존한다(예: 각 정의에서 리터럴 좁힘 + `satisfies BlockDefinition`, 묶음에 `as const`). 덕분에 `@monti-cms/render`의 `RenderComponentsFor<typeof blocks, typeof marks>`가 필수 커스텀 키 15개(10종 블록 + 5종 마크)와 각 `attrs` 타입(`column`은 `Record<string, unknown>`)을 정확히 추론한다.

| export | `type` | `holds` | `children` | `attrs` (Zod 스키마) |
|---|---|---|---|---|
| `callout` | `"callout"` | `"blocks"` | 생략 (모든 블록 허용) | `z.object({ tone: z.enum(CALLOUT_TONES).optional(), title: z.string().optional() })` |
| `tabs` | `"tabs"` | `"blocks"` | `["tab"]` | `z.object({ defaultValue: z.string().optional() })` |
| `tab` | `"tab"` | `"blocks"` | 생략 | `z.object({ label: z.string() })` |
| `columns` | `"columns"` | `"blocks"` | `["column"]` | `z.object({ widths: z.string().optional() })` |
| `column` | `"column"` | `"blocks"` | 생략 | 생략 |
| `collapsible` | `"collapsible"` | `"blocks"` | 생략 | `z.object({ title: z.string().optional(), defaultOpen: z.boolean().optional() })` |
| `codeExplorer` | `"codeExplorer"` | `"blocks"` | `["codeBlock"]` | `z.object({ open: z.string().optional() })` |
| `math` | `"math"` | `"nothing"` | 생략 | `z.object({ source: z.string() })` |
| `mermaid` | `"mermaid"` | `"nothing"` | 생략 | `z.object({ source: z.string() })` |
| `chart` | `"chart"` | `"nothing"` | 생략 | `z.object({ source: z.string() })` |

### 2.3 마크 정의 (`MarkDefinition`)

모든 개별 마크 정의도 `@monti-cms/core`의 `MarkDefinition`을 충족하면서 리터럴 `type`과 구체적 Zod `attrs` 스키마 타입을 보존한다.

| export | 묶음 | `type` | `attrs` (Zod 스키마) |
|---|---|---|---|
| `tooltip` | `marks` | `"tooltip"` | `z.object({ text: z.string().min(1) })` |
| `color` | `marks` | `"color"` | `z.object({ color: z.enum(COLOR_NAMES).optional(), background: z.enum(COLOR_NAMES).optional() }).refine((v) => v.color !== undefined || v.background !== undefined, "글자 색(color)이나 배경 색(background) 중 하나 이상이 있어야 합니다.")` |
| `codeRef` | `marks`, `codeMarks` | `"codeRef"` | `z.object({ block: z.string().min(1), anchor: z.string().min(1) })` |
| `codeTip` | `marks`, `codeMarks` | `"codeTip"` | `z.object({ text: z.string().min(1) })` |
| `codeFold` | `marks`, `codeMarks` | `"codeFold"` | `z.object({ open: z.literal(true).optional() })` |

### 2.4 묶음 내보내기

- `blocks`: `[callout, tabs, tab, columns, column, collapsible, codeExplorer, math, mermaid, chart] as const` (`readonly BlockDefinition[]` 충족)
- `marks`: `[tooltip, color, codeRef, codeTip, codeFold] as const` (`readonly MarkDefinition[]` 충족, 3B-2에서 코드 마크 3종 통합)
- `codeMarks`: `[codeRef, codeTip, codeFold] as const` (`readonly MarkDefinition[]` 충족, 코드 마크 3종만 따로 쓰는 소비자를 위한 동일 참조 부분 묶음)

### 2.5 불변성 · 확장성 · 생태계 호환 규칙

- **공유 상수 불변성**: 공개 상수 배열(`CALLOUT_TONES`, `COLOR_NAMES`), 묶음 배열(`blocks`, `marks`, `codeMarks`), 각 정의 객체와 `children` 배열은 `Object.freeze`로 동결해 실행 중 변이를 차단한다.
- **예약 속성 및 확장 호환**: `attrs` 스키마는 `z.strictObject`가 아닌 `z.object`를 사용한다. `@monti-cms/core`의 `validateDoc`이 모든 블록에서 허용하는 예약 속성(`mediaId`, `mediaIds`)과 충돌하지 않으며, 소비자가 `{ ...callout, attrs: callout.attrs.extend({ ... }) }` 형태로 손쉽게 속성을 확장할 수 있다.
- **MDX 왕복 호환**: 10종 블록과 5종 마크(`marks`)의 `type`은 서로 및 내장 `<File>`과 PascalCase JSX 태그명이 충돌하지 않는다. `@monti-cms/mdx`가 지원하는 입력 경계(NUL 없음, 기본 `maxBytes`·중첩 깊이 상한 이내) 안에서 기본 JSX 문법(`toMdx` → `readMarkdown(..., { blocks, marks })`)으로 왕복하면 `kept`가 남지 않고 정규화 이후 의미 구조(블록 `type`·계층·`collapsible.defaultOpen`의 `true`/`false` 불리언을 포함한 속성·마크 속성)가 보존된다(블록 `id` 재발급, 빈 `attrs` 생략, 빈 `children: []` 보완 등 MDX 정규화 규칙은 `docs/refactor/mdx.md`를 따른다; `codeBlock`의 구조화 효과 펜스 왕복은 `@monti-cms/blocks/code`의 `readFence`·`writeFence`가 담당하며 `codeRef`의 `block` 속성은 MDX가 재발급한 새 블록 ID로 자동 재매핑하지 않고 원래 문자열 값을 보존한다).
- **렌더러 타입 호환**: `RenderComponentsFor<typeof blocks, typeof marks>`는 필수 커스텀 키 15개(10종 블록 + 5종 마크)와 각 `attrs` 입력 타입을 정확히 추론한다.

---

## 3. 패키지 품질 · 의존 규칙

- `packages/blocks/src/`에 소스를 두고 `package.json`의 `exports`는 `"."`(순수 데이터 계약), `"./chart"`(순수 TypeScript Chart DSL 파서·정규화·오류 메시지), `"./code"`(순수 TypeScript 코드 블록 검증·표기 왕복·Shiki 듀얼 테마 엔진·링크 해석), `"./react"`(블로그용 React 컴포넌트 · 편의 re-export), `"./admin"`(`@monti-cms/ui` 기반 어드민 편집기 UI · 편의 re-export), `"./styles.css"`(블록 스타일시트 + KaTeX 스타일)로 노출한다. `sideEffects`는 `["./src/react/*.css"]`만 선언한다.
- 루트 `package.json`의 `test`, `test:stories`, `typecheck`, `lint:deps`, `lint:unused`, `lint:dup`과 `.github/workflows/ci.yml`의 억제 주석·`stories` 검사 대상에 `@monti-cms/blocks`를 포함한다.
- `biome.json`의 `noRestrictedImports`는 루트 데이터 소스·`src/chart/**`(테스트 제외)에서 `react`, `react-dom`, `next`, `katex`, `mermaid`, `shiki`, `lucide-react`, `@monti-cms/admin`, `@monti-cms/ui` import를 금지하고, `src/code/**`(테스트 제외)에서는 `shiki`만 허용하며 React·UI·KaTeX·Mermaid import를 금지한다(함수 30줄 상한 적용). `src/react/**` 운영 코드(블로그 렌더러, 테스트 제외)는 순수 React + `lucide-react` + `katex`(동기 수식 렌더) + 동적 `import("mermaid")`(클라이언트 전용 지연 청크) + `src/code/**`(Shiki JS 엔진 지연 로드) + 타입 전용 `@monti-cms/render`로 구성한다(`@monti-cms/ui`, `@base-ui/react`, `next`, DB 패키지 import 금지, 파일 300줄 상한, `src/react/model/**`·`src/chart/**`·`src/code/**` 함수 30줄 상한). `src/admin/**` 운영 코드(어드민 편집기 UI, 테스트 제외)는 외부 배포 디자인 시스템 `@monti-cms/ui`의 부품(`<Textarea>`, `<Button>`, `<Tooltip>`, `<Icon>` 등)과 `--monti-*` 토큰을 직접 사용해 어드민 화면과 모서리·여백·색상·포커스 링을 자동 일치시킨다(`@base-ui/react` 직접 import 및 서버 패키지 import 금지, 파일 300줄 상한). 브라우저 통합 테스트(`src/**/*.browser.test.{ts,tsx}`)는 실제 `<MontiDoc />`·`<MontiAdmin />` 검증을 위해 `@monti-cms/render`·`@monti-cms/admin` 런타임 import를 허용한다.
- `.dependency-cruiser.cjs`로 순환 의존, 루트 데이터·`src/chart/`→`src/code/`·`src/react/`·`src/admin/` 역참조, `src/code/`→`src/react/`·`src/admin/` 역참조, `src/react/`→`src/admin/`·`@monti-cms/ui` 역참조, 운영 코드(`src/**`, 테스트 제외)의 `@monti-cms/core`/`@monti-cms/render`/`@monti-cms/admin` 런타임 import(타입 전용만 허용), 프로덕션→테스트 헬퍼 참조를 차단한다(`src/react/index.ts`, `src/admin/index.ts`, `src/chart/index.ts`, `src/code/index.ts`는 `src/index.ts`를 거치지 않고 정의 모듈에서 직접 re-export해 기존 `nobody-imports-root-index` 규칙을 그대로 유지한다).
- `knip.jsonc`는 진입점 `["src/index.ts", "src/chart/index.ts", "src/code/index.ts", "src/react/index.ts", "src/admin/index.ts"]`과 프로젝트 `["src/**/*.{ts,tsx}"]`를 검사한다. Vitest는 `@monti-cms/mdx`와 동일하게 `unit`(Node)과 `browser`(Playwright Chromium, `src/**/*.browser.test.{ts,tsx}`) 프로젝트로 분리하고, Stryker(`stryker.config.mjs`)는 `vitest.unit.config.ts`로 순수 로직(`src/**/*.ts`, `src/react/ui/**`·`src/admin/**`·`*.browser.test.*` 및 진입점 배럴 제외)만 변이 검사한다.

---

## 4. 2B-1단계: 기본 React 디자인 컴포넌트 · 에디터 UI (`@monti-cms/blocks/react`, `@monti-cms/blocks/admin`, `@monti-cms/blocks/styles.css`)

**시각 디자인 기준 (2026-12-31 오너 확정)**:
- `Callout`: **D안(Apple/Radix 스타일)** — 두꺼운 왼쪽 바 없이 둥근 모서리(`10px`) + 6% 옅은 톤 바탕 + `1px` 은은한 톤 테두리(`color-mix(in oklch, var(--monti-block-callout-tone) 22%, transparent)`) + 톤 색 Lucide 아이콘(`AlertCircle` note · `Lightbulb` tip · `Info` info · `AlertTriangle` warning · `AlertOctagon` danger). 기본 이름표(`NOTE`/`TIP`/`참고` 등)를 두지 않고, 제목이 있으면 `[아이콘] 제목` 아래에 본문을, 제목이 없으면 아이콘 옆에 본문을 바로 놓는다.
- `Collapsible` · `Tabs` · `Columns` · `Tooltip` · `Color`: `bh2980/bh2980_blog`의 정갈한 상자 없는 미니멀 스타일을 따른다(`Collapsible` 위아래 `1px` 구분선 `border-y`만, `Tabs` 글자 밑줄 탭 + 내용 상자 없음, `Columns` 상자 없는 반응형 그리드, `Tooltip` 점선 밑줄 + 반전 말풍선, `Color` 8색 라이트·다크 팔레트). 라이트·다크(`.dark`, `[data-theme="dark"]`, `@media (prefers-color-scheme: dark)`) 모두 자동 대응한다.
- **어드민 편집기 UI (`@monti-cms/blocks/admin`)**: 외부 배포되는 `@monti-cms/ui` 디자인 시스템 부품(`<Textarea>`, `<Button>`, `<Tooltip>`, `<Icon>` 등)과 `--monti-*` 토큰을 직접 사용해 어드민의 `FloatingCard`(`rounded-around-2` 동심원 곡선 · 여백 · 색상 · 포커스 링 · 다크 모드)와 자동 일치시킨다. `TooltipEditor`는 고정 2줄 `<Textarea rows={2} grow={false}>`(긴 설명은 입력칸 안에서 스크롤되어 `적용` 버튼이 밀리지 않음) + `<Button variant="quiet" size="sm">` / `<Button variant="primary" size="sm">`를 쓰고, `ColorEditor`는 `@monti-cms/ui`의 `--monti-corner-control` · `--monti-ink-soft` · `--monti-fill-hover`(다크 모드 `배경 기본` 테두리 가시성 확보) · `--monti-focus` 토큰을 쓰고, `글자` · `배경` 라벨을 각 스와치 줄 위에 배치해 좌우 동심원 대칭을 맞춘다(`글자` 행은 글자 색을 입힌 `28×28` `가` 타일 + 활성 링, `배경` 행은 배경 채움 칸 + 체크·활성 링, 네이티브 `title`로 말풍선이 윗줄 클릭과 1회 `Escape`를 가리지 않게 함). 블록 인플레이스 도구 버튼(`callout` 톤 · `tabs` · `columns` · `collapsible`)도 `<Button variant="quiet" size="xs">` + `<Tooltip>` + `<Icon>`을 사용한다.

### 4.1 2줄 원스톱 연결 (`monti.blocks.tsx` · 블로그 `<MontiDoc />`)

```tsx
// monti.blocks.tsx (어드민 + 공유 컴포넌트)
import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";

// 블로그 페이지 (<MontiDoc /> 전용, @monti-cms/ui 의존 0)
import "@monti-cms/blocks/styles.css";
import { components } from "@monti-cms/blocks/react";
```

- `@monti-cms/blocks/react`는 블로그·공용 내보내기를 제공한다:
  - **편의 re-export**: `blocks`, `marks`, `CALLOUT_TONES`, `COLOR_NAMES`, 개별 정의 12종(`callout`..`color`)
  - **블로그·공용 컴포넌트**: `components` (`RenderComponentsFor<typeof blocks, typeof marks>` 충족, 2B-1 필수 12키를 포함하며 3A에서 `codeBlock`·`codeRef`·`codeTip`·`codeFold`를 더해 총 16키) 및 개별 컴포넌트(`Callout`, `Tabs`, `Tab`, `Columns`, `Column`, `Collapsible`, `CodeExplorer`, `CodeBlock`, `CodeRef`, `MathBlock`, `MermaidBlock`, `ChartBlock`, `TooltipMark`, `ColorMark`)
  - **순수 헬퍼**: `parseColumnWidths`, `columnsGridTemplate`
- `@monti-cms/blocks/admin`은 위 공용 내보내기(`export * from "../react/index"` — 3A의 `codeMarks` · 16키 `components` · `CodeBlock` · `CodeRef` · `createCodeBlock` · `createComponents` 포함)에 더해 `@monti-cms/ui` 기반 에디터 전용 구성을 함께 제공한다:
  - **편의 re-export**: `blocks`, `marks`, `codeMarks`, `components` 및 `@monti-cms/blocks/react`의 공용 export 전체(`marks`에 5종 마크 통합 완료)
  - **에디터 전용 컴포넌트 · 마크 설정 · 코드 편집기**: `editorComponents` (`EditorBlockComponentsFor<typeof blocks>` 충족, 10종 완결: `callout`, `collapsible`, `tabs`, `tab`, `columns`, `column`, `codeExplorer`, `chart`, `math`, `mermaid`), `editorMarks` (`EditorMarkConfigsFor<typeof marks>` 충족, 5종 완결: `tooltip`, `color`, `codeRef` [시각 연결 `onAction` · `CodeRefCard` · 초안 `DraftView` · 끊긴 링크 `diagnose`], `codeTip` [`scope: "code"`], `codeFold` [`scope: "code"`]), `codeEditor` (`EditorCodeBlockConfig`, 기본 설정), `createCodeEditor(config?: CodeBlockConfig)` (사이트 `languages`·`themes`·`tools`·`omitLineEffects`·`lineEffects` 주입)


- 공개 블록·마크의 UI 문구는 `createComponents({ labels?: BlockLabels })`와 `createCodeBlock(colors?, scope?, labels?)`에서 지정할 수 있다. 문구를 직접 표시하는 개별 컴포넌트도 필요한 문자열 옵션을 받을 수 있다. 레지스트리 `components`를 직접 쓰거나 옵션을 생략한 기존 호출의 한국어 문구는 그대로다. 일부 문구만 전달하면 나머지는 기본값을 사용하고, 언어 선택은 사이트가 하며 전역 언어 상태나 스키마 변경은 없다.
- `BlockLabels`는 문자열과 차트 오류 코드별 문자열 템플릿만 받는다. 제목·탭 이름·코드와 설명·차트 데이터 등 작성자의 값은 번역하지 않는다. 비어 있는 제목·탭에만 폴백을 쓰며 표시 이름을 바꿔도 기존 `defaultValue`가 가리키는 탭은 변하지 않는다. 탭 번호와 오류 줄 번호에는 자리표시자를 치환한다. 차트 오류는 기존 파서 메시지의 코드별 템플릿을 재사용/대체하고 Mermaid는 Monti가 만드는 안내만 번역한다.
- 복사 성공·실패는 번역된 문구가 아닌 상태로 구분하고, 접기·복사·코드 연결·파일 트리·차트/Mermaid의 문구와 접근 가능한 이름을 함께 설정한다. 서버 선행 렌더의 클라이언트 경계에는 함수가 아닌 직렬화 가능한 문구만 전달한다. 한국어/다른 언어 사용 사례는 패키지 README의 `<MontiDoc />` 예제로 보이며, 블록 플러그인이 설치되지 않은 예제 블로그의 설정은 변경하지 않는다.

### 4.2 2B-1 컴포넌트 명세 (확정 디자인 기준)

| 대상 | 블로그 컴포넌트 (`components`) | 에디터 UI (`editorComponents` / `editorMarks`) |
|---|---|---|
| `callout` | **D안**: `border-radius: 10px` + `6%` 옅은 톤 바탕 + `1px` 은은한 톤 테두리(`22%`, 두꺼운 왼쪽 바 없음) + 톤 색 Lucide 아이콘(`note`..`danger`, 미지정/허용 외/프로토타입 키는 `note` 폴백), `role="note"`, `data-tone`. **기본 이름표 없음**: 제목이 있으면 `[아이콘] 제목` 아래에 본문(`margin-top` 간격, 비어 있는 본문은 바디 div 생략), 제목이 없으면 아이콘 옆에 본문 바로 배치 | 같은 D안 `.monti-block-callout` 박스 안에서 제목 인라인 수정(`setAttrs`, IME `isComposing` 가드, 비우면 `undefined`) + 5종 톤 선택(`!readOnly`) |
| `collapsible` | **`bh2980_blog` 스타일**: 바깥 상자·배경 없이 위아래 `1px` 가로 구분선(`border-top`/`border-bottom`)만 둔 네이티브 `<details open={Boolean(attrs.defaultOpen)}>` + `<summary>`(`ChevronRight` 아이콘 90° 회전, `py-2.5 text-sm`, 제목 미지정 시 `"펼치기"`, JS 없이 동작), 본문은 아이콘 들여쓰기 선(`padding: 0.25rem 0 1rem 1.5rem`)에 맞춰 배치 | 같은 `border-y` `.monti-block-collapsible` 모양 안에서 접기/펼치기 토글(커서가 안쪽 자식에 들어가면 `childAt !== null`로 자동 펼침), 제목 인라인 수정(IME 가드), `처음 펼침`(`defaultOpen`) 토글(`!readOnly`) |
| `tabs` · `tab` | **`bh2980_blog` 글자 밑줄 탭**: 상자·폴더 탭 배경 없이 `border-bottom: 1px solid` 가로선 위에 `gap: 1.25rem` 글자 탭(`padding: 0 0 0.5rem`), 비활성 `muted-foreground`, 활성 `foreground` + 아래 `1px` 진한 밑줄(`bottom: -1px`), 본문은 상자 없이 바로 `padding-top: 1rem`에 배치. `role="tablist"`/`role="tab"`/`role="tabpanel"`, `defaultValue` 일치 탭 초기 선택(없으면 첫 탭), 비활성 패널은 DOM에 `hidden` 유지(SEO/무JS 대응), `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End` 키보드 이동. 빈 `children: []` 안전 렌더 | 같은 글자 밑줄 탭 모양으로 `block.children`에서 탭 막대를 그리고, 편집 영역 래퍼의 직계 자식 중 선택된 탭(`shown`)만 표시(나머지는 DOM `hidden`으로 숨겨 포털 경계·8개 상한 없이 동작)한다. 커서가 다른 탭으로 들어가 `childAt`이 바뀌면 `shown`을 따라 맞추고, 탭 클릭·`+` 탭 추가(`addChild("tab", { label: "새 탭 N" })`)·탭 삭제(`removeChild(shown, ownPatch)`)로 활성 탭을 바꿀 때는 `focusChild(next)`로 편집기 선택도 새 활성 패널 안으로 옮겨 보이지 않는 패널에 입력이 들어가지 않게 한다. 활성 탭 이름 인라인 수정(IME 가드)은 `setChildAttrs(shown, { label }, ownPatch)`로(기본 탭이면 `defaultValue`도 같은 트랜잭션에 동기화), 기본 탭 지정(★)은 `setAttrs({ defaultValue })`로, 탭 삭제는 기본 탭 삭제 시 `defaultValue: undefined` 동시 반영 및 이전 탭 선택(탭이 2개 이상일 때 삭제 가능)으로 원자 처리한다(`!readOnly`) |
| `columns` · `column` | **`bh2980_blog` 다단 그리드**: 상자 없는 반응형 그리드(48rem 미만 `flex-col gap: 1rem`, 이상에서 `--monti-columns` 적용 + `gap: 1.5rem`, 각 열 `flex-col gap: 0.75rem`). `parseColumnWidths`는 쉼표 구분 양수 숫자만 허용(개수 불일치·음수·0·`NaN`·`Infinity`·CSS 주입 문자열은 모두 `null`), `columnsGridTemplate(widths, count)`는 `count <= 0`이면 `""`, `widths`가 유효한 양수 배열(길이 `count` 일치)이면 `minmax(0, Nfr)` 조합, 아니면 `repeat(count, minmax(0, 1fr))`을 반환한다 | 편집 영역 래퍼(`[data-node-view-content]`, `[data-node-view-content-react]`)에 `display: contents`를 적용해 각 `column` 노드가 `.monti-block-columns` 그리드의 직계 셀로 나란히 서게 한다. 비율(`widths`) 변경·초기화, `+` 열 추가(`addChild("column", undefined, { widths: undefined })`), 열 삭제(`removeChild(index, { widths: undefined })`)를 제공한다(`!readOnly`) |
| `tooltip` | **`bh2980_blog` 스타일**: 점선 밑줄 트리거(`tabIndex={0}`, `aria-describedby`, `underline decoration-dotted`) + 반전 말풍선(`role="tooltip"`, 마우스 호버·키보드 포커스·터치 탭 토글, `Escape` 닫힘, HTML 실행 없는 순수 텍스트 렌더) | `editorMarks.tooltip`: 아이콘(`MessageSquareText`) + 이름(`"툴팁"`) + 헤더 없는 2줄 `Textarea` `TooltipEditor`(`Enter` 적용 + IME `isComposing` 가드 + `Shift+Enter` 줄바꿈 + 빈 문자열 `""` 및 공백 전용 `"   "` 제출 시 `role="alert"` 오류 표시 및 커밋 차단 + 활성 시 `제거` 버튼 + `적용`) |
| `color` | 8색 라이트/다크 튜닝 팔레트(`#656c7a`..`#be185d` / `#9ca3af`..`#f472b6`, 배경 `#f1f2f4`..`#fce7f3` / `#2f3237`..`#4a1d38`, 배경 있을 때 `border-radius: 0.25em; padding: 0.05em 0.2em`). 허용 목록(`COLOR_NAMES`) 밖 값·프로토타입 키는 `data-color`와 `data-background` 양쪽 모두에서 제외 | `editorMarks.color`: 아이콘(`Palette`) + 이름(`"글자 색"`) + 헤더 없는 2줄 스와치 팔레트 `ColorEditor`(`글자` 행 + `배경` 행, 기본 + 8색, `aria-pressed` 및 체크 표시). 색 선택 시 `apply({ [key]: name })`, 기본 선택 시 `apply({ [key]: undefined }, { removeEmpty: true })`를 호출해 혼합 선택에서도 남은 색·추가 속성이 있는 조각은 보존하고 색이 모두 비워진 조각에서만 마크를 제거한다(단일 트랜잭션·1회 되돌리기) |
| `codeExplorer` · `math` · `mermaid` · `chart` (2B-1 폴백) | 2B-2 이관 전까지 `RenderComponentsFor` 12키 완결을 위한 안전한 최소 폴백 컴포넌트(소스·자식을 HTML 실행 없이 평문으로 안전 표시, 빈 입력 크래시 없음) | 2B-1에서는 기본 호스트 편집 사용(2B-2에서 디자인 검수 후 전용 에디터 UI 추가) |

### 4.3 `readOnly` · 경계 · 보안 규칙
- `readOnly: true`(`발행본 보기`)에서 `editorComponents`는 블로그와 같은 시각 모양을 유지하되 모든 쓰기 컨트롤(`+`, 톤 변경, 비율 변경, 삭제, 편집 가능한 제목 input 등)을 렌더링하지 않으며 문서 변경을 일으키지 않는다.
- 어떤 컴포넌트도 `dangerouslySetInnerHTML`이나 원시 CSS 문자열 주입을 사용하지 않는다. `widths`는 숫자 파싱 후 `minmax(0, Nfr)`로만 출력하고, `tone`·`color`·`background`는 `Object.hasOwn`/허용 상수 배열로만 검증한다.
- 모든 `editorComponents`·`editorMarks`는 동기 React 컴포넌트이며(`Promise` 반환 금지), `setAttrs`·`setChildAttrs`·`removeChild`·`apply`가 `false`를 반환해도 예외를 던지지 않고 문서와 편집 UI 상태를 안전하게 유지한다.

---

## 5. 2B-2단계: 비주얼 블록 4종 (`codeExplorer` · `chart` · `math` · `mermaid`)

**시각 디자인 및 인터랙션 기준 (2026-12-31 오너 확정)**:
- 블로그 컴포넌트 4종은 `bh2980/bh2980_blog`의 정갈한 책·기술문서 감성과 2B-1의 Callout D안 모서리 규칙(`10px`)을 따른다.
- 어드민 편집기 4종(`@monti-cms/blocks/admin`)은 모두 `@monti-cms/ui`(`<Textarea>`, `<Button>`, `<Tooltip>`, `<Icon>`)로 만들고, `chart`·`math`·`mermaid`는 팝업 대신 **본문 전체 폭 그대로 인라인 전개(위: 실시간 미리보기, 아래: 모노스페이스 `<Textarea>` 소스 입력 + 오류 안내)**로 인터랙션을 통일한다.

### 5.1 2B-2 컴포넌트 명세

| 대상 | 블로그 컴포넌트 (`@monti-cms/blocks/react`) | 어드민 편집기 UI (`@monti-cms/blocks/admin`) |
|---|---|---|
| `codeExplorer` | **1px 테두리 · 10px 둥근 프레임**: 좌측 파일 트리 사이드바 + 우측 코드 패널(상단 바에 **파일 트리 접기·펼치기 토글 버튼** `aria-expanded`·`aria-controls` + 현재 파일 경로 + 복사 버튼). 데스크톱과 좁은 화면(`< 640px`, 초기 접힘) 모두 토글 버튼으로 파일 트리를 접고 펼쳐 코드를 넓게 볼 수 있다. `parsePath`·`normalizePath`·`buildTree`는 `./`·앞뒤 `/`·중복 `/`·`.` 세그먼트를 정규화하고, `..` 상위 경로 이탈·빈 경로·코드가 든 폴더(`/` 끝)·중복 경로·파일/폴더 이름 충돌은 `rejected`로 분리해 `<MontiDoc />`가 넘긴 원본 `children` 요소(사이트 `codeBlock` 오버라이드 보존)를 탐색기 아래에 유실 없이 그대로 표시한다. `open`은 `normalizePath`로 정규화해 비교하며(일치하는 선택 가능 파일이 없으면 첫 선택 가능 파일), 비활성 패널은 DOM `hidden` 유지, 복사 버튼은 활성 `codeBlock`의 평문 코드를 복사, WAI-ARIA `tree`(`role="tree"`/`treeitem`/`group`, `↑`/`↓`/`←`/`→`/`Home`/`End`/`Enter`) 탐색 지원. 빈 `children: []` 안전 렌더 | 같은 좌우 탐색기 프레임 안에서 `useShownChild` + `focusChild`로 원래 **직계 자식 인덱스**를 사용해 활성 `codeBlock`을 전환·편집한다. 초안(`!readOnly`)에서는 `/`·`+`로 방금 만든 빈 `codeBlock`, 제목 없는 `codeBlock`("제목 없음" 표시), 거절 경로(`..`·중복 등, 경고 표시) 자식도 모두 사이드바에서 클릭해 열고 경로 수정·코드 입력을 할 수 있다. `CodeView`의 언어 입력·복사 헤더는 활성 코드 패널 안에 그대로 두고, 탐색기 상단 바에는 중복 복사 버튼 없이 **파일 트리 접기·펼치기 토글**, 활성 파일 경로(`title`) 인라인 수정, 기본 열림 파일 지정(`★`), 파일 삭제(`🗑`), 트리 상단 `+` 파일 추가(`addChild("codeBlock", { title: "file-N.ts", language: "ts" })`)를 `@monti-cms/ui` 버튼·툴팁으로 제공한다. 기본 열림 파일 여부는 경로 문자열 비교가 아니라 정규화 `open`이 실제로 가리키는 **유효 트리 파일의 직계 자식 인덱스(`defaultIndex`)**로 판별한다: `shown === defaultIndex`일 때만 이름 변경(`setChildAttrs(shown, { title }, { open: nextNormalized ?? undefined })`)과 삭제(`removeChild(shown, { open: undefined })`)가 `open`을 원자 동기화하며, 중복/거절 자식을 수정·삭제해도 원래 기본 파일의 `open`은 유지된다. 거절 경로 자식에서는 `★` 버튼을 비활성화(또는 숨김)해 잘못된 경로가 `open`으로 지정되지 않게 한다. `readOnly`에서는 쓰기 컨트롤을 숨기고 블로그와 동일한 트리 탐색·접기만 유지한다 |
| `chart` | **`bh2980_blog` 책 속 도판 스타일 (순수 React SVG · 외부 차트 라이브러리 0)**: 바깥 카드 상자 없이 본문 중앙 정렬(`max-width: 40rem`, 파이는 `24rem`), 점선 가로 눈금(`stroke-dasharray: 2 4`), 바닥 `1px` 기준선(`currentColor`), 세로 눈금 없음. `bh2980/bh2980_blog` (`77e473b5`)의 DSL 문법·유효 정규화 결과와 호환되는 `parseChartDsl` · `normalizeChartDsl` · `chartErrorMessage` · 타입을 `@monti-cms/blocks/chart`에서 순수 TS로 내보내되, ① `data` 구간 중간에 빈 줄이 있어도 원본 파일 기준 정확한 줄 번호를 보고하고 ② 프로토타입 키 열 헤더(`__proto__`·`constructor`·`toString`)를 자체 속성으로 안전 보존하는 두 가지 개선을 적용한다(`CartesianChartSpec`: `{ type: "bar" \| "line" \| "area", xKey, data, series, options: { showTooltip, showLegend, showValues, hideGrid, hideYAxis, yRange? } }`, `PieChartSpec`: `{ type: "pie", labelKey, valueKey, data, series: [], options: { showTooltip, showLegend } }`). 다중 시리즈/조각(`options.showLegend`) 시 범례, 호버·포커스 툴팁을 표시하고, 빈 `data`·합계 `<= 0` 파이·모든 값이 같은 상수 계열에서도 `NaN`/`Infinity` 없는 유한 SVG 좌표 또는 안전한 빈 상태 안내를 렌더링한다. 문법 오류 시 `role="alert"` 오류 카드로 줄 번호별 원인을 표시하고 사용자 문자열은 평문으로만 출력한다 | 평소에는 블로그와 동일한 실시간 SVG 차트를 표시하고, 블록을 클릭하거나 우상단 `소스` 토글 버튼(`<Button variant="quiet" size="xs">`)을 누르면 바로 아래에 본문 전체 폭 모노스페이스 `<Textarea>`와 `접기` 버튼이 펼쳐진다. 입력할 때마다 `setAttrs({ source })`로 초안에 반영되어 위 SVG 차트가 실시간 갱신되고(문법 작성 중 오류 입력도 유실 없이 보존되며 아래 `role="alert"`에 줄 번호별 원인 표시), `접기` 후 완성 차트만 남는다. `readOnly`에서는 차트만 표시하고 소스 편집을 숨긴다 |
| `math` | **`bh2980_blog` 스타일**: 바깥 상자 없이 본문 중앙 정렬된 KaTeX 디스플레이 수식(`.monti-block-math`, `overflow-x: auto`, `katex.renderToString(source, { displayMode: true, throwOnError: true, trust: false, maxSize: 10, maxExpand: 1000, output: "htmlAndMathml" })`, 입력 상한 `20_000`자, `styles.css`에 `katex/dist/katex.min.css` 포함). 빈 문자열은 출력하지 않고, 위험 명령(`\href{javascript:...}` 등)은 `trust: false`로 실행 가능한 링크·리소스 생성을 차단하며, 문법 오류 및 입력 상한 초과는 안전한 원문 `<pre><code>` 폴백으로 표시한다 | 평소에는 렌더된 KaTeX 수식(비었으면 자리 안내)을 표시하고, 클릭/선택·`소스` 토글 시 바로 아래에 모노스페이스 `<Textarea>`가 펼쳐져 입력할 때마다 `setAttrs({ source })`와 위 수식 미리보기가 실시간 갱신된다. 문법 오류·상한 초과 시 입력칸 아래 `role="alert"`에 오류 원인을 표시한다. `readOnly`에서는 수식만 표시한다 |
| `mermaid` | **`bh2980_blog` 스타일**: 바깥 상자 없이 중앙 정렬된 SVG 다이어그램(`.monti-block-mermaid`, `overflow-x: auto`). 클라이언트 `useEffect` 안에서 `import("mermaid")`로 지연 로드해(SSR 안전 · 미사용 페이지 다운로드 0) `securityLevel: "strict"` · `maxTextSize: 50_000`으로 고정하고 사이트 CSS 토큰(`--background`·`--foreground`·`--primary`·`--border` 등)과 라이트·다크 모드를 읽어 테마를 자동 동기화한다. 인스턴스별 고유 ID(`useId` 기반)와 단조 증가 시퀀스 번호로 빠른 소스·테마 전환 경쟁 상태를 차단하고, 언마운트 시 결과와 임시 DOM을 정리한다. 삽입된 SVG DOM에는 `<script>` · `on*` 이벤트 속성 · `javascript:` 링크가 존재하지 않도록 방어하고, `50_000`자 초과·문법 오류 시 내부 스택 없는 평문 `role="alert"` 오류 안내를 표시한다 | 평소에는 렌더된 Mermaid SVG(비었으면 자리 안내)를 표시하고, 클릭/선택·`소스` 토글 시 바로 아래에 모노스페이스 `<Textarea>`가 펼쳐져 `setAttrs({ source })` 반영 및 짧은 디바운스 후 위 다이어그램을 실시간 갱신한다(타이핑 중 문법 미완성 오류 시 직전 정상 SVG를 유지해 깜빡임을 막고 아래 `role="alert"`로 오류 안내). `readOnly`에서는 다이어그램만 표시한다 |

### 5.2 보안 · 경계 규칙 (2B-2)
- **`MathBlock`**: `trust: false` · `maxSize: 10` · `maxExpand: 1000` · 입력 상한 `20_000`자를 강제해 `\href{javascript:...}` · 매크로 폭탄을 차단하고, KaTeX 생성 마크업 외의 사용자 HTML을 절대 주입하지 않는다.
- **`MermaidBlock`**: `securityLevel: "strict"` · `maxTextSize: 50_000`을 매 렌더마다 고정 적용하고 결과 SVG에서 위험 노드·속성(`<script>`, `on*`, `javascript:`)을 차단하며, 다중 인스턴스 고유 ID 격리 및 비동기 요청 경합·언마운트 정리를 보장한다.
- **`CodeExplorer`**: `parsePath`가 `..` 세그먼트를 포함한 상위 경로 이탈을 거절하고, 모든 파일명·경로는 평문 텍스트로만 렌더링한다.
- **`Chart`**: `parseChartDsl` · `normalizeChartDsl`은 프로토타입 키(`__proto__`, `constructor`, `toString`)를 `Object.defineProperty` / `Object.hasOwn`으로 안전하게 자체 속성 보존하고(`Object.prototype` 미오염), 데이터·라벨·오류 메시지는 모두 React 텍스트 노드로만 출력한다.

---

## 6. 3A단계: 고급 코드 블록 엔진(`@monti-cms/blocks/code`) · 블로그 `CodeBlock` · `CodeRef`

**디자인 및 아키텍처 기준 (2026-12-31 오너 확정)**:
- 옛 Monti(`core/code`, `17-code-tools`)의 순수 데이터 모양·줄 이동·Shiki 표기 왕복·듀얼 테마 하이라이터·코드 링크 해석과 `bh2980/bh2980_blog`의 정갈한 블로그 `CodeBlock` · `CodeRef` 시각/인터랙션을 결합한다.
- 루트 `@monti-cms/blocks`는 `zod`만 유지하고, `shiki`(`shiki/core` + `createJavaScriptRegexEngine`, WASM 없음, 언어별 동적 import)는 `@monti-cms/blocks/code`에 임베딩한다.

### 6.1 순수 코드 블록 엔진 (`@monti-cms/blocks/code`)

1. **데이터 모양 · 검증 · 줄 이동 (`shape`)**
   - `CODE_TEXT_EFFECTS = ["bold", "italic", "strike", "underline", "codeFold", "codeTip"] as const` (`Object.freeze`), `COLLAPSE = "collapse"`, `ANCHOR = "anchor"`.
   - 안전 상한 상수: `MAX_RULE_MATCHES = 500`, `MAX_RULE_PATTERN_CHARS = 256`, `MAX_RULE_CODE_CHARS = 100_000`.
   - `LineEffect`: `{ name: string; start: number; end: number; attrs?: { open?: true; id?: string } }` (0-based `[start, end)`).
   - `CodeRule`: `{ scope: "document" | "line"; line?: number; name: CodeTextEffect; pattern: string; flags: string; attrs?: { open?: true; text?: string } }`.
   - `CodeBlockAttrs` · `CodeBlockAttrsShape`: 저장 정규화 모양 `{ language?, title?, lineNumbers?: true, meta?, lines?: LineEffect[], rules?: CodeRule[] }` (`false`는 저장 JSON에 남기지 않는다). 반면 `resolveCodeBlock(block)`은 외부 `Block` 입력의 명시적 `lineNumbers: false` · `showLineNumbers: false` · `lnum: false`까지 받아 정규화 결과 `ResolvedCodeBlock` (`{ code, language?, title?, lineNumbers: boolean, meta?, lines, rules, content }`)을 반환한다.
   - `codeOf(content)`, `lineStarts(code)`, `fontStyleCss(fontStyle)`.
   - `ruleRegex(rule)`: 항상 `g` 플래그를 포함한 `RegExp`를 반환한다. 빈 패턴, `MAX_RULE_PATTERN_CHARS` 초과 패턴, 문법 오류, 허용 외 플래그(`[^dgimsuy]`), 빈 문자열에 일치하는 패턴(`regex.test("")`), 역참조(`\1`–`\9`, `\k<...>`), 수량자가 붙은 그룹 안에 수량자·분기(`|`)·전후방탐색이 중첩된 패턴(`(a+)+`, `(a*)*`, `(.+)*`, `(a|aa)+` 등), 그리고 같은 연결 분기 안에서 서로 겹칠 수 있는 인접·연쇄 반복 수량자(`a*a*a*b`, `a+a+b`, `\w+\w+`, `.*.*b` 등)를 포함한 지수·다항 역추적(ReDoS) 구조는 `null`을 반환한다.
   - `ruleRanges(rule, code)`: 코드 전체(`scope: "document"`) 또는 지정 줄(`scope: "line"`)에서 일치하는 `{ from, to }` 오프셋 목록을 반환한다. 잘못된 정규식·범위 밖 `line`·`MAX_RULE_CODE_CHARS` 초과 코드는 `[]`를 반환하며, 실제 텍스트에서 발생한 길이 0 매칭(`(?=\w)`·`\b` 등)은 결과에 넣지 않고 `u` 플래그의 서로게이트 쌍을 포함해 온전한 유니코드 코드 포인트 단위(`code.codePointAt(i) > 0xffff ? 2 : 1`)로 `lastIndex`를 전진해 무한 루프를 막고 한 규칙당 `MAX_RULE_MATCHES`개에서 안전하게 멈춘다.
   - `codeProblems(block)`: 아래 조건 중 하나라도 위반하면 첫 문제 문자열을, 정상이면 `null`을 반환한다(속성 조회는 자체 속성 `Object.hasOwn`만 본다):
     - `LineEffect`: `name`이 `/^[a-z][a-z0-9-]*$/` 불일치(사이트 커스텀 줄 효과도 패턴만 맞으면 통과), `start`/`end`가 정수가 아니거나 `start < 0`·`end <= start`·`end > lineCount`(`end === lineCount`는 허용).
     - `anchor`: `attrs.id`가 비어 있거나 공백만 있음, 또는 같은 블록 내 중복 `anchor` `id`.
     - `collapse`: 시작 줄이 같은 두 접기(`a.start === b.start`) 또는 서로 교차하는 두 접기(`a.start < b.start < a.end < b.end`). 완전히 포함되는 정상 중첩(`a.start < b.start && b.end <= a.end`)은 허용한다.
     - `CodeRule`: `scope`가 `"document" | "line"` 밖이거나 `name`이 `CODE_TEXT_EFFECTS` 밖이거나, `ruleRegex(rule) === null`, `scope === "line"`에서 `line`이 `0 <= line < lineCount` 정수가 아니거나, `attrs`에 허용 외 키·타입(`open !== true`, `text` 비문자열)이 있음.
     - 코드 내 텍스트 마크가 `CODE_TEXT_EFFECTS` 밖임.
   - `moveLineEffects(effects, before, from, to, inserted)` · `moveLineRules(rules, before, from, to, inserted)`: 코드 편집 시 줄 효과와 한 줄 규칙을 따라 이동시키고, 줄이 모두 지워진 효과·규칙은 제거하며, 줄 병합으로 교차하거나 시작이 겹치게 된 뒤쪽 `collapse`는 제거한다.

2. **사이트 설정 (`settings`)**
   - `DEFAULT_CODE_LANGUAGES`(26종, `Object.freeze`), `DEFAULT_CODE_THEMES = Object.freeze({ light: "github-light", dark: "github-dark" })`, `CORE_LINE_EFFECTS`(`highlight`, `focus`, `plus`, `minus`, `warning`, `error`, `Object.freeze`).
   - `codeBlockSettings(config?)`: 기본 설정과 사이트 `themes`, `languages`(중복 제거), `tools`(`rules`, `fold`, `tooltip`, `textStyles`, `links`, 기본 `true`), `omitLineEffects`, `lineEffects`(같은 이름은 덮어쓰기, 새 이름은 뒤에 추가)를 병합한다. 효과 이름이 `/^[a-z][a-z0-9-]*$/`를 벗어나거나 예약 이름(`"collapse"`, `"anchor"`)이면 오류를 던진다.

3. **Shiki · Monti 주석 표기 왕복 (`notation`)**
   - `commentSyntax(language)`: 언어별 주석 구문(`#`, `--`, `<!-- -->`, `{/* */}`, `/* */`, `;`, `%`, `%%`, 기본 `//`).
   - `readMeta(meta)` · `writeMeta(attrs)`:
     - `title="..."`(JSON 문자열 역이스케이프, 따옴표·역슬래시 보존) / `title='...'`(원문 그대로).
     - `showLineNumbers` · `lnum` → `lineNumbers: true`; `showLineNumbers=false` · `lnum=false` → 명시 해제(`lineNumbers` 미설정, `meta`에도 보존하지 않거나 뒤쪽 토큰이 앞쪽 토큰을 덮어씀).
     - 나머지 알 수 없는 메타 토큰(`{1,3}` 등)은 `meta`에 보존한다.
   - `contentOf(code, effects)`: 오프셋 범위 글자 효과 목록을 모든 `[from, to]` 경계로 분할하고 겹친 효과는 등장 순서대로 마크를 중첩하며 인접 동일 마크 조각을 병합한 `Inline[]`로 변환한다.
   - `readFence({ lang, meta, value })` · `writeFence(block)` · `resolveCodeBlock(block)`:
     - **언어 없는 메타-우선 펜스**: `lang`이 `showLineNumbers`·`lnum`이거나 `=`·`{`를 포함하면 `language: undefined`로 두고 `lang`을 `meta` 맨 앞에 이어 붙인다.
     - **Shiki 표기**: 줄 끝 또는 주석 단독 줄의 `[!code ++]`, `[!code --]`, `[!code highlight]`, `[!code hl]`, `[!code focus]`, `[!code warning]`, `[!code error]`(선택 `:N`, `N >= 1`, 기본 `1` — 코드 줄에 붙으면 `[line, line + N)`, 주석 단독 줄이면 다음 코드 줄 `[nextLine, nextLine + N)`에 적용)와 `[!code word:<text>]`(문서 전체 `bold` 규칙, 정규식 메타문자 이스케이프)를 읽는다.
     - **Monti 주석** (언어별 주석 구문 + `//` 폴백):
       - `@line <name> {<start>-<end>} [attrs]`: 다음 코드 줄 기준 0-based 상대 범위 `[line + start, line + end + 1)`.
       - `@line <name> [attrs]`(범위 생략 단축, `<name>`은 `collapse` 제외 유효 효과명): 다음 코드 줄 `[line, line + 1)`.
       - `@line collapse [open]` … `@line collapse end`: 여는 주석과 닫는 주석 사이의 모든 코드 줄을 `[openLine, closeLine)` 접기로 묶는다(닫히지 않은 `collapse`는 무시).
       - `@char <name> {<from>-<to>} [attrs]`: 다음 코드 줄의 0-based UTF-16 오프셋 `[from, to)`(빈·역전 범위 무시).
       - `@char <name> {re:/<pattern>/<flags>} [attrs]`(`scope: "line"`) · `@document <name> {re:/<pattern>/<flags>} [attrs]`(`scope: "document"`).
       - 별칭: `strong`→`bold`, `em`→`italic`, `del`→`strike`, `u`→`underline`, `fold`→`codeFold`, `Tooltip`/`tooltip`→`codeTip`, `content=`→`text=`.
     - **왕복 범위 (`writeFence` → `readFence`)**: 코드 본문에 원시 지시자 문법(`[!code ...]`, `@line`/`@char`/`@document`)이 들어 있지 않고 `line` 규칙이 줄 번호 비감소 순서이며 정규식 패턴에 불필요한 중복 `\/` 이스케이프나 원시 개행 문자(LF)가 없는 일반 코드 블록에 대해(한 줄 주석 특성상 원시 LF는 동일 의미의 `\n` 이스케이프로 직렬화됨), `writeFence`는 Shiki에 대응하는 무속성 줄 효과를 Shiki 표기로, 나머지 효과를 Monti 주석으로 직렬화하고(`document` 규칙은 선행 `line` 규칙 바로 뒤에 배치해 `[line 0, document, line 0]`까지 `rules` 순서를 보존), `readFence`는 `{re:/…/}` 내부의 `\/`만 토큰 단위로 `/`로 복원해(`\\/`의 리터럴 역슬래시를 훼손하지 않음) 다시 읽었을 때 `language`·`title`·`lineNumbers`·`meta`·`lines`·`rules`·`content`가 일치한다.
     - **`resolveCodeBlock(block)` 판별 규칙**:
       - `attrs.lines !== undefined || attrs.rules !== undefined`이거나 `content`에 마크(`CODE_TEXT_EFFECTS` 및 사이트 커스텀 마크 포함)가 하나라도 있으면 **이미 구조화된 블록**으로 보고 코드 텍스트를 `readFence`로 다시 파싱하지 않는다(따라서 코드 본문 안의 리터럴 `// [!code ++]` 등도 원문 그대로 보존되며 기존 사이트 마크도 유실되지 않는다).
       - 그 외(`attrs.title`·`attrs.lineNumbers`만 있거나 `attrs.meta`만 있는 일반 코드 블록 포함)에는 `readFence`로 주석 지시자와 `meta`를 해석한다.
       - 메타·속성 우선순위: 명시적 `attrs.title` > `meta`의 `title`; 명시적 `attrs.lineNumbers`(불리언) > `attrs.showLineNumbers` > `attrs.lnum` > `meta`의 `showLineNumbers`/`lnum`(`false`는 명시 해제).

4. **Shiki 듀얼 테마 하이라이터 (`highlight`)**
   - `MAX_HIGHLIGHT_CHARS = 100_000`, `MAX_HIGHLIGHT_LINE_CHARS = 1_000`.
   - `codeHighlighter(config?, { lazy?: boolean })`: `shiki/core` + `createJavaScriptRegexEngine({ forgiving: true })`로 라이트/다크 듀얼 테마(`config.themes`, 알 수 없는 테마는 기본값 폴백) 하이라이터를 생성한다. `lazy: false`(기본, 서버/RSC)는 `settings.languages`를 미리 불러오고, `lazy: true`(클라이언트/편집기)는 언어를 미리 불러오지 않고 `load(lang)` 호출 시 동적 import로 1개씩 불러온다.
   - **동시 중복 로드 방어**: `colorsOf`는 언어별 진행 중인 `load` 프로미스를 공유해 같은 언어에 동시 `load(lang)`가 여러 번 들어와도 `highlighter.loadLanguage`를 1회만 호출하며, 실패(`reject`)한 로드는 캐시에서 제거해 이후 재시도가 가능하게 유지한다.
   - `colorsOf`, `loadLanguage`, `languageName`, `knownLanguage`: `lines(code, language)`는 동기이며 미로드 언어·알 수 없는 언어·`MAX_HIGHLIGHT_CHARS` 초과 코드는 예외 없이 평문 토큰으로 폴백한다. 또한 Shiki에 `tokenizeMaxLineLength: MAX_HIGHLIGHT_LINE_CHARS + 1`을 전달해 정확히 `MAX_HIGHLIGHT_LINE_CHARS` 길이의 줄은 색칠하고 이를 초과하는 초대형 단일 줄은 블로킹 없이 즉시 평문 토큰으로 폴백하며 같은 블록의 나머지 정상 줄은 문법 색을 유지한다.

5. **코드 링크 해석 (`links`)**
   - `codeLineId(block, anchor)`: `[A-Za-z0-9_]` 외 모든 UTF-16 코드 단위(`~`, `-`, 고립 서로게이트 포함)를 `~<4자리소문자16진수>`로 이스케이프한 뒤 `--`로 이어 `` `code-${enc(block)}--${enc(anchor)}` ``를 반환한다(고립 서로게이트에서도 예외를 던지지 않으며 서로 다른 `(block, anchor)` 쌍 간 충돌 없는 단사 매핑).
   - `codeBlocksByRef(doc, options?: { blockLinks?: Readonly<Record<string, string>> })`: `MAX_DEPTH = 32` 깊이 상한 안에서 문서 트리의 모든 `codeBlock`(`codeExplorer`·`tabs`·`callout` 등 중첩 포함)과 그 `anchor` 범위를 `resolveCodeBlock`으로 수집한다. `options.blockLinks`(번역 상태 `translationStatus.get`의 `sourceBlockId → translatedBlockId` 매핑)가 주어지면 자체 속성(`Object.hasOwn`)만 읽어, 문서에 `sourceBlockId` 블록이 직접 존재하지 않고 대응 `translatedBlockId` 블록이 존재할 때만 `sourceBlockId`를 그 번역 블록으로 매핑한다(문서에 `sourceBlockId` 블록이 직접 있으면 항상 직접 ID가 우선한다).
   - `resolveCodeRef(blocks, ref)` · `brokenCodeRefs(doc, options?)`: `MAX_DEPTH = 32` 안에서 문서 전체의 `codeRef` 마크(`{ block, anchor }`)를 해석하고, 대상 블록이나 앵커가 없는 끊긴 링크 목록을 반환한다.

### 6.2 블로그 컴포넌트 (`@monti-cms/blocks/react` · `@monti-cms/blocks/styles.css`)

- **공개 export**:
  - `@monti-cms/blocks/react`의 `components`는 기존 10종 블록 + `marks` 2종(`tooltip`, `color`) + `codeMarks` 3종(`codeRef`, `codeTip`, `codeFold`) + 내장 `codeBlock` 오버라이드(`CodeBlock`) 총 **16키**를 제공한다(`RenderComponentsFor<typeof blocks, typeof marks>`와 `RenderComponentsFor<typeof blocks, readonly [...typeof marks, ...typeof codeMarks]>`를 모두 충족). `@monti-cms/blocks/admin`은 `./react`의 공용 export를 그대로 re-export한다.
  - 편의 re-export로 `codeRef`, `codeTip`, `codeFold`, `codeMarks`를 루트 `@monti-cms/blocks`와 동일 참조로 내보낸다.
  - 개별 컴포넌트 `CodeBlock`, `CodeRef`, 팩토리 `createCodeBlock(colors?, scope?, labels?)`, `createComponents({ code?: CodeColors; blockLinks?: Readonly<Record<string, string>>; scope?: string; labels?: BlockLabels })`를 내보낸다.
  - **SSR / RSC 직렬화 경계**: `createComponents({ code })`는 서버에서 `colors.lines(code, language)`를 동기 계산해 함수·하이라이터 인스턴스가 없는 순수 JSON 직렬화 가능 데이터(`CodeToken[][]` 및 정규화 코드 속성)만 클라이언트 상호작용 잎(`CopyButton`, `CodeFold`, `CodeTip`)에 넘기도록 분리한다. 하이드레이션 전 서버 HTML(`renderToStaticMarkup`)에 `--shiki-light` · `--shiki-dark` 토큰이 이미 포함되며, `components`만 바로 넘긴 클라이언트 렌더에서는 쓰인 언어만 지연 로드해 색칠하고 빠른 언어/소스 전환 및 언마운트 시 시퀀스 번호·취소 플래그로 이전 요청 결과가 최신 화면을 덮어쓰지 않도록 방어한다.
- **`CodeBlock` 디자인 및 동작**:
  - `10px` 둥근 프레임 + `1px` 테두리 + 종이보다 한 톤 짙은 바탕(`--monti-block-code-bg`, 라이트·다크 자동 대응). `<figure data-code-block={block.id} data-code-scope={scope}>`를 사용한다.
  - `title`이 있으면 상단에 `Folder` 아이콘 + `/` 경로 빵부스러기(파일명 굵게) 표시. 우상단 복사 버튼은 `resolveCodeBlock`이 추출한 지시자·UI 기호 없는 순수 코드만 클립보드에 복사한다.
  - 줄 번호(`lineNumbers`)가 켜져 있으면 줄마다 실제 1-based `data-line` 속성을 달아 접힌 구간 뒤에서도 번호가 밀리지 않는다.
  - 줄 효과 6종(`highlight`, `focus`, `plus`, `minus`, `warning`, `error`)과 `collapse`(`<details><summary>{첫 줄}</summary>{나머지 줄}</details>`, JS 없이 여닫힘), `anchor`(`data-anchor="id"`)를 그린다.
  - 글자 효과 6종(`bold`, `italic`, `strike`, `underline`, `codeFold` `...` 인라인 토글, `codeTip` 점선 밑줄 + 호버/포커스 `role="tooltip"` + `Escape` 닫힘 + 터치 기기용 번호 및 하단 `<ol aria-label="코드 주석">`)과 정규식 `rules`를 함께 적용한다.
  - `CodeExplorer` 내부(`.monti-block-explorer-main`)에서는 바깥 테두리·중복 제목 표시줄·중복 복사 버튼을 숨기고 Shiki 코드·줄 번호·효과만 자연스럽게 표시하며, `CodeExplorer`는 사이트 커스텀 `components.codeBlock` 오버라이드(`children`)를 그대로 유지하되 탐색기 복사 버튼만 `resolveCodeBlock`의 순수 코드를 복사한다.
- **`CodeRef` 디자인 및 동작**:
  - 본문 인라인 마크 `{ block, anchor }`로, 순수 링크 해석(`codeBlocksByRef`)과 동일한 우선순위를 따른다: 같은 `data-code-scope` 안에서 ① 먼저 `data-code-block === attrs.block`인 코드 블록을 찾고, ② 문서(DOM)에 그 블록이 없을 때만 `blockLinks`의 자체 속성(`Object.hasOwn(blockLinks, attrs.block)`)으로 치환한 블록 ID를 찾는다(안전한 DOM 속성 문자열 비교로 CSS 셀렉터 주입 차단 및 다중 `<MontiDoc />` 격리).
  - SSR/초기 마운트 시에는 트리거를 렌더해 하이드레이션 불일치를 피하고, 마운트 후 `useEffect`에서 대상 줄 존재 여부를 판정해 대상이 없는 끊긴 링크는 버튼 없이 일반 글자(`{children}`)로만 표시한다.
  - 대상 코드 줄이 현재 화면 안에 보이면 호버·포커스·클릭 시 페이지 스크롤 없이 해당 코드 블록의 연결된 줄을 강조(`data-focused`)하고 나머지 줄을 흐린다(`data-code-focus`).
  - 대상이 화면 밖에 있으면 데스크톱에서는 호버/포커스 시 연결된 줄 ±1줄 미리보기 팝오버와 `"코드 전체 보기"` 버튼을, 터치 기기(`hover: none` 또는 `pointer: coarse`)에서는 탭 시 하단 미리보기 대화상자(`role="dialog"`)와 `"닫기"`·`"코드 전체 보기"` 버튼을 띄운다. 데스크톱에서 트리거에 키보드 포커스가 있을 때 팝오버가 열리면 `Tab`으로 팝오버의 `"코드 전체 보기"` 버튼에 바로 들어갈 수 있고 `Shift+Tab`·`Escape`로 트리거로 돌아온다.
  - `"코드 전체 보기"`(또는 데스크톱 직접 클릭) 시 ① 감싼 `<details>` 접기를 모두 펼치고, ② 대상이 비활성 `Tabs` 패널이나 비활성 `CodeExplorer` 파일 패널(`[hidden]`) 안에 있으면 해당 패널에 `monti:reveal` 이벤트를 보내 React 상태로 패널을 활성화한 뒤 대상 줄로 스크롤하고 하단에 `"읽던 곳으로"` 복귀 버튼을 띄운다. 복귀 버튼은 `window`뿐 아니라 트리거를 감싼 내부 스크롤 컨테이너의 스크롤 위치도 함께 되돌린다.
  - `data-anchor` 속성은 `codeLineId`와 동일한 단사 이스케이프 토큰(공백 구분)을 사용해 줄바꿈·공백·특수문자가 들어간 앵커 ID도 분할되거나 오매칭되지 않도록 격리한다.
  - `CodeBlock`·`CodeRef` 어디에도 `dangerouslySetInnerHTML`을 쓰지 않고, 미리보기 줄도 텍스트·토큰 색을 읽은 안전한 React 노드로만 그려 코드 안의 HTML 문자열이 절대 실행되지 않는다.
  - `<MontiAdmin />`의 `codeBlock` 초안 및 `발행본 보기`는 3A단계에서 기존 TipTap `CodeView`를 유지하고 3B-1단계의 `SiteBlocks.codeEditor` 계약으로 통합 교체한다.

---

## 7. 3B-1단계: 어드민 GUI 코드 블록 편집기 (`@monti-cms/ui` · `@monti-cms/admin` · `@monti-cms/blocks/admin`)

**시각 디자인 및 아키텍처 기준 (2026-12-31 오너 확정)**:
- 옛 Monti(`17-code-tools`)의 검증된 코드 블록 GUI 인터랙션과 현재 `@monti-cms/ui` 디자인 시스템(`FloatingBar`, `FloatingCard`, `CommandList`, `DropdownMenu`, `Anchored`, `Input`, `Button`, `Switch`, `Tooltip`, `--monti-*` 토큰)을 결합한다.
- **순환 의존 없는 3계층 경계**:
  1. **`@monti-cms/ui`**: 순수 시각 부품(`CodeEditorFrame`, `CodeEditorArea`, `CodeNumber`, `CodeGround`, `CodeAside`)을 `packages/ui/styles/theme.css`의 기존 토큰만으로 제공한다(Shiki·TipTap·도메인 로직 금지, 공개 prop에 `className`/`style` 금지, `theme.css` 수정 없음, Storybook `:6007` 라이트·다크 스토리 포함).
  2. **`@monti-cms/admin`**: `shiki`나 `@monti-cms/blocks`를 import하지 않고 범용 호스트 계약(`SiteBlocks.codeEditor: EditorCodeBlockConfig`, `EditorMarkConfig.scope?: "prose" | "code" | "both"`, `codeBlock` 인라인 마크 보존 및 양방향 범위 격리, `prepare.mjs`의 `codeEditor` 자동 연결)만 제공한다. `codeEditor`를 넘기지 않은 어드민은 기존 경량 `CodeView`를 그대로 유지한다.
  3. **`@monti-cms/blocks/admin`**: `@monti-cms/blocks/code`의 지연 Shiki·규칙·줄 이동 엔진과 `@monti-cms/ui` 부품으로 `codeEditor`와 `createCodeEditor(config?: CodeBlockConfig)`를 구현해 내보내며, `editorMarks`에 `codeTip`(`scope: "code"`)·`codeFold`(`scope: "code"`)를 함께 등록한다.
  - **3B-1 등록 경로(→ 3B-2에서 완전 통합)**: 3B-2에서 `codeMarks`가 `marks`에 통합되어 `monti.config.ts`(`blocks, marks`)와 `monti.blocks.tsx` 2줄(`export * from "@monti-cms/blocks/admin"`)만으로 코드 블록 GUI 편집기·`codeTip`·`codeFold`·`codeRef` 시각 링크·발행 전 검사가 모두 자동 연결된다. 사이트가 의도적으로 기본 2종 마크(`[tooltip, color]`)만 등록한 경우에도 원시 펜스 `@char tooltip` 전환 시 미등록 마크 제외 폴백은 그대로 유지된다.

### 7.1 `@monti-cms/ui` 코드 편집기 부품

- **`CodeEditorFrame`**: `CodeBlock`과 같은 `rounded-around-2 border border-line bg-block` 상자(`data-slot="code-editor-frame"`). 상단 헤더 슬롯(`head`: 언어 이름 · 파일 이름 · 읽기 전용 복사 버튼)을 받으며, 파일 이름을 상자 위 탭으로 띄우지 않는다.
- **`CodeEditorArea`**: 왼쪽 줄 번호 칸(`gutter`: `CodeNumber` 행), 코드 뒤 배경 칸(`grounds`: `CodeGround` 행), 닫힌 접기 우측 요약 슬롯(`aside`: `CodeAside` 행), `picking` 상태(줄 번호 드래그 중 텍스트 캐럿 숨김), 그리고 실제 TipTap `<NodeViewContent<"code"> as="code" />` 편집 칸(`white-space: pre`, `overflow-x: auto`)으로 구성한다.
  - **정확한 24px 행 정렬 계약**: `editor.css`의 기존 `[data-monti-code] pre`(`white-space: pre-wrap; padding: 0.75rem`) 규칙은 기본 `CodeView`(`[data-slot="code-block"]`)에만 한정 적용하고, `CodeEditorArea` 내부 코드 줄·`CodeNumber`·`CodeGround`·`CodeAside`는 모두 고정 `24px`(`leading-6`) 단위로 맞춰 긴 한 줄(가로 스크롤)·빈 줄·접힌 줄에서도 줄 번호와 배경 행이 어긋나지 않고 이웃 선택 줄 사이에 흰 틈이 생기지 않게 한다.
  - 편집 칸 내부 스타일은 `[data-token]`의 `--shiki-light`/`dark:--shiki-dark`, `[data-code-hidden]` 숨김, `[data-effect]`·`[data-monti-mark]`(`bold`·`italic`·`strike`·`underline`·`codeTip` 점선 밑줄·`codeFold` 점선 테두리), `[data-code-wavy=warning|error]` 물결 밑줄을 기존 Monti 토큰으로 처리한다.
- **`CodeNumber` · `CodeGround` · `CodeAside`**:
  - `CodeNumber`: `24px` 행. 접기 토글(`▾`/`▸`), 열린 접기 세로선(`edge: "mid" | "end"`), `+`/`−` 표시, 줄 번호(`numbersOff`일 때 숫자는 숨기되 초안에서는 클릭·드래그 영역 유지), 선택(`picked`)·효과 톤 표시, `readOnly` 비인터랙티브 커서.
  - `CodeGround`: `24px` 행. `neutral`·`focus`·`dim`·`plus`·`minus`·`warning`·`error`·`picked` 톤을 라이트·다크 양쪽 4.5:1 이상 가독성을 유지하는 기존 Monti 시맨틱 토큰으로 칠한다.
  - `CodeAside`: 닫힌 접기의 첫 줄 오른쪽 끝에 `"접힌 N줄"` 버튼을 표시한다(클릭 시 편집기 로컬 펼침).

### 7.2 `@monti-cms/admin` 코드 블록 호스트 계약

- **공개 타입 (`@monti-cms/admin`)**:
  - `CodeDecoration`: `{ from: number; to: number; attrs: Readonly<Record<string, string>> }` (코드 블록 `textContent` 기준 0-based UTF-16 정수 오프셋).
  - `EditorCodeBlockProps`:
    - `block: Block`, `code: string`, `selection: { from: number; to: number } | null` (이 `codeBlock` 안의 선택, 밖이면 `null`), `activeMarks: Readonly<Record<string, Readonly<Record<string, unknown>> | true>>`, `allowedCodeMarks: readonly string[]` (현재 편집기에서 `codeBlock` 안에 허용·등록된 마크 타입 목록), `allowedProseMarks: readonly string[]` (현재 편집기에서 `codeBlock` 밖 문단에 허용·등록된 커스텀 마크 타입 목록), `body: EditorBodySession` (본문 전역 작업 손잡이)
    - `setAttrs: (patch: Readonly<Record<string, unknown>>) => boolean` (`!readOnly` 및 `changeCodeAttrs` 통과 시에만 반영, 비객체·프로토타입 키·함수·비유한 숫자·비문자열 `language`·잘못된 `mediaId`/`mediaIds` 거절 시 `false`·무변경)
    - `setCodeMark: (type: string, attrs?: Readonly<Record<string, unknown>> | null) => boolean`
    - `materialize: (next: { content: Inline[]; attrs: Readonly<Record<string, unknown>> }) => boolean` (원시 펜스 주석 블록의 첫 구조화 GUI 편집 시 깨끗한 `content`와 구조화 `attrs`를 **단일 ProseMirror 트랜잭션**으로 교체하고 1회 되돌리기로 원문 복구; `!readOnly`, `changeCodeAttrs(next.attrs)`, 그리고 `next.content`가 텍스트 인라인 배열이며 모든 마크가 `allowedCodeMarks` 및 Zod `fitsDefinition`을 통과할 때만 커밋하고 위반 시 `false`·무변경)
    - `setDecorations: (decorations: readonly CodeDecoration[], expected?: { code: string; language: string | null }) => void`
    - `renderMark?: (mark: Readonly<Record<string, unknown>> & { type: string }, children: ReactNode) => ReactNode` (읽기 전용 `CodeReader`가 코드 블록 안의 사이트 커스텀 마크를 `SiteFrame` 오류 경계 안에서 블로그 `components[mark.type]`으로 감싸 그릴 때 사용; 규칙 `codeFold`·`codeTip`과 사이트 마크가 공존해도 동일하게 동작)
    - `parentType: string | null` (직계 부모 블록 타입 — 예: `codeExplorer` 직계 자식이면 `"codeExplorer"`, 최상위면 `null`, `callout` 안이면 `"callout"`)
    - `readOnly: boolean`, `selected: boolean`, `children: ReactNode`
  - `EditorCodeBlockConfig`:
    - `Editor: ComponentType<EditorCodeBlockProps>`
    - `onTextEdit?: (edit: { before: string; from: number; to: number; inserted: string; attrs: Readonly<Record<string, unknown>> }) => Readonly<Record<string, unknown>> | null`
    - `onFirstMark?: (edit: { block: Block; allowedCodeMarks: readonly string[] }) => { content: Inline[]; attrs: Readonly<Record<string, unknown>> } | null` (마크가 없던 원시 펜스 `codeBlock`에 호스트 `FormattingToolbar`나 단축키 `⌘B` 등으로 처음 마크를 걸 때 호출; 반환한 `content`와 `attrs`를 `materialize`와 동일하게 검증해 같은 이력 단계에 병합하며, `null`·예외·무효 반환 시 격리해 마크만 유지)
  - `EditorMarkConfig.scope?: "prose" | "code" | "both"` (기본 `"prose"`).
- **`codeBlock` 인라인 마크 보존 · 양방향 범위 격리 · 스키마 안정성**:
  - `docToTiptap`과 `tiptapToDoc`은 `codeBlock`의 `content`에서 텍스트와 허용 마크(`bold`, `italic`, `strike`, `underline`, 등록된 `scope: "code" | "both"` 맞춤 마크, 알 수 없는 원형 보존 마크 `montiRawMark` — 단 `link`는 추가 속성이 있어도 제외)를 손실 없이 왕복한다(`hardBreak`는 `"\n"` 텍스트로, `footnoteRef` 등 비텍스트는 제외).
  - **양방향 범위 격리**:
    - TipTap `codeBlock` 노드는 `code: true`를 유지하면서 명시적 `marks` 허용 목록으로 `bold`, `italic`, `strike`, `underline`, 등록된 `scope: "code" | "both"` 맞춤 마크, `montiRawMark`만 허용한다.
    - 문단·제목·표 셀 등 일반 문단 블록의 `marks` 허용 목록 및 `pasteRules`/`transformPasted`에서 `scope: "code"` 마크(`codeTip`, `codeFold`)를 제외·제거해 **코드→문단 붙여넣기**로 코드 전용 마크가 문단에 들어가지 않게 차단한다.
    - **문단→코드 붙여넣기**에서는 허용 외 마크(`link`·`code`·`sup`·`sub`·`tooltip`·`color` 등)를 모두 제거한 평문(또는 코드 내부 복사 시 허용 코드 마크만)으로 삽입하고, **전체 `codeBlock` 붙여넣기**에서는 `codeBlock` 속성(`language`·`title`·`lineNumbers`·`lines`·`rules`)과 허용 코드 마크를 함께 보존한다.
    - `useFloatingTools`는 `editor.isActive("codeBlock")`를 빈 선택 `BodyMarkCard` 분기보다 **먼저** 확인한다: 코드 블록 안에서는 빈 선택 커서 카드(`BodyMarkCard`)를 띄우지 않고 코드 블록의 `FloatingBar`(`툴팁`·`글자 접기`)가 `codeTip`·`codeFold` 편집을 전담하며, 코드 안에서 글자를 선택했을 때(`!empty`)만 `FormattingToolbar`가 코드 허용 서식(`bold`·`italic`·`underline`·`strike`·지우개)만 표시한다. 문단 `FormattingToolbar`는 `scope === "code"` 마크를 숨긴다.
    - `setCodeMark(type, attrs)`는 `!readOnly`, 이 `codeBlock` 안의 유효한 선택(비어 있지 않은 범위 또는 커서 위 기존 해당 마크 범위), 허용 마크 종류(`bold|italic|strike|underline` 또는 `scope: "code" | "both"` 등록 마크), 그리고 맞춤 마크 시 `attrs === null`(제거) 또는 `isPlainPatch` + Zod `fitsDefinition` 통과를 모두 확인하고 실패 시 `false`를 반환한다.
    - `schemaKeyOf`는 등록된 마크의 `type`뿐 아니라 각 마크의 `scope`까지 포함해 `scope` 변경 시 툴바와 ProseMirror 스키마가 어긋나지 않게 갱신하며, 갱신 시 기존 `BodyEditor` 계약(`docs/refactor/admin.md` §3)에 따라 최신 미저장 초안 문서를 보존한다.
- **이력 병합 `onTextEdit` · 엄격한 데코레이션 화이트리스트 · 오류 폴백 · `readOnly`**:
  - ProseMirror `appendTransaction` 플러그인은 `tr.docChanged`가 참이고 `history$`(undo/redo)·`montiCodeSkipTrack`(`readOnly` 재적재·`materialize`) 메타가 없는 트랜잭션의 각 `ReplaceStep`을 **단계별로 순서대로** 중간 문서에 매핑하며, 단일 `codeBlock` 내부의 텍스트 변경만 `codeEditor.onTextEdit({ before, from, to, inserted, attrs })`로 전달한다(떨어진 두 편집을 하나의 넓은 범위로 합치지 않음). `onTextEdit` 호출은 `try/catch`로 격리하고 반환값은 `changeCodeAttrs`로 검증해 예외나 무효 패치가 발생해도 텍스트 편집은 깨지지 않으며 기존 속성을 보존한다. 유효한 패치는 추가 트랜잭션으로 같은 ProseMirror 이력 이벤트에 병합되어 **1회 `되돌리기`·`다시 실행`**으로 텍스트와 줄 효과·규칙이 함께 복구된다(중첩 `codeBlock`과 한글 IME 조합 포함).
  - 데코레이션 플러그인은 오프셋이 유한 정수(`Number.isInteger`)인 항목만 `[0, codeLength]`로 보정(`from >= to` 무시)하고, 허용 속성 키는 정확히 **`data-token`(`""`)**, **`data-effect`(`"bold"|"italic"|"strike"|"underline"|"codeTip"|"codeFold"`)**, **`data-code-hidden`(`""`)**, **`data-code-wavy`(`"warning"|"error"`)**, **`style`**(안전한 `--shiki-light`·`--shiki-dark` 색 값 및 `font-style`·`font-weight`·`text-decoration` 문법만 허용, `url(`/`javascript:`/`expression(`/`var(` 및 `data-block-id` 등 기타 `data-*` 전면 차단)만 통과시킨다. `setDecorations`는 전달 시점의 `expected` `{ code, language }`가 현재 블록 상태와 다르면 오래된 응답으로 폐기하고, 블록 삭제·교체·`SiteFrame` 오류 폴백 시 해당 블록의 장식을 즉시 비운다.
  - `발행본 보기`(`readOnly: true`)와 `SourceBlockPreview`(`BodyEditor readOnly`) 모두에서 `setAttrs`·`setCodeMark`·`materialize`는 `false`를 반환하고 `onTextEdit`는 절대 실행되지 않는다.
  - `SiteBlocks`, `MontiAdminProps`, `AdminApp`, `prepare.mjs`가 `codeEditor`를 named/default export(named 우선)로 자동 전달하며, `SiteFrame` 오류 경계 안에서 렌더해 예외·비동기 반환 시 기본 `CodeView`로 안전 폴백한다.

### 7.3 `@monti-cms/blocks/admin` GUI 코드 블록 편집기 (`codeEditor` · `createCodeEditor`)

- **상자 · 도구 행 · 중첩 규칙**:
  - `createCodeEditor(config?: CodeBlockConfig)`가 `codeBlockSettings(config)`로 사이트의 `languages`·`themes`·`tools`·`omitLineEffects`·`lineEffects`를 기본값에 합쳐 `EditorCodeBlockConfig`를 반환하고, 기본 `codeEditor = createCodeEditor()`를 함께 내보낸다.
  - 상단 헤더는 **A안(2027-01-01 오너 확정)**: 파일 이름(`title`, `parentType !== "codeExplorer"`)이 있으면 왼쪽에 아이콘 없이 파일명(초안에서 클릭 시 그 자리 인라인 편집, IME 가드·`Enter`/블러 저장·`Escape` 취소·버튼 초점 복귀)을 두고, 언어 표시 이름(`languageName`, 없으면 `"일반 텍스트"`, 초안에서 클릭 시 해당 위치에 `LanguagePicker` 바로 열림; `readOnly`에서는 복사 버튼 왼쪽에 정적 표시)은 파일명 유무와 관계없이 **항상 오른쪽 끝에 고정**해 여러 코드 블록의 언어 열과 아이콘 유무가 일관되게 정렬되도록 한다. `CodeExplorer` 내부에서는 `[data-slot="code-editor-frame"]`의 이중 테두리·모서리를 제거한다.
  - 초안(`!readOnly`)에서 포인터 호버·커서 진입·줄 선택·하위 팝오버 열림 동안 `@monti-cms/ui` `Anchored` 위에 `FloatingBar` 도구 행을 띄워 `CodeExplorer`의 `overflow: hidden`에 잘리지 않게 한다:
    - `언어`(`CommandList` 검색 팝오버: `"언어 찾기"`, `"일반 텍스트"`, 26종 + 사이트 언어의 이름·코드·`✓`, 목록 밖 언어도 현재 항목으로 안전 표시) · `파일 이름`(`parentType !== "codeExplorer"`, `Input` 1개 카드, IME 조합 가드 + `Enter`/포커스 아웃 반영)
    - `줄 번호` 토글 · `줄 효과`(`LineMenu`) · `정규식 규칙`(`RulesCard`, 개수 배지)
    - *(코드 안 글자 선택 또는 커서가 기존 `codeTip`/`codeFold` 위이고 해당 마크가 `allowedCodeMarks`에 등록된 경우)* `툴팁`(`codeTip`, `Input` 1개 카드, 빈 값 제출 시 제거, IME 가드) · `글자 접기`(`codeFold` 토글, 이미 걸려 있으면 `처음부터 펼치기` 토글 함께 표시)
    - `복사`(지시자 없는 순수 코드 복사 + 2초 체크 피드백)
  - 모든 하위 팝오버(`LanguagePicker`, `FilenameCard`, `LineMenu`, `RulesCard`, `CodeTipCard`)는 `Escape`로 닫히고 초점을 트리거(또는 편집기)로 돌려준다.
- **원시 펜스 주석 블록의 보존과 첫 구조화 편집**:
  - `attrs.lines === undefined && attrs.rules === undefined`이고 `block.content`에 마크(사이트 커스텀 `scope: "both"` 마크 포함)가 하나도 없는 블록만 원시 펜스 후보로 본다. 이미 마크가 있는 블록은 `materialize`로 `content`를 덮어쓰지 않고 `setAttrs`만 사용해 기존 사이트 마크를 그대로 보존한다.
  - 원시 펜스 블록(`// [!code ++]`, `meta: "lnum"` 등)은 초안에서 열기만 했을 때 문서를 수정하지 않고 원문과 `meta`를 그대로 보존하며, Shiki는 실제 TipTap 텍스트 오프셋에 맞춰 색칠한다. 복사 버튼은 `resolveCodeBlock(block).code`의 지시자 없는 순수 코드를 복사한다.
  - 이 블록에서 사용자가 GUI로 줄 효과·접기·규칙·코드 마크·`줄 번호`/`파일 이름` 토글(메타에 `lnum`/`title`이 있을 때 포함)을 처음 적용하면 `resolveCodeBlock(block)`으로 기존 펜스 지시자와 `meta` 옵션을 구조화한 뒤 사용자 변경을 합쳐 `materialize`로 **단일 트랜잭션** 반영한다:
    - 주석 지시자 줄이 제거될 때 사용자가 고른 원시 줄 범위 `[rawStart, rawEnd)`는 지시자 줄을 제외한 정제 코드 줄 인덱스 `[cleanStart, cleanEnd)`로 매핑하고(지시자 줄만 골랐으면 바로 다음 정제 코드 줄로 매핑), 글자 선택도 정제 텍스트의 대응 오프셋으로 매핑한다.
    - `resolveCodeBlock`이 생성한 마크 가운데 `allowedCodeMarks`에 없는 미등록 마크(예: 명시적 부분 구성 `[tooltip, color]`만 등록한 환경에서 `@char tooltip`으로 생성된 `codeTip`)는 서버 `validateDoc` 거절을 막기 위해 `materialize` 출력 `content`에 넣지 않고 제외한다(전체 `marks` 등록 환경에서는 그대로 보존).
    - 기존 `plus` 등 유효 효과는 유실되지 않고 `meta`의 `lnum`/`title`이 정리되며, 직후 **1회 `되돌리기`**로 원래 원시 펜스 텍스트와 `meta` 전체가 복구된다.
  - `발행본 보기`(`readOnly: true`)에서는 `resolveCodeBlock(block)` 기준으로 지시자가 빠진 코드·해석된 줄 효과·제목·줄 번호·접기를 블로그와 동일하게 표시한다.
- **줄 번호 선택 · `LineMenu` · 접기**:
  - 줄 번호 클릭·드래그·`Shift+클릭`·우클릭으로 줄을 고르면(이웃 줄 사이 흰 틈 없이 `picked` 표시) `LineMenu`가 열린다. 키보드 사용자는 코드 안에서 원하는 줄 범위를 텍스트 선택(또는 단일 줄 커서)한 뒤 도구 행의 `줄 효과` 버튼으로 같은 `LineMenu`를 열 수 있다.
  - `LineMenu`: `"N–M번째 줄 효과"` 머리말, 6종 줄 효과(`강조`·`초점`·`추가 (+)`·`삭제 (−)`·`경고`·`오류`, 사이트 `omitLineEffects`/`lineEffects` 반영) 체크 행(모두 걸림 `☑`, 일부 걸림 `– k/m`, 없음 `☐`), 구분선, 2줄 이상이면 `"이 줄들 접기"`(기존 접기와 교차하거나 시작 줄이 같으면 비활성화 + `"다른 접기와 겹침"`) 또는 기존 접기 범위면 `"접기 해제"` + `"처음부터 펼치기"` 토글.
  - 열린 접기는 줄 번호 앞 `▾` + 세로선(`mid`/`end`)으로 범위를 표시하고, 닫힌 접기는 첫 줄 오른쪽 끝에 `"접힌 N줄"`(`CodeAside`)을 표시하며 클릭 시 펼친다. 편집기에서 접기 열닫기는 로컬 UI 상태(문서 미변경)이며, 닫힌 접기 안에 커서가 들어가면 자동으로 펼쳐 편집을 막지 않는다.
- **정규식 규칙 카드 (`RulesCard`)**:
  - **목록 화면**: 규칙 행(`/pattern/` · `효과 · N곳 ›`), 구분선, `"+ 규칙 추가"`(코드 안 글자를 선택한 상태면 그 글자를 이스케이프해 초기 패턴으로 채우고 기본 효과는 **`글자 접기`**로 시작).
  - **편집 화면**: `"‹ 정규식 규칙"`, 실시간 적용 수(`"N곳에 적용"` 또는 오류 안내), `"찾을 글자"` 패턴 입력 + 플래그 토글(`i`·`m`·`u`), `"효과"` 6종(`굵게`·`기울임`·`취소선`·`밑줄`·`글자 접기`·`툴팁`), `글자 접기` 선택 시 `"처음부터 펼치기"` 토글, `툴팁` 선택 시 `"툴팁 글"` 입력(공백만 있거나 비어 있으면 차단), `"찾는 곳"`(`코드 전체` / `한 줄` + 줄 번호), `"규칙 지우기"`(해당 규칙 1건 제거, 1회 `되돌리기`로 복구 가능).
  - 규칙 검증은 `block.content`의 다른 사이트 마크와 무관하게 해당 규칙 자체(`CodeRuleShape` · `ruleRegex` · 한 줄 범위 `0 <= line < lineCount` · `codeTip` 비어 있지 않은 `text`)만 검사한다.
- **실시간 Shiki · 읽기 전용 상호작용 · XSS**:
  - 블록이 마운트되거나 언어가 바뀔 때 `@monti-cms/blocks/code`의 지연 하이라이터(`codeHighlighter(config, { lazy: true })`)로 해당 언어만 1회 로드(시퀀스 번호·언마운트 취소 가드 + `setDecorations`의 `{ code, language }` 검증)하고, Shiki 토큰 + `ruleRanges` 글자 효과 + 닫힌 접기 숨김 범위를 전달한다(`MAX_HIGHLIGHT_CHARS`·`MAX_HIGHLIGHT_LINE_CHARS` 상한 유지).
  - `발행본 보기`(`readOnly: true`)에서는 쓰기 컨트롤 없이 Shiki·제목·줄 번호·줄 효과·접기 열닫기·글자 접기(`codeFold` 클릭 펼침)·코드 툴팁(`codeTip` 호버/포커스 확인)·순수 코드 복사만 동작한다.
  - 모든 파일명·언어명·툴팁·규칙 패턴·오류 메시지는 React 텍스트 노드로만 출력하며 `dangerouslySetInnerHTML`을 사용하지 않는다.

---

## 8. 3B-2단계: 시각적 코드 링크 · `CodeRefCard` · 발행 전 끊긴 링크 검사 · `marks` 통합

**시각 디자인 및 아키텍처 기준 (2027-01-01 오너 확정)**:
- 본문과 코드 줄 사이의 연결(`codeRef` + `anchor`)을 원시 블록 ID/앵커 문자열 입력 없이 **2단계 시각적 선택(`CodeLinkBanner`)**으로 양방향 생성하고, 커서 카드(`CodeRefCard`)·초안 빨간 점선 깨짐 표시·발행 전 확인 대화창으로 완결한다.
- 3계층 경계(`@monti-cms/ui` 순수 시각 부품 · `@monti-cms/admin` 도메인 비의존 호스트 계약 · `@monti-cms/blocks/admin` 코드 링크 도메인)를 그대로 유지한다.

### 8.1 `@monti-cms/ui` 확장

- **`ModeBar`**: 선택적 `action?: { label: string; shortcut?: string; onClick: () => void }` prop을 추가해 키보드 본문 글자 선택 완료 시 `[연결 Enter] | [취소 Esc]`를 같은 반전 막대 안에 표시한다(`action` 버튼은 `onMouseDown={(e) => e.preventDefault()}`로 클릭 순간 본문 선택이 풀리지 않게 지키며 기존 호출부는 무변경).
- **`CodeEditorFrame` · `CodeNumber`**:
  - `CodeEditorFrame`은 HTML 속성 스프레드(`data-code-block`, `data-code-scope`)를 유지한다.
  - `CodeNumber`는 선택적 `linked?: boolean`(앵커가 걸린 줄의 미세한 표시)과 `pickable?: boolean`(본문→코드 연결 대기 중 키보드 `tabIndex={0}` 및 `Enter`/`Space` 선택 가능)을 지원한다.

### 8.2 `@monti-cms/admin` 본문 전역 작업 · 마크 확장 · 발행 전 경고 호스트 계약

`@monti-cms/admin`은 `codeRef`나 `@monti-cms/blocks`를 직접 알지 않고 아래 범용 계약만 제공한다:

- **`AtomicBodyEdit` · `EditorBodySession`** (`EditorMarkActionContext`, `EditorMarkCardProps`, `EditorCodeBlockProps.body`로 전달):
  - `scope: string` (`BodySurface` 인스턴스별 고유 `useId()` 스코프 — `.ma-editor-canvas`의 `data-code-scope`에 부착되어 번역 분할 화면의 원문 칸과 번역 칸, 다중 `BodyEditor` 간 DOM 탐색을 엄격히 격리한다).
  - `doc: Doc` (편집기 최신 초안 문서), `blockLinks?: Readonly<Record<string, string>>` (번역 글에서 `translationStatus`가 로드된 경우 `sourceId → translatedId` 매핑; 번역 글이면서 상태가 아직 미로드이면 `undefined`, 원문 글이면 `{}`).
  - `marksOf(type: string): readonly { from: number; to: number; attrs: Readonly<Record<string, unknown>> }[]`: 현재 ProseMirror 문서에서 해당 커스텀 마크 타입이 걸린 모든 정확한 범위를 반환한다(굵게 등 중첩 서식으로 쪼개진 단일 연결을 중복 카운트하지 않고 정확히 제외할 수 있게 한다).
  - `applyEdit(edit: AtomicBodyEdit): boolean`: 선택적 `codeBlocks?: readonly { id: string; attrs: Attrs; content?: Inline[] }[]`와 선택적 `mark?: { type: string; from: number; to: number; attrs: Attrs | null }`를 **독립된 단일 ProseMirror 트랜잭션(`closeHistory`로 앞선 타이핑 이력과 분리)**으로 반영한다(1회 `되돌리기`로 블록과 마크가 함께 복구).
    - **사전 검증 및 원자 거절**: `readOnly`, 편집기 언마운트/파괴, 없는 `codeBlock.id`, `codeBlocks` 내 중복 `id`, `changeCodeAttrs`/`materialize` 규칙 위반(프로토타입 키 포함), 비정수/범위 밖/`from >= to`/코드 블록과 겹치거나 마크 가능한 문단 텍스트가 없는 문단 마크 범위, 미등록 마크, `attrs` 스키마 위반(프로토타입 키 포함) 중 하나라도 있으면 아무 변경 없이 `false`를 반환한다.
    - **위치 불변성**: `mark`를 먼저 반영한 뒤 `codeBlocks`는 각 항목 적용 직전 `tr.doc`에서 `id` 위치를 다시 조회해(또는 문서 위치 내림차순으로) 갱신하므로 본문 앞쪽 원시 펜스 블록이 `materialize`되어 길이가 바뀌어도 뒤쪽 중첩 `codeBlock`과 본문 마크 위치가 어긋나지 않는다. `codeBlocks`에 `content`가 포함된 경우 `SKIP_CODE_TRACK` 메타를 설정해 `onTextEdit` 중복 호출을 막는다.
  - `revealBlock(blockId: string, detail?: Readonly<Record<string, unknown>>): boolean`: 현재 `BodyEditor`의 `editor.view.dom` 범위 안에서만 `[data-block-id="<blockId>"]` 요소를 찾고, 그 안쪽 `[data-slot="code-editor-frame"]`(없으면 블록 래퍼 자체)에서 버블링 `CustomEvent("monti:reveal", { bubbles: true, detail })`을 발신한다.
    - **중첩 조상 펼침 규약**: `monti:reveal`을 받는 `CodeWriter`와 어드민 컨테이너(`CodeExplorerEditor`·`TabsEditor`·`CollapsibleEditor`)는 `stopPropagation()`을 호출하지 않고 각자 자신의 접기·패널을 동기 개방해 다중 중첩(닫힌 `collapse` 줄 접기 → 비활성 `CodeExplorer` 파일 → 비활성 `Tabs` → 닫힌 `Collapsible`)이 한 번에 모두 열린다.
    - **원시 펜스 줄 좌표 및 스크롤 순서**: `CodeWriter`는 `detail`의 정제 코드 범위 `{ start, end }`를 화면 줄 범위(`screenLines`, 원시 펜스 지시자 줄 포함 좌표)로 변환해 닫힌 `collapse`를 열고 해당 화면 줄을 강조하며, 이벤트 전파로 컨테이너와 줄이 열린 뒤 다음 프레임(`requestAnimationFrame`)에 `CodeWriter`가 변환한 대상 화면 줄(`[data-line="<screenStart+1>"]`, 범위가 없으면 블록 요소 자체)을 `scrollIntoView({ block: "center" })`로 스크롤한다(번역 분할 화면 반대편 `SourcePane`은 건드리지 않는다).
  - `mode` · `startMode` · `endMode`:
    - `kind: "pick-target"`: `{ kind: "pick-target", token: string, range: { from: number; to: number }, label: string, cancelLabel?: string, onCancel?: () => void }`.
    - `kind: "pick-prose"`: `{ kind: "pick-prose", label: string, actionLabel?: string, cancelLabel?: string, onPick: (range: { from: number; to: number }) => void, onCancel?: () => void }`.
      - 마우스 드래그 또는 더블클릭 뗌(`mouseup` 후 브라우저 선택 반영 시점): 코드 블록 밖의 비어 있지 않고 공백 전용이 아니며 코드 블록을 가로지르지 않는 유효 문단 선택이 있으면 즉시 `onPick`을 호출하고 모드를 종료한다.
      - 키보드 선택(`Shift+Arrow`): 선택 변화마다 즉시 확정하지 않고 유효 문단 선택이 있는 동안 `ModeBar`의 `action` 버튼(`연결 Enter`, `onMouseDown` 기본 동작 차단으로 선택 유지)과 `Enter`(IME 조합 중 무시)로 확정한다. 코드 블록 안 클릭·선택, 코드 블록을 가로지르는 선택, 빈 클릭은 무시한다.
    - **수명 · 오래된 상태 차단 · 상호 배타**: 두 모드 모두 활성 동안 `FormattingToolbar`·`BodyMarkCard`·`BlockTools`·`TableTools`·`CustomTools`를 숨기고 판 아래 가운데(`TranslationFrame` 분할/단일 양쪽 + 단독 `BodyEditor` 폴백)에 `ModeBar`를 띄우며 `Escape`·`취소`로 문서 무변경 종료 및 본문 초점 복귀한다. **모드 중 어떤 `tr.docChanged`(타이핑·붙여넣기·되돌리기·플러그인 문서 교체)가 발생하거나**, 번역 블록 연결(`linking`) 진입·`readOnly` 전환·글 전환이 일어나면 오래된 줄 번호·속성·범위 커밋을 막기 위해 모드를 즉시 자동 취소한다(원인 트랜잭션 자체의 편집은 그대로 유지되며 추가 링크 마크나 앵커는 기록되지 않는다).
- **`EditorMarkConfig<TAttrs>` 확장**:
  - `available?: (site: SiteBlocks) => boolean`: 툴바·`더 보기` 표시 여부 동적 판별(`try/catch` 격리, 기본 `true`).
  - `onAction?: (ctx: EditorMarkActionContext<TAttrs>) => void`: 서식 막대(`FormattingToolbar`)와 `더 보기`(`MoreMarks`) 양쪽에서 이 마크 단추를 눌렀을 때 기본 편집 카드 대신 실행한다(동기 예외와 반환 Promise 거절을 모두 격리하며, `onAction`이 있으면 자동 폼이나 `Editor`가 없어도 `canAdd`가 참이다).
  - `Card?: ComponentType<EditorMarkCardProps<TAttrs>>`: 초안 커서가 이 마크 위에 있을 때 `BodyMarkCard`의 기본 `MarkCard` 대신 렌더한다(`SiteFrame` 격리, 예외/비동기 시 기본 `MarkCard` 폴백). `Card`가 있으면 `hasCard`는 자동 참이며, 카드가 닫히거나 언마운트된 뒤 늦게 호출된 쓰기 콜백은 무시/`false` 반환한다.
  - `DraftView?: ComponentType<EditorMarkDraftViewProps<TAttrs>>`: 초안(`!readOnly`) 본문에서 `CustomMarkView`가 `<SiteMark>` 대신 사용하는 인라인 편집 래퍼(`SiteFrame` 격리, 예외/비동기 시 평문 폴백).
  - `ReadView?: ComponentType<EditorMarkReadViewProps<TAttrs>>`: 읽기 전용(`readOnly: true`, `발행본 보기` 및 `SourcePane`) 본문에서 `CustomMarkView`가 `blockLinks`와 `scope`를 함께 전달받아 렌더링하는 래퍼(`SiteFrame` 격리, 예외/비동기 시 `<SiteMark>` 폴백).
  - `diagnose?: (ctx: { doc: Doc; blockLinks?: Readonly<Record<string, string>>; blockLinksLoaded: boolean }) => readonly BodyDiagnostic[]`: 초안 문서 진단을 반환한다(`try/catch` 격리; 반환값이 배열이 아니거나 항목의 `id`·`label`이 비어 있는 문자열이 아닌 잘못된 항목은 폐기하며 모든 문구는 React 평문 텍스트로만 표시).
    - `useEditorStatusBar`가 이를 `확인할 일`에 포함해 클릭 시 해당 `blockId` 블록으로 이동한다.
    - `EditorPage`의 `발행` · `변경 발행` · `지금 시각으로 다시 발행`이 공유하는 발행 경계는 **① `busy()`·업로드 대기(`holdForUploads`) → ② 필수 필드 검사(`validateForPublish`) → ③ 번역 상태 로딩 대기(`isTranslation && status === undefined`이면 상태 조회 완료를 기다린 뒤 진단) → ④ `warnOnPublish: true` 진단 확인** 순서로 실행한다.
    - 경고가 있으면 즉시 API를 호출하지 않고 현재 `draft.body`·`blockLinks` 스냅샷과 함께 `@monti-cms/ui` `ConfirmDialog`를 연다(`돌아가서 확인` → 대화창 닫고 첫 문제 블록으로 이동).
    - `"그대로 발행"`(또는 초기 경고 0건)으로 `session.publish` 큐에 진입한 뒤에도 **실제 차례가 와서 `ensureSaved()`를 실행하기 직전**, 현재 `core.state().draft.body`와 `blockLinks`를 확인 시점 스냅샷과 대조한다. 대기 중 초안이나 `blockLinks`가 바뀌었으면 최신 상태로 재진단해 `warnOnPublish` 경고가 남아 있거나 새로 생겼으면 발행을 중단하고 최신 경고로 `ConfirmDialog`를 다시 열어 확인하지 않은 초안이 발행되지 않게 막는다. 본문이 없는 `EntrySideEditor`(`body: false`)는 본문 진단 없이 기존 발행 경로를 그대로 탄다.

### 8.3 `@monti-cms/blocks/code` · `@monti-cms/blocks/admin` 시각적 코드 링크 · `CodeRefCard` · 발행 전 검사

- **순수 앵커 관리 헬퍼 (`packages/blocks/src/code/anchors.ts`, `@monti-cms/blocks/code` export · Stryker 변이 검사 대상)**:
  - `nextAnchorId(effects, reserved?: Iterable<string>)`: 기존 `effects`의 `anchor` ID와 `reserved`(문서 안 `codeRef`가 여전히 가리키는 끊긴 앵커 ID 포함) 모두와 겹치지 않는 가장 작은 `c1`, `c2`, `c3`, ...를 반환해, 줄 삭제로 끊긴 기존 `codeRef`가 새 줄에 우연히 재연결되는 사고를 원천 차단한다.
  - `ensureAnchor(effects, range, reserved?: Iterable<string>)`: 정확히 같은 `[start, end)`의 기존 `anchor`가 있으면 그 ID를 재사용하고, 없으면 `nextAnchorId(effects, reserved)`로 새 `anchor`를 추가한 `{ id, lines }`를 반환한다.
  - `removeAnchor(effects, id)`: 지정 `id`의 `anchor`만 제거한 새 `LineEffect[]`를 반환한다(다른 앵커와 줄 효과 보존).
- **본문 → 코드 연결 (`editorMarks.codeRef.onAction` · `CodeRefCard` `다시 연결`)**:
  - `createCodeEditor(config)`는 `WeakMap<EditorCodeBlockConfig, CodeBlockSettings>`에 설정을 보관하고 `editorMarks.codeRef.available(site)`가 `settings.tools.links`를 확인한다. 따라서 `createCodeEditor({ tools: { links: false } })` 설정 시 `LineMenu`의 `"본문 글자와 연결"`, `FormattingToolbar`·`더 보기`의 `코드 연결` 단추, 그리고 `CodeRefCard`의 `다시 연결` 버튼이 모두 숨겨진다(`코드로 이동`과 `연결 해제`는 기존 연결 확인·정리를 위해 유지).
  - `코드 연결`(`Code2`) 단추를 누르면 `body.startMode({ kind: "pick-target", token: "code-line", range, label: "연결할 코드 줄을 선택하세요" })`로 진입한다.
  - `CodeWriter`(`settings.tools.links !== false`)는 `body.mode?.token === "code-line"` 동안 `CodeNumber`를 `pickable` 상태로 표시하고, 줄 번호 클릭·드래그·`Shift+클릭` 또는 키보드 `CodeNumber` `Enter`/`Space`로 줄을 고르면 `ensureAnchor`(문서의 기존 `codeRef`가 해당 블록에 예약한 ID를 `reserved`로 전달, 원시 펜스면 `materialize`로 정제 줄 매핑) + `codeRef` 적용(+ `다시 연결` 시 이전 미참조 `anchor` 정리 — 같은 `codeBlock` 안 재연결은 단일 `codeBlocks` 항목으로 합산)을 **단일 `body.applyEdit` 트랜잭션**으로 커밋한다(1회 되돌리기).
- **코드 → 본문 연결 (`LineMenu` `"본문 글자와 연결"`)**:
  - `settings.tools.links`가 참이고 `codeRef`가 등록되어 있으면 `LineMenu` 하단 구분선 아래에 `"본문 글자와 연결"` 항목을 둔다.
  - 클릭 시 `body.startMode({ kind: "pick-prose", label: "연결할 본문 글자를 선택하세요", actionLabel: "연결", onPick })`로 진입하고, 마우스 드래그/더블클릭 뗌 또는 키보드 `Shift+Arrow` 후 `Enter` / `ModeBar` `연결` 버튼으로 본문 글자를 고르면 동일하게 **단일 `body.applyEdit` 트랜잭션**으로 앵커 추가(또는 재사용)와 `codeRef` 마크를 함께 커밋한다(1회 되돌리기).
- **초안 `CodeRefDraftView` · `CodeRefCard` · `발행본 보기` `CodeRefReadView` & `CodeReader`**:
  - `CodeRefDraftView`: `<span data-code-ref="valid" | "broken">`으로 편집 가능한 인라인 텍스트를 유지한다(블로그 `<button>`으로 감싸지 않아 커서·입력을 방해하지 않음). `codeBlocksByRef(doc, { blockLinks })`로 대상 블록과 앵커를 실시간 판별해(문서 기준 `WeakMap` 메모이제이션) 끊긴 링크는 **빨간 점선 밑줄**(`data-code-ref="broken"`)로 표시한다.
  - `CodeRefCard`: `@monti-cms/ui` `FloatingBar`로 구성한다.
    - 유효 연결: `[Code2] [파일명 또는 언어 · N–M번째 줄] | [코드로 이동] [다시 연결] [연결 해제]`. `코드로 이동`은 `body.revealBlock(resolved.block, { start, end })`로 닫힌 `Collapsible`·비활성 `Tabs`·비활성 `CodeExplorer` 파일·닫힌 `collapse`를 문서 변경 없이 모두 펼치고 대상 줄로 스크롤해 잠깐 강조한다.
    - 끊긴 연결: `[경고 색 아이콘] [끊긴 코드 연결] | [다시 연결] [연결 해제]`.
    - `연결 해제`: `body.marksOf("codeRef")`로 제외 범위를 뺀 다른 `codeRef`가 같은 대상 `(resolved.block, anchor)`(번역 `blockLinks` 포함)를 참조하는지 확인하고, 참조가 없을 때만 구조화된 대상 `codeBlock`의 미참조 `anchor`도 같은 단일 트랜잭션에서 함께 제거한다(1회 되돌리기). 참고로 `FormattingToolbar`의 일반 `서식 지우기`(`clearFormat`)는 기존 계약대로 문단 마크만 지우고 `codeBlock`의 `anchor`는 건드리지 않는다(문단에 `codeRef`가 남지 않으므로 끊긴 링크가 발생하지 않음).
  - `CodeRefReadView` & `CodeReader`(`readOnly: true`, `발행본 보기` 및 `SourcePane`):
    - `CodeRefReadView`는 블로그 `<CodeRef blockLinks={blockLinks} scope={scope}>`를 렌더링해 번역 `blockLinks`와 `BodyEditor`별 `scope` 격리를 보장한다.
    - `CodeReader`는 `CodeEditorFrame`에 `data-code-block={block.id}`와 `data-code-scope={body.scope}`를 붙이고, 닫힌 `collapse` 내부 줄도 DOM에서 제거하지 않고 `data-code-hidden=""`으로 숨긴 채 모든 줄에 `data-line`과 `nameToken` 이스케이프 `data-anchor`를 부착한다. 블로그 `CodeRef`의 `revealLines`도 숨긴 조상 `[hidden]`뿐 아니라 대상 줄 요소(`data-code-hidden` 포함) 자체에서도 버블링 `monti:reveal`을 발신하고 펼침이 일어난 뒤 다음 프레임에 스크롤하도록 맞춘다. `CodeReader`가 `monti:reveal`을 받으면 대상 줄이 속한 닫힌 `collapse`를 로컬로 펼쳐(`stopPropagation()` 없이) 블로그 `CodeRef`의 미리보기·이동·복귀·끊긴 링크 일반 글자 폴백이 닫힌 접기와 중복 블록 ID 분할 화면에서도 정확히 동작한다.
- **발행 전 끊긴 코드 링크 검사 (`editorMarks.codeRef.diagnose`)**:
  - `blockLinksLoaded === false`(번역 상태 조회 중)이면 `확인할 일`에서는 오경고를 막기 위해 빈 배열을 반환한다(발행 경계는 번역 상태 조회가 완료될 때까지 기다린 뒤 진단한다).
  - 그 외에는 문단·표 셀의 인라인 배열을 순회하며 **연속된 동일 `{ type: "codeRef", block, anchor }` 런(run)을 1건**으로 집계한다(굵게 등 중첩 서식으로 조각이 나뉜 단일 연결은 1건으로, 같은 문단 안이라도 연결되지 않은 글자를 사이에 두고 떨어진 별개 두 연결은 2건으로 계산한다). 끊긴 런마다 `label: "끊긴 코드 연결"`, `tone: "warning"`, `blockId`, `warnOnPublish: true`를 반환한다(파일명·앵커의 HTML 문자열은 평문 텍스트로만 표시).
