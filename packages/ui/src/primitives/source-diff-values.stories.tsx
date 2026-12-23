import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SourceDiffMedia, SourceDiffTags, SourceDiffValue, SourceMedia, SourceTags } from "./source-diff-values.tsx";

const IMAGE =
	"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36'><rect width='36' height='36' fill='%23c9b8a6'/></svg>";

const meta = {
	title: "Translation/SourceDiffValues",
	tags: ["autodocs"],
	component: SourceDiffTags,
	args: {
		before: [
			{ key: "security", label: "보안" },
			{ key: "api", label: "API" },
			{ key: "old", label: "관리자" },
		],
		after: [
			{ key: "security", label: "보안" },
			{ key: "api", label: "API" },
			{ key: "new", label: "처음 쓰는 사람" },
		],
	},
	decorators: [
		(Story) => (
			<div data-monti-surface="popover" className="w-88 rounded-around-3 bg-popover p-3 shadow-float">
				<div className="rounded-control border border-line-soft bg-fill px-3 py-2.5">
					<Story />
				</div>
			</div>
		),
	],
} satisfies Meta<typeof SourceDiffTags>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 태그 비교: 한 칩 묶음에 남은 값 · 지운 값 · 더한 값을 섞는다. 줄 이름 · 테두리 · `+` `−`가 없다. */
export const Tags: Story = {
	name: "태그 · 한 묶음",
	play: async ({ canvas, canvasElement }) => {
		const removed = canvas.getByText("관리자").closest('[data-slot="source-chip"]') as HTMLElement;
		const added = canvas.getByText("처음 쓰는 사람").closest('[data-slot="source-chip"]') as HTMLElement;
		await expect(removed.dataset.change).toBe("removed");
		await expect(added.dataset.change).toBe("added");
		// 값마다 한 번만, 지운 값은 제자리에서 더한 값 앞에 선다.
		const chips = [...canvasElement.querySelectorAll('[data-slot="source-chip"]')];
		await expect(chips.map((chip) => chip.textContent)).toEqual(["보안", "API", "관리자", "처음 쓰는 사람"]);
		await expect(chips.map((chip) => getComputedStyle(chip).borderTopWidth)).toEqual(chips.map(() => "0px"));
		const cloud = canvasElement.querySelector('[data-slot="source-diff-tags"]') as HTMLElement;
		await expect(getComputedStyle(cloud).backgroundColor).toBe("rgba(0, 0, 0, 0)");
		await expect(canvasElement.textContent).not.toMatch(/[+−]|원문/);
	},
};

export const TagsEmpty: Story = {
	name: "태그 · 없던 값을 더함",
	args: { before: [], after: [{ key: "api", label: "API" }], empty: "없음" },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("API").closest('[data-slot="source-chip"]')).toHaveAttribute("data-change", "added");
		await expect(canvas.queryByText("없음")).toBeNull();
	},
};

/** 값 하나(참/거짓 · 선택 · 날짜 · 숫자): 화살표 없이 한 줄에 지운 값과 더한 값. */
export const Value: Story = {
	name: "값 하나",
	render: () => (
		<div className="flex flex-col gap-3">
			<SourceDiffValue before="끔" after="켬" />
			<SourceDiffValue before="2026-11-02" after="2026-12-21" numeric />
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByText("끔").tagName).toBe("DEL");
		await expect(canvas.getByText("켬").tagName).toBe("INS");
		const date = canvas.getByText("2026-12-21").closest('[data-slot="source-diff-value"]') as HTMLElement;
		await expect(getComputedStyle(date).fontVariantNumeric).toBe("tabular-nums");
		const value = canvasElement.querySelector('[data-slot="source-diff-value"]') as HTMLElement;
		await expect(getComputedStyle(value).backgroundColor).toBe("rgba(0, 0, 0, 0)");
		await expect(getComputedStyle(value).paddingLeft).toBe("0px");
		await expect(value.querySelector("svg")).toBeNull();
	},
};

/** 미디어 비교: 한 줄 묶음에 지운 것은 흐린 그림과 취소선, 더한 것은 굵은 이름. */
export const Media: Story = {
	name: "미디어",
	render: () => (
		<SourceDiffMedia
			before={[{ key: "a", name: "settings-api-key-old-screenshot.png", image: IMAGE }]}
			after={[
				{ key: "b", name: "settings-api-key.png", image: IMAGE },
				{ key: "c", name: "guide.pdf" },
			]}
		/>
	),
	play: async ({ canvas }) => {
		const old = canvas.getByText("settings-api-key-old-screenshot.png");
		await expect(getComputedStyle(old).textDecorationLine).toBe("line-through");
		await expect(old.closest('[data-slot="source-media"]')).toHaveAttribute("data-change", "removed");
		await expect(canvas.getByText("guide.pdf").closest('[data-slot="source-media"]')).toHaveAttribute(
			"data-change",
			"added",
		);
	},
};

/** 확인하지 않은 칸의 미리보기: 칩과 미디어 줄. */
export const Previews: Story = {
	name: "미리보기 · 칩과 미디어",
	render: () => (
		<div className="flex flex-col gap-3">
			<SourceTags
				items={[
					{ key: "security", label: "보안" },
					{ key: "api", label: "API" },
					{ key: "new", label: "처음 쓰는 사람" },
				]}
			/>
			<SourceMedia
				items={[
					{ key: "b", name: "settings-api-key.png", image: IMAGE },
					{ key: "c", name: "아주-긴-이름의-첨부-파일-설명서-최종본-마지막-수정-정말-마지막.pdf" },
				]}
			/>
			<SourceTags items={[]} empty="없음" />
		</div>
	),
	play: async ({ canvas }) => {
		const long = canvas.getByText(/아주-긴-이름/);
		await expect(long.scrollWidth).toBeGreaterThan(long.clientWidth);
		await expect(canvas.getByText("없음")).toBeVisible();
	},
};
