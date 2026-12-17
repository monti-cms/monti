import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { Field } from "./field.tsx";
import { MultiSelect } from "./multi-select.tsx";

const meta = {
	title: "Components/Forms/MultiSelect",
	component: MultiSelect,
	args: {
		options: [
			{ value: "review", label: "리뷰" },
			{ value: "translate", label: "번역" },
			{ value: "design", label: "디자인" },
			{ value: "release", label: "배포" },
		],
		value: ["review", "translate"],
		onValueChange: () => undefined,
		placeholder: "선택",
		"aria-label": "태그",
	},
} satisfies Meta<typeof MultiSelect>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 칸을 누른다. 쉬는 입력칸은 폭이 없어, 사람은 칸의 빈 곳을 누른다. */
const pressBox = (combo: HTMLElement) => userEvent.click(combo.closest('[data-slot="combobox-chips"]') as HTMLElement);

function MultiSelectDemo({
	disabled = false,
	size = "md",
	invalid = false,
}: {
	disabled?: boolean;
	size?: "md" | "sm";
	invalid?: boolean;
}) {
	const [value, setValue] = useState<string[]>(["review", "translate"]);
	return (
		<div className="w-76">
			<Field label="태그">
				<MultiSelect
					options={[
						{ value: "review", label: "리뷰" },
						{ value: "translate", label: "번역" },
						{ value: "design", label: "디자인" },
						{ value: "release", label: "배포" },
					]}
					value={value}
					onValueChange={setValue}
					placeholder="선택"
					removeLabel={(label) => `${label} 빼기`}
					disabled={disabled}
					size={size}
					invalid={invalid}
					aria-label="태그"
				/>
			</Field>
		</div>
	);
}

function CreatableDemo() {
	const [options, setOptions] = useState([
		{ value: "review", label: "리뷰" },
		{ value: "translate", label: "번역" },
	]);
	const [value, setValue] = useState<string[]>(["review"]);
	return (
		<div className="w-76">
			<Field label="태그">
				<MultiSelect
					options={options}
					value={value}
					onValueChange={setValue}
					placeholder="선택"
					removeLabel={(label) => `${label} 빼기`}
					openLabel="태그 목록 열기"
					createLabel={(name) => `"${name}" 새로 만들기`}
					onCreateOption={(name) => {
						const id = `new-${options.length + 1}`;
						setOptions((prev) => [...prev, { value: id, label: name }]);
						setValue((prev) => [...prev, id]);
					}}
					aria-label="태그"
				/>
			</Field>
		</div>
	);
}

export const Default: Story = {
	name: "기본",
	render: () => <MultiSelectDemo />,
};

export const Creatable: Story = {
	name: "새 값 만들기",
	render: () => <CreatableDemo />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const combo = canvas.getByRole("combobox", { name: "태그" });
		await pressBox(combo);
		await userEvent.keyboard("신규{Enter}");
		await expect(await canvas.findByText("신규")).toBeVisible();
	},
};

export const CreatableWhileComposing: Story = {
	name: "회귀: 한글을 조합하는 중에도 친 글자 그대로 새 값을 만든다",
	render: () => <CreatableDemo />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const combo = canvas.getByRole<HTMLInputElement>("combobox", { name: "태그" });
		await pressBox(combo);
		await expect(combo).toHaveFocus();
		fireEvent.compositionStart(combo);
		for (const value of ["사", "사람"]) {
			fireEvent.input(combo, { target: { value }, inputType: "insertCompositionText", isComposing: true });
		}
		// 조합을 끝내기 전(글자에 밑줄이 남은 때)이다.
		const create = await screen.findByRole("option", { name: '"사람" 새로 만들기' });
		expect(screen.queryByRole("option", { name: "번역" })).toBeNull();
		// 첫 글자에 칸이 늘어나도 같은 입력칸이라 초점과 조합이 끊기지 않는다.
		expect([canvas.getByRole("combobox", { name: "태그" }), document.activeElement]).toEqual([combo, combo]);
		expect(combo.getBoundingClientRect().width).toBeGreaterThan(40);

		fireEvent.compositionEnd(combo);
		await userEvent.click(create);
		await expect(await canvas.findByRole("button", { name: "사람 빼기" })).toBeVisible();
		await waitFor(() => expect(combo).toHaveValue(""));
	},
};

const MANY = Array.from({ length: 12 }, (_, index) => ({ value: `t-${index}`, label: `태그 이름 ${index + 1}` }));

export const WrappedChips: Story = {
	name: "칩이 여러 줄",
	render: () => (
		<div className="flex w-76 flex-col gap-4">
			{(["md", "sm"] as const).map((size) => (
				<MultiSelect
					key={size}
					size={size}
					options={MANY}
					value={MANY.map((option) => option.value)}
					onValueChange={() => undefined}
					removeLabel={(label) => `${label} 빼기`}
					openLabel={`${size} 열기`}
					aria-label={size}
				/>
			))}
		</div>
	),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const middle = (rect: DOMRect) => rect.top + rect.height / 2;
		for (const size of ["md", "sm"]) {
			const trigger = canvas.getByRole("button", { name: `${size} 열기` });
			const at = trigger.getBoundingClientRect();
			const chips = [
				...(trigger.parentElement?.querySelectorAll<HTMLElement>('[data-slot="combobox-chip"]') ?? []),
			].map((chip) => chip.getBoundingClientRect());
			expect(new Set(chips.map((rect) => Math.round(rect.top))).size).toBeGreaterThanOrEqual(3);
			// 여는 버튼은 첫 줄 칩과 세로 가운데가 같고, 어느 줄의 칩과도 겹치지 않는다.
			expect(Math.abs(middle(at) - middle(chips[0] as DOMRect))).toBeLessThanOrEqual(1);
			expect(Math.max(...chips.map((rect) => rect.right))).toBeLessThanOrEqual(at.left);
		}
	},
};

const LONG = [
	...MANY.slice(0, 4),
	{ value: "long", label: "아주 긴 태그 이름이라서 한 줄을 모두 차지하고도 남아 잘리는 태그" },
];

export const NoBlankRow: Story = {
	name: "회귀: 칩이 줄을 꽉 채워도 쉬는 입력칸 때문에 빈 줄이 생기지 않는다",
	render: () => (
		<div data-testid="frame" className="flex w-76 flex-col gap-4">
			{(["md", "sm"] as const).flatMap((size) =>
				[MANY.slice(0, 5), LONG].map((options) => (
					<MultiSelect
						key={`${size}-${options.at(-1)?.value}`}
						size={size}
						options={options}
						value={options.map((option) => option.value)}
						onValueChange={() => undefined}
						aria-label={`${size} ${options.at(-1)?.value}`}
					/>
				)),
			)}
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const frame = canvas.getByTestId("frame");
		const boxes = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="combobox-chips"]')];
		const blank: string[] = [];
		for (let width = 180; width <= 390; width += 0.5) {
			frame.style.width = `${width}px`;
			for (const box of boxes) {
				const last = [...box.querySelectorAll('[data-slot="combobox-chip"]')].at(-1) as Element;
				const slot = box.querySelector('[data-slot="combobox-chip-input-slot"]') as Element;
				if (slot.getBoundingClientRect().top >= last.getBoundingClientRect().bottom) {
					blank.push(`${box.dataset.size} ${width}`);
				}
			}
		}
		frame.style.width = "";
		expect(blank).toEqual([]);
	},
};

export const ChipKeyboard: Story = {
	name: "회귀: 쉬는 입력칸에서도 화살표로 칩을 오가고 Backspace로 지운다",
	render: () => <MultiSelectDemo />,
	play: async ({ canvas }) => {
		const combo = canvas.getByRole("combobox", { name: "태그" });
		const chip = (name: string) => canvas.queryByText(name)?.closest('[data-slot="combobox-chip"]');
		await userEvent.tab();
		await expect(combo).toHaveFocus();
		await userEvent.keyboard("{ArrowLeft}");
		await expect(chip("번역")).toHaveFocus();
		await userEvent.keyboard("{ArrowLeft}");
		await expect(chip("리뷰")).toHaveFocus();
		await userEvent.keyboard("{ArrowRight}{ArrowRight}");
		await expect(combo).toHaveFocus();
		await userEvent.keyboard("{Backspace}");
		await waitFor(() => expect(chip("번역")).toBeUndefined());
		await expect(chip("리뷰")).toBeVisible();

		// 글자를 지워 빈 칸이 되어도 초점이 남고, 그때의 Backspace는 칩을 건드리지 않는다.
		await userEvent.keyboard("a{Backspace}");
		await expect(combo).toHaveFocus();
		await expect(chip("리뷰")).toBeVisible();
	},
};

export const EscapeKeepsValue: Story = {
	name: "회귀: 목록이 닫힌 칸에서 Escape를 눌러도 고른 값은 남고 Escape는 바깥으로 전해진다",
	render: () => <MultiSelectDemo />,
	play: async ({ canvas, canvasElement }) => {
		const outside = fn();
		document.addEventListener("keydown", (event) => outside(event.key), { once: true });
		const combo = canvas.getByRole("combobox", { name: "태그" });
		const chips = () =>
			[...canvasElement.querySelectorAll('[data-slot="combobox-chip"]')].map((chip) => chip.textContent);
		combo.focus();
		await expect(combo).toHaveAttribute("aria-expanded", "false");
		await userEvent.keyboard("{Escape}");
		expect([chips(), outside.mock.calls]).toEqual([["리뷰", "번역"], [["Escape"]]]);
		// 목록을 연 채로 누르면 목록만 닫힌다.
		await pressBox(combo);
		await waitFor(() => expect(combo).toHaveAttribute("aria-expanded", "true"));
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(combo).toHaveAttribute("aria-expanded", "false"));
		expect(chips()).toEqual(["리뷰", "번역"]);
	},
};

export const Disabled: Story = {
	name: "읽기 전용",
	render: () => <MultiSelectDemo disabled />,
};

export const Small: Story = {
	name: "작은 크기",
	render: () => <MultiSelectDemo size="sm" />,
};

export const Invalid: Story = {
	name: "오류",
	render: () => <MultiSelectDemo invalid />,
};
