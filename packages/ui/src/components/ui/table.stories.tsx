import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { expect } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button, type ButtonProps } from "./button.tsx";
import { Checkbox } from "./checkbox.tsx";
import { Popover } from "./popover.tsx";
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./table.tsx";

const HeadButton = (props: ButtonProps) => (
	<Button variant="quiet" size="xs" {...props}>
		<span className="min-w-0 truncate">상단 고정</span>
		<Icon icon={ChevronDown} size="sm" />
	</Button>
);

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
	play: async ({ canvas, canvasElement }) => {
		const cells = POSTS.map((post) => canvas.getByText(post.title).closest("td") as HTMLElement);
		// 짝수 줄도 다른 줄과 같은 바탕이다.
		await expect(new Set(cells.map((cell) => getComputedStyle(cell).backgroundColor)).size).toBe(1);
		// 머리 밑줄과 첫 줄 사이가 떨어져, 가리킨 첫 줄의 채움이 밑줄에 붙지 않는다.
		const head = canvasElement.querySelector("thead") as HTMLElement;
		await expect((cells[0]?.getBoundingClientRect().top ?? 0) - head.getBoundingClientRect().bottom).toBe(4);
	},
};

export const StickyHeader: Story = {
	name: "머리가 붙은 채 스크롤",
	render: () => (
		<div data-testid="scroller" className="h-40 overflow-y-auto">
			<Table layout="fixed">
				<TableHeader>
					<TableRow>
						<TableHead grow>제목</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{Array.from({ length: 12 }, (_, index) => `글 ${index + 1}`).map((title) => (
						<TableRow key={title}>
							<TableCell grow>{title}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const scroller = canvas.getByTestId("scroller");
		scroller.scrollTop = 100;
		const head = canvasElement.querySelector("th") as HTMLElement;
		// 지나가는 줄이 머리 뒤로 비치지 않는다.
		const alpha = Number(/\/ ([\d.]+)\)$/.exec(getComputedStyle(head).backgroundColor)?.[1] ?? 1);
		await expect([head.getBoundingClientRect().top - scroller.getBoundingClientRect().top, alpha]).toEqual([0, 1]);
		const { left, width, top, height } = head.getBoundingClientRect();
		await expect(document.elementFromPoint(left + width / 2, top + height - 2)?.closest("thead")).not.toBeNull();
	},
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

export const NarrowHeadButton: Story = {
	name: "회귀: 좁은 열의 필터 단추는 칸 안에서 말줄임으로 줄고 초점 고리는 잘리지 않는다",
	render: () => (
		<div className="w-60">
			<Table layout="fixed">
				<TableHeader>
					<TableRow>
						<TableHead interactive widthPercent={30}>
							<Popover trigger={<HeadButton />}>{null}</Popover>
						</TableHead>
						<TableHead>제목</TableHead>
					</TableRow>
				</TableHeader>
			</Table>
		</div>
	),
	play: async ({ canvas }) => {
		const button = canvas.getByRole("button", { name: "상단 고정" });
		const head = button.closest("th") as HTMLElement;
		await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(head.getBoundingClientRect().right);
		for (let box = button.parentElement; box !== head.parentElement && box; box = box.parentElement) {
			await expect(getComputedStyle(box).overflow).toBe("visible");
		}
	},
};
