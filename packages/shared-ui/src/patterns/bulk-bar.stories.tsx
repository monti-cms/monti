import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "../primitives/button.tsx";
import { Caret } from "../primitives/caret.tsx";
import { MenuItem, MenuSeparator } from "../primitives/menu.tsx";
import { LONG_LABEL, storyRows } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { BulkBar } from "./bulk-bar.tsx";
import {
	ColumnHeader,
	HeadEnd,
	RowActions,
	RowCheck,
	RowMore,
	RowTitle,
	SelectAll,
	TABLE_COLUMN,
	Table,
	TableBody,
	TableCell,
	TableHeader,
	TableRow,
} from "./table.tsx";

const meta = {
	title: "Table/BulkBar",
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

const COLUMNS = [TABLE_COLUMN.check, 104, undefined, 104, TABLE_COLUMN.actions] as const;
const more = (
	<>
		<MenuItem>내보내기</MenuItem>
		<MenuSeparator />
		<MenuItem variant="danger">휴지통으로</MenuItem>
	</>
);
const actions = (
	<>
		<Button size="sm" variant="ghost">
			발행
		</Button>
		<Button size="sm" variant="ghost">
			보관
		</Button>
		<Button size="sm" variant="ghost">
			폴더로
			<Caret />
		</Button>
	</>
);

/** 고르면 열 이름 줄이 막대가 되고(같은 36px), 모두 풀면 돌아온다. Esc도 푼다. */
function Demo({
	count = 6,
	initial = ["row-1", "row-2"],
	label,
}: {
	count?: number;
	initial?: string[];
	label?: string;
}) {
	const rows = storyRows(count);
	const [picked, setPicked] = useState<readonly string[]>(initial);
	const state = picked.length === 0 ? "none" : picked.length === rows.length ? "all" : "some";
	const selectAll = {
		state,
		onChange: (on: boolean) => setPicked(on ? rows.map((row) => row.id) : []),
	} as const;
	return (
		<Table label="글" columns={COLUMNS}>
			<TableHeader>
				{picked.length > 0 ? (
					<BulkBar
						label={label ?? `${picked.length}개 선택`}
						selectAll={selectAll}
						span={COLUMNS.length}
						more={more}
						onClear={() => setPicked([])}
						clearLabel="선택 해제"
					>
						{actions}
					</BulkBar>
				) : (
					<>
						<SelectAll {...selectAll} />
						<ColumnHeader label="상태" />
						<ColumnHeader label="제목" />
						<ColumnHeader label="수정한 날" align="end" />
						<HeadEnd />
					</>
				)}
			</TableHeader>
			<TableBody>
				{rows.map((row) => (
					<TableRow key={row.id} selected={picked.includes(row.id)}>
						<RowCheck
							checked={picked.includes(row.id)}
							onCheckedChange={(on) =>
								setPicked((now) => (on ? [...now, row.id] : now.filter((each) => each !== row.id)))
							}
							label={`${row.title} 고르기`}
						/>
						<TableCell>{row.status}</TableCell>
						<RowTitle title={row.title} href={`#${row.id}`} />
						<TableCell align="end" mono>
							{row.date}
						</TableCell>
						<RowActions>
							<RowMore menu={more} />
						</RowActions>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

export const Default: Story = { render: () => <Demo /> };
export const Hover: Story = { parameters: forced("hover"), render: () => <Demo count={2} /> };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: () => <Demo count={2} /> };
export const AllSelected: Story = { render: () => <Demo count={3} initial={["row-0", "row-1", "row-2"]} /> };
export const NoneSelected: Story = { render: () => <Demo initial={[]} /> };
/** 긴 개수 말과 좁은 표: 동작이 다음 줄로 넘어가도 잘리지 않는다. */
export const LongContent: Story = {
	render: () => (
		<div style={{ width: 560 }}>
			<Demo label={LONG_LABEL} />
		</div>
	),
};
export const ManyRows: Story = { render: () => <Demo count={200} initial={storyRows(120).map((row) => row.id)} /> };
export const Float: Story = {
	render: () => (
		<div style={{ height: 160, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
			<BulkBar place="float" label="3개 선택" more={more} onClear={() => {}} clearLabel="선택 해제">
				{actions}
			</BulkBar>
		</div>
	),
};
export const Dark: Story = { globals: { theme: "dark" }, render: () => <Demo /> };
