/// <reference types="vite/client" />
import type { Meta, StoryObj } from "@storybook/react-vite";
import { grid3, Section, type SheetMode, SheetPage, StorySheet } from "../stories/sheet-kit.tsx";

// 기초 부품 시트: components/ui와 primitives의 스토리를 모두 불러와 한 장에 늘어놓는다. 밝게 · 어둡게 두 장으로 견준다.
// 바뀐 곳을 찾을 때 이 두 장만 전후로 찍어 비교한다. 조합 부품은 Overview/PatternSheet에 있다.
// 스토리 파일이 새로 생기면 저절로 실린다. 상태를 더하려면 시트가 아니라 그 부품의 스토리에 더한다.
// ContextMenu는 우클릭한 자리에 열려서 시트에서는 닫힌 채로만 보인다. 열린 판은 DropdownMenu와 같은 판이다.
const meta: Meta = {
	title: "Overview/ComponentSheet",
	// 시트는 두 장(밝게·어둡게)으로 견주는 그림이라 부품 문서 쪽을 만들지 않는다.
	tags: ["!autodocs"],
	parameters: { layout: "padded" },
};
export default meta;

const MODULES = import.meta.glob(
	["../components/ui/*.stories.tsx", "./*.stories.tsx", "!./component-sheet.stories.tsx"],
	{
		eager: true,
	},
);

const SURFACES: SheetMode = { kind: "surfaces" };

/** 칸 색이 바탕을 따라 바뀌는 부품은 세 바탕 위에, 떠 있는 판은 열린 채로. 나머지는 스토리마다 한 칸. */
const MODES: Record<string, SheetMode> = {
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
	select: { kind: "both", height: "h-56", open: ["Default"] },
	table: { kind: "stack" },
	"multi-select": { kind: "both", height: "h-64", open: ["Default", "Small", "Invalid"] },
	"dropdown-menu": { kind: "overlay", height: "h-80" },
	popover: { kind: "overlay", height: "h-56" },
};

function Surfaces() {
	const surfaces = [
		{ surface: "frame", look: "bg-frame", title: "frame 틀", caption: "앱 바탕 · Monti 창" },
		{ surface: "block", look: "bg-block", title: "block 흰 판", caption: "목록 · 편집이 놓이는 판" },
		{
			surface: "popover",
			look: "bg-popover shadow-float",
			title: "popover 떠 있는 판",
			caption: "메뉴 · 선택 목록 · 알림",
		},
	] as const;
	return (
		<div className={grid3}>
			{surfaces.map(({ surface, look, title, caption }) => (
				<div key={surface} data-monti-surface={surface} className={`rounded-block p-4 ${look}`}>
					<strong>{title}</strong>
					<div className="text-ink-soft text-type-caption">{caption}</div>
				</div>
			))}
		</div>
	);
}

function Sheet() {
	return (
		<SheetPage
			title="기초 부품"
			note="components/ui와 primitives의 모든 스토리. 칸 부품은 세 바탕 위에, 떠 있는 판은 열린 채로."
		>
			<Section title="바탕">
				<Surfaces />
			</Section>
			<StorySheet modules={MODULES as never} modes={MODES} />
		</SheetPage>
	);
}

export const Light: StoryObj = { name: "밝게", render: Sheet, globals: { theme: "light" } };
export const Dark: StoryObj = { name: "어둡게", render: Sheet, globals: { theme: "dark" } };
