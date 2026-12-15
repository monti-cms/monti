import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileCode } from "lucide-react";
import {
	CodeBlock,
	CodeBlockActions,
	CodeBlockContent,
	CodeBlockCopyButton,
	CodeBlockHeader,
	CodeBlockLine,
	CodeBlockTitle,
} from "./code-block.tsx";

const SOURCE = `import { defineConfig } from "@monti-cms/core";

export default defineConfig({
	locales: ["ko", "en"],
});`;

const meta = {
	title: "Components/Display/CodeBlock",
	tags: ["autodocs"],
	component: CodeBlock,
	subcomponents: {
		CodeBlockHeader,
		CodeBlockTitle,
		CodeBlockActions,
		CodeBlockCopyButton,
		CodeBlockContent,
		CodeBlockLine,
	},
	args: { size: "default", children: SOURCE },
	argTypes: {
		size: { control: "inline-radio", options: ["default", "sm"] },
		tone: { control: "inline-radio", options: ["default", "error"] },
	},
} satisfies Meta<typeof CodeBlock>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "글자 하나" };

export const WithHeader: Story = {
	name: "머리 줄과 줄 번호",
	render: (args) => (
		<CodeBlock size={args.size}>
			<CodeBlockHeader>
				<CodeBlockTitle>
					<FileCode />
					monti.config.ts
				</CodeBlockTitle>
				<CodeBlockActions>
					<CodeBlockCopyButton value={SOURCE} />
				</CodeBlockActions>
			</CodeBlockHeader>
			<CodeBlockContent lineNumbers>{SOURCE}</CodeBlockContent>
		</CodeBlock>
	),
};

export const Diff: Story = {
	name: "차이",
	render: (args) => (
		<CodeBlock size={args.size}>
			<CodeBlockContent lineNumbers startLine={3}>
				<CodeBlockLine>export default defineConfig({"{"}</CodeBlockLine>
				<CodeBlockLine variant="removed">{'	locales: ["ko"],'}</CodeBlockLine>
				<CodeBlockLine variant="added">{'	locales: ["ko", "en"],'}</CodeBlockLine>
				<CodeBlockLine variant="highlighted">{'	defaultLocale: "ko",'}</CodeBlockLine>
				<CodeBlockLine>{"});"}</CodeBlockLine>
			</CodeBlockContent>
		</CodeBlock>
	),
};

export const ToolOutput: Story = {
	name: "도구 출력(좁은 칸)",
	args: { size: "sm" },
	render: (args) => (
		<CodeBlock size={args.size}>
			<CodeBlockContent wrap maxHeight="sm">
				{Array.from({ length: 30 }, (_, index) => `${index + 1}. post-${index + 11} 읽음`).join("\n")}
			</CodeBlockContent>
		</CodeBlock>
	),
};

export const ErrorOutput: Story = {
	name: "오류 출력",
	args: { size: "sm", tone: "error" },
	render: (args) => (
		<CodeBlock size={args.size} tone={args.tone}>
			<CodeBlockContent wrap maxHeight="sm">
				{"entries_update post-11\n→ CONFLICT: 다른 곳에서 먼저 고친 글이에요 (version 7 ≠ 6)"}
			</CodeBlockContent>
		</CodeBlock>
	),
};
