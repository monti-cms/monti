/// <reference types="vite/client" />
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type SheetMode, SheetPage, StorySheet } from "../stories/sheet-kit.tsx";

// 패턴 시트: patterns의 스토리를 모두 불러와 한 장에 늘어놓는다. 밝게 · 어둡게 두 장으로 견준다.
// 기초 부품은 Overview/ComponentSheet에 있다. 스토리 파일이 새로 생기면 저절로 실린다.
// Screens는 관리 화면을 이어 붙인 그림이라 싣지 않는다.
const meta: Meta = {
	title: "Overview/PatternSheet",
	// 시트는 두 장(밝게·어둡게)으로 견주는 그림이라 부품 문서 쪽을 만들지 않는다.
	tags: ["!autodocs"],
	parameters: { layout: "padded" },
};
export default meta;

const MODULES = import.meta.glob(["./*.stories.tsx", "!./pattern-sheet.stories.tsx", "!./screens.stories.tsx"], {
	eager: true,
});

/** 칸 색이 바탕을 따라 바뀌는 부품은 세 바탕 위에, 떠 있는 판은 열린 채로, 화면 높이를 쓰는 틀은 잘라 담는다. */
const MODES: Record<string, SheetMode> = {
	"search-input": { kind: "surfaces" },
	controls: { kind: "surfaces" },
	dialog: { kind: "overlay", height: "h-80" },
	"confirm-dialog": { kind: "overlay", height: "h-72" },
	tooltip: { kind: "overlay", height: "h-32" },
	suggestion: { kind: "overlay", height: "h-96" },
	"model-menu": { kind: "overlay", height: "h-112", wide: true },
	"page-shell": { kind: "page", height: "h-160" },
};

function Sheet() {
	return (
		<SheetPage title="패턴" note="patterns의 모든 스토리. 떠 있는 판은 열린 채로.">
			<StorySheet modules={MODULES as never} modes={MODES} />
		</SheetPage>
	);
}

export const Light: StoryObj = { name: "밝게", render: Sheet, globals: { theme: "light" } };
export const Dark: StoryObj = { name: "어둡게", render: Sheet, globals: { theme: "dark" } };
