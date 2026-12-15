import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect } from "storybook/test";
import { Checkbox } from "./checkbox.tsx";
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./table.tsx";

const POSTS = [
	{ title: "API 키 넣기", author: "정유나", words: 1240 },
	{ title: "휴지통에서 되살리기", author: "Alex Kim", words: 860 },
	{ title: "본문 블록 둘러보기 — 제목이 길면 남는 너비 끝에서 말줄임으로 잘린다", author: "김하늘", words: 2310 },
];

const meta = {
	title: "Components/Display/Table",
	component: Table,
	subcomponents: { TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell, TableCaption },
} satisfies Meta<typeof Table>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	render: () => (
		<Table>
			<TableCaption>글 3편</TableCaption>
			<TableHeader>
				<TableRow>
					<TableHead grow>제목</TableHead>
					<TableHead>글쓴이</TableHead>
					<TableHead align="end">글자 수</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{POSTS.map((post) => (
					<TableRow key={post.title}>
						<TableCell grow>{post.title}</TableCell>
						<TableCell>{post.author}</TableCell>
						<TableCell align="end">{post.words.toLocaleString("ko-KR")}</TableCell>
					</TableRow>
				))}
			</TableBody>
			<TableFooter>
				<TableRow>
					<TableCell grow>합계</TableCell>
					<TableCell />
					<TableCell align="end">4,410</TableCell>
				</TableRow>
			</TableFooter>
		</Table>
	),
};

function SelectableTable() {
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set([POSTS[1]?.title ?? ""]));
	const toggle = (title: string, on: boolean) =>
		setPicked((prev) => {
			const next = new Set(prev);
			if (on) next.add(title);
			else next.delete(title);
			return next;
		});
	const all = picked.size === POSTS.length;
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead compact>
						<Checkbox
							aria-label="모두 고르기"
							checked={all}
							indeterminate={picked.size > 0 && !all}
							onCheckedChange={(on) => setPicked(new Set(on ? POSTS.map((post) => post.title) : []))}
						/>
					</TableHead>
					<TableHead grow>제목</TableHead>
					<TableHead>글쓴이</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{POSTS.map((post) => (
					<TableRow key={post.title} selected={picked.has(post.title)}>
						<TableCell compact>
							<Checkbox
								aria-label={`${post.title} 고르기`}
								checked={picked.has(post.title)}
								onCheckedChange={(on) => toggle(post.title, on)}
							/>
						</TableCell>
						<TableCell grow>{post.title}</TableCell>
						<TableCell>{post.author}</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

export const Selectable: Story = {
	name: "고르기",
	render: () => <SelectableTable />,
	play: async ({ canvas, userEvent }) => {
		const row = (name: string) => canvas.getByRole("checkbox", { name: `${name} 고르기` }).closest("tr");
		await expect(row("휴지통에서 되살리기")).toHaveAttribute("data-state", "selected");
		await userEvent.click(canvas.getByRole("checkbox", { name: "API 키 넣기 고르기" }));
		await expect(row("API 키 넣기")).toHaveAttribute("data-state", "selected");
	},
};
