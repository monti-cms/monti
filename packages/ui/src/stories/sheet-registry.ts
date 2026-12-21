/// <reference types="vite/client" />
// 모음 시트(Foundations · Components · Editor · Translation · AI)가 같이 쓰는 스토리 파일 목록과, 파일마다 시트에 그리는 방식.
// 스토리 파일이 새로 생기면 저절로 실리고, 어느 시트에 실릴지는 스토리 제목의 첫 마디가 정한다.
// Overview/Screens는 관리 화면을 이어 붙인 그림이고, WorkspaceShell은 화면 전체의 쌓임을 시험하며 대화상자를 여는 장면이라 싣지 않는다.
import type { SheetMode, StoryModule } from "./sheet-kit.tsx";

export const ALL_STORY_MODULES = import.meta.glob<StoryModule>(
	[
		"../components/ui/*.stories.tsx",
		"../primitives/*.stories.tsx",
		"../patterns/*.stories.tsx",
		"!../patterns/screens.stories.tsx",
		"!../patterns/workspace-shell.stories.tsx",
	],
	{ eager: true },
);

const SURFACES: SheetMode = { kind: "surfaces" };
const STACK: SheetMode = { kind: "stack" };

/**
 * 스토리 파일 이름마다 그리는 방식. 칸 색이 바탕을 따라 바뀌는 부품은 세 바탕 위에, 떠 있는 판은 열린 채로,
 * 화면 높이를 쓰는 틀은 잘라 담는다. 여기 없는 파일은 스토리마다 한 칸.
 */
export const SHEET_MODES: Record<string, SheetMode> = {
	button: SURFACES,
	"split-button": SURFACES,
	input: SURFACES,
	"secret-input": SURFACES,
	textarea: SURFACES,
	field: SURFACES,
	chip: SURFACES,
	"locale-badge": SURFACES,
	"status-dot": SURFACES,
	kbd: SURFACES,
	"segmented-control": SURFACES,
	checkbox: SURFACES,
	"radio-group": SURFACES,
	switch: SURFACES,
	"search-input": SURFACES,
	controls: SURFACES,
	table: STACK,
	"block-handle": STACK,
	"command-list": STACK,
	"floating-bar": STACK,
	"editor-blocks": STACK,
	"table-grips": STACK,
	"footnote-list": STACK,
	"editor-topbar": STACK,
	"source-split": STACK,
	"source-margin": { kind: "both", stack: true, height: "h-80", open: ["OutdatedOpen"] },
	"translation-summary": SURFACES,
	"source-diff": SURFACES,
	"field-source": SURFACES,
	"removed-source-popover": { kind: "overlay", height: "h-80" },
	select: { kind: "both", height: "h-56", open: ["Default"] },
	"multi-select": { kind: "both", height: "h-64", open: ["Default", "Small", "Invalid"] },
	"dropdown-menu": { kind: "overlay", height: "h-80" },
	popover: { kind: "overlay", height: "h-56" },
	dialog: { kind: "overlay", height: "h-160", wide: true },
	"confirm-dialog": { kind: "overlay", height: "h-72" },
	tooltip: { kind: "overlay", height: "h-32" },
	suggestion: { kind: "overlay", height: "h-96", wide: true },
	"model-menu": { kind: "overlay", height: "h-112", wide: true },
	"locale-menu": { kind: "overlay", height: "h-112", wide: true },
	"page-shell": { kind: "page", height: "h-160" },
	"editor-shell": { kind: "page", height: "h-160" },
	"tile-grid": STACK,
	"source-marks": STACK,
};
