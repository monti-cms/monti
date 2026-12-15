import { ArrowUpRight, Check, ChevronDown, X } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button, Checkbox, Icon, MontiEyes } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

// 글 하나를 고치자는 Monti의 제안. 채팅에는 글마다 카드 하나(ProposalCard)가, 글 설정 맨 위에는 한 줄(ProposalBar)이 선다.
// 여기서는 보여 주고 누른 것만 알린다. 비교, 저장, 채팅과 글 설정을 맞추는 일은 쓰는 쪽이 한다.
// 지우기 · 발행 · 만들기처럼 한 번에 실행할 일의 승인은 ToolApprovalCard가 맡는다.

/** 버튼 글. 둘 이상을 모두 고르면 `모두 수락`, 그 밖에는 `1개 수락`처럼 센다. */
export type ProposalActionLabel = (count: number, all: boolean) => string;

const rejectText: ProposalActionLabel = (count, all) => (all ? "모두 거절" : `${count}개 거절`);
const acceptText: ProposalActionLabel = (count, all) => (all ? "모두 수락" : `${count}개 수락`);

export interface ProposalItem {
	id: string;
	/** 바뀌는 곳의 이름(`요약` · `태그`). 본문이면 `본문 1`처럼 주고, 카드에는 `number`가 대신 보인다. */
	label: string;
	/** 본문 속 제안 번호. 본문의 빨간 번호(`SuggestedText`)와 같은 수다. 본문 줄은 구분선 아래에 모인다. */
	number?: number;
	/** 답하기 전에는 비교(`DiffRemoved` · `DiffAdded`), 답한 뒤에는 남은 값. */
	value: ReactNode;
	/** 접힌 한 줄에 보일 짧은 비교. 바뀐 곳이 글 뒤쪽에 있어 잘리면 그 둘레만 준다(`…넣는 길을 차근차근 안내한다`). 펼치면 `value`가 선다. */
	short?: ReactNode;
	/** 기본은 `pending`. */
	status?: "pending" | "accepted" | "rejected";
}

export interface ProposalCardProps {
	/** 글 이름. */
	title: string;
	/** 있으면 글 이름을 눌러 그 글로 간다. */
	onOpen?: () => void;
	items: readonly ProposalItem[];
	/** 체크해 둔 제안의 `id`들. */
	onReject: (ids: string[]) => void;
	onAccept: (ids: string[]) => void;
	rejectLabel?: ProposalActionLabel;
	acceptLabel?: ProposalActionLabel;
	expandLabel?: string;
	acceptedLabel?: string;
	rejectedLabel?: string;
}

/**
 * 채팅 속 제안 카드. 줄마다 체크박스로 이번에 답할 것을 고르고, 버튼은 체크한 것에만 듣는다. 처음에는 모두 체크되어 있고,
 * 답하고 나면 남은 것이 다시 모두 체크된다. Monti의 눈과 버튼은 답할 것이 남아 있는 동안만 선다.
 */
export function ProposalCard({
	title,
	onOpen,
	items,
	onReject,
	onAccept,
	rejectLabel = rejectText,
	acceptLabel = acceptText,
	expandLabel = "펼치기",
	acceptedLabel = "수락함",
	rejectedLabel = "거절함",
}: ProposalCardProps) {
	const titleId = useId();
	const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(new Set());
	const pending = items.filter(isPending);
	// 다른 곳(글 설정 · 본문)에서 답한 것은 체크 기록에서도 지운다. 같은 칸에 새 제안이 오면 다시 체크되어 선다.
	if ([...unchecked].some((id) => !pending.some((item) => item.id === id)))
		setUnchecked(new Set(pending.filter((item) => unchecked.has(item.id)).map((item) => item.id)));
	const checked = pending.filter((item) => !unchecked.has(item.id)).map((item) => item.id);
	const all = checked.length > 1 && checked.length === pending.length;
	const answer = (send: (ids: string[]) => void) => () => {
		send(checked);
		setUnchecked(new Set());
	};
	const toggle = (id: string, on: boolean) => {
		const next = new Set(unchecked);
		if (on) next.delete(id);
		else next.add(id);
		setUnchecked(next);
	};
	const groups = [
		{ key: "fields", rows: items.filter((item) => item.number === undefined) },
		{ key: "body", rows: items.filter((item) => item.number !== undefined) },
	].filter((group) => group.rows.length > 0);
	return (
		<section
			aria-labelledby={titleId}
			data-slot="proposal-card"
			data-monti-surface="block"
			className="flex flex-col rounded-around-3 bg-block pt-3 text-ink"
		>
			<header className="flex h-7 items-center gap-2 px-4">
				{pending.length > 0 ? <MontiEyes size="sm" /> : null}
				<CardTitle id={titleId} title={title} onOpen={onOpen} />
			</header>
			<div className={`flex flex-col gap-3 px-4 pt-3.5 ${pending.length > 0 ? "" : "pb-4"}`}>
				{groups.map((group, index) => (
					<ul
						key={group.key}
						className={`m-0 flex list-none flex-col gap-3 p-0 ${index > 0 ? "border-line-soft border-t pt-3" : ""}`}
					>
						{group.rows.map((item) => (
							<ProposalRow
								key={item.id}
								item={item}
								single={items.length === 1}
								checked={!unchecked.has(item.id)}
								onCheckedChange={(on) => toggle(item.id, on)}
								expandLabel={expandLabel}
								answerLabel={item.status === "accepted" ? acceptedLabel : rejectedLabel}
							/>
						))}
					</ul>
				))}
			</div>
			{pending.length > 0 ? (
				<div className="flex items-center justify-end gap-1 px-3 pt-3 pb-3">
					<Button variant="quiet" size="sm" disabled={checked.length === 0} onClick={answer(onReject)}>
						{rejectLabel(checked.length, all)}
					</Button>
					<Button variant="primary" size="sm" disabled={checked.length === 0} onClick={answer(onAccept)}>
						{acceptLabel(checked.length, all)}
					</Button>
				</div>
			) : null}
		</section>
	);
}

function isPending(item: ProposalItem) {
	return item.status === undefined || item.status === "pending";
}

/** 글 이름. 갈 곳이 있으면 화살표가 붙은 버튼이 된다. 누르는 면만 6px 밖으로 나가 글자는 제자리에 선다. */
function CardTitle({ id, title, onOpen }: { id: string; title: string; onOpen?: () => void }) {
	if (!onOpen)
		return (
			<span id={id} className="min-w-0 truncate font-semibold text-type-menu">
				{title}
			</span>
		);
	return (
		<button
			type="button"
			onClick={onOpen}
			className={`state-layer -mx-1.5 flex h-7 min-w-0 cursor-pointer items-center gap-1 rounded-control px-1.5 font-semibold text-type-menu outline-none ${focusRing}`}
		>
			<span id={id} className="min-w-0 truncate">
				{title}
			</span>
			<span className="flex flex-none text-ink-soft">
				<Icon icon={ArrowUpRight} size="sm" />
			</span>
		</button>
	);
}

function ProposalRow({
	item,
	single,
	checked,
	onCheckedChange,
	expandLabel,
	answerLabel,
}: {
	item: ProposalItem;
	/** 카드에 제안이 처음부터 하나뿐이면 고를 것이 없어 체크박스 없이 다 펼쳐 둔다. */
	single: boolean;
	checked: boolean;
	onCheckedChange: (on: boolean) => void;
	expandLabel: string;
	answerLabel: string;
}) {
	const checkId = useId();
	const valueRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const pending = isPending(item);
	const choosable = pending && !single;
	const full = open || single;
	const cut = useCut(valueRef, full);
	const hasMore = item.short !== undefined || cut;
	const name = item.number ?? item.label;
	const nameClass = `wrap-break-word flex-none py-0.75 text-type-label ${
		item.number === undefined ? "w-20 text-ink-soft" : "min-w-4 text-ai-text tabular-nums"
	}`;
	return (
		<li data-slot="proposal-row" className="flex items-start gap-2.5">
			{choosable ? (
				<label htmlFor={checkId} className={`${nameClass} cursor-pointer`}>
					{name}
				</label>
			) : (
				<span className={nameClass}>{name}</span>
			)}
			<div
				ref={valueRef}
				className={`min-w-0 flex-1 text-type-body ${full ? "break-words" : "truncate"} ${choosable && !checked ? "opacity-40" : ""}`}
			>
				{full ? item.value : (item.short ?? item.value)}
			</div>
			{!single && (hasMore || open) ? (
				<button
					type="button"
					aria-label={`${item.label} ${expandLabel}`}
					aria-expanded={open}
					onClick={() => setOpen(!open)}
					className={`state-layer relative mt-0.75 flex size-4 flex-none cursor-pointer items-center justify-center rounded-mark text-ink-soft outline-none after:absolute after:-inset-1 hover:text-ink aria-expanded:rotate-180 ${focusRing}`}
				>
					<Icon icon={ChevronDown} size="sm" />
				</button>
			) : null}
			{choosable ? (
				<span className="flex h-5.5 flex-none items-center">
					<Checkbox id={checkId} aria-label={item.label} checked={checked} onCheckedChange={onCheckedChange} />
				</span>
			) : pending ? null : (
				<span className="flex h-5.5 w-4 flex-none items-center justify-center text-ink-soft">
					<Icon icon={item.status === "accepted" ? Check : X} size="sm" />
					<span className="sr-only">{answerLabel}</span>
				</span>
			)}
		</li>
	);
}

/** 한 줄로 줄인 글이 잘렸는지. 잘렸을 때만 펼치기 버튼을 세운다. 펼친 동안은 접었을 때 잰 것을 그대로 둔다. 그래야 다시 접어도 버튼이 초점을 잃지 않는다. */
function useCut(ref: RefObject<HTMLElement | null>, full: boolean) {
	const [cut, setCut] = useState(false);
	// 글이 바뀌면 칸 크기는 그대로라 관찰로는 알 수 없으므로 그릴 때마다 잰다.
	useLayoutEffect(() => {
		const element = ref.current;
		if (element && !full) setCut(element.scrollWidth > element.clientWidth);
	});
	useEffect(() => {
		const element = ref.current;
		if (!element || full) return;
		const observer = new ResizeObserver(() => setCut(element.scrollWidth > element.clientWidth));
		observer.observe(element);
		return () => observer.disconnect();
	}, [ref, full]);
	return cut;
}

export interface ProposalBarProps {
	/** 남은 제안 수. */
	count: number;
	onRejectAll: () => void;
	onAcceptAll: () => void;
	countLabel?: (count: number) => string;
	rejectLabel?: ProposalActionLabel;
	acceptLabel?: ProposalActionLabel;
}

/** 글 설정 맨 위의 한 줄: 눈 · `제안 3개` · `모두 거절` · `모두 수락`. 바탕은 아래 입력칸과 같은 칸 색이다. */
export function ProposalBar({
	count,
	onRejectAll,
	onAcceptAll,
	countLabel = (n) => `제안 ${n}개`,
	rejectLabel = rejectText,
	acceptLabel = acceptText,
}: ProposalBarProps) {
	return (
		<div data-slot="proposal-bar" className="flex h-11 flex-none items-center gap-1 rounded-around-2 bg-fill ps-3 pe-2">
			<MontiEyes size="sm" />
			<span className="ms-1 min-w-0 flex-1 truncate font-semibold text-type-label">{countLabel(count)}</span>
			<Button variant="quiet" size="sm" onClick={onRejectAll}>
				{rejectLabel(count, count > 1)}
			</Button>
			<Button variant="primary" size="sm" onClick={onAcceptAll}>
				{acceptLabel(count, count > 1)}
			</Button>
		</div>
	);
}
