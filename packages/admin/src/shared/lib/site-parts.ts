import type { BlockDefinition, MarkDefinition } from "@monti-cms/core";
import type { RenderComponents } from "@monti-cms/render";
import type { EditorBlockComponents } from "./editor-block-view.ts";
import type { EditorCodeBlockConfig } from "./editor-code-block.ts";

/** 사이트가 `monti.config.ts`와 `<MontiDoc />`에 주는 것과 같은 맞춤 블록 · 마크 정의와 컴포넌트, 편집기에서만 쓰는 컴포넌트. */
export interface SiteParts {
	blocks?: readonly BlockDefinition[];
	marks?: readonly MarkDefinition[];
	components?: RenderComponents;
	editorComponents?: EditorBlockComponents;
	codeEditor?: EditorCodeBlockConfig;
}
