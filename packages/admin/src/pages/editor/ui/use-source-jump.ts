import { useCallback, useEffect, useRef, useState } from "react";
import type { TranslationStatus } from "../../../data/types.ts";
import { type JumpTarget, nextJump, type PendingStatus } from "../model/translation-model.ts";

interface UseSourceJumpInput {
	status: TranslationStatus | undefined;
	titleKey: string;
	/** 제목이 서는 곳: 본문이 있는 글은 원문 칸, 없는 글은 다른 필드와 같은 폼. */
	titleIn: "pane" | "form";
	openSettings: () => void;
}

/** 사람이 치는 칸. 고르는 칸이나 스위치가 폼 전송용으로 숨겨 둔 `input`은 뺀다. */
const TYPED = 'input:not([aria-hidden="true"]), textarea';

/** 치는 칸이 없을 때 초점을 받을 컨트롤. 이름 옆의 원문 상태 단추(`바뀜` · `미확인`)는 컨트롤이 아니라 뺀다. */
const CONTROL = 'button:not([data-slot="field-source"]), [tabindex]:not([data-slot="field-source"])';

/** 필드 묶음 안의 첫 입력 칸에 초점을 준다. 치는 칸이 없으면 첫 단추다(고른 태그의 `빼기` 단추가 입력 칸보다 앞에 있다). */
function focusField(field: Element) {
	const find = (selector: string) => field.querySelector<HTMLElement>(selector);
	(find(TYPED) ?? find(CONTROL))?.focus({ preventScroll: true });
}

/** 원문 블록 왼쪽 자리의 첫 단추(`연결` · `확인`). 숨은 단추도 초점을 받으면 드러난다. */
const MARGIN_ACTION = '[data-slot="source-block-margin"] button:not([disabled])';

/** 바로 가기로 함께 열린 원문 카드가 제 판(`닫기`)으로 초점을 가져갈 수 있는 동안(ms). 그 사이 한 번만 칸으로 되돌린다. */
const CARD_FOCUS_MS = 500;

/**
 * 칸에 초점을 주고, 함께 열린 원문 카드가 곧이어 초점을 가져가면 한 번 칸으로 되돌린다. 같은 칸 안의 초점은 카드를 닫지 않는다.
 * 돌려주는 함수는 기다림을 거둔다.
 */
function focusFieldPast(field: Element): () => void {
	focusField(field);
	const reclaim = (event: FocusEvent) => {
		if (!(event.target instanceof Element) || !event.target.closest('[data-slot="field-source-card"]')) return;
		stop();
		focusField(field);
	};
	const timer = window.setTimeout(() => stop(), CARD_FOCUS_MS);
	const stop = () => {
		window.clearTimeout(timer);
		document.removeEventListener("focusin", reclaim);
	};
	document.addEventListener("focusin", reclaim);
	return stop;
}

/** 글 설정이나 원문 칸이 막 열려 아직 그려지지 않았을 수 있어, 자리가 나타날 때까지 몇 프레임 기다린다. */
const ARRIVE_FRAMES = 10;

const isInForm = ({ kind }: JumpTarget, titleIn: "pane" | "form") =>
	kind === "field" || (kind === "title" && titleIn === "form");

type Arrival = JumpTarget & { selector: string; highlight: boolean };

/** 바로 가기가 닿을 자리: 글 설정의 칸, 오른쪽 번역 블록(원문 삭제), 원문 칸의 블록. */
function arrivalElement(arriving: Arrival, inForm: boolean, blocks: Map<string, HTMLElement>): Element | null {
	if (inForm) return document.querySelector(`[data-field-key="${CSS.escape(arriving.key)}"]`);
	if (arriving.kind === "removed") return document.querySelector(arriving.selector);
	return blocks.get(arriving.key) ?? null;
}

/** 아직 확인하지 않은 원문 블록 · 제목인지. 확인 · 연결 · 제외하면 강조가 저절로 풀린다. */
function stillUnseen(status: TranslationStatus | undefined, titleKey: string, key: string) {
	if (!status) return false;
	if (key === titleKey) return status.fields[titleKey]?.status === "unseen";
	return status.blocks.some((block) => block.id === key && block.status === "unseen");
}

/** 원문 칸의 여닫기 · 열린 비교 카드와, 남은 일을 차례로 도는 바로 가기. */
export function useSourceJump({ status, titleKey, titleIn, openSettings }: UseSourceJumpInput) {
	const [paneOpen, setPaneOpen] = useState(true);
	const [openCard, setOpenCard] = useState<string | null>(null);
	const [openRemoved, setOpenRemoved] = useState<string | null>(null);
	const [highlighted, setHighlighted] = useState<string | null>(null);
	const [arriving, setArriving] = useState<Arrival | null>(null);
	const visited = useRef<Record<PendingStatus, JumpTarget | null>>({ outdated: null, unseen: null });
	const blocks = useRef(new Map<string, HTMLElement>());
	const blockOf = useCallback((key: string) => blocks.current.get(key) ?? null, []);

	// 원문 칸이나 글 설정이 함께 열린 뒤에 그 안의 자리를 화면 가운데로 가져온다. 원문 삭제 블록은 오른쪽 번역 블록으로 간다.
	// 글 설정의 칸은 첫 입력 칸에, 미확인 원문 블록은 왼쪽 자리의 첫 단추에 초점을 옮겨 어디로 왔는지 보인다.
	useEffect(() => {
		if (arriving === null) return;
		const inForm = isInForm(arriving, titleIn);
		let frame = 0;
		let stopFocus = () => {};
		let left = ARRIVE_FRAMES;
		const arrive = () => {
			const element = arrivalElement(arriving, inForm, blocks.current);
			if (element === null) {
				if (left-- > 0) frame = requestAnimationFrame(arrive);
				return;
			}
			element.scrollIntoView({ block: "center" });
			if (inForm) stopFocus = focusFieldPast(element);
			else if (arriving.highlight) element.querySelector<HTMLElement>(MARGIN_ACTION)?.focus({ preventScroll: true });
		};
		arrive();
		return () => {
			cancelAnimationFrame(frame);
			stopFocus();
		};
	}, [arriving, titleIn]);

	const go = (wanted: PendingStatus) => {
		const target = status ? nextJump(status, titleKey, wanted, visited.current[wanted]) : null;
		if (target === null) return;
		visited.current[wanted] = target;
		const inForm = isInForm(target, titleIn);
		const removed = target.kind === "removed";
		const highlight = wanted === "unseen" && !inForm && !removed;
		if (inForm) openSettings();
		else if (!removed) setPaneOpen(true);
		// 글 설정의 칸은 바뀜 · 미확인 모두 비교 카드를 연다. 원문 칸의 블록은 바뀜만 카드가 있고, 미확인은 강조한다.
		setOpenCard(inForm || (wanted === "outdated" && !removed) ? target.key : null);
		setOpenRemoved(removed ? target.key : null);
		setHighlighted(highlight ? target.key : null);
		const link = status?.removed_blocks.find((item) => item.id === target.key)?.link ?? "";
		setArriving({ ...target, highlight, selector: `.ProseMirror [data-block-id="${CSS.escape(link)}"]` });
	};

	return {
		paneOpen,
		setPaneOpen,
		openRemoved,
		setOpenRemoved,
		goOutdated: () => go("outdated"),
		goUnseen: () => go("unseen"),
		/** `미확인` 바로 가기로 온 원문 블록(제목은 필드 키). 확인하거나 다른 곳으로 가면 풀린다. */
		highlightedId: highlighted !== null && stillUnseen(status, titleKey, highlighted) ? highlighted : null,
		/** 원문 칸에 그려진 블록(제목은 필드 키)의 자리. */
		blockOf,
		/** 원문 칸의 블록과 글 설정의 칸(제목 · 필드는 필드 키)마다 카드의 여닫기를, 원문 칸 블록은 화면 자리까지 잇는다. */
		cardOf: (key: string) => ({
			open: openCard === key,
			onOpenChange: (open: boolean) => setOpenCard((held) => (open ? key : held === key ? null : held)),
			ref: (element: HTMLElement | null) => {
				if (element) blocks.current.set(key, element);
				else blocks.current.delete(key);
			},
		}),
	};
}
