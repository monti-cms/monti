// 스토리 전용 시안 조각: 부품 스토리와 화면 미리보기가 같은 사이드바·막대·대화를 쓴다. 부품 코드는 이 파일을 가져오지 않는다.

import {
	BookOpen,
	ChevronDown,
	FileText,
	Image,
	MessageSquare,
	Monitor,
	Moon,
	Search,
	SlidersHorizontal,
	Sun,
	Tag,
	Trash2,
} from "lucide-react";
import { Button, Icon, SegmentedControl } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";
import { ChatItem, ChatMessage } from "../patterns/chat-thread.tsx";
import { CodeBlock, CodeBlockContent } from "../patterns/code-block.tsx";
import { Sidebar, SidebarGroup, SidebarItem } from "../patterns/sidebar.tsx";
import { ToolApprovalCard } from "../patterns/tool-approval-card.tsx";
import {
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceDescription,
	TraceIcon,
	TraceLine,
	TraceTitle,
} from "../patterns/trace.tsx";

const themes = [
	{ value: "system", label: <Icon icon={Monitor} size="sm" />, ariaLabel: "시스템" },
	{ value: "light", label: <Icon icon={Sun} size="sm" />, ariaLabel: "밝게" },
	{ value: "dark", label: <Icon icon={Moon} size="sm" />, ariaLabel: "어둡게" },
];

type Active = "agent" | "posts" | "settings";

/** 시안 사이드바의 바닥 유틸리티: 휴지통 + 왼쪽 설정(`SidebarItem`과 같은 세로선·클릭 영역) · 오른쪽 3-아이콘 테마 전환. */
export function DemoSidebarFooter({ active = false }: { active?: boolean } = {}) {
	return (
		<div className="flex flex-col gap-0.5">
			<ul className="m-0 flex list-none flex-col gap-0.5 p-0">
				<SidebarItem icon={Trash2} count={3}>
					휴지통
				</SidebarItem>
			</ul>
			<div className="flex items-center gap-1.5">
				<button
					type="button"
					data-active={active || undefined}
					aria-current={active ? "page" : undefined}
					className={`flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-start font-sans text-label text-type-menu outline-none transition-colors not-data-active:hover:bg-hover not-data-active:hover:text-ink data-active:bg-primary-soft data-active:font-semibold data-active:text-primary-soft-ink ${focusRing}`}
				>
					<Icon icon={SlidersHorizontal} />
					<span className="truncate">설정</span>
				</button>
				<SegmentedControl size="sm" aria-label="테마" options={themes} defaultValue="system" />
			</div>
		</div>
	);
}

/** 시안 사이드바의 상단 작업 묶음(글 · 태그 · 미디어 · 에이전트). */
export function DemoSidebarGroups({ active }: { active: Active }) {
	return (
		<SidebarGroup>
			<SidebarItem icon={FileText} count={26} active={active === "posts"}>
				글
			</SidebarItem>
			<SidebarItem icon={Tag} count={8}>
				태그
			</SidebarItem>
			<SidebarItem icon={Image} count={11}>
				미디어
			</SidebarItem>
			<SidebarItem icon={MessageSquare} active={active === "agent"}>
				에이전트
			</SidebarItem>
		</SidebarGroup>
	);
}

/** 시안의 사이드바 전체. */
export function DemoSidebar({ active }: { active: Active }) {
	return (
		<Sidebar siteName="Monti 블로그" onToggle={() => {}} footer={<DemoSidebarFooter active={active === "settings"} />}>
			<DemoSidebarGroups active={active} />
		</Sidebar>
	);
}

/** 시안의 일괄 작업 막대 버튼들. */
export function DemoBulkActions() {
	return (
		<>
			<Button variant="quiet" size="sm">
				폴더로 옮기기 <Icon icon={ChevronDown} size="sm" />
			</Button>
			<Button variant="quiet" size="sm">
				발행
			</Button>
			<Button variant="quiet" size="sm">
				발행 취소
			</Button>
			<Button variant="danger" size="sm">
				<Icon icon={Trash2} size="sm" />
				휴지통으로
			</Button>
		</>
	);
}

/** 시안 대화: 사람의 질문, AI가 한 일(글 읽기 · 도구 실행), 승인을 기다리는 요청. 대화 패널 스토리와 편집 화면 미리보기가 함께 쓴다. */
export function DemoConversation() {
	return (
		<>
			<ChatItem messageId="m1" scrollAnchor>
				<ChatMessage from="user">요약을 두 문장으로 줄이고, 태그에 '보안'을 더해 줘.</ChatMessage>
			</ChatItem>
			<ChatItem messageId="m2">
				<ChatMessage from="assistant">
					<Trace>
						<TraceLine>
							<TraceIcon>
								<BookOpen />
							</TraceIcon>
							<TraceTitle>글 'API 키 넣기' 읽음</TraceTitle>
							<TraceDescription>1.2초</TraceDescription>
						</TraceLine>
						<TraceCollapsible>
							<TraceCollapsibleTrigger>
								<TraceLine>
									<TraceIcon>
										<Search />
									</TraceIcon>
									<TraceTitle>'보안' 태그 찾음</TraceTitle>
									<TraceDescription>2건</TraceDescription>
								</TraceLine>
							</TraceCollapsibleTrigger>
							<TraceCollapsibleContent>
								<CodeBlock size="sm">
									<CodeBlockContent wrap maxHeight="sm">
										{'tags_search({ query: "보안" })\n→ 보안 (12편), 보안 점검 (3편)'}
									</CodeBlockContent>
								</CodeBlock>
							</TraceCollapsibleContent>
						</TraceCollapsible>
					</Trace>
					<p className="m-0">요약은 편집기 여백에 제안해 두었어요. 태그는 아래에서 승인해 주세요.</p>
					<ToolApprovalCard
						items={[
							{
								id: "t1",
								title: "'API 키 넣기'에 태그 '보안' 더하기",
								summary: "entries_update · 태그",
							},
						]}
						onApprove={() => {}}
						onReject={() => {}}
					/>
				</ChatMessage>
			</ChatItem>
		</>
	);
}
