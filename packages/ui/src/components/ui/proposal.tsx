import type { ReactNode } from "react";
import { useUiMessages } from "../../lib/i18n.tsx";
import { focusRing } from "../../lib/utils.ts";
import { AiMark } from "./ai-mark.tsx";

// Monti가 고치자고 한 값의 공통 조각. 칸(Field) · 스위치 · 체크박스와 채팅 카드(ProposalCard)가 함께 쓴다.
// 지금 값과의 비교, 저장, 채팅과 글 설정을 맞추는 일은 쓰는 쪽이 하고, 여기서는 보여 주고 누른 것만 알린다.

export interface Proposal {
	onReject: () => void;
	onAccept: () => void;
	/** 있으면 고리가 버튼이 되어, 이 제안을 두고 대화하는 창(SuggestionCard)을 연다. */
	onOpen?: () => void;
	/** 그 창이 지금 이 제안을 보고 있는지. */
	open?: boolean;
	/** 고리 버튼의 이름. 칸 이름 뒤에 붙는다(`요약 제안 보기`). */
	openLabel?: string;
	rejectLabel?: string;
	acceptLabel?: string;
	/** 고리를 화면 읽기 프로그램이 읽는 글. 기본은 `Monti가 제안한 값`. */
	markLabel?: string;
}

/** 더하자고 한 값: 옅은 빨간 면 위 빨간 글자. */
export function DiffAdded({ children }: { children: ReactNode }) {
	return (
		<ins
			data-slot="diff-added"
			className="rounded-mark bg-ai-fill box-decoration-clone px-1 py-px text-ai-text no-underline"
		>
			{children}
		</ins>
	);
}

/** 지우자고 한 값: 흐린 글자에 빨간 취소선. */
export function DiffRemoved({ children }: { children: ReactNode }) {
	return (
		<del data-slot="diff-removed" className="text-line-strong line-through decoration-ai-text">
			{children}
		</del>
	);
}

/**
 * 비교를 겹친 칸에 단다. 커서가 없는 동안 값과 안내 글(placeholder)을 숨긴다.
 * 글자색(`color`)이 아니라 채움 색만 비운다. 글자색을 비우면 오류의 빨간 글자색에 지고, 글자색에서 나오는 `state-layer`도 함께 사라진다.
 */
export const behindDiff = "peer not-focus:[-webkit-text-fill-color:transparent]";

/**
 * 글을 쓰는 칸 위에 비교를 겹친다. 비교는 칸에 커서가 없는 동안만 보이고, 칸의 값 글자는 그동안 숨는다(칸이 `behindDiff`를 단다).
 * 제안이 없어도 같은 틀을 남긴다. 그래야 글을 쓰는 중에 제안이 오거나 사라져도 칸이 새로 만들어지지 않아 커서를 잃지 않는다.
 */
export function DiffFrame({
	diff,
	className,
	diffClassName,
	children,
}: {
	diff: ReactNode;
	className: string;
	diffClassName: string;
	children: ReactNode;
}) {
	return (
		<div data-slot="diff-frame" className={diff == null ? "contents" : `w-full min-w-0 ${className}`}>
			{children}
			{diff == null ? null : (
				<div
					data-slot="diff"
					className={`pointer-events-none peer-focus:invisible peer-disabled:text-ink-soft ${diffClassName}`}
				>
					{diff}
				</div>
			)}
		</div>
	);
}

/** 이름 옆의 고리. `onOpen`이 있으면 누를 수 있다. 누르는 면은 24px이고 고리는 제자리에 선다.
 * 손으로 그은 표시라 올림에 네모난 면(`state-layer`)을 깔지 않고, 올리면 고리가 처음부터 다시 그어진다(AiMark). */
export function ProposalMark(inputProps: {
	name: ReactNode;
	proposal: Proposal;
	/** 고리(AiMark). */
	children: ReactNode;
}) {
	const uiText = useUiMessages();
	const {
		name,
		proposal: { onOpen, open = false, openLabel = uiText.viewProposal },
		children,
	} = inputProps;

	if (!onOpen) return children;
	return (
		<button
			type="button"
			data-slot="proposal-mark"
			aria-label={typeof name === "string" ? `${name} ${openLabel}` : openLabel}
			aria-expanded={open}
			aria-haspopup="dialog"
			onClick={onOpen}
			className={`relative -mx-0.5 -my-1 inline-flex flex-none cursor-pointer rounded-mark px-0.5 py-1 outline-none after:absolute after:-inset-x-0.5 after:-inset-y-1 ${focusRing}`}
		>
			{children}
		</button>
	);
}

const ACTION = `state-layer relative cursor-pointer rounded-mark px-1 font-medium outline-none after:absolute after:-inset-y-1 after:inset-x-0 ${focusRing}`;

/** 이름 줄 오른쪽 끝의 `거절 | 수락`. 글자 끝이 칸 끝과 맞도록 누르는 면만 좌우 4px, 위아래 2px 밖으로 나간다. 그래서 제안이 오가도 이름 줄의 높이가 같다. `name`이 있으면 무엇에 대한 답인지 함께 읽힌다. */
export function ProposalActions(inputProps: Proposal & { name?: ReactNode }) {
	const uiText = useUiMessages();
	const { name, onReject, onAccept, rejectLabel = uiText.reject, acceptLabel = uiText.accept } = inputProps;

	const named = (label: string) => (typeof name === "string" ? `${name} ${label}` : undefined);
	return (
		<span data-slot="proposal-actions" className="-mx-1 -my-0.5 flex h-5 flex-none items-center gap-1 text-type-label">
			<button
				type="button"
				aria-label={named(rejectLabel)}
				onClick={onReject}
				className={`${ACTION} text-ink-soft hover:text-ink`}
			>
				{rejectLabel}
			</button>
			<span aria-hidden="true" className="h-3 w-px bg-line" />
			<button type="button" aria-label={named(acceptLabel)} onClick={onAccept} className={`${ACTION} text-ink`}>
				{acceptLabel}
			</button>
		</span>
	);
}

/** 이름이 붙은 컨트롤(체크박스 · 스위치)에 제안이 있으면 이름 옆에 고리, 줄 끝에 `거절 | 수락`을 세운다. `DiffFrame`처럼 제안이 없어도 같은 틀을 남겨, 제안이 사라져도 컨트롤이 초점을 잃지 않는다. */
export function ProposedChoice({
	markId,
	name,
	proposal,
	children,
}: {
	markId: string | undefined;
	name: ReactNode;
	proposal: Proposal | undefined;
	children: ReactNode;
}) {
	return (
		<div data-slot="proposed-choice" className={proposal ? "flex min-h-6 w-full items-center gap-1" : "contents"}>
			{children}
			{proposal ? (
				<>
					<ProposalMark name={name} proposal={proposal}>
						<AiMark id={markId} label={proposal.markLabel} />
					</ProposalMark>
					<span className="flex-1" />
					<ProposalActions name={name} {...proposal} />
				</>
			) : null}
		</div>
	);
}
