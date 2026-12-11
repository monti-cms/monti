import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import {
	BulkBar,
	Button,
	type Column,
	DataTable,
	FilterBar,
	type FilterChip,
	Icon,
	Menu,
	MenuItem,
	PageHeader,
	StatusLabel,
	type StatusTone,
	TableEmpty,
} from "../index.ts";

const meta: Meta = { title: "List", parameters: { layout: "fullscreen" } };
export default meta;

interface Post {
	id: string;
	title: string;
	status: StatusTone;
	tags: string;
	author: string;
	date: string;
}

const posts: Post[] = [
	{ id: "1", title: "API 키 넣기", status: "changed", tags: "리뷰, 번역", author: "정유나", date: "08. 15" },
	{
		id: "2",
		title: "휴지통에서 되살리기",
		status: "published",
		tags: "기술, 사진",
		author: "Alex Kim",
		date: "08. 06",
	},
	{ id: "3", title: "본문 블록 둘러보기", status: "draft", tags: "디자인, 메모", author: "김하늘", date: "07. 28" },
	{ id: "4", title: "코드 블록 쓰기", status: "published", tags: "번역, 안내", author: "이도윤", date: "07. 19" },
	{ id: "5", title: "표 넣기", status: "changed", tags: "사진, 소식", author: "박서연", date: "07. 10" },
	{ id: "6", title: "각주 달기", status: "published", tags: "메모, 리뷰", author: "최민준", date: "07. 01" },
];

const columns: Column<Post>[] = [
	{ id: "status", header: "상태", width: "110px", render: (row) => <StatusLabel tone={row.status} /> },
	{ id: "title", header: "제목", render: (row) => <strong>{row.title}</strong> },
	{ id: "tags", header: "태그", width: "160px", render: (row) => row.tags },
	{ id: "author", header: "글쓴이", width: "140px", render: (row) => row.author },
	{ id: "date", header: "수정한 날", width: "110px", align: "end", render: (row) => row.date },
];

export const Table: StoryObj = {
	render: () => {
		const [selected, setSelected] = useState<Set<string>>(new Set(["4", "5"]));
		const [chips, setChips] = useState<FilterChip[]>([
			{ id: "status", label: "상태", value: "발행됨" },
			{ id: "tag", label: "태그", value: "기술" },
		]);
		return (
			<div style={{ padding: 24, position: "relative", minHeight: 520 }}>
				<PageHeader title="글" count={posts.length}>
					<Button variant="primary" size="lg">
						새 글
					</Button>
				</PageHeader>
				<div style={{ margin: "16px 0" }}>
					<FilterBar chips={chips} onRemove={(id) => setChips(chips.filter((chip) => chip.id !== id))} />
				</div>
				<DataTable
					aria-label="글 목록"
					columns={columns}
					rows={posts}
					getKey={(row) => row.id}
					selected={selected}
					onSelectedChange={setSelected}
					rowActions={() => (
						<Menu
							trigger={
								<Button iconOnly size="sm" variant="quiet" aria-label="더 보기">
									<Icon icon={MoreHorizontal} />
								</Button>
							}
							align="end"
						>
							<MenuItem>열기</MenuItem>
							<MenuItem danger>휴지통으로</MenuItem>
						</Menu>
					)}
				/>
				{selected.size > 0 ? (
					<div style={{ position: "absolute", left: "50%", bottom: 24, translate: "-50% 0" }}>
						<BulkBar count={selected.size}>
							<Button variant="quiet" size="sm">
								발행
							</Button>
							<Button variant="quiet" size="sm">
								휴지통으로
							</Button>
						</BulkBar>
					</div>
				) : null}
			</div>
		);
	},
};

export const Empty: StoryObj = {
	render: () => (
		<div style={{ padding: 24 }}>
			<TableEmpty title="조건에 맞는 글이 없어요" description="필터를 바꾸거나 지워 보세요.">
				<Button size="sm">필터 모두 지우기</Button>
			</TableEmpty>
		</div>
	),
};
