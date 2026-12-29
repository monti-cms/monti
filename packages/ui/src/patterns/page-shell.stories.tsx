import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Rocket, Trash2 } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { expect, fn } from "storybook/test";
import {
	Button,
	Divider,
	Field,
	Icon,
	Input,
	MenuItem,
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
import { LoadMore } from "./load-more.tsx";
import { LocaleMenu } from "./locale-menu.tsx";
import { MontiLauncher } from "./monti-launcher.tsx";
import { PageHeader, PageSection, PageShell } from "./page-shell.tsx";
import { RailItem, RailLayout } from "./rail-layout.tsx";
import { SearchInput } from "./search-input.tsx";
import { StatusBar, StatusBarButton } from "./status-bar.tsx";
import { Toast } from "./toast.tsx";

const locales = [
	{ code: "ko", name: "한국어" },
	{ code: "en", name: "English" },
];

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
		children: (
			<>
				{sampleTable}
				<LoadMore label="더 보기" paused onLoadMore={fn()} />
			</>
		),
		statusBar: (
			<StatusBar
				start={<LocaleMenu scope="site" locales={locales} value="ko" onValueChange={fn()} />}
				plugins={
					<>
						<StatusBarButton icon={Rocket} label="배포" badgeCount={2} />
						<StatusBarButton label="확인할 일" badgeCount={1} badgeTone="warning" />
					</>
				}
				assistant={<MontiLauncher badgeCount={1} onClick={fn()} />}
			/>
		),
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: /글/ })).toBeVisible();
		await expect(canvas.getByText("16편")).toBeVisible();
		await expect(canvas.getByRole("button", { name: "언어: 한국어" })).toBeVisible();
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

export const Settings: Story = {
	name: "설정 · 저장은 머리나 구역 제목의 오른쪽 끝, 첫 탭의 글자는 제목과 같은 선",
	args: {
		width: "content",
		header: (
			<PageHeader
				title="설정"
				actions={
					<>
						<Button variant="quiet">되돌리기</Button>
						<Button variant="primary">저장</Button>
					</>
				}
			/>
		),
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
			<div className="flex flex-col gap-8 pt-4">
				<div className="max-w-160">
					<Field label="사이트 이름">
						<Input defaultValue="example.dev" />
					</Field>
				</div>
				<PageSection
					title="사이트 언어"
					actions={
						<Button variant="secondary">
							<Icon icon={Plus} size="sm" />
							언어 추가
						</Button>
					}
				>
					<div className="text-type-control">한국어</div>
				</PageSection>
			</div>
		),
	},
	play: async ({ canvas, canvasElement }) => {
		const title = canvas.getByRole("heading", { name: "사이트 언어" });
		const actions = canvasElement.querySelector('[data-slot="page-section-actions"]') as HTMLElement;
		const section = canvasElement.querySelector('[data-slot="page-section"]') as HTMLElement;
		await expect([getComputedStyle(title).fontSize, getComputedStyle(title).fontWeight]).toEqual(["14px", "700"]);
		await expect(actions.getBoundingClientRect().right).toBe(section.getBoundingClientRect().right);
		// 첫 탭의 글자는 화면 제목과 같은 선에서 시작하고, 탭 아래 선은 머리와 같은 판 전체 폭이다.
		const textLeft = (element: Element) => {
			const range = document.createRange();
			range.selectNodeContents(element);
			return range.getBoundingClientRect().left;
		};
		await expect(textLeft(canvas.getByRole("tab", { name: "사이트" }))).toBe(
			textLeft(canvas.getByRole("heading", { name: "설정" })),
		);
		const line = canvasElement.querySelector('[data-slot="page-shell-tabs"]') as HTMLElement;
		const top = rectOf(canvasElement, "page-header");
		await expect(getComputedStyle(line).borderBottomWidth).toBe("1px");
		await expect([line.getBoundingClientRect().left, line.getBoundingClientRect().right]).toEqual([
			top.left,
			top.right,
		]);
	},
};

export const ContentWidth: Story = {
	name: "폼 · 구조 화면 · 머리와 탭 아래 선은 판 전체 폭이고 본문만 왼쪽 기준선에서 시작하는 최대 880px 열이다",
	args: {
		width: "content",
		header: <PageHeader title="안내" actions={<Button variant="primary">저장</Button>} />,
		tabs: (
			<Tabs defaultValue="site">
				<TabList>
					<Tab value="site">사이트</Tab>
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
	play: async ({ canvas, canvasElement }) => {
		await expect(canvas.getByRole("heading", { name: "이름" })).toBeVisible();
		const main = (canvasElement.querySelector('[data-slot="page-shell-main"]') as HTMLElement).getBoundingClientRect();
		const [header, actions, tabs, section] = [
			"page-header",
			"page-header-actions",
			"page-shell-tabs",
			"page-section",
		].map((slot) => rectOf(canvasElement, slot)) as [DOMRect, DOMRect, DOMRect, DOMRect];
		const [left, right] = [main.left + 24, main.right - 24];
		await expect([header.left, header.right, tabs.left, tabs.right]).toEqual([left, right, left, right]);
		await expect(actions.right).toBe(right);
		await expect([section.left, section.width]).toEqual([left, Math.min(880, right - left)]);
	},
};

const splitSections = (
	<div className="flex flex-col gap-8 pt-4">
		<PageSection layout="split" title="사이트">
			<Field label="사이트 이름">
				<Input defaultValue="example.dev" />
			</Field>
		</PageSection>
		<Divider />
		<PageSection
			layout="split"
			title="콘텐츠 언어"
			actions={
				<Button variant="secondary">
					<Icon icon={Plus} size="sm" />
					언어 추가
				</Button>
			}
		>
			<div className="text-type-control">한국어</div>
		</PageSection>
		<RailLayout label="컬렉션" rail={<RailItem active>글</RailItem>}>
			<p className="m-0 text-type-control">레일이 있는 탭의 상세</p>
		</RailLayout>
	</div>
);

const boxesOf = (root: HTMLElement, slot: string) =>
	[...root.querySelectorAll(`[data-slot="${slot}"]`)].map((element) => element.getBoundingClientRect());

/** 글자가 앉은 줄(baseline)의 위치. */
function baselineOf(element: HTMLElement) {
	const probe = document.createElement("span");
	probe.style.display = "inline-block";
	(element.querySelector("span") ?? element).append(probe);
	const { bottom } = probe.getBoundingClientRect();
	probe.remove();
	return bottom;
}

export const SplitSections: Story = {
	name: "2단 구역 · 제목은 168px 열에, 본문은 RailLayout의 상세와 같은 세로축에 선다",
	args: { width: "content", header: <PageHeader title="설정" />, children: splitSections },
	play: async ({ canvasElement }) => {
		const [header] = boxesOf(canvasElement, "page-header") as [DOMRect];
		const titles = boxesOf(canvasElement, "page-section-title");
		const [detail] = boxesOf(canvasElement, "rail-layout-detail") as [DOMRect];
		const bodies = boxesOf(canvasElement, "page-section-body");
		await expect(titles.map(({ left, width }) => [left, width])).toEqual([
			[header.left, 168],
			[header.left, 168],
		]);
		await expect(bodies.map(({ left, right }) => [left, right])).toEqual([
			[detail.left, detail.right],
			[detail.left, detail.right],
		]);
		// 버튼이 없으면 제목이 본문의 첫 글줄과 나란하다.
		const [title, label] = ["page-section-title", "field-label"].map((slot) =>
			baselineOf(canvasElement.querySelector(`[data-slot="${slot}"]`) as HTMLElement),
		) as [number, number];
		await expect(Math.abs(title - label)).toBeLessThan(1);
		// 버튼은 제목과 같은 줄의 오른쪽 끝에 서고 본문은 그 아래에 온다.
		const [actions] = boxesOf(canvasElement, "page-section-actions") as [DOMRect];
		const actionTitle = titles[1] as DOMRect;
		await expect([actions.right, actions.top + actions.height / 2]).toEqual([
			detail.right,
			actionTitle.top + actionTitle.height / 2,
		]);
		await expect(bodies[1]?.top).toBe(actions.bottom + 12);
	},
};

export const SplitSectionLongTitle: Story = {
	name: "2단 구역 · 제목이 여러 줄이어도 버튼은 제목의 세로 가운데에 선다",
	args: {
		width: "content",
		header: <PageHeader title="설정" />,
		children: (
			<PageSection
				layout="split"
				title="새 글을 쓸 때 고를 수 있는 콘텐츠 언어와 번역 언어의 순서와 원문"
				actions={<Button variant="secondary">언어 추가</Button>}
			>
				<div className="text-type-control">한국어</div>
			</PageSection>
		),
	},
	play: async ({ canvas, canvasElement }) => {
		const title = rectOf(canvasElement, "page-section-title");
		const button = canvas.getByRole("button", { name: "언어 추가" }).getBoundingClientRect();
		await expect(title.height).toBeGreaterThan(button.height);
		await expect(button.top + button.height / 2).toBe(title.top + title.height / 2);
	},
};

const NARROW_WINDOW = {
	globals: { viewport: { value: "narrow" } },
	parameters: { viewport: { options: { narrow: { name: "900×800", styles: { width: "900px", height: "800px" } } } } },
};

const rectOf = (root: HTMLElement, slot: string) =>
	(root.querySelector(`[data-slot="${slot}"]`) as HTMLElement).getBoundingClientRect();

export const NarrowSplitSections: Story = {
	...NARROW_WINDOW,
	name: "좁은 창 · 2단 구역이 위아래로 접히고 버튼은 제목 줄의 오른쪽 끝에 남는다",
	args: SplitSections.args,
	play: async ({ canvasElement }) => {
		const [header] = boxesOf(canvasElement, "page-header") as [DOMRect];
		const titles = boxesOf(canvasElement, "page-section-title");
		const bodies = boxesOf(canvasElement, "page-section-body");
		await expect(bodies.map(({ left, right }) => [left, right])).toEqual([
			[header.left, header.right],
			[header.left, header.right],
		]);
		await expect(bodies[0]?.top).toBe((titles[0]?.bottom ?? 0) + 12);
		const [actions] = boxesOf(canvasElement, "page-section-actions") as [DOMRect];
		await expect([actions.right, bodies[1]?.top]).toEqual([header.right, actions.bottom + 12]);
	},
};

function PanelHost(props: ComponentProps<typeof PageShell>) {
	const [open, setOpen] = useState(false);
	const panel = (
		<FloatingPanel title="상세" onClose={() => setOpen(false)}>
			<Field label="이름">
				<Input defaultValue="안내" />
			</Field>
		</FloatingPanel>
	);
	return (
		<PageShell
			{...props}
			toast={
				<Toast>
					옮겼어요
					<Button variant="quiet" size="sm">
						되돌리기
					</Button>
				</Toast>
			}
			sidePanel={open ? panel : undefined}
		>
			<div className="pt-4">
				<Button onClick={() => setOpen(true)}>상세 열기</Button>
			</div>
		</PageShell>
	);
}

export const NarrowWindowPanel: Story = {
	...NARROW_WINDOW,
	name: "좁은 창 · 패널이 판 위에 뜨고 가려진 본문은 조작할 수 없다",
	args: { header: <PageHeader title="설정" />, children: null },
	render: (args) => <PanelHost {...args} />,
	play: async ({ canvas, canvasElement, userEvent }) => {
		const main = canvas.getByRole("main") as HTMLElement;
		const opener = canvas.getByRole("button", { name: "상세 열기" });
		await userEvent.click(opener);
		const side = canvasElement.querySelector('[data-slot="page-shell-side-panel"]') as HTMLElement;
		await expect([main.inert, side.contains(document.activeElement)]).toEqual([true, true]);
		await expect(getComputedStyle(side).boxShadow).not.toBe("none");
		await expect(rectOf(canvasElement, "page-shell-side-panel").right).toBe(main.getBoundingClientRect().right);
		// 알림은 본문과 함께 꺼지지 않는다.
		await expect(canvas.getByRole("button", { name: "되돌리기" }).closest("[inert]")).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "닫기" }));
		await expect(main.inert).toBe(false);
		await expect(opener).toHaveFocus();
	},
};

const undo = fn();

export const NarrowWindowToastOverPanel: Story = {
	...NARROW_WINDOW,
	name: "좁은 창 · 알림이 판 위에 뜬 패널보다 앞에 서서 되돌리기를 누를 수 있다",
	args: {
		header: <PageHeader title="설정" />,
		children: null,
		toast: (
			<Toast>
				<span className="w-120">‘2026년 겨울 여행 사진 모음’ 폴더로 파일 24개를 옮겼어요</span>
				<Button variant="quiet" size="sm" onClick={undo}>
					되돌리기
				</Button>
			</Toast>
		),
		sidePanel: (
			<FloatingPanel title="상세" onClose={() => {}}>
				<p className="m-0">안내</p>
			</FloatingPanel>
		),
	},
	play: async ({ canvas, canvasElement }) => {
		undo.mockClear();
		const button = canvas.getByRole("button", { name: "되돌리기" });
		await Promise.all(canvasElement.getAnimations({ subtree: true }).map((animation) => animation.finished));
		const { left, right, top, bottom } = button.getBoundingClientRect();
		const panel = rectOf(canvasElement, "page-shell-side-panel");
		await expect([left > panel.left, right < panel.right, bottom < panel.bottom]).toEqual([true, true, true]);
		// 단추 가운데를 짚었을 때 맨 앞에 있는 것을 누른다. 패널이 가리면 패널이 눌린다.
		const front = document.elementFromPoint((left + right) / 2, (top + bottom) / 2) as HTMLElement;
		await expect(button.contains(front)).toBe(true);
		front.click();
		await expect(undo).toHaveBeenCalledOnce();
	},
};

export const WideWindowPanel: Story = {
	name: "넓은 창 · 패널이 판 옆에 서고 본문도 조작할 수 있다",
	args: { header: <PageHeader title="설정" />, children: null },
	render: (args) => <PanelHost {...args} />,
	play: async ({ canvas, canvasElement, userEvent }) => {
		const opener = canvas.getByRole("button", { name: "상세 열기" });
		await userEvent.click(opener);
		const main = canvas.getByRole("main") as HTMLElement;
		await expect(main.inert).toBe(false);
		await expect(opener).toHaveFocus();
		await expect(rectOf(canvasElement, "page-shell-side-panel").left).toBeGreaterThan(
			main.getBoundingClientRect().right,
		);
	},
};

export const NarrowWindowBeside: Story = {
	...NARROW_WINDOW,
	name: "좁은 창 · 닫을 수 없는 패널은 판 옆에 줄어들어 선다",
	args: {
		header: <PageHeader title="에이전트" />,
		children: <p>대화</p>,
		sidePanelBeside: true,
		sidePanel: (
			<FloatingPanel title="지난 대화" width="sm">
				<p className="m-0">대화 없음</p>
			</FloatingPanel>
		),
	},
	play: async ({ canvas, canvasElement }) => {
		const main = canvas.getByRole("main") as HTMLElement;
		await expect(main.inert).toBe(false);
		await expect(rectOf(canvasElement, "page-shell-side-panel").left).toBeGreaterThan(
			main.getBoundingClientRect().right,
		);
	},
};
