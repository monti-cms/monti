# `@monti-cms/blocks` 설계

상태: 1단계(순수 데이터 계약) 설계 초안 (2026-12-30).

## 1. 책임과 경계

`@monti-cms/blocks`는 블로그·기술 문서에서 자주 쓰는 확장 블록 10종과 인라인 마크 2종의 **순수 데이터 계약(`BlockDefinition` · `MarkDefinition`)**을 제공하는 일반 npm 패키지다.

- **일반 npm 직접 import**: 예전의 복사 레지스트리(`monti add`, `registry.json`, `blocks/` 폴더)는 폐기한다. 리팩토링된 Monti는 데이터 계약(`@monti-cms/blocks`)과 사이트 렌더링(`@monti-cms/render`의 `<MontiDoc components={...} />`)이 분리되어 있으므로, 사이트는 필요한 정의만 `monti.config.ts`에 직접 import해 등록하고 화면 표현은 `<MontiDoc components={...} />`로 자유롭게 구현한다.
- **데이터 계약만 포함**: 블록·서식 정의에는 `@monti-cms/core`의 `BlockDefinition` · `MarkDefinition` 데이터 키(`type`, `holds`, `children`, `attrs` / `type`, `attrs`)만 둔다. 옛 화면·편집기·파서 칸(`Site`, `Editor`, `Icon`, `label`, `menu`, `fields`, `starter`, `check`, `fence`, `translate`, `description`)과 `TODO(refactor)` 주석은 모두 제거한다.
- **프레임워크·UI 무관 순수 패키지**: `sideEffects: false`로 유지하며 런타임 의존성은 `zod`만 둔다. `@monti-cms/core`는 `peerDependencies`(타입 참조)로만 연결한다. `react`, `react-dom`, `next`, `katex`, `mermaid`, `@monti-cms/admin`, `@monti-cms/ui`를 런타임에서 import하지 않는다.
- **1단계 범위 밖 (후속 작업)**:
  - 기존 `core/code` 이관(Shiki 문법 색칠, 언어·테마 처리, 줄 강조·집중·접기·글자 효과·코드 줄 참조).
  - 비-스키마 순수 유틸리티(`chart` DSL 파서, `columns` 너비 파서, `codeExplorer` 파일 트리 빌더).
  - 선택적 사이트/편집기 스타터 React 컴포넌트.
  - 코드 펜스(```` ```mermaid ```` 등)는 `@monti-cms/mdx`에서 별도 펜스 매핑 없이 표준 `codeBlock`으로 왕복하며, 블록 계약으로 등록된 `math`·`mermaid`·`chart`는 JSX(`<Math source="..." />`) 또는 지시자(`::math{source="..."}`)로 왕복한다.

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

모든 개별 정의는 `@monti-cms/core`의 `BlockDefinition`을 충족하면서 리터럴 `type`과 구체적 Zod `attrs` 스키마 타입을 보존한다(예: 각 정의에서 리터럴 좁힘 + `satisfies BlockDefinition`, 묶음에 `as const`). 덕분에 `@monti-cms/render`의 `RenderComponentsFor<typeof blocks, typeof marks>`가 필수 커스텀 키 12개와 각 `attrs` 타입(`column`은 `Record<string, unknown>`)을 정확히 추론한다.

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

### 2.3 마크 정의 2종 (`MarkDefinition`)

모든 개별 마크 정의도 `@monti-cms/core`의 `MarkDefinition`을 충족하면서 리터럴 `type`과 구체적 Zod `attrs` 스키마 타입을 보존한다.

| export | `type` | `attrs` (Zod 스키마) |
|---|---|---|
| `tooltip` | `"tooltip"` | `z.object({ text: z.string().min(1) })` |
| `color` | `"color"` | `z.object({ color: z.enum(COLOR_NAMES).optional(), background: z.enum(COLOR_NAMES).optional() }).refine((v) => v.color !== undefined || v.background !== undefined, "글자 색(color)이나 배경 색(background) 중 하나 이상이 있어야 합니다.")` |

### 2.4 묶음 내보내기

- `blocks`: `[callout, tabs, tab, columns, column, collapsible, codeExplorer, math, mermaid, chart] as const` (`readonly BlockDefinition[]` 충족)
- `marks`: `[tooltip, color] as const` (`readonly MarkDefinition[]` 충족)

### 2.5 불변성 · 확장성 · 생태계 호환 규칙

- **공유 상수 불변성**: 공개 상수 배열(`CALLOUT_TONES`, `COLOR_NAMES`), 묶음 배열(`blocks`, `marks`), 각 정의 객체와 `children` 배열은 `Object.freeze`로 동결해 실행 중 변이를 차단한다.
- **예약 속성 및 확장 호환**: `attrs` 스키마는 `z.strictObject`가 아닌 `z.object`를 사용한다. `@monti-cms/core`의 `validateDoc`이 모든 블록에서 허용하는 예약 속성(`mediaId`, `mediaIds`)과 충돌하지 않으며, 소비자가 `{ ...callout, attrs: callout.attrs.extend({ ... }) }` 형태로 손쉽게 속성을 확장할 수 있다.
- **MDX 왕복 호환**: 10종 블록과 2종 마크의 `type`은 서로 및 내장 `<File>`과 PascalCase JSX 태그명이 충돌하지 않는다. `@monti-cms/mdx`가 지원하는 입력 경계(NUL 없음, 기본 `maxBytes`·중첩 깊이 상한 이내) 안에서 기본 JSX 문법(`toMdx` → `readMarkdown(..., { blocks, marks })`)으로 왕복하면 `kept`가 남지 않고 정규화 이후 의미 구조(블록 `type`·계층·`collapsible.defaultOpen`의 `true`/`false` 불리언을 포함한 속성·마크 속성)가 보존된다(블록 `id` 재발급, 빈 `attrs` 생략, 빈 `children: []` 보완 등 MDX 정규화 규칙은 `docs/refactor/mdx.md`를 따른다).
- **렌더러 타입 호환**: `RenderComponentsFor<typeof blocks, typeof marks>`에 넘기면 필수 커스텀 키가 정확히 10종 블록 + 2종 마크(12개)로 추론되고 각 `attrs`의 입력 타입(`CalloutTone`, `ColorName`, `boolean`, `string`, `column`은 `Record<string, unknown>`)이 정확히 추론된다.

---

## 3. 패키지 품질 · 의존 규칙

- `packages/blocks/src/`에 소스를 두고 `package.json`의 `exports`는 `".": "./src/index.ts"` 단일 진입점으로 노출한다.
- 루트 `package.json`의 `test`, `typecheck`, `lint:deps`, `lint:unused`, `lint:dup`과 `.github/workflows/ci.yml`의 억제 주석 검사 대상에 `@monti-cms/blocks`를 포함한다.
- `biome.json`에서 프로덕션 소스의 `react`, `react-dom`, `next`, `katex`, `mermaid`, `@monti-cms/admin`, `@monti-cms/ui` import를 금지한다.
- `.dependency-cruiser.cjs`로 순환 의존과 프로덕션→테스트 헬퍼 참조를 차단하고, `knip.jsonc`·`.jscpd.json`·`stryker.config.mjs`·`vitest.config.ts`를 다른 관리 패키지와 같은 기준으로 둔다.
