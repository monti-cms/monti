# 확장 블록 · 마크 데이터 계약 인수 조건

[`docs/refactor/blocks.md`](../../refactor/blocks.md)의 1단계 순수 데이터 계약(`@monti-cms/blocks`) 인수 조건이다.

| 영역 | 하는 일 | 주요 경계 · 거절 |
|---|---|---|
| 묶음 · 상수 (`blocks`, `marks`, `CALLOUT_TONES`, `COLOR_NAMES`) | 10종 블록 정의(`callout`, `tabs`, `tab`, `columns`, `column`, `collapsible`, `codeExplorer`, `math`, `mermaid`, `chart`), 5종 마크 정의(`tooltip`, `color`, `codeRef`, `codeTip`, `codeFold`), 허용 값 상수를 일반 npm 패키지로 내보내고 화면 컴포넌트 칸 없이 순수 데이터 계약만 유지한다 | 허용되지 않은 정의 키(옛 `Site`·`Editor`·`Icon` 등) 금지, 공개 상수·묶음·정의 객체·`children` 배열 동결(`Object.isFrozen`) |
| 문서 검증 (`validateDoc` 연동) | 10종 블록과 5종 마크를 포함한 유효한 문서를 `@monti-cms/core`의 `validateDoc`으로 통과시킨다(예약 속성 `mediaId`·`mediaIds` 및 하위 블록 포함) | 허용 목록 밖의 `tone`·`color`·`background`(프로토타입 키 포함) 거절, `color`의 둘 다 비움 거절, 필수 속성 누락·타입 불일치·빈 `tooltip.text`·`codeRef`·`codeTip`·`codeFold` 잘못된 속성 거절, `children`·`holds` 위반 거절 |
| 생태계 호환 (`@monti-cms/mdx`, `@monti-cms/render`, 확장) | `@monti-cms/mdx` 지원 경계 내 기본 JSX 문법 왕복, `@monti-cms/render`의 `RenderComponentsFor` 필수 커스텀 키 15개·`attrs` 타입 추론, 개별 정의의 `attrs` 확장 검증이 동작한다 | JSX 태그명 충돌·`kept` 잔류 없음, 불리언(`true`/`false`) 속성 타입 보존, 확장 스키마의 잘못된 값 거절 |

---

## 1. 묶음 · 상수 및 순수 데이터 계약

### 핵심 요구사항

<details>
<summary><strong><code>BLK-PKG-1</code></strong> 전체 블록 10종과 마크 5종, 상수 목록을 빠짐없이 제공하고 각 정의에는 데이터 계약 항목만 담는다</summary>

- **전제**: `@monti-cms/blocks`의 개별 정의(`callout`, `tabs`, `tab`, `columns`, `column`, `collapsible`, `codeExplorer`, `math`, `mermaid`, `chart`, `tooltip`, `color`, `codeRef`, `codeTip`, `codeFold`), 묶음(`blocks`, `marks`), 상수(`CALLOUT_TONES`, `COLOR_NAMES`)가 준비되어 있다
- **행동**: 묶음, 상수, 각 정의 객체의 키 목록을 확인한다
- **결과**:
  - `BLK-PKG-1.1` `blocks`가 10개 블록 정의(`callout`, `tabs`, `tab`, `columns`, `column`, `collapsible`, `codeExplorer`, `math`, `mermaid`, `chart`)를 개별 export와 동일한 참조로 순서대로 담는다
  - `BLK-PKG-1.2` `marks`가 5개 마크 정의(`tooltip`, `color`, `codeRef`, `codeTip`, `codeFold`)를 개별 export와 동일한 참조로 순서대로 담는다
  - `BLK-PKG-1.3` `CALLOUT_TONES`가 `["note", "tip", "info", "warning", "danger"]`, `COLOR_NAMES`가 `["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"]`이다
  - `BLK-PKG-1.4` 모든 블록 정의 객체는 `type`, `holds`, `children`, `attrs` 외의 키를 갖지 않으며, 모든 마크 정의 객체는 `type`, `attrs` 외의 키를 갖지 않는다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-PKG-2</code></strong> 공개 상수, 묶음 배열, 각 정의 객체와 자식 허용 목록은 실행 중 바꿀 수 없다</summary>

- **전제**: `@monti-cms/blocks`의 `CALLOUT_TONES`, `COLOR_NAMES`, `blocks`, `marks`가 준비되어 있다
- **행동**: 공개 상수, 묶음, 각 정의 객체와 `children` 배열의 동결 상태를 확인한다
- **결과**:
  - `BLK-PKG-2.1` `CALLOUT_TONES`, `COLOR_NAMES`, `blocks`, `marks`가 모두 `Object.isFrozen` 참이다
  - `BLK-PKG-2.2` `blocks`와 `marks`에 담긴 모든 정의 객체와 각 블록의 `children` 배열이 모두 `Object.isFrozen` 참이다

</details>

---

## 2. 문서 검증 계약 (`validateDoc` 연동)

### 핵심 요구사항

<details>
<summary><strong><code>BLK-VAL-1</code></strong> 10종 블록과 5종 마크의 허용 속성과 구조를 모두 사용한 정상 문서는 문서 검증을 통과한다</summary>

- **전제**: 아래 정상 사례를 모두 담은 `Doc`이 있다

  | 대상 | 정상 사례 |
  |---|---|
  | `callout` | 5종 톤(`note`..`danger`)·`title`·예약 속성 `mediaId`(유효 UUID)·`mediaIds`(유효 UUID 배열)를 쓰고 일반 문단 자식을 둔 블록, 속성 없는 블록 |
  | `tabs` · `tab` | `defaultValue`를 쓴 `tabs`와 속성 없는 `tabs`; 일반 `label`과 빈 문자열 `label`을 쓰고 각각 일반 문단 자식을 둔 `tab` |
  | `columns` · `column` | `widths`를 쓴 `columns`와 속성 없는 `columns`; 일반 문단 자식을 둔 `column` |
  | `collapsible` | `title`·`defaultOpen: true`·`defaultOpen: false`를 쓰고 일반 문단 자식을 둔 블록, 속성 없는 블록 |
  | `codeExplorer` | `open`을 쓴 블록과 속성 없는 블록(모두 `codeBlock` 자식 포함) |
  | `math` · `mermaid` · `chart` | 각각 일반 문자열 `source`와 빈 문자열 `source`를 쓴 블록 |
  | `tooltip` | 비어 있지 않은 `text`를 쓴 마크 |
  | `color` | 8종 색 이름(`gray`..`pink`)을 `color`와 `background`에 모두 사용해 `color`만 지정, `background`만 지정, 둘 다 지정한 마크 |
  | `codeRef` | 비어 있지 않은 `block`과 `anchor`를 쓴 마크 |
  | `codeTip` | 비어 있지 않은 `text`를 쓴 마크 |
  | `codeFold` | `open: true`를 쓴 마크와 속성 없는 마크 |

- **행동**: `validateDoc(doc, { blocks, marks })`를 실행한다
- **결과**:
  - `BLK-VAL-1.1` 반환된 문제 목록이 빈 배열이다

</details>

### 경계 · 방어 검증

<details>
<summary><strong><code>BLK-VAL-2</code></strong> `callout` 톤과 `color` 마크에 허용 목록 밖의 값이나 프로토타입 속성 이름을 넣거나 색을 둘 다 비우면 거절한다</summary>

- **전제**: `callout`의 `tone`에 `"unknown"`, `"__proto__"`, `"toString"`을 넣은 블록 3개와, 문단 텍스트에 `color` 마크로 `{ color: "black" }`, `{ background: "constructor" }`, `{}`(색과 배경 모두 생략)를 붙인 `Doc`이 있다
- **행동**: `validateDoc(doc, { blocks, marks })`를 실행한다
- **결과**:
  - `BLK-VAL-2.1` 잘못된 `callout.attrs.tone` 3건이 모두 각 `callout` 블록의 `attrs` 경로 문제로 보고된다
  - `BLK-VAL-2.2` 잘못된 `color`·`background` 2건과 둘 다 비운 `color` 마크 1건이 모두 각 마크 경로 문제로 보고된다

</details>

<details>
<summary><strong><code>BLK-VAL-3</code></strong> 필수 속성이 빠지거나 타입이 어긋난 블록과 마크는 거절한다</summary>

- **전제**: 아래 잘못된 속성 사례를 모두 담은 `Doc`이 있다

  | 대상 | 잘못된 속성 사례 (총 블록 14건 · 마크 10건) |
  |---|---|
  | `tab` | `label` 누락, `label` 숫자 값 (2건) |
  | `math` · `mermaid` · `chart` | 각각 `source` 누락, `source` 숫자 값 (6건) |
  | `collapsible` | `defaultOpen` 문자열 `"true"`, `title` 숫자 값 (2건) |
  | `callout` · `tabs` · `columns` · `codeExplorer` | 각각 `title`, `defaultValue`, `widths`, `open`에 숫자 값 (4건) |
  | `tooltip` | `text` 누락, 빈 문자열 `""`, 숫자 값 (3건) |
  | `codeRef` | `block` 빈 문자열, `anchor` 누락, `anchor` 빈 문자열 (3건) |
  | `codeTip` | `text` 누락, 빈 문자열 `""` (2건) |
  | `codeFold` | `open: false`, `open: "true"` (2건) |

- **행동**: `validateDoc(doc, { blocks, marks })`를 실행한다
- **결과**:
  - `BLK-VAL-3.1` 잘못된 블록 속성 14건이 모두 각 블록의 `attrs` 경로 문제로 보고된다
  - `BLK-VAL-3.2` 잘못된 마크 10건(`tooltip` 3건, `codeRef` 3건, `codeTip` 2건, `codeFold` 2건)이 모두 각 마크 경로 문제로 보고된다

</details>

<details>
<summary><strong><code>BLK-VAL-4</code></strong> 자식 허용 목록과 콘텐츠 보유 규칙을 어긴 블록 구조는 거절한다</summary>

- **전제**: 아래 구조 위반 사례를 모두 담은 `Doc`이 있다

  | 위반 유형 | 대상과 사례 |
  |---|---|
  | 허용되지 않은 자식 | `tabs`, `columns`, `codeExplorer`의 `children`에 각각 `paragraph` 블록 배치 (3건) |
  | `holds: "blocks"`에 `content` 배치 | `callout`, `tabs`, `tab`, `columns`, `column`, `collapsible`, `codeExplorer`에 각각 `content` 추가 (7건) |
  | `holds: "nothing"`에 `content`·`children` 배치 | `math`, `mermaid`, `chart`에 각각 `content` 1건과 `children` 1건 추가 (6건) |

- **행동**: `validateDoc(doc, { blocks, marks })`를 실행한다
- **결과**:
  - `BLK-VAL-4.1` `tabs`·`columns`·`codeExplorer`의 허용되지 않은 자식 블록 3건이 모두 해당 자식 블록 경로 문제로 보고된다
  - `BLK-VAL-4.2` `holds: "blocks"` 7종 블록에 `content`를 넣은 7건이 모두 각 블록의 `content` 경로 문제로 보고된다
  - `BLK-VAL-4.3` `holds: "nothing"` 3종 블록에 `content` 또는 `children`을 넣은 6건이 모두 각 블록의 `content`·`children` 경로 문제로 보고된다

</details>

---

## 3. 렌더러 · MDX 생태계 호환성

### 핵심 요구사항

<details>
<summary><strong><code>BLK-INT-1</code></strong> `@monti-cms/mdx` 지원 경계 내의 10종 블록과 5종 마크 문서를 직렬화하고 다시 읽어도 정규화 이후 구조와 속성 타입이 그대로 유지된다</summary>

- **전제**: NUL 문자 없이 기본 `maxBytes`·중첩 깊이 상한 안에 있는 유효한 `Doc`에 `callout`(톤·제목), `tabs`+`tab`(`defaultValue`, `label`), `columns`+`column`(`widths`), `collapsible`(`defaultOpen: true` 1건 및 `defaultOpen: false` 1건), `codeExplorer`(`open`, `codeBlock` 자식), `math`, `mermaid`, `chart` 블록과 `tooltip`·`color`·`codeRef`·`codeTip`·`codeFold`(`open: true` 1건 및 속성 없음 1건) 마크가 모두 들어 있다
- **행동**: `toMdx(doc)`로 직렬화한 문자열을 `readMarkdown(mdx, { blocks, marks })`로 다시 읽고 `validateDoc(result.doc, { blocks, marks })`를 실행한다
- **결과**:
  - `BLK-INT-1.1` `result.kept`가 빈 배열이다
  - `BLK-INT-1.2` `validateDoc(result.doc, { blocks, marks })`가 빈 배열을 반환한다
  - `BLK-INT-1.3` 블록 `id`를 제외한 정규화 비교에서 10종 블록의 `type`·계층·`attrs`(`collapsible.attrs.defaultOpen`의 `true`와 `false` 불리언 포함)와 5종 마크(`tooltip`·`color`·`codeRef`·`codeTip`·`codeFold`) 속성이 원래 문서와 일치한다

</details>

<details>
<summary><strong><code>BLK-INT-2</code></strong> `@monti-cms/render`의 `RenderComponentsFor`에 `blocks`와 `marks`를 넘기면 10종 블록과 5종 마크의 키와 속성 타입이 정확히 추론된다</summary>

- **전제**: `@monti-cms/blocks`의 `blocks`·`marks`와 `@monti-cms/render`의 `RenderComponentsFor` 타입이 준비되어 있다
- **행동**: `RenderComponentsFor<typeof blocks, typeof marks>`를 충족하는 컴포넌트 맵과 필수 커스텀 키·각 `attrs` 타입 동등성 검사를 선언해 확인한다
- **결과**:
  - `BLK-INT-2.1` `RenderComponentsFor<typeof blocks, typeof marks>`의 필수 커스텀 키가 정확히 10종 블록과 5종 마크 15개이고, `callout`(`tone?: CalloutTone; title?: string`), `tabs`(`defaultValue?: string`), `tab`(`label: string`), `columns`(`widths?: string`), `column`(`Record<string, unknown>`), `collapsible`(`title?: string; defaultOpen?: boolean`), `codeExplorer`(`open?: string`), `math`·`mermaid`·`chart`(`source: string`), `tooltip`(`text: string`), `color`(`color?: ColorName; background?: ColorName`), `codeRef`(`block: string; anchor: string`), `codeTip`(`text: string`), `codeFold`(`open?: true`)의 `attrs` 타입이 정확히 추론된다

</details>

<details>
<summary><strong><code>BLK-INT-3</code></strong> 개별 정의의 `attrs` 스키마를 확장해 새 블록 정의를 만들어도 문서 검증과 함께 동작한다</summary>

- **전제**: `callout` 정의를 복사해 `callout.attrs.extend({ badge: z.string().optional() })`로 확장한 블록 정의와, 문자열 `badge`를 가진 `callout` 블록과 숫자 `badge`를 가진 `callout` 블록을 함께 담은 `Doc`이 있다
- **행동**: 확장한 `callout` 정의를 넘겨 `validateDoc(doc, { blocks: [extendedCallout] })`를 실행한다
- **결과**:
  - `BLK-INT-3.1` 문자열 `badge`를 가진 `callout` 블록에서는 문제가 보고되지 않는다
  - `BLK-INT-3.2` 숫자 `badge`를 가진 `callout` 블록의 `attrs` 경로에서만 문제가 보고된다

</details>
