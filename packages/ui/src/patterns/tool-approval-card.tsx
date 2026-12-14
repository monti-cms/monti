import { Collapsible } from "@base-ui/react/collapsible";
import { Check, ChevronRight, ShieldQuestion, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button, Checkbox, Icon } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

// AI 도구 승인 카드(docs/refactor/admin.md 2장): AI SDK의 toolApproval 요청을 대화 안에서 승인 · 거절한다.
// 따로 상시 제안함이나 일괄 검토 화면은 두지 않는다. shadcn/ui(base-nova) Item · ItemActions 모양을 따르며(AI Elements의 Confirmation),
// 승인을 기다리는 요청은 Trace 줄이 아니라 이 카드로 선다. 답한 뒤에는 도구 줄로 돌아간다.

export interface ToolApprovalItem {
	id: string;
	/** 무엇을 하려는지(`글 «API 키 넣기» 요약 바꾸기`). */
	title: string;
	/** 한 줄 덧말(대상 · 바뀌는 칸). */
	summary?: string;
	/** 더 자세한 내용(바뀌는 값 · 도구 입력). 1건일 때만 카드 안에 펼쳐 보인다. */
	detail?: ReactNode;
}

export type ToolApprovalStatus = "pending" | "approved" | "rejected";

export interface ToolApprovalCardProps {
	items: readonly ToolApprovalItem[];
	/** 답하기 전에는 `pending`(버튼이 선다), 답한 뒤에는 `approved` · `rejected`(답이 글로 선다). */
	status?: ToolApprovalStatus;
	/** 이미 승인된 항목의 id 목록(부분 승인 후 다시 열어도 체크 상태를 유지한다). */
	approvedIds?: readonly string[];
	/** 승인한 요청들의 id. */
	onApprove?: (ids: string[]) => void;
	/** 거절한 요청들의 id. */
	onReject?: (ids: string[]) => void;
}

/**
 * 도구 승인 카드. 1건은 제목 · 덧말 · 자세히와 `승인` · `거절` 버튼이 바로 선다.
 * 여러 건은 `도구 실행 N건 승인 대기` 접이식 머리 아래에 건마다 체크박스(처음에는 모두 고름)가 서고, `선택 승인 (K)` · `모두 거절`로 한꺼번에 답한다.
 */
export function ToolApprovalCard({
	items,
	status = "pending",
	approvedIds,
	onApprove,
	onReject,
}: ToolApprovalCardProps) {
	const titleId = useId();
	return (
		<section
			data-slot="item"
			data-status={status}
			aria-labelledby={titleId}
			data-monti-surface="block"
			className="group/item flex w-full flex-col gap-3 rounded-around-3 bg-block px-3.5 py-3 text-ink text-type-control"
		>
			{items.length === 1 ? (
				<Single item={items[0] as ToolApprovalItem} titleId={titleId} />
			) : (
				<Multi
					items={items}
					titleId={titleId}
					status={status}
					approvedIds={approvedIds}
					onApprove={onApprove}
					onReject={onReject}
				/>
			)}
			{items.length === 1 ? (
				<Actions status={status}>
					<Button variant="quiet" size="sm" onClick={() => onReject?.(items.map((item) => item.id))}>
						거절
					</Button>
					<Button variant="primary" size="sm" onClick={() => onApprove?.(items.map((item) => item.id))}>
						승인
					</Button>
				</Actions>
			) : null}
		</section>
	);
}

/** 카드 앞 아이콘(방패 물음표). */
function Media() {
	return (
		<div
			data-slot="item-media"
			className="flex size-7 shrink-0 items-center justify-center self-start rounded-full bg-selected text-ink-soft"
		>
			<Icon icon={ShieldQuestion} size="sm" />
		</div>
	);
}

function Single({ item, titleId }: { item: ToolApprovalItem; titleId: string }) {
	return (
		<div className="flex min-w-0 items-start gap-2.5">
			<Media />
			<div data-slot="item-content" className="flex min-w-0 flex-1 flex-col gap-0.5">
				<h3 id={titleId} data-slot="item-title" className="m-0 font-medium text-type-control leading-snug">
					{item.title}
				</h3>
				{item.summary ? (
					<p data-slot="item-description" className="m-0 text-ink-soft text-type-caption">
						{item.summary}
					</p>
				) : null}
				{item.detail ? (
					<div data-slot="item-detail" className="mt-1 min-w-0">
						{item.detail}
					</div>
				) : null}
			</div>
		</div>
	);
}

interface MultiProps {
	items: readonly ToolApprovalItem[];
	titleId: string;
	status: ToolApprovalStatus;
	approvedIds?: readonly string[];
	onApprove?: (ids: string[]) => void;
	onReject?: (ids: string[]) => void;
}

function Multi({ items, titleId, status, approvedIds, onApprove, onReject }: MultiProps) {
	// 고르지 않은 것만 기억한다: 카드가 열린 뒤에 들어온 요청도 고른 채로 선다.
	const [unpicked, setUnpicked] = useState<ReadonlySet<string>>(() => new Set());
	const pick = (id: string, on: boolean) =>
		setUnpicked((prev) => {
			const next = new Set(prev);
			if (on) next.delete(id);
			else next.add(id);
			return next;
		});
	const chosen = items.filter((item) => !unpicked.has(item.id)).map((item) => item.id);
	return (
		<>
			<Collapsible.Root defaultOpen className="flex min-w-0 flex-col gap-2">
				<div className="flex min-w-0 items-center gap-2.5">
					<Media />
					<Collapsible.Trigger
						data-slot="item-title"
						className={`group/trigger flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-mark text-left font-semibold text-type-control outline-none hover:text-ink ${focusRing}`}
					>
						<span id={titleId} className="min-w-0 truncate">
							도구 실행 {items.length}건 승인 대기
						</span>
						<span aria-hidden="true" className="flex transition-transform group-aria-expanded/trigger:rotate-90">
							<Icon icon={ChevronRight} size="sm" />
						</span>
					</Collapsible.Trigger>
				</div>
				<Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 data-ending-style:h-0 data-starting-style:h-0">
					<ul data-slot="item-group" className="m-0 flex list-none flex-col gap-2 py-1 ps-9.5 pe-0">
						{items.map((item) => (
							<li key={item.id} className="flex min-w-0 items-start gap-2">
								<Checkbox
									aria-label={`${item.title} 고르기`}
									checked={
										status === "approved" && approvedIds !== undefined
											? approvedIds.includes(item.id)
											: !unpicked.has(item.id)
									}
									disabled={status !== "pending"}
									onCheckedChange={(on) => pick(item.id, on)}
								/>
								<div className="flex min-w-0 flex-col gap-0.5">
									<span className="text-ink leading-4.5">{item.title}</span>
									{item.summary ? <span className="text-ink-soft text-type-caption">{item.summary}</span> : null}
								</div>
							</li>
						))}
					</ul>
				</Collapsible.Panel>
			</Collapsible.Root>
			<Actions status={status}>
				<Button variant="quiet" size="sm" onClick={() => onReject?.(items.map((item) => item.id))}>
					모두 거절
				</Button>
				<Button variant="primary" size="sm" disabled={chosen.length === 0} onClick={() => onApprove?.(chosen)}>
					선택 승인 ({chosen.length})
				</Button>
			</Actions>
		</>
	);
}

const ANSWERED: Record<Exclude<ToolApprovalStatus, "pending">, { icon: typeof Check; text: string }> = {
	approved: { icon: Check, text: "승인함" },
	rejected: { icon: X, text: "거절함" },
};

/** 답하기 전에는 버튼들, 답한 뒤에는 답(`승인함` · `거절함`)이 선다. */
function Actions({ status, children }: { status: ToolApprovalStatus; children: ReactNode }) {
	if (status !== "pending") {
		const answer = ANSWERED[status];
		return (
			<p
				data-slot="item-actions"
				className="m-0 flex items-center justify-end gap-1 text-ink-soft text-type-caption data-[status=approved]:text-status-published"
				data-status={status}
			>
				<Icon icon={answer.icon} size="sm" />
				{answer.text}
			</p>
		);
	}
	return (
		<div data-slot="item-actions" className="flex items-center justify-end gap-2">
			{children}
		</div>
	);
}
