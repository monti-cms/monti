import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { useState } from "react";
import {
	AiSuggestion,
	type Attachment,
	Button,
	ChatBubble,
	ChatInput,
	ChatSuggestion,
	ChipField,
	DisclosureRow,
	Field,
	Icon,
	MontiLauncher,
	MontiLogo,
	Panel,
	PanelSection,
	PrefixInput,
	Select,
	ThinkingStatus,
} from "../index.ts";

const meta: Meta = { title: "Side panels", parameters: { layout: "fullscreen" } };
export default meta;

function ChatDemo({ busy, attached }: { busy?: boolean; attached?: boolean }) {
	const [value, setValue] = useState(attached ? "이 글 톤이 너무 무겁지 않아?" : "");
	const [items, setItems] = useState<Attachment[]>(
		attached
			? [
					{ id: "p", kind: "post", name: "블로그를 다시 만든 이유" },
					{ id: "i", kind: "image", name: "cover.png" },
				]
			: [],
	);
	return (
		<div style={{ height: 620, display: "flex" }}>
			<Panel
				title="monti"
				leading={<MontiLogo height={16} />}
				onClose={() => {}}
				actions={
					<Button iconOnly size="sm" variant="quiet" aria-label="새 대화">
						<Icon icon={Plus} />
					</Button>
				}
				footer={
					<ChatInput
						value={value}
						onValueChange={setValue}
						attachments={items}
						onRemoveAttachment={(id) => setItems(items.filter((item) => item.id !== id))}
						onAttach={(kind) =>
							setItems([
								...items,
								{
									id: String(items.length + 1),
									kind,
									name: kind === "image" ? "사진.png" : kind === "file" ? "메모.txt" : "새 글",
								},
							])
						}
						busy={busy}
					/>
				}
			>
				<ChatBubble from="user">첫 문단 톤이 너무 무겁지 않아?</ChatBubble>
				<ChatBubble from="monti">무겁다기보다 담담해요. 이 글에는 지금 톤이 잘 맞아요.</ChatBubble>
				<ChatBubble from="user">더 짧고 담백하게, 반복되는 말 줄여 줘</ChatBubble>
				<ChatBubble from="monti">반복되는 곳 세 군데를 찾아서 본문에 표시했어요.</ChatBubble>
				<ChatSuggestion title="제안 1 · 더 짧게" description="본문에 표시했어요" />
				<ChatSuggestion title="제안 2 · 고쳐 쓰기" description="본문에 표시했어요" />
				<ChatSuggestion title="제안 3 · 문장 넣기" description="본문에 표시했어요" />
				{busy ? <ThinkingStatus /> : null}
			</Panel>
		</div>
	);
}

export const Chat: StoryObj = { render: () => <ChatDemo /> };
export const ChatTypingWithAttachments: StoryObj = { render: () => <ChatDemo attached /> };
export const ChatThinking: StoryObj = { render: () => <ChatDemo busy attached /> };

const langs = [
	{ value: "a", label: "만드는 이야기" },
	{ value: "b", label: "회고" },
];

export const Settings: StoryObj = {
	render: () => (
		<div style={{ height: 760, display: "flex" }}>
			<Panel title="글 설정" onClose={() => {}}>
				<PanelSection>
					<Field label="주소" help="monti.blog/ko/posts/why-i-rebuilt">
						<PrefixInput prefix="/posts/" defaultValue="why-i-rebuilt" aria-label="주소" />
					</Field>
					<Field label="요약">
						<AiSuggestion>
							세 번째로 블로그를 갈아엎은 이야기. 쓰기·옮기기·발행을 한곳에 모은 작은 CMS 이야기.
						</AiSuggestion>
					</Field>
				</PanelSection>
				<PanelSection>
					<Field label="카테고리">
						<Select options={langs} defaultValue="a" aria-label="카테고리" />
					</Field>
					<Field label="연재 (AI가 채움)">
						<Select options={langs} defaultValue="b" ai aria-label="연재" />
					</Field>
					<Field label="태그">
						<ChipField
							chips={[
								{ id: "1", label: "블로그", ai: true },
								{ id: "2", label: "CMS", ai: true },
								{ id: "3", label: "회고" },
							]}
						/>
					</Field>
				</PanelSection>
				<PanelSection>
					<DisclosureRow label="SEO" value="글 제목과 요약을 그대로 씀" />
				</PanelSection>
			</Panel>
		</div>
	),
};

export const Launcher: StoryObj = {
	render: () => (
		<div style={{ padding: 40, display: "flex", gap: 24 }}>
			<MontiLauncher count={3} />
			<MontiLauncher />
		</div>
	),
};
