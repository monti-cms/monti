import type { ReactNode } from "react";
import { focusRing } from "../../lib/utils.ts";
import { AiMark } from "./ai-mark.tsx";

// Monti가 고치자고 한 값의 공통 조각. 칸(Field) · 스위치 · 체크박스와 채팅 카드(ProposalCard)가 함께 쓴다.
// 지금 값과의 비교, 저장, 채팅과 글 설정을 맞추는 일은 쓰는 쪽이 하고, 여기서는 보여 주고 누른 것만 알린다.

export interface Proposal {
	onReject: () => void;
	onAccept: () => void;
	rejectLabel?: string;
	acceptLabel?: string;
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
 * 글을 쓰는 칸 위에 비교를 겹친다. 비교는 칸에 커서가 없는 동안만 보이고, 칸의 값 글자는 그동안 숨는다(칸이 `peer not-focus:text-transparent`를 단다).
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
		<div data-slot="diff-frame" className={diff === undefined ? "contents" : `w-full min-w-0 ${className}`}>
			{children}
			{diff === undefined ? null : (
				<div
					data-slot="diff"
					className={`pointer-events-none peer-focus:invisible peer-disabled:opacity-40 ${diffClassName}`}
				>
					{diff}
				</div>
			)}
		</div>
	);
}

const ACTION = `state-layer relative cursor-pointer rounded-mark px-1 font-medium outline-none after:absolute after:-inset-y-1 after:inset-x-0 ${focusRing}`;

/** 이름 줄 오른쪽 끝의 `거절 | 수락`. 글자 끝이 칸 끝과 맞도록 누르는 면만 4px 밖으로 나간다. `name`이 있으면 무엇에 대한 답인지 함께 읽힌다. */
export function ProposalActions({
	name,
	onReject,
	onAccept,
	rejectLabel = "거절",
	acceptLabel = "수락",
}: Proposal & { name?: ReactNode }) {
	const named = (label: string) => (typeof name === "string" ? `${name} ${label}` : undefined);
	return (
		<span data-slot="proposal-actions" className="-mx-1 flex h-5 flex-none items-center gap-1 text-type-label">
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
		<div data-slot="proposed-choice" className={proposal ? "flex min-h-6 w-full items-center gap-1.5" : "contents"}>
			{children}
			{proposal ? (
				<>
					<AiMark id={markId} />
					<span className="flex-1" />
					<ProposalActions name={name} {...proposal} />
				</>
			) : null}
		</div>
	);
}
