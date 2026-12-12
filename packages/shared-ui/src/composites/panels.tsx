import { Collapsible } from "@base-ui/react/collapsible";
import {
	ArrowRight,
	ArrowUp,
	ChevronDown,
	File,
	FileText,
	Image,
	Paperclip,
	Plus,
	Sparkle,
	Square,
	X,
} from "lucide-react";
import { type ComponentProps, type ReactNode, useLayoutEffect, useRef } from "react";
import { cx } from "../lib/cx.ts";
import { Button } from "../primitives/button.tsx";
import { Icon } from "../primitives/icon.tsx";
import { Menu, MenuItem } from "../primitives/menu.tsx";
import { Chip } from "../primitives/surface.tsx";
import { MontiEyes } from "./eyes.tsx";

export interface PanelProps {
	title: ReactNode;
	/** 제목 앞에 서는 것. monti 패널은 로고가 온다. */
	leading?: ReactNode;
	/** 제목 줄 끝의 버튼들(새 대화 등). 닫기 앞에 선다. */
	actions?: ReactNode;
	onClose?: () => void;
	footer?: ReactNode;
	className?: string;
	children: ReactNode;
}

/** 편집기 옆에 뜨는 패널(monti 대화, 글 설정). 단계 1 면이다. */
export function Panel({ title, leading, actions, onClose, footer, className, children }: PanelProps) {
	return (
		<section className={cx("monti-panel", className)} data-monti-level="1">
			<header className="monti-panel-head">
				{leading}
				<h2 className="monti-panel-title">{title}</h2>
				<span className="monti-topbar-spacer" />
				{actions}
				{onClose ? (
					<Button iconOnly size="sm" variant="quiet" aria-label="닫기" onClick={onClose}>
						<Icon icon={X} />
					</Button>
				) : null}
			</header>
			<div className="monti-panel-body">{children}</div>
			{footer ? <footer className="monti-panel-foot">{footer}</footer> : null}
		</section>
	);
}

/* ---------- monti 대화 ---------- */

export function ChatBubble({ from, children }: { from: "user" | "monti"; children: ReactNode }) {
	return (
		<div className="monti-bubble" data-from={from}>
			<p>{children}</p>
		</div>
	);
}

export interface ChatSuggestionProps {
	title: string;
	description: string;
	onClick?: () => void;
}

/** 대화 속 제안 목록 카드. 누르면 본문의 그 자리로 간다. */
export function ChatSuggestion({ title, description, onClick }: ChatSuggestionProps) {
	return (
		<button type="button" className="monti-chat-suggestion" onClick={onClick}>
			<Icon icon={Sparkle} size="sm" />
			<span className="monti-chat-suggestion-text">
				<b>{title}</b>
				<span>{description}</span>
			</span>
			<Icon icon={ArrowRight} />
		</button>
	);
}

/** monti가 일하는 중. 다홍 알약 바탕 위의 눈과 글자(시안 epill). */
export function ThinkingStatus({ label = "생각하는 중" }: { label?: string }) {
	return (
		<output className="monti-thinking">
			<span className="monti-thinking-mark">
				<MontiEyes width={26} pose="up" />
			</span>
			{label}
		</output>
	);
}

export type AttachmentKind = "post" | "image" | "file";

export interface Attachment {
	id: string;
	kind: AttachmentKind;
	name: string;
}

const ATTACH_ICON = { post: FileText, image: Image, file: File } as const;
const ATTACH_MENU: ReadonlyArray<{ kind: AttachmentKind; label: string }> = [
	{ kind: "image", label: "사진" },
	{ kind: "file", label: "파일" },
	{ kind: "post", label: "글" },
];

export interface ChatInputProps {
	value: string;
	onValueChange: (value: string) => void;
	attachments?: readonly Attachment[];
	onRemoveAttachment?: (id: string) => void;
	onAttach?: (kind: AttachmentKind) => void;
	/** busy이면 보내기 단추가 멈추기가 된다. */
	busy?: boolean;
	onSend?: () => void;
	onStop?: () => void;
	placeholder?: string;
}

/**
 * monti에게 부탁하는 칸: 모서리 15의 큰 상자 하나에 붙임 칩과 글이 흐르고, 아래 줄 왼쪽에 클립, 오른쪽에 보내기가 있다.
 * 모델 고르기는 여기 없다(설정 > AI에서 한 번 정한다).
 */
export function ChatInput({
	value,
	onValueChange,
	attachments = [],
	onRemoveAttachment,
	onAttach,
	busy,
	onSend,
	onStop,
	placeholder = "monti에게 부탁하기",
}: ChatInputProps) {
	const area = useRef<HTMLTextAreaElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: 글이 바뀔 때마다 높이를 다시 잰다.
	useLayoutEffect(() => {
		const el = area.current;
		if (!el) return;
		el.style.height = "auto";
		el.style.height = `${el.scrollHeight}px`;
	}, [value]);
	const canSend = value.trim().length > 0 || attachments.length > 0;
	return (
		<div className="monti-chat-input" data-monti-level="1">
			<div className="monti-chat-flow">
				{attachments.map((item) => (
					<Chip key={item.id} onRemove={() => onRemoveAttachment?.(item.id)} removeLabel={`${item.name} 빼기`}>
						<Icon icon={ATTACH_ICON[item.kind]} size="sm" />
						{item.name}
					</Chip>
				))}
				<textarea
					ref={area}
					rows={1}
					value={value}
					placeholder={placeholder}
					aria-label={placeholder}
					onChange={(event) => onValueChange(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
							event.preventDefault();
							if (!busy && canSend) onSend?.();
						}
					}}
				/>
			</div>
			<div className="monti-chat-row">
				<Menu
					trigger={
						<Button iconOnly size="sm" variant="quiet" aria-label="붙이기">
							<Icon icon={Paperclip} />
						</Button>
					}
				>
					{ATTACH_MENU.map((item) => (
						<MenuItem key={item.kind} onClick={() => onAttach?.(item.kind)}>
							<Icon icon={ATTACH_ICON[item.kind]} />
							{item.label}
						</MenuItem>
					))}
				</Menu>
				{busy ? (
					<Button iconOnly variant="primary" aria-label="멈추기" onClick={onStop}>
						<Icon icon={Square} size="sm" filled />
					</Button>
				) : (
					<Button iconOnly variant="primary" aria-label="보내기" disabled={!canSend} onClick={onSend}>
						<Icon icon={ArrowUp} />
					</Button>
				)}
			</div>
		</div>
	);
}

/** 떠 있는 monti 버튼: 다홍 원 위의 흰 눈(시안 fab). 새로 올라온 제안 수가 배지로 붙는다. */
export function MontiLauncher({ count, onClick }: { count?: number; onClick?: () => void }) {
	return (
		<button
			type="button"
			className="monti-launcher"
			aria-label={count ? `monti 열기, 제안 ${count}개` : "monti 열기"}
			onClick={onClick}
		>
			<MontiEyes width={36} />
			{count ? <span className="monti-launcher-badge">{count}</span> : null}
		</button>
	);
}

/* ---------- 글 설정 ---------- */

export function PanelSection({ children }: { children: ReactNode }) {
	return <div className="monti-panel-section">{children}</div>;
}

export interface PrefixInputProps extends Omit<ComponentProps<"input">, "className" | "prefix"> {
	prefix: string;
	ai?: boolean;
}

/** 앞에 고정 글자가 붙는 입력(주소의 /posts/ 같은). */
export function PrefixInput({ prefix, ai, ...rest }: PrefixInputProps) {
	return (
		<div className="monti-prefix-input" data-ai={ai || undefined}>
			<span className="monti-prefix">{prefix}</span>
			<input {...rest} />
		</div>
	);
}

export interface ChipFieldProps {
	chips: ReadonlyArray<{ id: string; label: string; ai?: boolean }>;
	onRemove?: (id: string) => void;
	addLabel?: string;
}

/** 칩이 줄줄이 선 칸(태그). AI가 넣은 칩은 말랑별이 붙고 글자가 AI 색이다. */
export function ChipField({ chips, onRemove, addLabel = "추가" }: ChipFieldProps) {
	return (
		<div className="monti-chip-field">
			{chips.map((chip) => (
				<Chip key={chip.id} ai={chip.ai} onRemove={() => onRemove?.(chip.id)} removeLabel={`${chip.label} 지우기`}>
					{chip.label}
				</Chip>
			))}
			<span className="monti-chip-field-add">{addLabel}</span>
		</div>
	);
}

export interface AiSuggestionProps {
	label?: string;
	children: ReactNode;
	onDiscard?: () => void;
	onAccept?: () => void;
}

/** monti가 값을 제안했을 때의 상자: 제안 글과 버리기·받기. */
export function AiSuggestion({ label = "제안", children, onDiscard, onAccept }: AiSuggestionProps) {
	return (
		<div className="monti-ai-suggestion">
			<div className="monti-ai-suggestion-head">
				<Icon icon={Sparkle} size="sm" />
				<b>{label}</b>
				<span className="monti-topbar-spacer" />
				<Button size="xs" variant="quiet" onClick={onDiscard}>
					버리기
				</Button>
				<Button size="xs" variant="quiet" onClick={onAccept}>
					받기
				</Button>
			</div>
			<p>{children}</p>
		</div>
	);
}

/** 접었다 펴는 줄(SEO). 접혀 있어도 지금 값을 한 줄로 보여 준다. */
export function DisclosureRow({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
	return (
		<Collapsible.Root className="monti-disclosure">
			<Collapsible.Trigger className="monti-disclosure-trigger">
				<span className="monti-disclosure-label">{label}</span>
				<span className="monti-disclosure-value">{value}</span>
				<Icon icon={ChevronDown} />
			</Collapsible.Trigger>
			<Collapsible.Panel className="monti-disclosure-panel">{children}</Collapsible.Panel>
		</Collapsible.Root>
	);
}

export function AddButton({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
	return (
		<Button variant="quiet" size="sm" onClick={onClick}>
			<Icon icon={Plus} />
			{children}
		</Button>
	);
}

export interface MediaFieldProps {
	src?: string;
	alt: string;
	changeLabel: string;
	removeLabel: string;
	chooseLabel: string;
	onChange?: () => void;
	onRemove?: () => void;
}

/** 대표 이미지 같은 미디어 하나: 작은 그림과 그 옆의 바꾸기 · 빼기. 없으면 고르기 버튼만. */
export function MediaField({ src, alt, changeLabel, removeLabel, chooseLabel, onChange, onRemove }: MediaFieldProps) {
	if (src === undefined) return <AddButton onClick={onChange}>{chooseLabel}</AddButton>;
	return (
		<div className="monti-media-field">
			<img className="monti-media-field-image" src={src} alt={alt} />
			<div className="monti-media-field-actions">
				<Button size="sm" variant="secondary" onClick={onChange}>
					{changeLabel}
				</Button>
				<Button size="sm" variant="secondary" onClick={onRemove}>
					{removeLabel}
				</Button>
			</div>
		</div>
	);
}
