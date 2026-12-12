import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ConversationScript, ScriptFieldProposal, ScriptProposal, ScriptTurn } from "../fixtures/conversation.ts";

// 앱 맨 바깥의 Monti AI 상태: 패널이 열렸는지, 나눈 대화, 본문과 글 설정에 건 제안. 라우터 바깥에 서므로 목록 ↔ 편집 ↔ 설정을 오가도,
// 패널을 닫았다 열어도 대화가 그대로 남는다. 실제 AI 연결이 오기 전까지 답은 데모 대본(`ConversationScript`)에서 온다.

export type ApprovalAnswer = "pending" | "approved" | "rejected";

/** 패널에 선 대화 글 한 편: 대본의 글과 승인 카드의 답(선택 승인한 id 포함). */
export interface AiTurn extends ScriptTurn {
	answer?: ApprovalAnswer;
	approvedIds?: readonly string[];
}

/** 목록 · 미디어 등에서 AI로 넘긴 선택 맥락. */
export interface SelectionContext {
	label: string;
	count: number;
	ids: readonly string[];
}

export type ProposalStatus = "pending" | "accepted" | "rejected";

/** 제안 카드 속 대화 한 마디. 이어서 요청한 뒤의 답은 새 글(`after`)을 함께 가진다. */
export interface ProposalNote {
	from: "monti" | "me";
	text: string;
	after?: string;
	/** 말한 때(ms). */
	at: number;
}

/** 본문에 건 제안 하나의 지금 모습. `after`는 이어서 요청할 때마다 새 글로 바뀐다. */
export interface Proposal extends ScriptProposal {
	status: ProposalStatus;
	notes: ProposalNote[];
	/** 이어서 요청한 말에 답을 만드는 중. */
	thinking: boolean;
}

/** 글 설정 칸에 건 제안. */
export interface FieldProposal extends ScriptFieldProposal {
	status: ProposalStatus;
}

/** 지난 대화 한 편. */
export interface ConversationRecord {
	id: string;
	title: string;
	updatedAt: number;
	turns: readonly AiTurn[];
}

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
	settle: (id: string, status: Exclude<ProposalStatus, "pending">) => void;
	followUp: (id: string, text: string) => void;
	fieldProposals: readonly FieldProposal[];
	settleField: (slug: string, field: FieldProposal["field"], status: Exclude<ProposalStatus, "pending">) => void;
}

const AiDockContext = createContext<AiDockValue | null>(null);

/** 답이 오기까지 생각하는 시간(ms). */
const THINKING_MS = 900;

const withAnswers = (turns: readonly ScriptTurn[]): AiTurn[] =>
	turns.map((turn) => (turn.approvals?.length ? { ...turn, answer: "pending" } : turn));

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
	const [turns, setTurns] = useState<AiTurn[]>(() => withAnswers(script.opening));
	const [history, setHistory] = useState<ConversationRecord[]>([]);
	const [thinking, setThinking] = useState(false);
	const [queued, setQueued] = useState<string | null>(null);
	const [selectionContext, setSelectionContext] = useState<SelectionContext | null>(null);
	const queuedRef = useRef<string | null>(null);
	const [proposals, setProposals] = useState<Proposal[]>(() =>
		script.proposals.map((proposal) => ({
			...proposal,
			status: "pending",
			thinking: false,
			notes: [{ from: "monti", text: proposal.reason, after: proposal.after, at: Date.now() }],
		})),
	);
	const [fieldProposals, setFieldProposals] = useState<FieldProposal[]>(() =>
		script.fieldProposals.map((proposal) => ({ ...proposal, status: "pending" })),
	);
	const [focused, focus] = useState<string | undefined>(undefined);
	const replyIndex = useRef(0);
	const serial = useRef(0);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const toggle = useCallback(() => setOpen((on) => !on), []);
	const close = useCallback(() => setOpen(false), []);
	const clearQueued = useCallback(() => {
		queuedRef.current = null;
		setQueued(null);
	}, []);
	const openWithContext = useCallback((ctx: SelectionContext) => {
		setSelectionContext(ctx);
		setOpen(true);
	}, []);
	useToggleShortcut(toggle);

	const scheduleReply = useCallback(
		(prefix: string) => {
			setThinking(true);
			clearTimeout(timer.current);
			timer.current = setTimeout(() => {
				const reply = script.replies[replyIndex.current % script.replies.length];
				replyIndex.current += 1;
				setThinking(false);
				if (reply !== undefined) {
					const approvals = reply.approvals?.map((item) => ({ ...item, id: `${prefix}-${item.id}` }));
					setTurns((prev) => [
						...prev,
						...withAnswers([{ ...reply, approvals, id: `${prefix}-a`, from: "assistant" }]),
					]);
				}
				const nextQueued = queuedRef.current;
				if (nextQueued) {
					queuedRef.current = null;
					setQueued(null);
					serial.current += 1;
					const nextId = `q${serial.current}`;
					setTurns((prev) => [...prev, { id: `${nextId}-u`, from: "user", text: nextQueued }]);
					scheduleReply(nextId);
				}
			}, THINKING_MS);
		},
		[script],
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
			const id = `s${serial.current}`;
			setTurns((prev) => [...prev, { id: `${id}-u`, from: "user", text: message }]);
			scheduleReply(id);
		},
		[scheduleReply, thinking],
	);

	const regenerate = useCallback(
		(turnId: string) => {
			setTurns((prev) => {
				const at = prev.findIndex((turn) => turn.id === turnId);
				return at < 0 ? prev : prev.slice(0, at);
			});
			serial.current += 1;
			scheduleReply(`r${serial.current}`);
		},
		[scheduleReply],
	);

	const stop = useCallback(() => {
		clearTimeout(timer.current);
		queuedRef.current = null;
		setQueued(null);
		setThinking(false);
	}, []);

	const answer = useCallback(
		(turnId: string, value: Exclude<ApprovalAnswer, "pending">, chosenIds?: readonly string[]) => {
			setTurns((prev) =>
				prev.map((turn) =>
					turn.id === turnId
						? {
								...turn,
								answer: value,
								approvedIds: value === "approved" ? (chosenIds ?? turn.approvals?.map((item) => item.id)) : [],
							}
						: turn,
				),
			);
		},
		[],
	);

	const archiveCurrent = useCallback((current: readonly AiTurn[]) => {
		if (current.length === 0) return;
		const firstUser = current.find((turn) => turn.from === "user")?.text ?? current[0]?.text ?? "";
		const record: ConversationRecord = {
			id: `h-${crypto.randomUUID().slice(0, 8)}`,
			title: firstUser.slice(0, 48) || "대화",
			updatedAt: Date.now(),
			turns: current,
		};
		setHistory((prev) => [record, ...prev].slice(0, 12));
	}, []);

	const reset = useCallback(() => {
		clearTimeout(timer.current);
		setThinking(false);
		setTurns((prev) => {
			archiveCurrent(prev);
			return [];
		});
	}, [archiveCurrent]);

	const openHistory = useCallback(
		(id: string) => {
			clearTimeout(timer.current);
			setThinking(false);
			const picked = history.find((item) => item.id === id);
			if (!picked) return;
			setTurns((prev) => {
				archiveCurrent(prev);
				return [...picked.turns];
			});
			setHistory((prev) => prev.filter((item) => item.id !== id));
		},
		[history, archiveCurrent],
	);

	const settle = useCallback((id: string, status: Exclude<ProposalStatus, "pending">) => {
		setProposals((prev) => prev.map((proposal) => (proposal.id === id ? { ...proposal, status } : proposal)));
	}, []);

	const followUp = useCallback(
		(id: string, text: string) => {
			const message = text.trim();
			if (message === "") return;
			const change = (update: (proposal: Proposal) => Proposal) =>
				setProposals((prev) => prev.map((proposal) => (proposal.id === id ? update(proposal) : proposal)));
			change((proposal) => ({
				...proposal,
				thinking: true,
				notes: [...proposal.notes, { from: "me", text: message, at: Date.now() }],
			}));
			const answered = script.proposals.find((proposal) => proposal.id === id);
			setTimeout(() => {
				change((proposal) => {
					const asked = proposal.notes.filter((note) => note.from === "me").length;
					const reply = answered?.followUps[(asked - 1) % answered.followUps.length];
					if (reply === undefined) return { ...proposal, thinking: false };
					return {
						...proposal,
						thinking: false,
						after: reply.after,
						notes: [...proposal.notes, { from: "monti", text: reply.text, after: reply.after, at: Date.now() }],
					};
				});
			}, THINKING_MS);
		},
		[script],
	);

	const settleField = useCallback(
		(slug: string, field: FieldProposal["field"], status: Exclude<ProposalStatus, "pending">) => {
			setFieldProposals((prev) =>
				prev.map((proposal) =>
					proposal.slug === slug && proposal.field === field ? { ...proposal, status } : proposal,
				),
			);
		},
		[],
	);

	const pending =
		turns.reduce((sum, turn) => sum + (turn.answer === "pending" ? (turn.approvals?.length ?? 0) : 0), 0) +
		proposals.filter((proposal) => proposal.status === "pending").length;

	const value = useMemo(
		() => ({
			open,
			toggle,
			close,
			turns,
			history,
			thinking,
			queued,
			clearQueued,
			selectionContext,
			setSelectionContext,
			openWithContext,
			pending,
			send,
			regenerate,
			stop,
			answer,
			reset,
			openHistory,
			proposals,
			focused,
			focus,
			settle,
			followUp,
			fieldProposals,
			settleField,
		}),
		[
			open,
			toggle,
			close,
			turns,
			history,
			thinking,
			queued,
			clearQueued,
			selectionContext,
			openWithContext,
			pending,
			send,
			regenerate,
			stop,
			answer,
			reset,
			openHistory,
			proposals,
			focused,
			settle,
			followUp,
			fieldProposals,
			settleField,
		],
	);
	return <AiDockContext value={value}>{children}</AiDockContext>;
}

/** 앱의 Monti AI 상태. `AiDockProvider` 안에서만 쓴다. */
export function useAiDock(): AiDockValue {
	const value = useContext(AiDockContext);
	if (value === null) throw new Error("AiDockProvider 안에서만 쓸 수 있다");
	return value;
}
