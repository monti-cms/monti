import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Count } from "../primitives/count.tsx";
import { TextButton } from "../primitives/text-button.tsx";
import { forced, Width } from "../stories/kit.tsx";
import { ListFooter, PageSizeMenu, Pagination } from "./pagination.tsx";

const meta = {
	title: "Table/Pagination",
	decorators: [
		(Story) => (
			<Width>
				<Story />
			</Width>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SIZES = [
	{ value: 25, label: "25개씩" },
	{ value: 50, label: "50개씩" },
	{ value: 100, label: "100개씩" },
] as const;

function Footer({
	start = 1,
	count = 12,
	total = 148,
	filters = false,
	layout,
}: {
	start?: number;
	count?: number;
	total?: number;
	filters?: boolean;
	layout?: "inset" | "bar";
}) {
	const [page, setPage] = useState(start);
	const [size, setSize] = useState<25 | 50 | 100>(25);
	const first = (page - 1) * size + 1;
	return (
		<ListFooter
			layout={layout}
			end={
				<>
					{filters && (
						<span>
							필터 2개 ·{" "}
							<TextButton variant="underline" size="caption">
								모두 지우기
							</TextButton>
						</span>
					)}
					<Pagination
						page={page}
						count={count}
						onPageChange={setPage}
						label="쪽"
						previousLabel="이전"
						nextLabel="다음"
					/>
				</>
			}
		>
			<Count>
				{total === 0 ? "0" : `${first}–${Math.min(first + size - 1, total)}`} / {total}
			</Count>
			<PageSizeMenu label={`${size}개씩`} value={size} options={SIZES} onValueChange={setSize} />
		</ListFooter>
	);
}

export const Default: Story = { render: () => <Footer /> };
export const Middle: Story = { render: () => <Footer start={6} /> };
export const Last: Story = { render: () => <Footer start={12} /> };
export const FewPages: Story = { render: () => <Footer count={3} total={60} /> };
/** 한 쪽뿐이면 쪽 넘기기가 없다. */
export const OnePage: Story = { render: () => <Footer count={1} total={8} /> };
export const Empty: Story = { render: () => <Footer count={0} total={0} /> };
/** 쪽이 아주 많다(세 자리): 모든 쪽 버튼이 같은 너비라 넘겨도 줄의 너비가 같다. */
export const ManyItems: Story = { render: () => <Footer start={250} count={480} total={12000} filters /> };
/** #564 목록의 바닥 줄: 표의 가장자리에서 시작하는 48px 한 줄. */
export const Bar: Story = { render: () => <Footer layout="bar" filters /> };
export const Hover: Story = { parameters: forced("hover"), render: () => <Footer /> };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: () => <Footer /> };
export const Dark: Story = { globals: { theme: "dark" }, render: () => <Footer start={6} filters /> };
