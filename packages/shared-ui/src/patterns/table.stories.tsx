import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Edit, TrashCan } from "../icons.ts";
import { Button } from "../primitives/button.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { MenuCheckboxItem, MenuItem, MenuRadioGroup, MenuRadioItem, MenuSeparator } from "../primitives/menu.tsx";
import { LONG_LABEL, LONG_SLUG, LONG_TITLE, type StoryRow, storyRows } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import {
	ColumnHeader,
	HeadEnd,
	NoMatchRow,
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
	title: "Table/Table",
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

const COLUMNS = [TABLE_COLUMN.check, 120, undefined, 152, 96, TABLE_COLUMN.actions] as const;

const rowMenu = (
	<>
		<MenuItem>복제</MenuItem>
		<MenuSeparator />
		<MenuItem variant="danger">휴지통으로</MenuItem>
	</>
);
const statusMenu = (
	<>
		<MenuCheckboxItem checked onCheckedChange={() => {}}>
			발행됨
		</MenuCheckboxItem>
		<MenuCheckboxItem checked={false} onCheckedChange={() => {}}>
			수정 중
		</MenuCheckboxItem>
		<MenuCheckboxItem checked={false} onCheckedChange={() => {}}>
			초안
		</MenuCheckboxItem>
	</>
);
const sortMenu = (
	<MenuRadioGroup value="desc" onValueChange={() => {}}>
		<MenuRadioItem value="desc">최근부터</MenuRadioItem>
		<MenuRadioItem value="asc">오래전부터</MenuRadioItem>
	</MenuRadioGroup>
);

interface DemoProps {
	rows: readonly StoryRow[];
	picked?: readonly string[];
	filtered?: boolean;
	disabledRow?: string;
	titleLabel?: string;
	stale?: boolean;
}

/** 글 목록 모양의 표 하나(고르기를 손에 쥔다). */
function Demo({ rows, picked = [], filtered, disabledRow, titleLabel = "제목", stale }: DemoProps) {
	const [selected, setSelected] = useState<readonly string[]>(picked);
	const toggle = (id: string, on: boolean) =>
		setSelected((now) => (on ? [...now, id] : now.filter((each) => each !== id)));
	const state = selected.length === 0 ? "none" : selected.length === rows.length ? "all" : "some";
	return (
		<Table label="글" columns={COLUMNS} stale={stale}>
			<TableHeader>
				<SelectAll
					state={state}
					disabled={rows.length === 0}
					onChange={(on) => setSelected(on ? rows.map((row) => row.id) : [])}
				/>
				<ColumnHeader
					label="상태"
					menu={statusMenu}
					filter={filtered ? { value: "발행됨", named: true, onClear: () => {} } : undefined}
				/>
				<ColumnHeader label={titleLabel} />
				<ColumnHeader
					label="태그"
					menu={statusMenu}
					filter={filtered ? { value: "여행, 사막, 밤하늘, 사진, 별자리", onClear: () => {} } : undefined}
				/>
				<ColumnHeader label="수정한 날" align="end" menu={sortMenu} sort="desc" />
				<HeadEnd />
			</TableHeader>
			<TableBody>
				{rows.length === 0 && (
					<NoMatchRow
						span={COLUMNS.length}
						message="맞는 것이 없습니다."
						action={
							<Button size="sm" variant="ghost">
								필터 해제
							</Button>
						}
					/>
				)}
				{rows.map((row) => (
					<TableRow key={row.id} selected={selected.includes(row.id)} disabled={row.id === disabledRow}>
						<RowCheck
							checked={selected.includes(row.id)}
							onCheckedChange={(on) => toggle(row.id, on)}
							label={`${row.title} 고르기`}
						/>
						<TableCell truncate>{row.status}</TableCell>
						<RowTitle title={row.title} address={row.slug} href={`#${row.id}`} />
						<TableCell truncate tone="muted">
							{row.tags}
						</TableCell>
						<TableCell align="end" mono>
							{row.date}
						</TableCell>
						<RowActions>
							<RowMore menu={rowMenu} />
						</RowActions>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

const ROWS = storyRows(6);

export const Default: Story = { render: () => <Demo rows={ROWS} /> };
export const Hover: Story = {
	...Default,
	parameters: forced("hover"),
	render: () => <Demo rows={ROWS.slice(0, 2)} />,
};
export const FocusVisible: Story = {
	...Default,
	parameters: forced("focusVisible"),
	render: () => <Demo rows={ROWS.slice(0, 2)} />,
};
export const Selected: Story = { ...Default, render: () => <Demo rows={ROWS} picked={["row-1", "row-2"]} /> };
export const AllSelected: Story = {
	...Default,
	render: () => <Demo rows={ROWS.slice(0, 3)} picked={["row-0", "row-1", "row-2"]} />,
};
export const Disabled: Story = { ...Default, render: () => <Demo rows={ROWS} disabledRow="row-2" /> };
export const Filtered: Story = { ...Default, render: () => <Demo rows={ROWS} filtered /> };
export const Stale: Story = { ...Default, render: () => <Demo rows={ROWS} stale /> };
export const NoMatch: Story = { ...Default, render: () => <Demo rows={[]} filtered /> };

/** 200자 제목, 끊김 없는 120자 주소, 긴 열 이름(줄을 바꾼다), 긴 태그. 잘린 값을 가리키면 툴팁이 온전히 말한다. */
export const LongContent: Story = {
	...Default,
	render: () => (
		<Demo
			titleLabel={LONG_LABEL}
			rows={[
				{ ...ROWS[0], id: "long", title: LONG_TITLE, slug: LONG_SLUG, tags: LONG_TITLE } as StoryRow,
				{ ...ROWS[1], id: "slug", title: "짧은 제목", slug: LONG_SLUG } as StoryRow,
				{ ...ROWS[2], id: "unbroken", title: LONG_SLUG.repeat(2), slug: "/x" } as StoryRow,
			]}
		/>
	),
};
export const ManyRows: Story = { ...Default, render: () => <Demo rows={storyRows(200)} /> };

/** 열이 많아 표가 자리보다 넓다: 표 안에서 가로로 스크롤하고 ⋯ 칸은 오른쪽에 붙는다. */
export const ManyColumns: Story = {
	...Default,
	render: () => {
		const extra = Array.from({ length: 12 }, (_, index) => `필드 ${index + 1}`);
		return (
			<div>
				<Table
					label="필드가 많은 표"
					columns={[TABLE_COLUMN.check, undefined, ...extra.map(() => 120), TABLE_COLUMN.actions]}
				>
					<TableHeader>
						<SelectAll state="none" onChange={() => {}} />
						<ColumnHeader label="제목" />
						{extra.map((name) => (
							<ColumnHeader key={name} label={name} menu={statusMenu} />
						))}
						<HeadEnd />
					</TableHeader>
					<TableBody>
						{storyRows(4).map((row) => (
							<TableRow key={row.id}>
								<RowCheck checked={false} onCheckedChange={() => {}} label={`${row.title} 고르기`} />
								<RowTitle title={row.title} href={`#${row.id}`} />
								{extra.map((name) => (
									<TableCell key={name} truncate tone="muted">
										{row.tags}
									</TableCell>
								))}
								<RowActions>
									<RowMore menu={rowMenu} />
								</RowActions>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		);
	},
};

/** 끝 칸의 아이콘 버튼 둘: 상자는 끝에서 12px 안에서 끝난다. 폴더 행과 제목 없는 행. */
export const RowKinds: Story = {
	...Default,
	render: () => (
		<Table label="여러 행" columns={[TABLE_COLUMN.check, undefined, 96, 74]}>
			<TableHeader>
				<SelectAll state="none" onChange={() => {}} />
				<ColumnHeader label="이름" />
				<ColumnHeader label="크기" align="end" />
				<HeadEnd />
			</TableHeader>
			<TableBody>
				<TableRow>
					<RowCheck checked={false} onCheckedChange={() => {}} label="안내 고르기" />
					<RowTitle folder title="안내" note="글 4" href="#folder" />
					<TableCell align="end" />
					<RowActions />
				</TableRow>
				<TableRow>
					<RowCheck checked={false} onCheckedChange={() => {}} label="제목 없음 고르기" />
					<RowTitle untitled title="제목 없음" address="/posts/untitled" href="#untitled" />
					<TableCell align="end" mono>
						1.2MB
					</TableCell>
					<RowActions>
						<IconButton label="편집">
							<Edit />
						</IconButton>
						<IconButton label="지우기" tone="danger">
							<TrashCan />
						</IconButton>
					</RowActions>
				</TableRow>
				<TableRow twoLine>
					<RowCheck checked={false} onCheckedChange={() => {}} label="둘째 줄 고르기" />
					<TableCell wrap>{LONG_TITLE}</TableCell>
					<TableCell align="end" mono>
						12KB
					</TableCell>
					<RowActions>
						<RowMore menu={rowMenu} />
					</RowActions>
				</TableRow>
			</TableBody>
		</Table>
	),
};
export const Dark: Story = {
	...Default,
	globals: { theme: "dark" },
	render: () => <Demo rows={ROWS} picked={["row-1"]} filtered />,
};

/** 열 경계를 끌거나(포커스 후 ←→ 16px, Shift 64px) 두 번 눌러 시작 너비로: 끈 열만 바뀌고 제목 열이 나머지를 갖는다. */
export const ResizableColumns: Story = {
	render: () => {
		function Demo2() {
			const [widths, setWidths] = useState({ status: 120, tags: 152 });
			const [held, setHeld] = useState(false);
			const resize = (id: keyof typeof widths, initial: number, label: string) => ({
				value: widths[id],
				label,
				resizing: held,
				onChange: (value: number, commit: boolean) => {
					setWidths((now) => ({ ...now, [id]: value }));
					setHeld(!commit);
				},
				onReset: () => setWidths((now) => ({ ...now, [id]: initial })),
			});
			const rows = storyRows(4);
			return (
				<Table label="글" columns={[TABLE_COLUMN.check, widths.status, undefined, widths.tags, TABLE_COLUMN.actions]}>
					<TableHeader>
						<SelectAll state="none" onChange={() => {}} />
						<ColumnHeader label="상태" menu={statusMenu} resize={resize("status", 120, "상태 열 너비 조절")} />
						<ColumnHeader label="제목" />
						<ColumnHeader label="태그" menu={statusMenu} resize={resize("tags", 152, "태그 열 너비 조절")} />
						<HeadEnd />
					</TableHeader>
					<TableBody>
						{rows.map((row) => (
							<TableRow key={row.id}>
								<RowCheck checked={false} onCheckedChange={() => {}} label={`${row.title} 고르기`} />
								<TableCell truncate>{row.status}</TableCell>
								<RowTitle title={row.title} address={row.slug} href={`#${row.id}`} />
								<TableCell truncate tone="muted">
									{row.tags}
								</TableCell>
								<RowActions>
									<RowMore menu={rowMenu} />
								</RowActions>
							</TableRow>
						))}
					</TableBody>
				</Table>
			);
		}
		return <Demo2 />;
	},
};
