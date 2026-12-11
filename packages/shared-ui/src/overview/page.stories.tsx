import type { Meta, StoryObj } from "@storybook/react-vite";
import { Grid, List } from "../icons.ts";
import { BulkBar } from "../patterns/bulk-bar.tsx";
import { FilterButton, FilterChip } from "../patterns/filter.tsx";
import { ListFooter, PageSizeMenu, Pagination } from "../patterns/pagination.tsx";
import { ColumnHeader, HeadEnd, SelectAll, TABLE_COLUMN, Table, TableHeader } from "../patterns/table.tsx";
import { Toolbar } from "../patterns/toolbar.tsx";
import { Button } from "../primitives/button.tsx";
import { Count } from "../primitives/count.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { MenuItem } from "../primitives/menu.tsx";
import { LONG_LABEL, LONG_TITLE } from "../stories/extremes.ts";
import { Board, Caption, PSEUDO } from "../stories/kit.tsx";

const meta = { title: "Overview/Page", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const menu = <MenuItem>이미지</MenuItem>;
const views = (
	<>
		<IconButton label="격자로 보기" size="sm" pressed>
			<Grid />
		</IconButton>
		<IconButton label="목록으로 보기" size="sm">
			<List />
		</IconButton>
	</>
);
const COLUMNS = [TABLE_COLUMN.check, 104, undefined, 104, TABLE_COLUMN.actions] as const;
const noop = () => {};

function Filters({ on, disabled }: { on?: boolean; disabled?: boolean }) {
	return (
		<>
			{on ? (
				<FilterChip label="종류" value="이미지" named menu={menu} onClear={noop} />
			) : (
				<FilterButton label="종류" menu={menu} disabled={disabled} />
			)}
			<FilterButton label="사용" menu={menu} disabled={disabled} />
			<FilterButton label="최근 수정순" sort="desc" disabled={disabled} onClick={noop} />
		</>
	);
}

function State({ name, className, children }: { name: string; className?: string; children: React.ReactNode }) {
	return (
		<div>
			<Caption>{name}</Caption>
			<div className={className}>{children}</div>
		</div>
	);
}

/** 개요의 절: 페이지 머리 문서의 순서(제목 행 · 툴바), 그다음 목록 문서의 순서(일괄 막대 · 빈 상태 · 페이지 나누기). */
export const Overview: Story = {
	render: () => (
		<>
			<Board title="툴바 · 거르기" columns={2}>
				<State name="rest (page 48px)">
					<Toolbar label="거르기" end={views}>
						<Filters />
					</Toolbar>
				</State>
				<State name="rest (head 36px)">
					<Toolbar label="거르기" size="head" end={views}>
						<Filters />
					</Toolbar>
				</State>
				<State name="hover" className="sb-hover">
					<Toolbar label="거르기" size="head">
						<Filters on />
					</Toolbar>
				</State>
				<State name="focus-visible" className="sb-focus">
					<Toolbar label="거르기" size="head">
						<Filters on />
					</Toolbar>
				</State>
				<State name="켜진 조건 (이름 x 그대로, 점 없음)">
					<Toolbar label="거르기" size="head" end={views}>
						<Filters on />
					</Toolbar>
				</State>
				<State name="disabled">
					<Toolbar label="거르기" size="head">
						<Filters disabled />
					</Toolbar>
				</State>
				<State name="긴 이름(줄 바꿈) · 긴 값(잘림)">
					<Toolbar label="긴 조건" size="head" end={views}>
						<FilterButton label={LONG_LABEL} menu={menu} />
						<FilterChip label="태그" value={LONG_TITLE} named menu={menu} onClear={noop} />
					</Toolbar>
				</State>
				<State name="조건 여럿(다음 줄로)">
					<Toolbar label="조건 여럿" size="head">
						{Array.from({ length: 14 }, (_, index) => (
							<FilterButton key={`f-${index + 1}`} label={`조건 ${index + 1}`} menu={menu} />
						))}
					</Toolbar>
				</State>
			</Board>
			<Board title="일괄 막대" columns={2}>
				<State name="열 이름 줄 (고르기 전)">
					<Table label="글" columns={COLUMNS}>
						<TableHeader>
							<SelectAll state="none" onChange={noop} />
							<ColumnHeader label="상태" />
							<ColumnHeader label="제목" />
							<ColumnHeader label="수정한 날" align="end" />
							<HeadEnd />
						</TableHeader>
					</Table>
				</State>
				<State name="같은 자리의 막대 (고른 뒤, 같은 36px)">
					<Table label="글" columns={COLUMNS}>
						<TableHeader>
							<BulkBar
								label="3개 선택"
								span={COLUMNS.length}
								selectAll={{ state: "some", onChange: noop }}
								more={menu}
								onClear={noop}
								clearLabel="선택 해제"
							>
								<Button size="sm" variant="ghost">
									발행
								</Button>
								<Button size="sm" variant="ghost">
									보관
								</Button>
							</BulkBar>
						</TableHeader>
					</Table>
				</State>
				<State name="떠 있는 막대 (float)">
					<BulkBar place="float" label="3개 선택" more={menu} onClear={noop} clearLabel="선택 해제">
						<Button size="sm" variant="ghost">
							발행
						</Button>
						<Button size="sm" variant="ghost">
							보관
						</Button>
					</BulkBar>
				</State>
				<State name="hover" className="sb-hover">
					<BulkBar place="float" label="200개 선택" onClear={noop} clearLabel="선택 해제">
						<Button size="sm" variant="ghost">
							발행
						</Button>
					</BulkBar>
				</State>
			</Board>
			<Board title="페이지 나누기" columns={2}>
				{[
					{ name: "첫 쪽", page: 1, count: 12 },
					{ name: "가운데", page: 6, count: 12 },
					{ name: "마지막 쪽", page: 12, count: 12 },
					{ name: "세 자리 쪽(같은 칸 너비)", page: 250, count: 480 },
				].map(({ name, page, count }) => (
					<State key={name} name={name}>
						<ListFooter
							end={<Pagination page={page} count={count} onPageChange={noop} previousLabel="이전" nextLabel="다음" />}
						>
							<Count>1–25 / 148</Count>
							<PageSizeMenu label="25개씩" value={25} options={[{ value: 25, label: "25개씩" }]} onValueChange={noop} />
						</ListFooter>
					</State>
				))}
				<State name="hover" className="sb-hover">
					<ListFooter end={<Pagination page={2} count={5} onPageChange={noop} previousLabel="이전" nextLabel="다음" />}>
						<Count>26–50 / 120</Count>
					</ListFooter>
				</State>
				<State name="focus-visible" className="sb-focus">
					<ListFooter end={<Pagination page={2} count={5} onPageChange={noop} previousLabel="이전" nextLabel="다음" />}>
						<Count>26–50 / 120</Count>
					</ListFooter>
				</State>
			</Board>
		</>
	),
};
