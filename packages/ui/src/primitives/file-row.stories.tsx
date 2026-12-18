import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";
import { FileRow, FileSlot } from "./file-row.tsx";

const IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#e9c46a"/><path d="M0 58Q22 42 42 56T80 50V80H0Z" fill="#2a7f72"/></svg>')}`;

const meta = {
	title: "Components/Display/FileRow",
	component: FileRow,
	args: { name: "목차.pdf", onRemove: fn(), removeLabel: "목차.pdf 빼기" },
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="w-85 rounded-block bg-block p-5">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FileRow>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "목차.pdf 빼기" }));
		await expect(args.onRemove).toHaveBeenCalledOnce();
	},
};

export const Replaceable: Story = {
	name: "바꾸기",
	args: { onReplace: fn(), replaceLabel: "바꾸기" },
	play: async ({ args, canvas, userEvent }) => {
		const [replace, remove] = canvas.getAllByRole("button");
		await expect(replace).toHaveAccessibleName("바꾸기");
		await expect(remove).toHaveAccessibleName("목차.pdf 빼기");
		await userEvent.hover(replace as HTMLElement);
		await waitFor(() => expect(screen.getByText("바꾸기")).toBeVisible());
		await userEvent.click(replace as HTMLElement);
		await expect(args.onReplace).toHaveBeenCalledOnce();
	},
};

export const Image: Story = { name: "이미지", args: { name: "표지.png", image: IMAGE } };

export const Proposed: Story = {
	name: "제안",
	render: () => (
		<div className="flex flex-col gap-1.5">
			<FileRow name="이전-표지.png" image={IMAGE} change="removed" />
			<FileRow name="새-표지.png" image={IMAGE} change="added" />
			<FileRow name="키-발급-안내.pdf" change="removed" />
			<FileRow name="키-발급-안내-2판.pdf" change="added" />
		</div>
	),
};

const onPick = fn();

export const Empty: Story = {
	name: "빈 칸",
	render: () => (
		<div className="flex flex-col gap-1.5">
			<FileSlot label="미디어 선택" onPick={onPick} />
			<FileSlot label="꼭 골라야 하는 미디어" onPick={onPick} invalid />
			<FileSlot label="선택된 미디어가 없어요" />
			<FileRow name="목차.pdf" onRemove={fn()} removeLabel="목차.pdf 빼기" />
		</div>
	),
	play: async ({ canvas, canvasElement, userEvent }) => {
		onPick.mockClear();
		const slot = canvas.getByRole("button", { name: "미디어 선택" });
		await userEvent.click(slot);
		await expect(onPick).toHaveBeenCalledOnce();
		expect(canvas.queryByRole("button", { name: "선택된 미디어가 없어요" })).toBeNull();
		// 파일을 골라 줄로 바뀌어도 칸의 크기가 그대로다.
		const sizes = [...canvasElement.querySelectorAll('[data-slot="file-slot"], [data-slot="file-row"]')].map((each) => {
			const { width, height } = each.getBoundingClientRect();
			return `${width}×${height}`;
		});
		expect([sizes.length, new Set(sizes).size, slot.getBoundingClientRect().height]).toEqual([4, 1, 56]);
	},
};
