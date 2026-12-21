import { useCallback, useEffect, useRef, useState } from "react";
import type { TranslationStatus } from "../../../data/types.ts";
import type { AdminDiagnostic } from "../../../entities/plugin/model/types.ts";
import type { JumpTarget } from "../model/editor-issues.ts";
import { TITLE_ALIGN_KEY } from "../model/row-align.ts";

interface UseSourceJumpInput {
	status: TranslationStatus | undefined;
	titleKey: string;
	/** 제목이 서는 곳: 본문이 있는 글은 원문 칸, 없는 글은 다른 필드와 같은 폼. */
	titleIn: "pane" | "form";
	openSettings: () => void;
}

/** 사람이 치는 칸. 고르는 칸이나 스위치가 폼 전송용으로 숨겨 둔 `input`과 꺼진 칸은 뺀다. */
const TYPED = 'input:not([aria-hidden="true"], [type="hidden"], :disabled), textarea:not(:disabled)';

/** 이름 옆에 서지만 칸의 컨트롤이 아닌 것: 원문 상태 단추(`바뀜` · `미확인`)와 제안의 `거절 | 수락`. */
const BESIDE_NAME = ["field-source-slot", "switch-source-slot", "proposal-actions"]
	.map((slot) => `[data-slot="${slot}"] *`)
	.join(", ");

/** 치는 칸이 없을 때 초점을 받을 컨트롤(파일이 있는 미디어 칸은 `바꾸기`나 `추가`). */
const CONTROL = `:is(button, [tabindex]):not(:disabled, [tabindex="-1"], ${BESIDE_NAME})`;

/** 필드 묶음 안의 첫 입력 칸에 초점을 준다. 치는 칸이 없으면 첫 단추다(고른 태그의 `빼기` 단추가 입력 칸보다 앞에 있다). */
function focusField(field: Element) {
	const find = (selector: string) => field.querySelector<HTMLElement>(selector);
	(find(TYPED) ?? find(CONTROL))?.focus({ preventScroll: true });
}

/** 글 설정이나 원문 칸이 막 열려 아직 그려지지 않았을 수 있어, 자리가 나타날 때까지 몇 프레임 기다린다. */
const ARRIVE_FRAMES = 10;

const isInForm = ({ kind }: JumpTarget, titleIn: "pane" | "form") =>
	kind === "field" || (kind === "title" && titleIn === "form");

/** 옮겨 갈 자리와, 닿은 뒤 초점을 줄지(`field`는 묶음 안 첫 입력 칸, `self`는 그 요소, `null`은 주지 않는다). */
interface Arrival {
	find: () => Element | null;
	focus: "field" | "self" | null;
}

const fieldElement = (key: string) => () => document.querySelector(`[data-field-key="${CSS.escape(key)}"]`);

/** 아직 확인하지 않은 원문 블록 · 제목인지. 확인 · 연결 · 제외하면 강조가 저절로 풀린다. */
function stillUnseen(status: TranslationStatus | undefined, titleKey: string, key: string) {
	if (!status) return false;
	if (key === titleKey) return status.fields[titleKey]?.status === "unseen";
	return status.blocks.some((block) => block.id === key && block.status === "unseen");
}

/** 원문 칸의 여닫기 · 열린 비교 카드와, `확인할 일`에서 고른 자리로 옮겨 가기. */
export function useSourceJump({ status, titleKey, titleIn, openSettings }: UseSourceJumpInput) {
	const [paneOpen, setPaneOpen] = useState(true);
	const [openCard, setOpenCard] = useState<string | null>(null);
	// `확인할 일`이 연 카드. 이 카드는 열릴 때 초점을 가져가지 않아, 옮겨 가며 준 칸의 초점이 남는다.
	const [jumpedCard, setJumpedCard] = useState<string | null>(null);
	const [openRemoved, setOpenRemoved] = useState<string | null>(null);
	// `확인할 일`이 연 원문 삭제 카드. 이 카드도 열릴 때 초점을 가져가지 않아, `확인할 일`의 초점이 남는다.
	const [jumpedRemoved, setJumpedRemoved] = useState<string | null>(null);
	const [highlighted, setHighlighted] = useState<string | null>(null);
	const [arriving, setArriving] = useState<Arrival | null>(null);
	const blocks = useRef(new Map<string, HTMLElement>());
	const blockOf = useCallback((key: string) => blocks.current.get(key) ?? null, []);

	// 원문 칸이나 글 설정이 함께 열린 뒤에 그 안의 자리를 화면 가운데로 가져온다. 원문 삭제 블록은 오른쪽 번역 블록으로 간다.
	// 글 설정의 칸은 첫 입력 칸에 초점을 옮긴다. 원문 칸의 블록은 화면에 들여와 강조하고 왼쪽 자리의 단추를 드러낼 뿐,
	// 초점은 `확인할 일`에 남겨 이어서 다음 줄을 고를 수 있다.
	useEffect(() => {
		if (arriving === null) return;
		let frame = 0;
		let left = ARRIVE_FRAMES;
		const arrive = () => {
			const element = arriving.find();
			if (element === null) {
				if (left-- > 0) frame = requestAnimationFrame(arrive);
				return;
			}
			element.scrollIntoView({ block: "center" });
			if (arriving.focus === "field") focusField(element);
			else if (arriving.focus === "self" && element instanceof HTMLElement) element.focus({ preventScroll: true });
		};
		arrive();
		return () => cancelAnimationFrame(frame);
	}, [arriving]);

	/** `확인할 일`의 번역 항목으로 간다. 원문 칸이나 글 설정이 닫혀 있으면 연다. */
	const goTo = (target: JumpTarget, state: "outdated" | "removed" | "unseen") => {
		const inForm = isInForm(target, titleIn);
		const removed = target.kind === "removed";
		const highlight = state === "unseen" && !inForm;
		if (inForm) openSettings();
		else if (!removed) setPaneOpen(true);
		// 글 설정의 칸은 바뀜 · 미확인 모두 비교 카드를 연다. 원문 칸의 블록은 바뀜만 카드가 있고, 미확인은 강조한다.
		const card = inForm || state === "outdated" ? target.key : null;
		setOpenCard(card);
		setJumpedCard(card);
		setOpenRemoved(removed ? target.key : null);
		setJumpedRemoved(removed ? target.key : null);
		setHighlighted(highlight ? target.key : null);
		const link = status?.removed_blocks.find((item) => item.id === target.key)?.link ?? "";
		const selector = `[data-slot="source-split-target"] .ProseMirror [data-block-id="${CSS.escape(link)}"]`;
		setArriving({
			find: inForm
				? fieldElement(target.key)
				: removed
					? () => document.querySelector(selector)
					: () => blocks.current.get(target.key) ?? null,
			focus: inForm ? "field" : null,
		});
	};

	/** 플러그인 진단이 가리키는 곳으로 간다: 본문 블록은 화면에 들이고, 필드는 입력 칸에 초점을 준다(글 설정이 닫혀 있으면 연다). */
	const goToDiagnostic = ({ kind, id }: NonNullable<AdminDiagnostic["target"]>) => {
		setHighlighted(null);
		if (kind === "block") {
			const selector = `.ProseMirror[contenteditable="true"] [data-block-id="${CSS.escape(id)}"]`;
			return setArriving({ find: () => document.querySelector(selector), focus: null });
		}
		if (id === titleKey && titleIn === "pane") {
			const selector = `[data-align-key="${TITLE_ALIGN_KEY}"] textarea`;
			return setArriving({ find: () => document.querySelector(selector), focus: "self" });
		}
		openSettings();
		setOpenCard(null);
		setArriving({ find: fieldElement(id), focus: "field" });
	};

	// 단추로 직접 연 원문 삭제 카드는 다시 `번역 유지`에 초점을 준다.
	const handleOpenRemoved = (next: string | null) => {
		if (next !== null) setJumpedRemoved(null);
		setOpenRemoved(next);
	};

	return {
		paneOpen,
		setPaneOpen,
		openRemoved,
		setOpenRemoved: handleOpenRemoved,
		/** 열린 원문 삭제 카드가 초점을 `번역 유지`로 옮길지. `확인할 일`이 연 카드에서만 `false`다. */
		removedInitialFocus: openRemoved === null || jumpedRemoved !== openRemoved,
		goTo,
		goToDiagnostic,
		/** `확인할 일`에서 고른 미확인 원문 블록(제목은 필드 키). 확인하거나 다른 곳으로 가면 풀린다. */
		highlightedId: highlighted !== null && stillUnseen(status, titleKey, highlighted) ? highlighted : null,
		/** 원문 칸에 그려진 블록(제목은 필드 키)의 자리. */
		blockOf,
		/**
		 * 원문 칸의 블록과 글 설정의 칸(제목 · 필드는 필드 키)마다 카드의 여닫기를, 원문 칸 블록은 화면 자리까지 잇는다.
		 * `initialFocus`는 `확인할 일`이 연 카드에서만 `false`다. 단추로 직접 열면 다시 `true`가 된다.
		 */
		cardOf: (key: string) => ({
			open: openCard === key,
			initialFocus: jumpedCard !== key,
			onOpenChange: (open: boolean) => {
				if (open) setJumpedCard(null);
				setOpenCard((held) => (open ? key : held === key ? null : held));
			},
			ref: (element: HTMLElement | null) => {
				if (element) blocks.current.set(key, element);
				else blocks.current.delete(key);
			},
		}),
	};
}
