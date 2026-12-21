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
			<div data-monti-surface="popover" className="w-88 rounded-around-4 bg-popover p-4 shadow-float">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof SourceDiffTags>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 태그 비교: 위 줄(채운 면)에 지운 값, 아래 줄(판 위)에 더한 값. 칩에는 테두리도 `+` `−`도 없다. */
export const Tags: Story = {
	name: "태그 · 두 줄",
	play: async ({ canvas, canvasElement }) => {
		const removed = canvas.getByText("관리자").closest('[data-slot="source-chip"]') as HTMLElement;
		const added = canvas.getByText("처음 쓰는 사람").closest('[data-slot="source-chip"]') as HTMLElement;
		await expect(removed.dataset.change).toBe("removed");
		await expect(removed.closest('[data-slot="source-diff-before"]')).not.toBeNull();
		await expect(added.dataset.change).toBe("added");
		await expect(added.closest('[data-slot="source-diff-after"]')).not.toBeNull();
		const chips = [...canvasElement.querySelectorAll('[data-slot="source-chip"]')];
		await expect(chips.map((chip) => getComputedStyle(chip).borderTopWidth)).toEqual(chips.map(() => "0px"));
		await expect(canvasElement.textContent).not.toMatch(/[+−]/);
	},
};

export const TagsEmpty: Story = {
	name: "태그 · 없던 값을 더함",
	args: { before: [], after: [{ key: "api", label: "API" }], empty: "없음" },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("없음").closest('[data-slot="source-diff-before"]')).not.toBeNull();
	},
};

/** 값 하나(참/거짓 · 선택 · 날짜 · 숫자): 면 없이 판 위에 `이전 → 지금`. */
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
	},
};

/** 미디어 비교: 이전 미디어는 채운 면 안에 흐린 그림과 취소선, 지금 미디어는 판 위에 굵은 이름. */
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
		await expect(old.closest('[data-slot="source-diff-before"]')).not.toBeNull();
		await expect(canvas.getByText("guide.pdf").closest('[data-slot="source-media"]')).toHaveAttribute(
			"data-change",
			"added",
		);
	},
};

/** 확인하지 않은 칸의 미리보기: 판 위에 채운 면 칩과 미디어 줄. */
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
					{ key: "c", name: "아주-긴-이름의-첨부-파일-설명서-최종본-마지막-수정.pdf" },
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
