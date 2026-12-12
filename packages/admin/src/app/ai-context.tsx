import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ConversationScript, ScriptTurn } from "../fixtures/conversation.ts";

// 앱 맨 바깥의 Monti AI 상태: 패널이 열렸는지와 나눈 대화. 라우터 바깥에 서므로 목록 ↔ 편집 ↔ 설정을 오가도,
// 패널을 닫았다 열어도 대화가 그대로 남는다. 실제 AI 연결이 오기 전까지 답은 데모 대본(`ConversationScript`)에서 온다.

export type ApprovalAnswer = "pending" | "approved" | "rejected";

/** 패널에 선 대화 글 한 편: 대본의 글과 승인 카드의 답. */
export interface AiTurn extends ScriptTurn {
	answer?: ApprovalAnswer;
}

interface AiDockValue {
	open: boolean;
	toggle: () => void;
	close: () => void;
	turns: readonly AiTurn[];
	/** 답을 만드는 중. */
	thinking: boolean;
	/** 승인을 기다리는 도구 실행 수(알약의 숫자 점). */
	pending: number;
	send: (text: string) => void;
	/** 승인 카드에 답한다. */
	answer: (turnId: string, answer: Exclude<ApprovalAnswer, "pending">) => void;
	/** 새 대화: 나눈 말을 비운다. */
	reset: () => void;
}

const AiDockContext = createContext<AiDockValue | null>(null);

/** 답이 오기까지 생각하는 시간(ms). */
const THINKING_MS = 900;

const withAnswers = (turns: readonly ScriptTurn[]): AiTurn[] =>
	turns.map((turn) => (turn.approvals?.length ? { ...turn, answer: "pending" } : turn));

/** ⌘J(맥) · Ctrl+J로 패널을 여닫는다. */
function useToggleShortcut(toggle: () => void) {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
			if (event.key.toLowerCase() !== "j") return;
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
	const [thinking, setThinking] = useState(false);
	const replyIndex = useRef(0);
	const serial = useRef(0);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const toggle = useCallback(() => setOpen((on) => !on), []);
	const close = useCallback(() => setOpen(false), []);
	useToggleShortcut(toggle);

	const send = useCallback(
		(text: string) => {
			const message = text.trim();
			if (message === "") return;
			serial.current += 1;
			const id = `s${serial.current}`;
			setTurns((prev) => [...prev, { id: `${id}-u`, from: "user", text: message }]);
			setThinking(true);
			clearTimeout(timer.current);
			timer.current = setTimeout(() => {
				const reply = script.replies[replyIndex.current % script.replies.length];
				replyIndex.current += 1;
				setThinking(false);
				if (reply === undefined) return;
				const approvals = reply.approvals?.map((item) => ({ ...item, id: `${id}-${item.id}` }));
				setTurns((prev) => [...prev, ...withAnswers([{ ...reply, approvals, id: `${id}-a`, from: "assistant" }])]);
			}, THINKING_MS);
		},
		[script],
	);

	const answer = useCallback((turnId: string, value: Exclude<ApprovalAnswer, "pending">) => {
		setTurns((prev) => prev.map((turn) => (turn.id === turnId ? { ...turn, answer: value } : turn)));
	}, []);

	const reset = useCallback(() => {
		clearTimeout(timer.current);
		setThinking(false);
		setTurns([]);
	}, []);

	const pending = turns.reduce((sum, turn) => sum + (turn.answer === "pending" ? (turn.approvals?.length ?? 0) : 0), 0);

	const value = useMemo(
		() => ({ open, toggle, close, turns, thinking, pending, send, answer, reset }),
		[open, toggle, close, turns, thinking, pending, send, answer, reset],
	);
	return <AiDockContext value={value}>{children}</AiDockContext>;
}

/** 앱의 Monti AI 상태. `AiDockProvider` 안에서만 쓴다. */
export function useAiDock(): AiDockValue {
	const value = useContext(AiDockContext);
	if (value === null) throw new Error("AiDockProvider 안에서만 쓸 수 있다");
	return value;
}
