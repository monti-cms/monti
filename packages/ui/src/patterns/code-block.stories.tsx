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
	title: "Patterns/CodeBlock",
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
	args: { variant: "default", size: "default", children: SOURCE },
	argTypes: {
		variant: { control: "inline-radio", options: ["default", "destructive"] },
		size: { control: "inline-radio", options: ["default", "sm"] },
	},
} satisfies Meta<typeof CodeBlock>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "글자 하나" };

export const WithHeader: Story = {
	name: "머리 줄과 줄 번호",
	render: (args) => (
		<CodeBlock variant={args.variant} size={args.size}>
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
		<CodeBlock variant={args.variant} size={args.size}>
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

export const ErrorOutput: Story = {
	name: "오류 출력",
	args: { variant: "destructive" },
	render: (args) => (
		<CodeBlock variant={args.variant} size={args.size}>
			<CodeBlockHeader>
				<CodeBlockTitle>출력</CodeBlockTitle>
			</CodeBlockHeader>
			<CodeBlockContent wrap>
				{"CONFLICT: 글 «API 키 넣기»를 그사이 다른 곳에서 고쳤습니다 (expected_updated_at 2026-12-12T03:41:09Z)."}
			</CodeBlockContent>
		</CodeBlock>
	),
};

export const ToolOutput: Story = {
	name: "도구 출력(좁은 칸)",
	args: { size: "sm" },
	render: (args) => (
		<CodeBlock variant={args.variant} size={args.size}>
			<CodeBlockContent wrap maxHeight="sm">
				{Array.from({ length: 30 }, (_, index) => `${index + 1}. post-${index + 11} 읽음`).join("\n")}
			</CodeBlockContent>
		</CodeBlock>
	),
};
