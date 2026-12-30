import type { BlockDefinition, MarkDefinition } from "@monti-cms/core";
import type { RenderComponents } from "@monti-cms/render";
import { createContext, useContext } from "react";
import type { EditorBlockComponents } from "./editor-block-view.ts";

/** 사이트가 `monti.config.ts`와 `<MontiDoc />`에 주는 것과 같은 맞춤 블록 · 마크 정의와 컴포넌트, 편집기 전용 컴포넌트. */
export interface SiteBlocks {
	blocks?: readonly BlockDefinition[];
	marks?: readonly MarkDefinition[];
	components?: RenderComponents;
	editorComponents?: EditorBlockComponents;
}

export const SiteBlocksContext = createContext<SiteBlocks>({});

export const useSiteBlocks = (): SiteBlocks => useContext(SiteBlocksContext);
