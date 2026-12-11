import type { Meta, StoryObj } from "@storybook/react-vite";
import { Frame, PageColumn } from "../layout/frame.tsx";
import { SidePanel } from "../layout/side-panel.tsx";
import { NavLink } from "../patterns/nav-link.tsx";
import { PageBanner } from "../patterns/page-banner.tsx";
import { PageHeader } from "../patterns/page-header.tsx";
import { Banner } from "../primitives/banner.tsx";
import { Button } from "../primitives/button.tsx";
import { UiLabelsProvider } from "../primitives/labels.tsx";
import { LONG_TITLE } from "../stories/extremes.ts";
import { DemoSidebar, KO_LABELS } from "../stories/frame-kit.tsx";
import { Board, Caption, PSEUDO } from "../stories/kit.tsx";

const meta = { title: "Overview/Layout", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Box({ name, className, children }: { name: string; className?: string; children: React.ReactNode }) {
	return (
		<div>
			<Caption>{name}</Caption>
			<div className={className} style={{ height: 600, display: "flex" }}>
				{children}
			</div>
		</div>
	);
}

/** 개요의 절: 사이드바 문서의 순서(행 · 머리 · 접기 · 화면 모드), 그다음 틀(페이지 머리 문서의 넓은 창, 오버레이 문서의 사이드 패널). */
export const Overview: Story = {
	render: () => (
		<UiLabelsProvider labels={KO_LABELS}>
			<Board title="사이드바" columns={3}>
				<Box name="rest · 지금 있는 곳 · 폴더 트리">
					<DemoSidebar />
				</Box>
				<Box name="hover" className="sb-hover">
					<DemoSidebar />
				</Box>
				<Box name="focus-visible" className="sb-focus">
					<DemoSidebar />
				</Box>
				<Box name="레일(접힘)">
					<DemoSidebar rail />
				</Box>
				<Box name="긴 사이트 이름(잘림) · 긴 행 이름(줄 바꿈)">
					<DemoSidebar title={LONG_TITLE} longNames />
				</Box>
				<Box name="폴더 40개(안쪽 줄만 스크롤)">
					<DemoSidebar folders={40} />
				</Box>
			</Board>
			<Board title="종이 위의 행 (설정의 목록)" columns={3}>
				<div style={{ display: "grid", gap: 2, width: 232 }}>
					<NavLink label="게시글" end="posts" current href="#posts" />
					<NavLink label="노트" end="notes" dot dotLabel="저장하지 않은 변경" href="#notes" />
					<NavLink label="태그" end="tags" href="#tags" />
				</div>
				<div className="sb-hover" style={{ display: "grid", gap: 2, width: 232 }}>
					<NavLink label="게시글 (hover)" end="posts" href="#posts" />
				</div>
				<div className="sb-focus" style={{ display: "grid", gap: 2, width: 232 }}>
					<NavLink label="게시글 (focus-visible)" end="posts" href="#posts" />
				</div>
			</Board>
			<Board title="틀 (사이드바 · 띠 자리 · 페이지 · 옆 패널)">
				<div style={{ height: 560, display: "flex", border: "1px solid var(--monti-border-muted)" }}>
					<Frame
						sidebar={<DemoSidebar />}
						banner={<Banner title="로그인이 풀렸습니다" tone="danger" />}
						panel={
							<SidePanel
								title="cover.jpg"
								label="파일"
								onClose={() => {}}
								footer={<Button variant="primary">저장</Button>}
							>
								<p>함께 보는 패널: 페이지 옆에 서고 가리지 않는다.</p>
							</SidePanel>
						}
					>
						<PageColumn width="list">
							<PageBanner>
								<Banner title="읽을 수 없는 키가 있습니다" />
							</PageBanner>
							<PageHeader title="미디어" note="24개">
								<Button variant="primary">올리기</Button>
							</PageHeader>
						</PageColumn>
					</Frame>
				</div>
			</Board>
		</UiLabelsProvider>
	),
};
