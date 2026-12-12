import { ArrowUp, ChevronDown, ChevronUp, Plus, User } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../primitives/button.tsx";
import { Icon } from "../primitives/icon.tsx";
import { MontiEyes } from "./eyes.tsx";

export interface LanguageTab {
	code: string;
	label: string;
	/** 예: "번역 전" */
	note?: string;
}

export interface LanguageTabsProps {
	tabs: readonly LanguageTab[];
	value: string;
	onChange?: (code: string) => void;
	addLabel?: string;
	onAdd?: () => void;
}

/** 글 위의 언어 탭. 고른 언어는 채운 면이고, 번역 전인 언어는 이름 옆에 흐리게 적는다. */
export function LanguageTabs({ tabs, value, onChange, addLabel = "언어", onAdd }: LanguageTabsProps) {
	return (
		<div className="monti-langs" role="tablist" aria-label="언어">
			{tabs.map((tab) => (
				<button
					key={tab.code}
					type="button"
					role="tab"
					aria-selected={tab.code === value}
					data-active={tab.code === value || undefined}
					className="monti-lang"
					onClick={() => onChange?.(tab.code)}
				>
					{tab.label}
					{tab.note ? <em>{tab.note}</em> : null}
				</button>
			))}
			<button type="button" className="monti-lang" data-add onClick={onAdd}>
				<Icon icon={Plus} size="sm" />
				{addLabel}
			</button>
		</div>
	);
}

/** 글쓰기 칸: 제목과 본문. 좁아 보이지 않게 여백을 넉넉히 두고, 글보다 주변이 눈에 띄지 않는다. */
export function WritingColumn({ title, children }: { title: string; children: ReactNode }) {
	return (
		<article className="monti-writing">
			<h1 className="monti-writing-title">{title}</h1>
			<div className="monti-writing-body">{children}</div>
		</article>
	);
}

export interface SuggestionMarkProps {
	/** 제안 번호. */
	n: number;
	/** 고치기 전 글. 문장을 넣는 제안이면 비워 둔다. */
	original?: string;
	/** 제안한 글. */
	children: ReactNode;
	/** 카드가 열려 있으면 고치기 전 글에 줄을 긋고 제안한 글을 보인다. */
	open?: boolean;
	onClick?: () => void;
}

/** 본문 속 제안 표시. 닫혀 있으면 고칠 글에 다홍 밑줄과 번호, 열려 있으면 전/후가 이어서 보인다. */
export function SuggestionMark({ n, original, children, open, onClick }: SuggestionMarkProps) {
	return (
		<button type="button" className="monti-mark" data-open={open || undefined} aria-expanded={open} onClick={onClick}>
			{original ? <del className="monti-mark-old">{original}</del> : null}
			{open ? <ins className="monti-mark-new">{children}</ins> : null}
			<sup className="monti-mark-n">{n}</sup>
		</button>
	);
}

export type ThreadAuthor = "monti" | "me";

export interface ThreadEntry {
	id: string;
	who: ThreadAuthor;
	time?: string;
	text?: string;
	/** 이 답에서 바뀐 글. 전/후 상자로 보인다. */
	change?: { before: string; after: string };
}

/** 24px 아바타. monti는 다홍 원 위의 흰 눈(시안 sugcard의 scav.m), 나는 회색 원 위의 사람 아이콘이다. */
export function Avatar({ who }: { who: ThreadAuthor }) {
	return who === "monti" ? (
		<span className="monti-avatar" data-who="monti">
			<MontiEyes width={17} pose="up" />
		</span>
	) : (
		<span className="monti-avatar" data-who="me">
			<Icon icon={User} size="sm" />
		</span>
	);
}

function Diff({ before, after }: { before: string; after: string }) {
	return (
		<div className="monti-diff">
			<div className="monti-diff-row">
				<span className="monti-diff-key">전</span>
				<del>{before}</del>
			</div>
			<div className="monti-diff-row">
				<span className="monti-diff-key">후</span>
				<ins>{after}</ins>
			</div>
		</div>
	);
}

export interface SuggestionCardProps {
	index: number;
	total: number;
	title: string;
	thread: readonly ThreadEntry[];
	/** monti가 답을 쓰는 중. */
	busy?: boolean;
	onPrev?: () => void;
	onNext?: () => void;
	onDiscard?: () => void;
	onAccept?: () => void;
	onReply?: (text: string) => void;
}

/**
 * 제안 하나의 카드. 너비 412, 높이는 최대 440이다.
 * 열릴 때 가장 새 답이 보이도록 맨 아래로 스크롤해 있고, 위에 더 있으면 위쪽이 옅게 사라진다.
 */
export function SuggestionCard({
	index,
	total,
	title,
	thread,
	busy,
	onPrev,
	onNext,
	onDiscard,
	onAccept,
	onReply,
}: SuggestionCardProps) {
	const body = useRef<HTMLDivElement>(null);
	const [moreAbove, setMoreAbove] = useState(false);
	const [draft, setDraft] = useState("");
	// biome-ignore lint/correctness/useExhaustiveDependencies: 답이 늘거나 생각 중 표시가 바뀔 때마다 맨 아래로 간다.
	useLayoutEffect(() => {
		const el = body.current;
		if (!el) return;
		el.scrollTop = el.scrollHeight;
		setMoreAbove(el.scrollTop > 1);
	}, [thread.length, busy]);
	const send = () => {
		const text = draft.trim();
		if (!text) return;
		onReply?.(text);
		setDraft("");
	};
	return (
		<section className="monti-sug" data-monti-level="2" aria-label={`제안 ${index} / ${total}`}>
			<header className="monti-sug-head">
				<div className="monti-sug-step">
					<Button iconOnly size="xs" variant="quiet" aria-label="이전 제안" onClick={onPrev}>
						<Icon icon={ChevronUp} />
					</Button>
					<span className="monti-sug-pos">
						{index} / {total}
					</span>
					<Button iconOnly size="xs" variant="quiet" aria-label="다음 제안" onClick={onNext}>
						<Icon icon={ChevronDown} />
					</Button>
				</div>
				<span className="monti-sug-title">
					<span className="monti-sug-n">{index}</span> · {title}
				</span>
				<span className="monti-topbar-spacer" />
				<Button variant="quiet" size="sm" onClick={onDiscard}>
					버리기
				</Button>
				<Button variant="primary" size="sm" onClick={onAccept}>
					받기
				</Button>
			</header>
			<div
				ref={body}
				className="monti-sug-body"
				data-more-above={moreAbove || undefined}
				onScroll={(event) => setMoreAbove(event.currentTarget.scrollTop > 1)}
			>
				<div className="monti-thread">
					{thread.map((entry) => (
						<div key={entry.id} className="monti-thread-entry">
							<Avatar who={entry.who} />
							<div className="monti-thread-main">
								<div className="monti-thread-head">
									<span className="monti-thread-name">{entry.who === "monti" ? "monti" : "나"}</span>
									{entry.time ? <span className="monti-thread-time">{entry.time}</span> : null}
								</div>
								{entry.change ? <Diff {...entry.change} /> : null}
								{entry.text ? <p className="monti-thread-text">{entry.text}</p> : null}
							</div>
						</div>
					))}
					{busy ? (
						<div className="monti-thread-entry">
							<Avatar who="monti" />
							<div className="monti-thread-main">
								<output className="monti-thread-time">생각하는 중</output>
							</div>
						</div>
					) : null}
				</div>
			</div>
			<footer className="monti-sug-foot">
				<div className="monti-sug-input">
					<input
						value={draft}
						placeholder="이어서 요청"
						aria-label="이어서 요청"
						onChange={(event) => setDraft(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !event.nativeEvent.isComposing) send();
						}}
					/>
					<Button iconOnly size="sm" variant="secondary" aria-label="보내기" disabled={!draft.trim()} onClick={send}>
						<Icon icon={ArrowUp} />
					</Button>
				</div>
			</footer>
		</section>
	);
}

export interface EditorLayoutProps {
	topBar: ReactNode;
	/** 왼쪽에 뜨는 채팅 패널(열렸을 때). */
	chat?: ReactNode;
	/** 오른쪽에 뜨는 글 설정 패널(열렸을 때). */
	settings?: ReactNode;
	/** 왼쪽 아래 monti 버튼. */
	launcher?: ReactNode;
	children: ReactNode;
}

/** 편집기 한 화면: 위 막대, 가운데 글쓰기 칸, 양옆에 뜨는 패널. 패널은 글 위에 떠서 글 칸 폭을 줄이지 않는다. */
export function EditorLayout({ topBar, chat, settings, launcher, children }: EditorLayoutProps) {
	return (
		<div className="monti-editor">
			<div className="monti-editor-top">{topBar}</div>
			<div className="monti-editor-body">{children}</div>
			{chat ? <div className="monti-editor-chat">{chat}</div> : null}
			{settings ? <div className="monti-editor-settings">{settings}</div> : null}
			{launcher ? <div className="monti-editor-launcher">{launcher}</div> : null}
		</div>
	);
}

/** 글쓰기 칸 위의 언어 탭과 그 아래 글: 같은 시작선에 선다. */
export function EditorColumn({ children }: { children: ReactNode }) {
	return <div className="monti-editor-column">{children}</div>;
}

/** 제안 카드를 그 제안이 있는 문단 아래에 띄우는 자리. */
export function SuggestionAnchor({ children, card }: { children: ReactNode; card?: ReactNode }) {
	return (
		<div className="monti-suggestion-anchor">
			{children}
			{card ? <div className="monti-suggestion-anchor-card">{card}</div> : null}
		</div>
	);
}
