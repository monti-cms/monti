import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen } from "storybook/test";
import { ModelMenu, type ModelMenuProvider } from "./model-menu.tsx";

const PROVIDERS: ModelMenuProvider[] = [
	{
		name: "Anthropic",
		models: [
			{ id: "opus-5.5", label: "Opus 5.5" },
			{ id: "sonnet-5.5", label: "Sonnet 5.5" },
			{ id: "haiku-5.5", label: "Haiku 5.5" },
		],
	},
	{
		name: "OpenAI",
		models: [
			{ id: "gpt-6", label: "GPT-6" },
			{ id: "gpt-6-mini", label: "GPT-6 mini" },
		],
	},
];

const LEVELS = ["가장 짧게", "짧게", "보통", "깊게", "가장 깊게"];
const onModel = fn();

function Demo() {
	const [model, setModel] = useState("sonnet-5.5");
	const [depth, setDepth] = useState(2);
	return (
		<ModelMenu
			value={model}
			onValueChange={(id) => {
				onModel(id);
				setModel(id);
			}}
			defaultModel={{ id: "sonnet-5.5", label: "Sonnet 5.5" }}
			providers={PROVIDERS}
			thinking={{ value: depth, levels: LEVELS, onValueChange: setDepth }}
		/>
	);
}

const meta = {
	title: "Patterns/ModelMenu",
	tags: ["autodocs"],
	component: ModelMenu,
	render: () => <Demo />,
	decorators: [
		(Story) => (
			<div className="flex h-96 w-160 items-end justify-end bg-frame p-3">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof ModelMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	args: {
		value: "sonnet-5.5",
		onValueChange: fn(),
		defaultModel: { id: "sonnet-5.5", label: "Sonnet 5.5" },
		providers: PROVIDERS,
	},
};

export const Search: Story = {
	name: "모델 찾기",
	args: Default.args,
	play: async ({ canvas, userEvent }) => {
		onModel.mockClear();
		await userEvent.click(canvas.getByRole("button", { name: /Sonnet 5.5/ }));
		await userEvent.type(await screen.findByRole("textbox", { name: "모델 찾기" }), "gpt");
		await expect(screen.queryByRole("menuitem", { name: /Opus/ })).toBeNull();
		await userEvent.click(screen.getByRole("menuitem", { name: /GPT-6 mini/ }));
		await expect(onModel).toHaveBeenCalledWith("gpt-6-mini");
		await expect(canvas.getByRole("button", { name: /GPT-6 mini/ })).toBeVisible();
	},
};

export const Thinking: Story = {
	name: "생각 깊이",
	args: Default.args,
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: /Sonnet 5.5/ }));
		const slider = await screen.findByRole("slider", { name: "생각 깊이" });
		await expect(slider).toHaveAttribute("aria-valuetext", "보통");
		slider.focus();
		await userEvent.keyboard("{ArrowRight}");
		await expect(slider).toHaveAttribute("aria-valuetext", "깊게");
		await expect(screen.getByRole("menu")).toHaveTextContent("Sonnet 5.5깊게");
	},
};
