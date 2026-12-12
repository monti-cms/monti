import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ConversationScript } from "../../../fixtures/conversation.ts";
import {
	answeredFollowUp,
	askedFollowUp,
	initialFieldProposals,
	initialProposals,
	settled,
	settledField,
} from "../model/proposals.ts";
import {
	answered,
	archived,
	type ChatState,
	openedHistory,
	pendingCount,
	scriptedReply,
	truncatedAt,
	withAnswers,
} from "../model/turns.ts";
import type {
	AiTurn,
	ApprovalAnswer,
	ConversationRecord,
	FieldProposal,
	Proposal,
	ProposalStatus,
	SelectionContext,
} from "../model/types.ts";

// 앱 맨 바깥의 Monti AI 상태: 패널이 열렸는지, 나눈 대화, 본문과 글 설정에 건 제안. 라우터 바깥에 서므로 목록 ↔ 편집 ↔ 설정을
// 오가도, 패널을 닫았다 열어도 대화가 그대로 남는다. 상태를 바꾸는 계산은 `../model/`의 순수 함수가 맡고, 여기는 시간과 연결만 쥔다.

type Decision = Exclude<ProposalStatus, "pending">;

interface AiDockValue {
	open: boolean;
	toggle: () => void;
	close: () => void;
	turns: readonly AiTurn[];
	/** 이전 대화 기록(최신 순). */
	history: readonly ConversationRecord[];
	/** 답을 만드는 중. */
	thinking: boolean;
	/** 답하는 중에 이어서 적어 둔 대기열 메시지(방향 바꾸기). */
	queued: string | null;
	clearQueued: () => void;
	/** 목록 · 미디어에서 고른 선택 맥락 칩. */
	selectionContext: SelectionContext | null;
	setSelectionContext: (ctx: SelectionContext | null) => void;
	openWithContext: (ctx: SelectionContext) => void;
	/** 결정을 기다리는 수: 승인할 도구 실행과 아직 정하지 않은 본문 제안(알약 · 펫의 숫자 점). */
	pending: number;
	send: (text: string) => void;
	/** 지정한 어시스턴트 답을 다시 만든다. */
	regenerate: (turnId: string) => void;
	/** 답을 만들던 것을 멈춘다. */
	stop: () => void;
	/** 승인 카드에 답한다(여러 건이면 체크한 id만 승인). */
	answer: (turnId: string, answer: Exclude<ApprovalAnswer, "pending">, chosenIds?: readonly string[]) => void;
	/** 새 대화: 지금 대화를 기록에 남기고 비운다(본문의 제안은 남는다). */
	reset: () => void;
	/** 이전 대화를 다시 연다. */
	openHistory: (id: string) => void;
	proposals: readonly Proposal[];
	/** 제안 카드가 보고 있는 제안. */
	focused: string | undefined;
	focus: (id: string | undefined) => void;
	settle: (id: string, status: Decision) => void;
	followUp: (id: string, text: string) => void;
	fieldProposals: readonly FieldProposal[];
	settleField: (slug: string, field: FieldProposal["field"], status: Decision) => void;
}

const AiDockContext = createContext<AiDockValue | null>(null);

/** 답이 오기까지 생각하는 시간(ms). */
const THINKING_MS = 900;

/** 지난 대화 기록 한 편의 새 id. */
const recordId = () => `h-${crypto.randomUUID().slice(0, 8)}`;

/** ⌘J(맥) · Ctrl+J로 패널을 여닫는다. 본문 글자를 고른 상태에서는 서식 막대가 ⌘J를 먼저 소비한다. */
function useToggleShortcut(toggle: () => void) {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented) return;
			if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
			if (event.key.toLowerCase() !== "j") return;
			const sel = window.getSelection();
			if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
				const node = sel.getRangeAt(0).commonAncestorContainer;
				const el = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
				if (el?.closest("[data-block-id]")) return;
			}
			event.preventDefault();
			toggle();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [toggle]);
}

/** 대화: 보내기 · 대기열 · 다시 만들기 · 멈추기 · 승인 · 새 대화 · 지난 대화 열기. 답은 대본에서 차례로 온다. */
function useChat(script: ConversationScript) {
	const [chat, setChat] = useState<ChatState>(() => ({ turns: withAnswers(script.opening), history: [] }));
	const [thinking, setThinking] = useState(false);
	const [queued, setQueued] = useState<string | null>(null);
	const queuedRef = useRef<string | null>(null);
	const replyIndex = useRef(0);
	const serial = useRef(0);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	const append = useCallback((more: readonly AiTurn[]) => setChat((c) => ({ ...c, turns: [...c.turns, ...more] })), []);
	const clearQueued = useCallback(() => {
		queuedRef.current = null;
		setQueued(null);
	}, []);

	const scheduleReply = useCallback(
		(prefix: string) => {
			setThinking(true);
			clearTimeout(timer.current);
			timer.current = setTimeout(() => {
				append(scriptedReply(script, replyIndex.current, prefix));
				replyIndex.current += 1;
				setThinking(false);
				const next = queuedRef.current;
				if (!next) return;
				clearQueued();
				serial.current += 1;
				append([{ id: `q${serial.current}-u`, from: "user", text: next }]);
				scheduleReply(`q${serial.current}`);
			}, THINKING_MS);
		},
		[script, append, clearQueued],
	);

	const send = useCallback(
		(text: string) => {
			const message = text.trim();
			if (message === "") return;
			if (thinking) {
				queuedRef.current = message;
				setQueued(message);
				return;
			}
			serial.current += 1;
			append([{ id: `s${serial.current}-u`, from: "user", text: message }]);
			scheduleReply(`s${serial.current}`);
		},
		[append, scheduleReply, thinking],
	);

	const regenerate = useCallback(
		(turnId: string) => {
			setChat((c) => ({ ...c, turns: truncatedAt(c.turns, turnId) }));
			serial.current += 1;
			scheduleReply(`r${serial.current}`);
		},
		[scheduleReply],
	);

	const halt = useCallback(() => {
		clearTimeout(timer.current);
		setThinking(false);
	}, []);
	const stop = useCallback(() => {
		halt();
		clearQueued();
	}, [halt, clearQueued]);
	const answer = useCallback(
		(turnId: string, value: Exclude<ApprovalAnswer, "pending">, chosenIds?: readonly string[]) =>
			setChat((c) => ({ ...c, turns: answered(c.turns, turnId, value, chosenIds) })),
		[],
	);
	const reset = useCallback(() => {
		halt();
		const id = recordId();
		const now = Date.now();
		setChat((c) => ({ turns: [], history: archived(c.history, c.turns, id, now) }));
	}, [halt]);
	const openHistory = useCallback(
		(id: string) => {
			halt();
			const archiveId = recordId();
			const now = Date.now();
			setChat((c) => openedHistory(c, id, archiveId, now));
		},
		[halt],
	);
	return useMemo(
		() => ({ ...chat, thinking, queued, clearQueued, send, regenerate, stop, answer, reset, openHistory }),
		[chat, thinking, queued, clearQueued, send, regenerate, stop, answer, reset, openHistory],
	);
}

/** 본문 제안과 글 설정 칸 제안: 받아들이기 · 거절 · 카드에서 이어서 요청하기. */
function useProposals(script: ConversationScript) {
	const [proposals, setProposals] = useState<Proposal[]>(() => initialProposals(script, Date.now()));
	const [fieldProposals, setFieldProposals] = useState<FieldProposal[]>(() => initialFieldProposals(script));
	const [focused, focus] = useState<string | undefined>(undefined);
	const settle = useCallback((id: string, status: Decision) => setProposals((prev) => settled(prev, id, status)), []);
	const followUp = useCallback(
		(id: string, text: string) => {
			const message = text.trim();
			if (message === "") return;
			setProposals((prev) => askedFollowUp(prev, id, message, Date.now()));
			setTimeout(() => setProposals((prev) => answeredFollowUp(prev, script, id, Date.now())), THINKING_MS);
		},
		[script],
	);
	const settleField = useCallback(
		(slug: string, field: FieldProposal["field"], status: Decision) =>
			setFieldProposals((prev) => settledField(prev, slug, field, status)),
		[],
	);
	return useMemo(
		() => ({ proposals, fieldProposals, focused, focus, settle, followUp, settleField }),
		[proposals, fieldProposals, focused, settle, followUp, settleField],
	);
}

export function AiDockProvider({
	script,
	defaultOpen = false,
	children,
}: {
	script: ConversationScript;
	defaultOpen?: boolean;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(defaultOpen);
	const [selectionContext, setSelectionContext] = useState<SelectionContext | null>(null);
	const toggle = useCallback(() => setOpen((on) => !on), []);
	const close = useCallback(() => setOpen(false), []);
	const openWithContext = useCallback((ctx: SelectionContext) => {
		setSelectionContext(ctx);
		setOpen(true);
	}, []);
	useToggleShortcut(toggle);
	const chat = useChat(script);
	const proposals = useProposals(script);
	const pending = pendingCount(chat.turns, proposals.proposals);
	const value = useMemo(
		() => ({
			open,
			toggle,
			close,
			selectionContext,
			setSelectionContext,
			openWithContext,
			pending,
			...chat,
			...proposals,
		}),
		[open, toggle, close, selectionContext, openWithContext, pending, chat, proposals],
	);
	return <AiDockContext value={value}>{children}</AiDockContext>;
}

/** 앱의 Monti AI 상태. `AiDockProvider` 안에서만 쓴다. */
export function useAiDock(): AiDockValue {
	const value = useContext(AiDockContext);
	if (value === null) throw new Error("AiDockProvider 안에서만 쓸 수 있다");
	return value;
}
