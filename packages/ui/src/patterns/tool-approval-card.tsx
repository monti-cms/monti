import { Collapsible } from "@base-ui/react/collapsible";
import { ArrowUpRight, Check, ChevronDown, X } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Button, type ButtonVariant, Icon, MontiEyes } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { useRaisedSurface } from "../lib/surface.tsx";
import { focusRing } from "../lib/utils.ts";

// AI 승인 상자(docs/refactor/admin.md 2장): 만들기 · 발행 · 지우기처럼 한 번에 실행할 일 하나를 대화 안에서 승인하거나 거절한다.
// 글의 내용을 고치자는 제안은 줄마다 고를 수 있는 ProposalCard가 맡는다.
// 요청 하나에 상자 하나다. 여러 요청을 한 목록으로 묶지 않는다. 상시 제안함이나 일괄 검토 화면도 두지 않는다.
// 판 한 장(모서리 = 버튼 모서리 + 12px)의 면은 놓인 바탕과 한 단계 다르다: 틀 바탕(Monti 창)에서는 흰 판, 흰 판(에이전트 페이지)에서는 채운 면이다.
// 안의 줄이 판 끝까지 닿도록 여백은 칸마다 따로 주고, 초점 고리가 잘리지 않게 넘침을 자르지 않는다.
// 머리 줄(눈 · 물음), 본문(대상 · 실행할 내용), 버튼 줄을 가는 줄로 나눈다(VS Code · Zed의 확인 상자 모양).
// 답한 뒤에는 한 일과 대상만 한 줄로 접히고, 그 줄을 누르면 답한 내용을 다시 펼쳐 볼 수 있다.
// Monti의 눈은 답하기 전 상자에만 선다: 눈이 보이면 아직 내가 정할 것이 있다는 뜻이다.
// 머리 줄 끝의 `보기`는 대상 글로 간다. 답하기 전후 같은 자리에 선다.

export type ToolApprovalStatus = "pending" | "approved" | "rejected";

export interface ToolApprovalCardProps {
	/** 머리 줄. 답하기 전에는 물음(`휴지통으로 보낼까요?`), 답한 뒤에는 한 일의 이름(`휴지통으로 보내기`)을 준다. */
	title: ReactNode;
	/** 대상 이름(`임시 메모`). 본문 맨 위에 굵게 서고, 답한 뒤 접힌 줄에서는 한 일 곁에 선다. */
	target?: ReactNode;
	/** 실행할 내용(언어 · 바뀌는 값). 대상 아래에 선다. */
	children?: ReactNode;
	/** 버튼 줄 왼쪽의 덧말(`남은 요청에도 답하면 보내요`). 물음이나 대상에 이미 있는 말은 넣지 않는다. */
	aside?: ReactNode;
	/** 있으면 머리 줄 끝에 `보기`가 선다. 대상 글로 간다. */
	onOpen?: () => void;
	openLabel?: string;
	/** 답하기 전에는 `pending`(버튼이 선다), 답한 뒤에는 `approved` · `rejected`(한 줄로 접힌다). */
	status?: ToolApprovalStatus;
	approveLabel?: string;
	rejectLabel?: string;
	/** 답한 뒤 줄 끝의 말. */
	approvedLabel?: string;
	rejectedLabel?: string;
	/** 버튼을 잠근다: 답을 보내는 중이거나, 아직 물어볼 때가 아닐 때. */
	disabled?: boolean;
	/** 답을 골랐지만 다른 요청의 답을 함께 보내려고 기다리는 중. 고른 버튼이 눌린 채 서고, 보내기 전까지 바꿀 수 있다. */
	choice?: "approved" | "rejected";
	/** 지우기처럼 무거운 일이면 승인 버튼이 danger(빨간 글자)로 선다. */
	danger?: boolean;
	onApprove?: () => void;
	onReject?: () => void;
}

/** 대화 속 승인 상자. 답하기 전에는 다 펼쳐 버튼을 세우고, 답한 뒤에는 한 줄로 접는다. */
export function ToolApprovalCard(inputProps: ToolApprovalCardProps) {
	const uiText = useUiMessages();
	const {
		title,
		target,
		children,
		aside,
		status = "pending",
		approveLabel = uiText.approve,
		rejectLabel = uiText.reject,
		approvedLabel = uiText.approved,
		rejectedLabel = uiText.rejected,
		disabled = false,
		choice,
		danger = false,
		onApprove,
		onReject,
		onOpen,
		openLabel = uiText.view,
	} = inputProps;

	const titleId = useId();
	const { face, inner, divider } = useRaisedSurface();
	const card = `rounded-around-3 text-ink ${face}`;
	const open = onOpen ? (
		<Button variant="quiet" size="xs" onClick={onOpen}>
			{openLabel}
			<Icon icon={ArrowUpRight} size="sm" />
		</Button>
	) : null;
	const body =
		target || children ? (
			<div
				data-slot="tool-approval-content"
				className={`flex flex-col gap-2 border-t py-2.5 ${divider} ${status === "pending" ? "px-3" : "px-4"}`}
			>
				{target ? <p className="wrap-anywhere m-0 font-semibold text-type-body">{target}</p> : null}
				{children ? <div className="flex flex-col gap-1">{children}</div> : null}
			</div>
		) : null;
	if (status === "pending") {
		return (
			<section
				aria-labelledby={titleId}
				data-slot="tool-approval"
				data-status={status}
				data-choice={choice}
				className={card}
			>
				<div data-monti-surface={inner} className="flex flex-col">
					<div className={`flex h-11 items-center gap-2 ps-3 ${open ? END_WITH_OPEN : "pe-3"}`}>
						<MontiEyes size="sm" />
						<span id={titleId} className="min-w-0 flex-1 truncate text-type-label">
							{title}
						</span>
						{open}
					</div>
					{body}
					<Footer aside={aside} divider={divider}>
						<AnswerButton
							variant="quiet"
							picked={choice && choice === "rejected"}
							disabled={disabled}
							onClick={onReject}
						>
							{rejectLabel}
						</AnswerButton>
						<AnswerButton
							variant={danger ? "danger" : "primary"}
							picked={choice && choice === "approved"}
							disabled={disabled}
							onClick={onApprove}
						>
							{approveLabel}
						</AnswerButton>
					</Footer>
				</div>
			</section>
		);
	}
	const answer = status === "approved" ? { icon: Check, text: approvedLabel } : { icon: X, text: rejectedLabel };
	const row = (
		<>
			{/* 한 줄에 다 서지 못하면(Monti 창) 대상이 둘째 줄로 내려가 제 폭을 다 쓴다. */}
			<span id={titleId} className="flex min-w-0 flex-1 flex-wrap gap-x-1.5 text-type-label">
				<span className={`max-w-full truncate ${target ? "text-ink-soft" : ""}`}>{title}</span>{" "}
				{/* 펼치면 대상은 답하기 전처럼 본문 맨 위에 선다. */}
				{target ? (
					<span className="max-w-full truncate font-semibold group-aria-expanded/trigger:hidden">{target}</span>
				) : null}
			</span>
			<span className="flex flex-none items-center gap-1 text-ink-soft text-type-caption">
				<Icon icon={answer.icon} size="sm" />
				{answer.text}
			</span>
		</>
	);
	return (
		<Collapsible.Root
			render={<section aria-labelledby={titleId} />}
			data-slot="tool-approval"
			data-status={status}
			className={card}
		>
			<div data-monti-surface={inner} className="flex flex-col">
				<div className={`flex min-h-11 items-center gap-1 py-1.5 ps-1.5 ${open ? END_WITH_OPEN : "pe-1.5"}`}>
					{body || aside ? (
						<Collapsible.Trigger
							className={`group/trigger state-layer flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control px-2.5 py-1 text-start ${focusRing}`}
						>
							{row}
							<span
								aria-hidden="true"
								className="flex text-ink-soft group-aria-expanded/trigger:rotate-180 motion-safe:transition-transform"
							>
								<Icon icon={ChevronDown} size="sm" />
							</span>
						</Collapsible.Trigger>
					) : (
						<div className="flex min-h-8 min-w-0 flex-1 items-center gap-2 px-2.5 py-1">{row}</div>
					)}
					{open}
				</div>
				<Collapsible.Panel className="collapse-height-motion h-(--collapsible-panel-height) overflow-hidden data-ending-style:h-0 data-starting-style:h-0">
					{body}
					{aside ? <Footer aside={aside} divider={divider} answered /> : null}
				</Collapsible.Panel>
			</div>
		</Collapsible.Root>
	);
}

/**
 * 답하기 전에는 눈 · 실행할 내용 · 덧말이 판 끝에서 12px 줄에 선다(떠 있는 판의 p-3과 같은 값). 답한 뒤에는 눈이 없어 글이
 * 둥근 모서리에 바로 닿으므로, 머리 줄 · 실행할 내용 · 덧말을 모두 16px 줄에 세운다.
 * 모서리에 놓인 버튼은 버튼 상자로 잰다. 마우스를 올려 바탕이 드러났을 때 두 변까지의 거리가 같다:
 * `보기`는 위 · 오른쪽 10px, 버튼 줄 끝은 아래 · 오른쪽 12px, 답한 뒤 누르는 줄은 위 · 왼쪽 6px(칸 안 10px으로 글자는 16px).
 */
const END_WITH_OPEN = "pe-2.5";

/** 답 버튼 하나. 답을 고른 뒤(`picked`가 참 · 거짓)에는 고른 쪽만 면과 체크 표시로 서고, 다른 쪽은 글자만 남는다. */
function AnswerButton({
	variant,
	picked,
	disabled,
	onClick,
	children,
}: {
	variant: ButtonVariant;
	picked?: boolean;
	disabled: boolean;
	onClick?: () => void;
	children: ReactNode;
}) {
	const look = picked === undefined ? variant : picked ? "secondary" : "quiet";
	return (
		<Button variant={look} size="sm" aria-pressed={picked} disabled={disabled} onClick={onClick}>
			{picked ? <Icon icon={Check} size="sm" /> : null}
			{children}
		</Button>
	);
}

/** 버튼 줄: 왼쪽에 덧말, 오른쪽 끝에 버튼. 끝 버튼의 상자는 채웠든 글자만 있든 판 끝에서 오른쪽 · 아래 모두 12px이다. */
function Footer({
	aside,
	divider,
	answered = false,
	children,
}: {
	aside?: ReactNode;
	/** 놓인 바탕에 맞는 가는 줄의 색(`useRaisedSurface`). */
	divider: string;
	answered?: boolean;
	children?: ReactNode;
}) {
	return (
		<div
			data-slot="tool-approval-actions"
			className={`flex h-13 items-center gap-1 border-t ${divider} ${answered ? "px-4" : "px-3"}`}
		>
			<div className="min-w-0 flex-1 truncate text-ink-soft text-type-caption">{aside}</div>
			{children}
		</div>
	);
}
