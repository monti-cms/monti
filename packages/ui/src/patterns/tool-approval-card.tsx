import { Collapsible } from "@base-ui/react/collapsible";
import { ArrowUpRight, Check, ChevronDown, X } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Button, Icon, MontiEyes } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

// AI 승인 상자(docs/refactor/admin.md 2장): AI SDK의 toolApproval 요청 하나를 대화 안에서 받거나 거절한다.
// 요청 하나에 상자 하나다. 여러 요청을 한 목록으로 묶지 않는다. 상시 제안함이나 일괄 검토 화면도 두지 않는다.
// 머리 줄(눈 · 하는 일 · 대상), 바뀌는 내용, 버튼 줄을 가는 줄로 나눈다(VS Code · Zed의 확인 상자 모양).
// 답한 뒤에는 한 줄로 접히고, 그 줄을 누르면 답한 내용을 다시 펼쳐 볼 수 있다.
// Monti의 눈은 답하기 전 상자에만 선다: 눈이 보이면 아직 내가 정할 것이 있다는 뜻이다.
// 머리 줄 끝의 `보기`는 대상으로 간다: 본문 고침이면 본문의 그 자리, 다른 글이면 그 글. 답하기 전후 같은 자리에 선다.

export type ToolApprovalStatus = "pending" | "approved" | "rejected";

export interface ToolApprovalCardProps {
	/** 하는 일(`요약 다듬기`, `휴지통으로 보낼까요?`). */
	title: ReactNode;
	/** 대상 이름. 하는 일 곁에 굵게 선다(`임시 메모`). */
	target?: ReactNode;
	/** 바뀌는 내용(`ToolApprovalDiff` 등). 없으면 머리 줄과 버튼 줄만 선다. */
	children?: ReactNode;
	/** 버튼 줄 왼쪽의 덧말(`문서 · 3주 전 수정`). */
	aside?: ReactNode;
	/** 있으면 머리 줄 끝에 `보기`가 선다. 본문의 그 자리나 대상 글로 간다. */
	onOpen?: () => void;
	openLabel?: string;
	/** 답하기 전에는 `pending`(버튼이 선다), 답한 뒤에는 `approved` · `rejected`(한 줄로 접힌다). */
	status?: ToolApprovalStatus;
	approveLabel?: string;
	rejectLabel?: string;
	/** 답한 뒤 줄 끝의 말. */
	approvedLabel?: string;
	rejectedLabel?: string;
	/** 지우기처럼 무거운 일이면 승인 버튼이 danger(빨간 글자)로 선다. */
	danger?: boolean;
	onApprove?: () => void;
	onReject?: () => void;
}

/** 대화 속 승인 상자. 답하기 전에는 다 펼쳐 버튼을 세우고, 답한 뒤에는 한 줄로 접는다. */
export function ToolApprovalCard({
	title,
	target,
	children,
	aside,
	status = "pending",
	approveLabel = "승인",
	rejectLabel = "거절",
	approvedLabel = "승인함",
	rejectedLabel = "거절함",
	danger = false,
	onApprove,
	onReject,
	onOpen,
	openLabel = "보기",
}: ToolApprovalCardProps) {
	const titleId = useId();
	const head = <Head titleId={titleId} title={title} target={target} eyes={status === "pending"} />;
	const open = onOpen ? (
		<Button variant="quiet" size="xs" onClick={onOpen}>
			{openLabel}
			<Icon icon={ArrowUpRight} size="sm" />
		</Button>
	) : null;
	const body = children ? (
		<div data-slot="tool-approval-content" className="flex flex-col gap-1 border-line-soft border-t px-3 py-2.5">
			{children}
		</div>
	) : null;
	if (status === "pending") {
		return (
			<section
				aria-labelledby={titleId}
				data-slot="tool-approval"
				data-status={status}
				data-monti-surface="block"
				className={CARD}
			>
				<div className={`flex h-11 items-center gap-2 ps-3 ${open ? END_WITH_OPEN : "pe-3"}`}>
					{head}
					{open}
				</div>
				{body}
				<Footer aside={aside} danger={danger}>
					<Button variant="quiet" size="sm" onClick={onReject}>
						{rejectLabel}
					</Button>
					<Button variant={danger ? "danger" : "primary"} size="sm" onClick={onApprove}>
						{approveLabel}
					</Button>
				</Footer>
			</section>
		);
	}
	const answer = status === "approved" ? { icon: Check, text: approvedLabel } : { icon: X, text: rejectedLabel };
	return (
		<Collapsible.Root
			render={<section aria-labelledby={titleId} />}
			data-slot="tool-approval"
			data-status={status}
			data-monti-surface="block"
			className={CARD}
		>
			<div className={`flex h-11 items-center gap-1 ps-1 ${open ? END_WITH_OPEN : "pe-1"}`}>
				<Collapsible.Trigger
					className={`group/trigger flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control ps-2 pe-1 text-start hover:bg-hover ${focusRing}`}
				>
					{head}
					<span className="flex flex-none items-center gap-1 text-ink-soft text-type-caption">
						<Icon icon={answer.icon} size="sm" />
						{answer.text}
					</span>
					<span
						aria-hidden="true"
						className="flex text-ink-soft transition-transform group-aria-expanded/trigger:rotate-180"
					>
						<Icon icon={ChevronDown} size="sm" />
					</span>
				</Collapsible.Trigger>
				{open}
			</div>
			<Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 data-ending-style:h-0 data-starting-style:h-0">
				{body}
				{aside ? <Footer aside={aside} /> : null}
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/**
 * 상자 안 글과 그림은 판 끝에서 12px 줄에 선다(떠 있는 판의 p-3과 같은 값): 머리 줄의 눈은 위 · 왼쪽 모두 12px,
 * 제목 · 바뀌는 내용 · 덧말은 왼쪽 12px, 접기 화살표 · 버튼 줄 끝은 오른쪽 12px(`보기` 화살표만 아래처럼 조금 더). 답한 뒤에도 같다.
 * 눈에 보이는 끝으로 잰다: 채운 승인 버튼은 상자 끝, 글자만 있는 버튼(위험한 일)은 글자 끝, 화살표는 그림 끝.
 * `보기` 화살표는 끝이 가는 점이라 같은 12px이면 더 붙어 보인다: 판 여백 4px + 버튼 끝 여백 6px + 그림 안 빈 곳(약 5px)으로 약 15px에 둔다.
 * 답한 뒤 줄은 누르는 칸을 판 끝에서 4px에 두고 칸 안 8px으로 글자를 12px에 둔다. 접기 화살표도 그림 안 빈 곳 4px로 12px에 온다.
 */
const END_WITH_OPEN = "pe-1";

/** 흰 판 하나(모서리 = 버튼 모서리 + 12px). 안의 줄이 판 끝까지 닿도록 여백은 칸마다 따로 준다. 초점 고리가 잘리지 않게 넘침을 자르지 않는다. */
const CARD = "flex flex-col rounded-around-3 bg-block text-ink";

function Head({
	titleId,
	title,
	target,
	eyes,
}: {
	titleId: string;
	title: ReactNode;
	target?: ReactNode;
	eyes: boolean;
}) {
	return (
		<>
			{eyes ? <MontiEyes size="sm" /> : null}
			<span id={titleId} className="min-w-0 flex-1 truncate text-type-label">
				<span className="font-medium">{title}</span>
				{target ? <span className="ms-2 font-semibold">{target}</span> : null}
			</span>
		</>
	);
}

/**
 * 버튼 줄: 왼쪽에 덧말, 오른쪽 끝에 버튼. 채운 승인 버튼은 상자가 판 끝에서 12px(아래도 12px)에 서고,
 * 위험한 일의 버튼은 채운 면이 없어 글자가 끝이다: 상자를 판 끝에서 6px에 두어 초점 고리가 판 안에 남고, 글자는 위 `보기` 화살표와 같은 약 16px에 온다.
 */
function Footer({ aside, danger, children }: { aside?: ReactNode; danger?: boolean; children?: ReactNode }) {
	return (
		<div
			data-slot="tool-approval-actions"
			className={`flex h-13 items-center gap-1 border-line-soft border-t ps-3 ${danger ? "pe-1.5" : "pe-3"}`}
		>
			<div className="flex min-w-0 flex-1 items-center truncate text-ink-soft text-type-caption">{aside}</div>
			{children}
		</div>
	);
}

export interface ToolApprovalDiffProps {
	/** 고치기 전 글. 작고 흐린 지운 줄로 아래에 선다. */
	before?: ReactNode;
	/** 고친 뒤 글. 본문 크기의 보통 글색으로 위에 선다. */
	after: ReactNode;
}

/** 승인 상자 속 고침: 고친 뒤 글이 먼저 크게, 고치기 전 글이 아래에 작게 지운 줄로 선다. */
export function ToolApprovalDiff({ before, after }: ToolApprovalDiffProps) {
	return (
		<>
			<p className="m-0 text-ink text-type-body leading-relaxed">{after}</p>
			{before === undefined ? null : <del className="text-ink-soft text-type-label leading-relaxed">{before}</del>}
		</>
	);
}
