import { useEffect, useRef, useState } from "react";
import type { TranslationStatus } from "../../../data/types.ts";
import { type JumpTarget, nextJump, type PendingStatus } from "../model/translation-model.ts";

interface UseSourceJumpInput {
	status: TranslationStatus | undefined;
	titleKey: string;
	/** 제목이 서는 곳: 본문이 있는 글은 원문 칸, 없는 글은 다른 필드와 같은 폼. */
	titleIn: "pane" | "form";
	openSettings: () => void;
}

/** 필드 묶음 안의 첫 입력 칸에 초점을 준다. */
function focusField(key: string) {
	const field = document.querySelector(`[data-field-key="${CSS.escape(key)}"]`);
	field?.querySelector<HTMLElement>("input, textarea, button, [tabindex]")?.focus();
}

const isInForm = ({ kind }: JumpTarget, titleIn: "pane" | "form") =>
	kind === "field" || (kind === "title" && titleIn === "form");

/** 원문 칸의 여닫기 · 열린 비교 카드와, 남은 일을 차례로 도는 바로 가기. */
export function useSourceJump({ status, titleKey, titleIn, openSettings }: UseSourceJumpInput) {
	const [paneOpen, setPaneOpen] = useState(true);
	const [openCard, setOpenCard] = useState<string | null>(null);
	const [arriving, setArriving] = useState<JumpTarget | null>(null);
	const visited = useRef<Record<PendingStatus, JumpTarget | null>>({ outdated: null, unseen: null });
	const blocks = useRef(new Map<string, HTMLElement>());

	// 원문 칸이나 글 설정이 함께 열린 뒤에 그 안의 자리로 간다.
	useEffect(() => {
		if (arriving === null) return;
		if (isInForm(arriving, titleIn)) focusField(arriving.key);
		else blocks.current.get(arriving.key)?.scrollIntoView({ block: "center" });
	}, [arriving, titleIn]);

	const go = (wanted: PendingStatus) => {
		const target = status ? nextJump(status, titleKey, wanted, visited.current[wanted]) : null;
		if (target === null) return;
		visited.current[wanted] = target;
		const inForm = isInForm(target, titleIn);
		if (inForm) openSettings();
		else setPaneOpen(true);
		setOpenCard(wanted === "outdated" && !inForm ? target.key : null);
		setArriving(target);
	};

	return {
		paneOpen,
		setPaneOpen,
		goOutdated: () => go("outdated"),
		goUnseen: () => go("unseen"),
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
