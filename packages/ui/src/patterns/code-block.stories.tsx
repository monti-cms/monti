import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileCode } from "lucide-react";
import { expect, fn } from "storybook/test";
import {
	CodeBlock,
	CodeBlockActions,
	CodeBlockContent,
	CodeBlockCopyButton,
	CodeBlockHeader,
	CodeBlockLanguage,
	CodeBlockLine,
	CodeBlockTitle,
	CodeText,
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
		CodeBlockLanguage,
		CodeBlockActions,
		CodeBlockCopyButton,
		CodeBlockContent,
		CodeBlockLine,
		CodeText,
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

export const WithField: Story = {
	name: "머리 줄의 칸",
	render: () => (
		<CodeBlock>
			<CodeBlockHeader>
				<CodeBlockLanguage aria-label="언어" placeholder="언어" defaultValue="ts" />
				<CodeBlockActions>
					<CodeBlockCopyButton value={SOURCE} />
				</CodeBlockActions>
			</CodeBlockHeader>
			<CodeBlockContent>{SOURCE}</CodeBlockContent>
		</CodeBlock>
	),
	play: async ({ canvas }) => {
		const field = canvas.getByRole("textbox", { name: "언어" });
		const header = (field.closest('[data-slot="code-block-header"]') as HTMLElement).getBoundingClientRect();
		const icon = canvas.getByRole("button", { name: "복사" }).querySelector("svg") as SVGElement;
		// 안쪽은 36px이고 아래 선이 1px이다.
		await expect(header.height).toBe(37);
		// 왼쪽 글자와 오른쪽 아이콘이 양 끝에서 12px씩 떨어진다.
		await expect(field.getBoundingClientRect().left - header.left).toBe(12);
		await expect(header.right - icon.getBoundingClientRect().right).toBe(12);
	},
};

const languageChange = fn();

export const Language: Story = {
	name: "언어 칸",
	render: () => (
		<div className="flex flex-col gap-3">
			<CodeBlock>
				<CodeBlockHeader>
					<CodeBlockLanguage aria-label="언어" placeholder="언어" defaultValue="" onChange={languageChange} />
				</CodeBlockHeader>
				<CodeBlockContent>{SOURCE}</CodeBlockContent>
			</CodeBlock>
			<CodeBlock>
				<CodeBlockHeader>
					<CodeBlockLanguage readOnly aria-label="읽기 전용 언어" value="tsx" />
				</CodeBlockHeader>
				<CodeBlockContent>{SOURCE}</CodeBlockContent>
			</CodeBlock>
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		await userEvent.type(canvas.getByRole("textbox", { name: "언어" }), "ts");
		await expect(languageChange).toHaveBeenCalled();
		// 읽기 전용이면 칸이 없고 값만 글자로 선다.
		await expect(canvas.queryByRole("textbox", { name: "읽기 전용 언어" })).toBeNull();
		await expect(canvas.getByText("tsx")).toBeVisible();
	},
};

export const Plain: Story = {
	name: "상자 없는 원문",
	render: () => (
		<div className="max-w-96 p-10">
			<p className="m-0 text-type-body">제목</p>
			<CodeText>{`# 원문\n\n${"줄바꿈하는긴줄".repeat(12)}`}</CodeText>
		</div>
	),
	play: async ({ canvas }) => {
		const title = canvas.getByText("제목").getBoundingClientRect();
		const source = canvas.getByText(/# 원문/);
		const block = source.closest("pre") as HTMLElement;
		const text = document.createRange();
		text.selectNodeContents(source);
		const lines = text.getBoundingClientRect();
		await expect(getComputedStyle(block).borderWidth).toBe("0px");
		// 글자가 앞 글과 같은 왼쪽 선에서 시작하고, 긴 줄은 같은 폭 안에서 접힌다.
		await expect(lines.left).toBe(title.left);
		await expect(lines.right).toBeLessThanOrEqual(title.right);
		await expect(lines.height).toBeGreaterThan(80);
		// 스스로 초점을 받지 않아 글을 누르고 화살표를 눌러도 초점 테두리가 서지 않는다.
		await expect(block.tabIndex).toBe(-1);
	},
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
