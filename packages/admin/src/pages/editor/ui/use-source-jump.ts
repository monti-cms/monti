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
function focusField(key: string) {
	const field = document.querySelector(`[data-field-key="${CSS.escape(key)}"]`);
	const find = (selector: string) => field?.querySelector<HTMLElement>(selector);
	(find(TYPED) ?? find(CONTROL))?.focus();
}

const isInForm = ({ kind }: JumpTarget, titleIn: "pane" | "form") =>
	kind === "field" || (kind === "title" && titleIn === "form");

/** 원문 칸의 여닫기 · 열린 비교 카드와, 남은 일을 차례로 도는 바로 가기. */
export function useSourceJump({ status, titleKey, titleIn, openSettings }: UseSourceJumpInput) {
	const [paneOpen, setPaneOpen] = useState(true);
	const [openCard, setOpenCard] = useState<string | null>(null);
	const [openRemoved, setOpenRemoved] = useState<string | null>(null);
	const [arriving, setArriving] = useState<(JumpTarget & { selector: string }) | null>(null);
	const visited = useRef<Record<PendingStatus, JumpTarget | null>>({ outdated: null, unseen: null });
	const blocks = useRef(new Map<string, HTMLElement>());
	const blockOf = useCallback((key: string) => blocks.current.get(key) ?? null, []);

	// 원문 칸이나 글 설정이 함께 열린 뒤에 그 안의 자리로 간다. 원문 삭제 블록은 오른쪽 번역 블록으로 간다.
	useEffect(() => {
		if (arriving === null) return;
		if (isInForm(arriving, titleIn)) focusField(arriving.key);
		else if (arriving.kind === "removed")
			document.querySelector(arriving.selector)?.scrollIntoView({ block: "center" });
		else blocks.current.get(arriving.key)?.scrollIntoView({ block: "center" });
	}, [arriving, titleIn]);

	const go = (wanted: PendingStatus) => {
		const target = status ? nextJump(status, titleKey, wanted, visited.current[wanted]) : null;
		if (target === null) return;
		visited.current[wanted] = target;
		const inForm = isInForm(target, titleIn);
		if (inForm) openSettings();
		else if (target.kind !== "removed") setPaneOpen(true);
		setOpenCard(wanted === "outdated" && !inForm && target.kind !== "removed" ? target.key : null);
		setOpenRemoved(target.kind === "removed" ? target.key : null);
		const link = status?.removed_blocks.find((item) => item.id === target.key)?.link ?? "";
		setArriving({ ...target, selector: `.ProseMirror [data-block-id="${CSS.escape(link)}"]` });
	};

	return {
		paneOpen,
		setPaneOpen,
		openRemoved,
		setOpenRemoved,
		goOutdated: () => go("outdated"),
		goUnseen: () => go("unseen"),
		/** 원문 칸에 그려진 블록(제목은 필드 키)의 자리. */
		blockOf,
		/** 원문 칸의 블록(제목은 필드 키)마다 카드의 여닫기와 화면 자리를 잇는다. */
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
