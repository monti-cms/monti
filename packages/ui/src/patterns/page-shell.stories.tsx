import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Trash2 } from "lucide-react";
import { expect, fn } from "storybook/test";
import {
	Button,
	Field,
	Icon,
	Input,
	MenuItem,
	Select,
	SplitButton,
	StatusDot,
	Tab,
	TabList,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Tabs,
} from "../foundation.ts";
import { BulkActionBar } from "./bulk-action-bar.tsx";
import { FloatingPanel } from "./floating-panel.tsx";
import { MontiLauncher } from "./monti-launcher.tsx";
import { PageHeader, PageSection, PageShell } from "./page-shell.tsx";
import { SearchInput } from "./search-input.tsx";
import { Pager, StatusBar } from "./status-bar.tsx";

const meta = {
	title: "Components/Layout/PageShell",
	component: PageShell,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-dvh bg-frame">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof PageShell>;
export default meta;

type Story = StoryObj<typeof meta>;

const sampleTable = (
	<Table>
		<TableHeader>
			<TableRow>
				<TableHead>상태</TableHead>
				<TableHead grow>제목</TableHead>
				<TableHead align="end">수정일</TableHead>
			</TableRow>
		</TableHeader>
		<TableBody>
			<TableRow>
				<TableCell>
					<StatusDot status="published" />
				</TableCell>
				<TableCell grow>블로그를 다시 만든 이유</TableCell>
				<TableCell align="end">08. 15</TableCell>
			</TableRow>
			<TableRow selected>
				<TableCell>
					<StatusDot status="changed" />
				</TableCell>
				<TableCell grow>API 키 넣기</TableCell>
				<TableCell align="end">08. 06</TableCell>
			</TableRow>
		</TableBody>
	</Table>
);

export const FullWidthList: Story = {
	name: "목록 전체폭",
	args: {
		width: "full",
		header: (
			<PageHeader
				title="글"
				meta="16편"
				leading={
					<Select
						size="sm"
						aria-label="콘텐츠 언어"
						value="ko"
						onValueChange={fn()}
						options={[
							{ value: "ko", label: "한국어" },
							{ value: "en", label: "English" },
						]}
					/>
				}
				actions={
					<>
						<div className="w-56">
							<SearchInput size="md" value="" onValueChange={fn()} placeholder="검색" />
						</div>
						<SplitButton
							onClick={fn()}
							menuLabel="더 많은 만들기 방법"
							menu={<MenuItem onClick={fn()}>공지 틀로 시작하기</MenuItem>}
						>
							<Icon icon={Plus} />새 글
						</SplitButton>
					</>
				}
			/>
		),
		children: sampleTable,
		statusBar: (
			<StatusBar
				start={
					<Pager
						page={1}
						totalPages={6}
						previousLabel="이전 쪽"
						nextLabel="다음 쪽"
						onPageChange={fn()}
						pageSize={25}
						pageSizes={[25, 50, 100]}
						pageSizeLabel="한 쪽에 보일 수"
						formatPageSize={(size) => `${size}개씩`}
						onPageSizeChange={fn()}
					/>
				}
				plugins={<span>배포 완료 · 3분 전</span>}
				assistant={<MontiLauncher badgeCount={1} onClick={fn()} />}
			/>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: /글/ })).toBeVisible();
		await expect(canvas.getByText("16편")).toBeVisible();
		await expect(canvas.getByText("1 / 6")).toBeVisible();
		await expect(canvas.getByRole("button", { name: "이전 쪽" })).toBeDisabled();
	},
};

export const WithFloatingBarAndInspector: Story = {
	name: "하단 일괄 막대 · 보조 패널",
	args: {
		...FullWidthList.args,
		floatingBar: (
			<BulkActionBar count={3} onClear={fn()} clearLabel="고르기 풀기">
				<Button variant="quiet" size="sm">
					발행
				</Button>
				<Button variant="danger" size="sm">
					<Icon icon={Trash2} size="sm" />
					휴지통으로
				</Button>
			</BulkActionBar>
		),
		sidePanel: (
			<FloatingPanel title="상세" width="sm" onClose={fn()}>
				<Field label="이름">
					<Input defaultValue="안내" />
				</Field>
			</FloatingPanel>
		),
	},
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByRole("toolbar", { name: "일괄 작업" })).toBeVisible();
		await expect(canvas.getByRole("heading", { name: "상세" })).toBeVisible();
		// 떠 있는 막대(아래 16 + 높이 44px)가 본문의 끝을 가리지 않는다.
		const body = canvasElement.querySelector('[data-slot="page-shell-body"]') as HTMLElement;
		await expect(getComputedStyle(body).paddingBottom).toBe("80px");
	},
};

export const ContentWidthSettings: Story = {
	name: "설정 좌측 내용폭",
	args: {
		width: "content",
		header: <PageHeader title="설정" actions={<Button variant="primary">저장하고 적용</Button>} />,
		statusBar: <StatusBar assistant={<MontiLauncher onClick={fn()} />} />,
		tabs: (
			<Tabs defaultValue="site">
				<TabList>
					<Tab value="site">사이트</Tab>
					<Tab value="locale">언어</Tab>
				</TabList>
			</Tabs>
		),
		children: (
			<PageSection title="이름">
				<Field label="사이트 이름">
					<Input defaultValue="example.dev" />
				</Field>
			</PageSection>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: "설정" })).toBeVisible();
		await expect(canvas.getByRole("heading", { name: "이름" })).toBeVisible();
	},
};
