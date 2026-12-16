import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor } from "storybook/test";
import { FileRow } from "./file-row.tsx";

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
