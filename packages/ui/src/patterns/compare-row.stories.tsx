import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen } from "storybook/test";
import { renderedInput } from "../../.storybook/gesture-client.ts";
import { CompareRow } from "./compare-row.tsx";
import { Dialog } from "./dialog.tsx";

const meta = {
	title: "Components/Display/CompareRow",
	component: CompareRow,
	args: { label: "요약", mine: "봄 신상품을 소개합니다", latest: "봄 신상품 안내" },
	render: (args) => (
		<div className="w-120">
			<CompareRow {...args} />
		</div>
	),
} satisfies Meta<typeof CompareRow>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "내 작업본과 최신본",
	play: async ({ canvasElement }) => {
		const mine = canvasElement.querySelector<HTMLElement>('[data-slot="compare-mine"]');
		const latest = canvasElement.querySelector<HTMLElement>('[data-slot="compare-latest"]');
		await expect(mine?.getBoundingClientRect().top).toBe(latest?.getBoundingClientRect().top);
	},
};

export const Mono: Story = {
	name: "고정폭 값(슬러그)",
	args: { label: "슬러그", mine: "spring-news", latest: "spring-sale", mono: true },
};

const LONG_URL =
	"https://example.com/docs/2027/01/a-very-long-address-without-any-space-that-never-breaks?utm_source=newsletter";

/** 충돌 창의 좁은 칸에서도 끊을 곳이 없는 긴 주소가 상자를 넘어 옆 칸에 겹치지 않는다. */
export const LongUrl: Story = {
	name: "끊을 곳 없는 긴 주소 · 상자 안에서 줄바꿈",
	args: { label: "링크", mine: LONG_URL, latest: <p className="m-0">{LONG_URL}</p> },
	render: (args) => (
		<div className="w-76">
			<CompareRow {...args} />
		</div>
	),
	play: async ({ canvasElement }) => {
		const boxes = [
			...canvasElement.querySelectorAll<HTMLElement>('[data-slot="compare-mine"], [data-slot="compare-latest"]'),
		];
		await expect(boxes).toHaveLength(2);
		for (const box of boxes) await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
		const [mine, latest] = boxes.map((box) => box.getBoundingClientRect()) as [DOMRect, DOMRect];
		await expect(mine.width).toBe(latest.width);
		await expect(mine.right).toBeLessThan(latest.left);
	},
};

export const Lines: Story = {
	name: "여러 줄 본문",
	args: {
		label: "본문",
		mine: (
			<>
				<p className="m-0">첫 문단</p>
				<p className="m-0">둘째 문단</p>
			</>
		),
		latest: "—",
	},
};

/** 비교 창의 최신본 선은 떠 있는 판에서도 보이고, 안에 따로 놓인 판의 선은 바뀌지 않는다. */
export const DialogSurface: Story = {
	name: "밝고 어두운 비교 창의 최신본 테두리",
	render: (args) => (
		<Dialog defaultOpen title="동시 수정 충돌 비교">
			<CompareRow {...args} />
			<div data-slot="nested-line" data-monti-surface="block" className="border border-line bg-block p-2">
				흰 판
			</div>
			<div data-slot="nested-line" data-monti-surface="frame" className="border border-line bg-frame p-2">
				틀
			</div>
			<div data-slot="inverse-line" data-monti-inverse="" className="grid grid-cols-3 gap-1 p-2">
				<div data-slot="inverse-part" data-monti-surface="block" className="border border-line p-1">
					흰 판
				</div>
				<div data-slot="inverse-part" data-monti-surface="frame" className="border border-line p-1">
					틀
				</div>
				<div data-slot="inverse-part" data-monti-surface="popover" className="border border-line p-1">
					뜬 판
				</div>
			</div>
			<div data-slot="inverse-part" data-monti-inverse="" data-monti-surface="block" className="border border-line p-2">
				뒤집힌 판
			</div>
		</Dialog>
	),
	play: async () => {
		if (import.meta.env.MODE !== "test") return;
		const dialog = await screen.findByRole("dialog", { name: "동시 수정 충돌 비교" });
		const latest = dialog.querySelector<HTMLElement>('[data-slot="compare-latest"]') as HTMLElement;
		const nested = [...dialog.querySelectorAll<HTMLElement>('[data-slot="nested-line"]')];
		const inverse = dialog.querySelector<HTMLElement>('[data-slot="inverse-line"]') as HTMLElement;
		const inverseParts = [...dialog.querySelectorAll<HTMLElement>('[data-slot="inverse-part"]')];
		const root = document.documentElement;
		const theme = root.getAttribute("data-theme");
		const savedLine = root.style.getPropertyValue("--monti-line");
		const savedPriority = root.style.getPropertyPriority("--monti-line");
		const token = (element: Element, name: string) => getComputedStyle(element).getPropertyValue(name).trim();
		try {
			for (const mode of ["dark", "light"] as const) {
				document.documentElement.setAttribute("data-theme", mode);
				await renderedInput();
				const line = token(document.documentElement, mode === "dark" ? "--monti-line-soft" : "--monti-line");
				const base = token(document.documentElement, "--monti-line");
				expect(token(latest, "--tw-ring-color")).toBe(line);
				expect(getComputedStyle(latest).boxShadow).toContain(line);
				expect(getComputedStyle(dialog).backgroundColor).not.toBe(line);
				expect(nested.map((part) => getComputedStyle(part).borderTopColor)).toEqual([base, base]);
				const inverseLine = token(inverse, "--monti-line");
				expect(inverseParts.map((part) => getComputedStyle(part).borderTopColor)).toEqual(
					inverseParts.map(() => inverseLine),
				);
			}
			root.setAttribute("data-theme", "dark");
			const customLine = token(root, "--monti-line-strong");
			root.style.setProperty("--monti-line", customLine);
			await renderedInput();
			expect(nested.map((part) => getComputedStyle(part).borderTopColor)).toEqual([customLine, customLine]);
			expect(token(latest, "--tw-ring-color")).toBe(token(root, "--monti-line-soft"));
		} finally {
			if (savedLine) root.style.setProperty("--monti-line", savedLine, savedPriority);
			else root.style.removeProperty("--monti-line");
			if (theme === null) document.documentElement.removeAttribute("data-theme");
			else document.documentElement.setAttribute("data-theme", theme);
		}
	},
};
