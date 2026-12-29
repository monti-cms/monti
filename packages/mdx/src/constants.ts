/** 변환하지 못한 MDX 원문을 담은 `codeBlock`의 `attrs.language`. */
export const KEPT = "monti-mdx-kept";

/** 원시 HTML 원문을 담은 `codeBlock`의 `attrs.language`. */
export const KEPT_HTML = "monti-html-kept";

/** `core`의 `validate-doc.ts`와 같은 최대 블록 중첩 단계. 최상위 블록이 1단계다. */
export const MAX_BLOCK_DEPTH = 32;

/** PostgreSQL `integer`의 최댓값. `@monti-cms/transfer`가 크기 · 치수 · `maxBytes`에 허용하는 상한이다. */
export const MAX_INTEGER = 2_147_483_647;

/** 프런트매터와 속성 값의 최대 중첩 단계. 바깥 객체가 1단계다. */
export const MAX_VALUE_DEPTH = 64;

/** 글 하나의 표들이 담는 칸의 최대 수. 머리글에 맞춰 채운 빈칸도 센다. */
export const MAX_TABLE_CELLS = 1_000_000;

/** `.mdx` 원문 하나의 기본 크기 상한(1 MiB). */
export const DEFAULT_MAX_BYTES = 1_048_576;
