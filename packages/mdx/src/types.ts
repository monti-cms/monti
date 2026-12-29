import type { BlockDefinition, Doc, MarkDefinition } from "@monti-cms/core";

/** 커스텀 블록 · 마크 · 외부 파일을 쓰는 문법. */
export type MdxSyntax = "jsx" | "directive";

/** 변환하지 못해 원문 그대로 보존한 블록 하나. */
export interface KeptBlock {
	blockId: string;
	kind: "mdx" | "html";
	/** `<Component ...>`나 `:::directive`의 이름. 없으면 `null`이다. */
	name: string | null;
	raw: string;
}

export interface ReadMarkdownOptions {
	/** `false`면 JSX · 표현식 · ESM이 없는 일반 Markdown으로 읽는다(기본: `true`). */
	mdx?: boolean;
	/** 사이트의 커스텀 블록. JSX 태그와 지시자로 읽는다. */
	blocks?: readonly BlockDefinition[];
	/** 사이트의 커스텀 마크. JSX 태그와 텍스트 지시자로 읽는다. */
	marks?: readonly MarkDefinition[];
	/** 입력 크기 상한 바이트(기본: 1 MiB). */
	maxBytes?: number;
}

export interface ReadMarkdownResult {
	doc: Doc;
	frontmatter: Record<string, unknown>;
	kept: KeptBlock[];
}

export interface ToMdxOptions {
	/** 문서 맨 앞에 YAML로 쓸 값. 비어 있으면 쓰지 않는다. */
	frontmatter?: Record<string, unknown>;
	/** 미디어의 주소. 없으면 `media:<id>`로 쓴다. */
	mediaUrl?: (id: string) => string;
	/** 커스텀 블록 · 마크 · 외부 파일의 문법(기본: `"jsx"`). */
	syntax?: MdxSyntax;
}

export interface MdxFormatOptions {
	/** 파일 하나의 읽기 크기 상한 바이트(기본: 메타데이터 JSON 50 MiB, `.mdx` 1 MiB). */
	maxBytes?: number;
	/** 커스텀 블록 · 마크 · 외부 파일을 쓰는 문법(기본: `"jsx"`). 읽을 때는 둘 다 알아본다. */
	syntax?: MdxSyntax;
}
