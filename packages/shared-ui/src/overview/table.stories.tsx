import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListSection, ListSectionRow } from "../patterns/list-section.tsx";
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
} from "../patterns/table.tsx";
import { Button } from "../primitives/button.tsx";
import { MenuCheckboxItem, MenuItem } from "../primitives/menu.tsx";
import { LONG_LABEL, LONG_SLUG, LONG_TITLE, storyRows } from "../stories/extremes.ts";
import { Board, Caption, PSEUDO } from "../stories/kit.tsx";

const meta = { title: "Overview/Table List", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const menu = (
	<MenuCheckboxItem checked onCheckedChange={() => {}}>
		발행됨
	</MenuCheckboxItem>
);
const more = <RowMore menu={<MenuItem>복제</MenuItem>} />;
const COLUMNS = [TABLE_COLUMN.check, 104, undefined, 104, TABLE_COLUMN.actions] as const;

/** 머리의 전체 고르기는 행을 따른다: 고른 행 수에 따라 none · some · all, 행이 없으면 꺼진 빈 상자. */
function Head({
	filtered,
	label = "제목",
	state = "none",
	empty = false,
}: {
	filtered?: boolean;
	label?: string;
	state?: "none" | "some" | "all";
	empty?: boolean;
}) {
	return (
		<TableHeader>
			<SelectAll state={state} disabled={empty} onChange={() => {}} />
			<ColumnHeader
				label="상태"
				menu={menu}
				filter={filtered ? { value: "초안", named: true, onClear: () => {} } : undefined}
			/>
			<ColumnHeader label={label} />
			<ColumnHeader label="수정한 날" align="end" sort="desc" menu={menu} />
			<HeadEnd />
		</TableHeader>
	);
}

function Row({
	title = "봄에 쓴 첫 글",
	slug = "/posts/first-spring",
	selected = false,
	disabled = false,
	state,
}: {
	title?: string;
	slug?: string;
	selected?: boolean;
	disabled?: boolean;
	state?: string;
}) {
	return (
		<TableRow selected={selected} disabled={disabled}>
			<RowCheck checked={selected} onCheckedChange={() => {}} label={`${title} 고르기`} />
			<TableCell truncate>{state ?? "초안"}</TableCell>
			<RowTitle title={title} address={slug} href="#row" />
			<TableCell align="end" mono>
				10. 28
			</TableCell>
			<RowActions>{more}</RowActions>
		</TableRow>
	);
}

/** 상태마다 한 줄짜리 표: 그 표의 행에만 상태 클래스를 씌운다(`PSEUDO`). */
function StateTable({
	name,
	className,
	selected,
	disabled,
}: {
	name: string;
	className?: string;
	selected?: boolean;
	disabled?: boolean;
}) {
	return (
		<div>
			<Caption>{name}</Caption>
			<div className={className}>
				<Table label={name} columns={COLUMNS}>
					<Head state={selected ? "all" : "none"} />
					<TableBody>
						<Row state={name} selected={selected} disabled={disabled} />
					</TableBody>
				</Table>
			</div>
		</div>
	);
}

export const Overview: Story = {
	render: () => (
		<>
			<Board title="목록 행 · 상태" columns={2}>
				<StateTable name="rest" />
				<StateTable name="hover" className="sb-hover" />
				<StateTable name="focus-visible" className="sb-focus" />
				<StateTable name="selected" selected />
				<StateTable name="disabled" disabled />
				<div>
					<Caption>열 이름: 꺼진 필터 → 켜진 필터(이름 x 그대로)</Caption>
					<Table label="필터" columns={COLUMNS}>
						<Head filtered />
						<TableBody>
							<Row />
						</TableBody>
					</Table>
				</div>
			</Board>
			<Board title="극단 사례" columns={2}>
				<div>
					<Caption>200자 제목 · 120자 주소 · 긴 열 이름(줄 바꿈)</Caption>
					<Table label="긴 값" columns={COLUMNS}>
						<Head label={LONG_LABEL} />
						<TableBody>
							<Row title={LONG_TITLE} slug={LONG_SLUG} />
							<Row title="짧은 제목" slug={LONG_SLUG} />
							<Row title={LONG_SLUG} slug="/x" />
						</TableBody>
					</Table>
				</div>
				<div>
					<Caption>맞는 것 없음 · 폴더 행 · 제목 없음</Caption>
					<Table label="빈 표" columns={COLUMNS}>
						<Head filtered empty />
						<TableBody>
							<NoMatchRow
								span={COLUMNS.length}
								message="맞는 것이 없습니다."
								action={
									<Button size="sm" variant="ghost">
										필터 해제
									</Button>
								}
							/>
						</TableBody>
					</Table>
					<Table label="폴더" columns={COLUMNS}>
						<TableBody>
							<TableRow>
								<RowCheck checked={false} onCheckedChange={() => {}} label="안내 고르기" />
								<TableCell />
								<RowTitle folder title="안내" note="글 4" href="#folder" />
								<TableCell />
								<RowActions />
							</TableRow>
							<TableRow>
								<RowCheck checked={false} onCheckedChange={() => {}} label="제목 없음 고르기" />
								<TableCell>초안</TableCell>
								<RowTitle untitled title="제목 없음" href="#untitled" />
								<TableCell align="end" mono>
									10. 01
								</TableCell>
								<RowActions>{more}</RowActions>
							</TableRow>
						</TableBody>
					</Table>
				</div>
			</Board>
			<Board title="많은 행 (200)">
				<div style={{ maxHeight: 320, overflowY: "auto" }}>
					<Table label="많은 행" columns={COLUMNS} stickyHeader>
						<Head />
						<TableBody>
							{storyRows(200).map((row) => (
								<Row key={row.id} title={row.title} slug={row.slug} state={row.status} />
							))}
						</TableBody>
					</Table>
				</div>
			</Board>
			<Board title="제목 있는 표" columns={2}>
				<ListSection title="저장된 키" count={2}>
					<ListSectionRow
						title="Anthropic 개인"
						titleCount="…a1b2"
						meta="1.24M 토큰"
						end={
							<Button size="sm" variant="ghost">
								바꾸기
							</Button>
						}
					/>
					<ListSectionRow title="OpenAI" titleCount="…9f2c" muted meta="사용 없음" metaTone="faint" />
				</ListSection>
				<ListSection title={LONG_LABEL} count={1} countTone="warning">
					<ListSectionRow
						title={LONG_TITLE}
						meta={LONG_SLUG}
						metaMono
						end={
							<Button size="sm" variant="ghost-danger">
								지우기
							</Button>
						}
					/>
				</ListSection>
			</Board>
		</>
	),
};
