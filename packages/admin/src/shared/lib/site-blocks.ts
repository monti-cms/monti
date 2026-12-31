import { createContext, useContext } from "react";
import type { EditorMarkConfigs } from "./editor-marks.ts";
import type { SiteParts } from "./site-parts.ts";

/** 사이트가 관리자에 준 맞춤 블록 · 마크 한 벌: 정의와 컴포넌트(`SiteParts`), 마크마다의 단추와 카드. */
export interface SiteBlocks extends SiteParts {
	editorMarks?: EditorMarkConfigs;
}

export const SiteBlocksContext = createContext<SiteBlocks>({});

export const useSiteBlocks = (): SiteBlocks => useContext(SiteBlocksContext);
