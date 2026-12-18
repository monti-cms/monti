// 스토리 전용 시안 조각: 부품 스토리와 화면 미리보기가 같은 사이드바·막대·대화를 쓴다. 부품 코드는 이 파일을 가져오지 않는다.

import {
	BookOpen,
	ChevronDown,
	FileText,
	Image,
	MessageSquare,
	Plus,
	Search,
	SlidersHorizontal,
	Tag,
	Trash2,
	Wrench,
} from "lucide-react";
import { Button, Chip, DiffAdded, DiffRemoved, Icon, MontiEyes } from "../foundation.ts";
import { ChatInput } from "../patterns/chat-input.tsx";
import { ChatPicker } from "../patterns/chat-picker.tsx";
import { ChatItem, ChatMessage } from "../patterns/chat-thread.tsx";
import { CodeBlock, CodeBlockContent } from "../patterns/code-block.tsx";
import { ModelMenu } from "../patterns/model-menu.tsx";
import { ProposalCard } from "../patterns/proposal-card.tsx";
import { Sidebar, SidebarGroup, SidebarItem } from "../patterns/sidebar.tsx";
import {
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceIcon,
	TraceLine,
	TraceTitle,
} from "../patterns/trace.tsx";

type Active = "agent" | "posts" | "settings";

/** 시안 사이드바의 바닥 칸: 휴지통 · 설정. */
export function DemoSidebarFooter({ active = false }: { active?: boolean } = {}) {
	return (
		<SidebarGroup>
			<SidebarItem icon={Trash2}>휴지통</SidebarItem>
			<SidebarItem icon={SlidersHorizontal} active={active}>
				설정
			</SidebarItem>
		</SidebarGroup>
	);
}

/** 시안 사이드바의 상단 작업 묶음(글 · 태그 · 미디어 · 에이전트 · 도구). */
export function DemoSidebarGroups({ active }: { active: Active }) {
	return (
		<SidebarGroup>
			<SidebarItem icon={FileText} count={148} active={active === "posts"}>
				글
			</SidebarItem>
			<SidebarItem icon={Tag} count={12}>
				태그
			</SidebarItem>
			<SidebarItem icon={Image} count={48}>
				미디어
			</SidebarItem>
			<SidebarItem icon={MessageSquare} active={active === "agent"}>
				에이전트
			</SidebarItem>
			<SidebarItem icon={Wrench}>도구</SidebarItem>
		</SidebarGroup>
	);
}

/** 시안의 사이드바 전체. */
export function DemoSidebar({ active }: { active: Active }) {
	return (
		<Sidebar
			brand={<MontiEyes size="sm" />}
			siteName="Monti 블로그"
			onToggle={() => {}}
			footer={<DemoSidebarFooter active={active === "settings"} />}
		>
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

/** 시안 요약 제안. 채팅 카드와 글 설정의 칸이 같은 비교를 보여 준다. */
export const DEMO_SUMMARY = {
	value: "관리 화면에서 API 키를 넣는 길을 안내한다. 키는 처음 만들 때 한 번만 보인다.",
	short: (
		<>
			…넣는 길을 <DiffRemoved>차근차근</DiffRemoved> 안내한다.
		</>
	),
	diff: (
		<>
			관리 화면에서 API 키를 넣는 길을 <DiffRemoved>차근차근</DiffRemoved> 안내한다. 키는 처음 만들 때 한 번만 보인다.{" "}
			<DiffRemoved>잃어버리면 새로 만든다.</DiffRemoved>
		</>
	),
};

/** 시안 대화: 사람의 질문, AI가 한 일(글 읽기 · 도구 실행), 답을 기다리는 제안. 대화 패널 스토리와 편집 화면 미리보기가 함께 쓴다. 붙잡이 글은 질문(`m1`)이다. */
export function DemoConversation() {
	return (
		<>
			<ChatItem messageId="m1">
				<ChatMessage from="user">요약을 두 문장으로 줄이고, 태그에 '보안'을 더해 줘.</ChatMessage>
			</ChatItem>
			<ChatItem messageId="m2">
				<ChatMessage
					from="assistant"
					before={
						<Trace summary="한 일 2가지 · 2초">
							<TraceLine>
								<TraceIcon>
									<BookOpen />
								</TraceIcon>
								<TraceTitle>글 'API 키 넣기'를 읽었어요</TraceTitle>
							</TraceLine>
							<TraceCollapsible>
								<TraceCollapsibleTrigger>
									<TraceLine>
										<TraceIcon>
											<Search />
										</TraceIcon>
										<TraceTitle>'보안' 태그 2개를 찾았어요</TraceTitle>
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
					}
					after={
						<ProposalCard
							title="API 키 넣기"
							onOpen={() => {}}
							onAccept={() => {}}
							onReject={() => {}}
							items={[
								{ id: "summary", label: "요약", value: DEMO_SUMMARY.diff, short: DEMO_SUMMARY.short },
								{
									id: "tags",
									label: "태그",
									value: (
										<>
											리뷰, 번역, <DiffAdded>보안</DiffAdded>
										</>
									),
								},
								{
									id: "body-1",
									label: "본문 1",
									number: 1,
									value: (
										<>
											…관리자 탭에서 <DiffRemoved>키를</DiffRemoved> <DiffAdded>새 키를</DiffAdded> 만든다.
										</>
									),
								},
							]}
						/>
					}
				>
					요약을 줄이고 태그를 더했어요. 본문의 낱말도 하나 바로잡았어요.
				</ChatMessage>
			</ChatItem>
		</>
	);
}

const DEMO_PROVIDERS = [
	{
		name: "Anthropic",
		models: [
			{ id: "opus-5.5", label: "Opus 5.5" },
			{ id: "sonnet-5.5", label: "Sonnet 5.5" },
			{ id: "haiku-5.5", label: "Haiku 5.5" },
		],
	},
	{ name: "OpenAI", models: [{ id: "gpt-6", label: "GPT-6" }] },
];

const DEMO_PICKS = [
	{ id: "e1", title: "블로그를 다시 만든 이유", kind: "entry" as const },
	{ id: "e2", title: "각주 달기", kind: "entry" as const },
	{ id: "m1", title: "cover.png", kind: "media" as const },
];

/** 시안 보내기 칸: `+`로 붙일 것 고르기, 모델 고르기, 열린 글이 있으면 그 글 칩. */
export function DemoChatInput({ entry, streaming = false }: { entry?: string; streaming?: boolean }) {
	return (
		<ChatInput
			onSubmit={() => {}}
			streaming={streaming}
			context={
				entry ? (
					<Chip icon={FileText} onRemove={() => {}} removeLabel={`${entry} 빼기`}>
						{entry}
					</Chip>
				) : undefined
			}
			toolbar={
				<ChatPicker
					items={DEMO_PICKS}
					onPick={() => {}}
					onUpload={() => {}}
					trigger={
						<Button variant="quiet" iconOnly aria-label="붙이기">
							<Icon icon={Plus} />
						</Button>
					}
				/>
			}
			model={
				<ModelMenu
					value="sonnet-5.5"
					onValueChange={() => {}}
					defaultModel={{ id: "sonnet-5.5", label: "Sonnet 5.5" }}
					providers={DEMO_PROVIDERS}
					thinking={{ value: 2, levels: ["가장 짧게", "짧게", "보통", "깊게", "가장 깊게"], onValueChange: () => {} }}
				/>
			}
		/>
	);
}
