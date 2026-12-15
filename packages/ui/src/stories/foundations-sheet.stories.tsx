import type { Meta, StoryObj } from "@storybook/react-vite";
import { grid3, Section, SheetPage, StorySheet } from "./sheet-kit.tsx";
import { ALL_STORY_MODULES, SHEET_MODES } from "./sheet-registry.ts";

// 기초 시트: 세 바탕(frame · block · popover)과 제목이 Foundations/로 시작하는 스토리를 한 장에 늘어놓는다.
// 밝게 · 어둡게 두 장으로 견준다. 상태를 더하려면 시트가 아니라 그 부품의 스토리에 더한다.
const meta: Meta = {
	title: "Overview/Foundations",
	// 시트는 두 장(밝게·어둡게)으로 견주는 그림이라 부품 문서 쪽을 만들지 않는다.
	tags: ["!autodocs"],
	parameters: { layout: "padded" },
};
export default meta;

/** 사이드바 차례(.storybook의 storySort)와 같다. */
const ORDER = ["Brand", "MontiMotion", "Icon"];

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
		<SheetPage title="기초" note="세 바탕과 브랜드 · 모션 · 아이콘.">
			<Section title="바탕">
				<Surfaces />
			</Section>
			<StorySheet modules={ALL_STORY_MODULES} modes={SHEET_MODES} prefix="Foundations/" order={ORDER} />
		</SheetPage>
	);
}

export const Light: StoryObj = { name: "밝게", render: Sheet, globals: { theme: "light" } };
export const Dark: StoryObj = { name: "어둡게", render: Sheet, globals: { theme: "dark" } };
