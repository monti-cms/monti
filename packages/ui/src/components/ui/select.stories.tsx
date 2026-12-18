import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen } from "storybook/test";
import { Select } from "./select.tsx";

const meta = {
	title: "Components/Forms/Select",
	component: Select,
	args: {
		"aria-label": "주소에 언어 표시",
		defaultValue: "translated",
		options: [
			{ value: "translated", label: "번역만" },
			{ value: "always", label: "항상" },
		],
		onValueChange: fn(),
	},
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Select>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox", { name: "주소에 언어 표시" }));
		await userEvent.click(await screen.findByRole("option", { name: "항상" }));
		await expect(args.onValueChange).toHaveBeenCalledWith("always");
	},
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Select {...args} defaultValue={null} placeholder="고르기" />
			<Select {...args} invalid />
			<Select {...args} disabled />
		</div>
	),
};

const MANY = Array.from({ length: 40 }, (_, i) => ({ value: `v${i + 1}`, label: `항목 ${i + 1}` }));

/** 다음 두 프레임까지 기다린다. 스크롤에 따른 그림이 끝날 시간이다. */
const nextFrames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export const Many: Story = {
	name: "항목 40개",
	args: { "aria-label": "항목", options: MANY, defaultValue: "v1" },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("combobox", { name: "항목" }));
		await screen.findByRole("option", { name: "항목 1" });
		const popup = document.querySelector<HTMLElement>('[data-slot="select-content"]') as HTMLElement;
		// 판이 넘쳐 스크롤된다. 화살표가 설 자리다.
		await expect(popup.scrollHeight).toBeGreaterThan(popup.clientHeight);
		await nextFrames();
		await expect(document.querySelector('[data-slot="select-scroll-down-button"]')).toBeNull();
		popup.scrollTop = (popup.scrollHeight - popup.clientHeight) / 2;
		popup.dispatchEvent(new Event("scroll"));
		await nextFrames();
		await expect(popup.scrollTop).toBeGreaterThan(0);
		await expect(document.querySelector('[data-slot="select-scroll-up-button"]')).toBeNull();
	},
};
