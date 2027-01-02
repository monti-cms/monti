import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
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
	title: "AI/ModelMenu",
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
		const result = await screen.findByRole("menuitemradio", { name: /GPT-6 mini/, checked: false });
		await expect(screen.queryByRole("menuitemradio", { name: /Opus/ })).toBeNull();
		await userEvent.click(result);
		const chosen = await canvas.findByRole("button", { name: /GPT-6 mini/ });
		await expect(onModel).toHaveBeenCalledWith("gpt-6-mini");
		await expect(chosen).toBeVisible();
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		await userEvent.click(chosen);
		await userEvent.type(await screen.findByRole("textbox", { name: "모델 찾기" }), "gpt");
		await expect(await screen.findByRole("menuitemradio", { name: /GPT-6 mini/, checked: true })).toBeVisible();
	},
};

export const ProviderSelection: Story = {
	name: "회사별 모델 선택과 기본값",
	args: Default.args,
	play: async ({ canvas, userEvent }) => {
		onModel.mockClear();
		const trigger = canvas.getByRole("button", { name: /Sonnet 5.5/ });
		trigger.focus();
		await userEvent.keyboard("{Enter}");
		await expect(await screen.findByRole("menuitemradio", { name: /기본값.*Sonnet 5.5/, checked: true })).toBeVisible();
		const provider = screen.getByRole("menuitem", { name: "Anthropic" });
		provider.focus();
		await userEvent.keyboard("{ArrowRight}");
		await expect(await screen.findByRole("menuitemradio", { name: "Sonnet 5.5", checked: true })).toBeVisible();
		const opus = screen.getByRole("menuitemradio", { name: "Opus 5.5", checked: false });
		opus.focus();
		await userEvent.keyboard("{Enter}");
		await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
		await expect(onModel).toHaveBeenCalledWith("opus-5.5");
		await userEvent.click(await canvas.findByRole("button", { name: "Opus 5.5" }));
		await userEvent.click(await screen.findByRole("menuitemradio", { name: /기본값.*Sonnet 5.5/, checked: false }));
		await expect(await canvas.findByRole("button", { name: /Sonnet 5.5/ })).toBeVisible();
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
		await waitFor(() => expect(slider).toHaveAttribute("aria-valuetext", "깊게"));
		await waitFor(() => expect(screen.getByRole("menu")).toHaveTextContent("Sonnet 5.5깊게"));
	},
};
