import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
import { Icon } from "../../primitives/icon.tsx";
import { Button, type ButtonProps } from "./button.tsx";
import { Checkbox } from "./checkbox.tsx";
import { Popover } from "./popover.tsx";
import { ScrollArea } from "./scroll-area.tsx";
import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableFooter,
	TableGroupRow,
	TableHead,
	TableHeader,
	TableRow,
	TableSpacerRow,
} from "./table.tsx";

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
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead compact />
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

/** 쉴 때 밑줄은 열 폭(좌우 24px 안쪽)이고, 위에 붙으면 판의 양 끝까지 닿는다. 열과 줄의 자리는 그대로다. */
export const BleedHeader: Story = {
	name: "위에 붙은 머리는 밑줄과 바탕이 판의 양 끝까지 닿는다",
	render: () => (
		<div data-monti-surface="block" className="flex h-60 w-160 flex-col bg-block">
			<ScrollArea layout="page">
				<p className="flex-none pb-10 text-type-body">글 목록</p>
				<Table layout="fixed" bleed>
					<TableHeader>
						<TableRow>
							<TableHead>제목</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{Array.from({ length: 20 }, (_, index) => `글 ${index + 1}`).map((title) => (
							<TableRow key={title}>
								<TableCell>{title}</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</ScrollArea>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const viewport = canvasElement.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
		const head = canvasElement.querySelector("thead") as HTMLElement;
		const band = () => canvasElement.querySelector('[data-slot="table-stuck-band"] > div');
		const edges = (element: Element | null) => {
			const { left, right, top, bottom } = (element as Element).getBoundingClientRect();
			return { left, right, top, bottom };
		};
		const table = canvas.getByRole("table");
		const widths = () => [table.getBoundingClientRect().width, viewport.clientWidth];
		await expect(widths()).toEqual([592, 640]);
		await expect(band()).toBeNull();
		viewport.scrollTop = 200;
		await waitFor(() => expect(band()).not.toBeNull());
		const { left, right } = edges(viewport);
		const { top, bottom } = edges(head);
		await expect(edges(band())).toEqual({ left, right, top, bottom });
		await expect(head.getBoundingClientRect().top).toBe(viewport.getBoundingClientRect().top);
		await expect(widths()).toEqual([592, 640]);
		viewport.scrollTop = 0;
		await waitFor(() => expect(band()).toBeNull());
	},
};

/** 셀 사이의 세로선: 셀마다 오른쪽 끝에 선이 섰으면 그 높이(px), 없으면 0. */
const dividers = (root: HTMLElement) =>
	[...root.querySelectorAll("th")].map((head) => {
		const mark = getComputedStyle(head, "::after");
		return mark.content === "none" ? 0 : Number.parseFloat(mark.height);
	});

export const HeadDividers: Story = {
	name: "머리 셀 사이에는 머리 높이보다 짧은 세로선이 서고, 체크 상자나 아이콘만 든 셀 옆에는 서지 않는다",
	render: () => (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead compact />
					<TableHead grow>제목</TableHead>
					<TableHead>글쓴이</TableHead>
					<TableHead align="end">글자 수</TableHead>
					<TableHead compact />
				</TableRow>
			</TableHeader>
		</Table>
	),
	play: async ({ canvasElement }) => {
		await expect(dividers(canvasElement)).toEqual([0, 14, 14, 0, 0]);
	},
};

export const ResizeDivider: Story = {
	name: "폭을 조절하는 머리 셀은 쉴 때도 손잡이 자리에 같은 짧은 세로선이 선다",
	render: () => (
		<Table layout="fixed">
			<TableHeader>
				<TableRow>
					<TableHead onResize={() => {}} resizeLabel="제목 열 너비 조절">
						제목
					</TableHead>
					<TableHead>글쓴이</TableHead>
				</TableRow>
			</TableHeader>
		</Table>
	),
	play: async ({ canvas, canvasElement }) => {
		const line = canvas.getByRole("button", { name: "제목 열 너비 조절" }).firstElementChild as HTMLElement;
		const { width, height, backgroundColor } = getComputedStyle(line);
		await expect([width, height, dividers(canvasElement)]).toEqual(["1px", "14px", [0, 0]]);
		await expect(backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
	},
};

export const GroupRows: Story = {
	name: "줄을 묶은 몸마다 이름 줄이 서고, 가리켜도 칠해지지 않는다",
	render: () => (
		<Table>
			{["고정됨", "기타"].map((group, index) => (
				<TableBody key={group}>
					<TableGroupRow colSpan={2}>{group}</TableGroupRow>
					{POSTS.slice(index, index + 1).map((post) => (
						<TableRow key={post.title}>
							<TableCell grow>{post.title}</TableCell>
							<TableCell>{post.author}</TableCell>
						</TableRow>
					))}
				</TableBody>
			))}
		</Table>
	),
	play: async ({ canvas, userEvent }) => {
		const label = canvas.getByText("고정됨");
		await userEvent.hover(label);
		await expect(label).toHaveAttribute("scope", "rowgroup");
		await expect(getComputedStyle(label).backgroundColor).toBe("rgba(0, 0, 0, 0)");
		await expect(canvas.getAllByRole("rowgroup")).toHaveLength(2);
	},
};

export const SpacerRow: Story = {
	name: "그리지 않은 줄들의 자리는 빈 줄이 지키고, 화면 읽기에는 없다",
	render: () => (
		<Table>
			<TableBody>
				<TableSpacerRow height={400} colSpan={1} />
				<TableRow>
					<TableCell>글 11</TableCell>
				</TableRow>
				<TableSpacerRow height={0} colSpan={1} />
			</TableBody>
		</Table>
	),
	play: async ({ canvas, canvasElement }) => {
		const spacers = canvasElement.querySelectorAll<HTMLElement>('[data-slot="table-spacer"]');
		await expect([...spacers].map((row) => row.offsetHeight)).toEqual([400]);
		await expect(canvas.getAllByRole("row")).toHaveLength(1);
	},
};
