import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { ThinkingIndicator } from "../foundation.ts";
import { focusRing } from "../lib/utils.ts";

// AI가 한 일(생각 · 도구 실행 · 읽은 글)을 줄 하나에 하나씩 보인다. 줄은 상자 없이 회색 아이콘과 흐린 글로 납작하게 쌓이고,
// 말은 Monti의 답과 같은 `~요` 말투로 쓴다(`글 'API 키 넣기'를 읽었어요`). 지금 하는 줄만 회색 면 칩에 Monti 눈과 함께 선다.
// 줄들은 위에서 아래로 한 순서다: 앞의 일이 끝나야 다음 일을 한다. 한 줄이 다른 줄을 품지 않는다.
// 줄이 무언가를 하게 하려면 줄을 그 일의 단추로 감싼다(펼치기는 TraceCollapsibleTrigger, 링크는 <a>). 줄 자신을 단추로 만들지 않는다.

export interface TraceProps {
	/**
	 * 있으면 줄들을 이 한 줄(`한 일 3가지 · 4초`)로 접는다. 누르면 펼친다. 일하는 동안은 펼쳐 두고 답이 오면 접는다.
	 * 없으면 줄들이 그대로 선다.
	 */
	summary?: ReactNode;
	/** 처음에 펼쳐 둘지(`summary`가 있을 때). */
	defaultOpen?: boolean;
	/** 바깥에서 펼침을 쥘 때. `onOpenChange`와 함께 준다. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	children: ReactNode;
}

/** AI가 한 일의 묶음. 답 한 편의 도구 실행을 하나로 묶는다. 승인을 기다리는 요청은 이 안에 두지 않는다. */
export function Trace({ summary, defaultOpen, open, onOpenChange, children }: TraceProps) {
	const lines = (
		<div data-slot="trace" className={LINES}>
			{children}
		</div>
	);
	if (summary === undefined) return lines;
	return (
		<Collapsible.Root
			data-slot="trace-summary"
			defaultOpen={defaultOpen}
			open={open}
			onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
			className="flex w-full min-w-0 flex-col"
		>
			<Collapsible.Trigger
				className={`group/trace-summary relative flex w-fit cursor-pointer items-center gap-1 rounded-mark text-ink-soft text-type-caption tabular-nums transition-colors after:absolute after:inset-x-0 after:-inset-y-1 hover:text-ink ${focusRing}`}
			>
				{summary}
				<span
					aria-hidden="true"
					className={`${ICON} group-aria-expanded/trace-summary:rotate-90 motion-safe:transition-transform`}
				>
					<ChevronRight />
				</span>
			</Collapsible.Trigger>
			<Collapsible.Panel className="collapse-height-motion h-(--collapsible-panel-height) min-w-0 overflow-hidden data-ending-style:h-0 data-starting-style:h-0">
				<div className="pt-2">{lines}</div>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/**
 * 줄들의 세로 쌓임. 줄을 감싼 단추 · 링크도 줄과 같은 폭으로 서고, 초점 고리를 그린다.
 * 지금 하는 줄(칩)의 말은 `trace-line`이 아닌 `trace-line-running`이라, 칩이 이 꾸밈(작은 모서리)을 받지 않는다.
 */
const LINES = `flex w-full min-w-0 flex-col items-start gap-1.5 *:has-[>[data-slot=trace-line]]:flex *:has-[>[data-slot=trace-line]]:min-w-0 *:has-[>[data-slot=trace-line]]:max-w-full *:has-[>[data-slot=trace-line]]:rounded-mark *:has-[>[data-slot=trace-line]]:text-left *:has-[>[data-slot=trace-line]]:outline-none *:has-[>[data-slot=trace-line]]:focus-visible:outline-1 *:has-[>[data-slot=trace-line]]:focus-visible:outline-focus *:has-[>[data-slot=trace-line]]:focus-visible:outline-solid *:has-[>[data-slot=trace-line]]:focus-visible:ring-3 *:has-[>[data-slot=trace-line]]:focus-visible:ring-focus/16 dark:*:has-[>[data-slot=trace-line]]:focus-visible:ring-focus/24`;

export type TraceStatus = "running" | "error";

export interface TraceLineProps {
	/** `running`은 지금 하는 일(회색 면 칩에 Monti 눈이 아이콘 자리에 선다), `error`는 실패. 끝난 일은 비워 둔다. */
	status?: TraceStatus;
	children: ReactNode;
}

/**
 * AI가 한 일 한 줄: 아이콘과 말. 링크나 펼치기 단추 안에 있으면 가리킬 때 짙어진다.
 * 지금 하는 줄은 `생각하는 중`과 같은 칩이다: 아직 한 일이 없을 때의 `생각하는 중` 줄이 첫 일을 시작하면 그 자리에서 이 줄이 된다.
 */
export function TraceLine({ status, children }: TraceLineProps) {
	if (status === "running") {
		return (
			<ThinkingIndicator
				label={
					<span
						data-slot="trace-line-running"
						className="flex min-w-0 items-center gap-2 *:data-[slot=trace-icon]:hidden"
					>
						{children}
					</span>
				}
			/>
		);
	}
	return (
		<span
			data-slot="trace-line"
			data-status={status}
			className="flex w-fit min-w-0 max-w-full in-[a,button]:cursor-pointer items-center gap-2 in-[a:hover,button:hover]:text-ink text-ink-soft text-type-caption transition-colors data-[status=error]:in-[a:hover,button:hover]:text-danger data-[status=error]:text-danger"
		>
			{children}
		</span>
	);
}

/** 줄 앞 아이콘(16px). 링크나 겹쳐 열리는 창으로 이어지는 줄이면 말 뒤에도 하나 둔다. */
export function TraceIcon({ children }: { children: ReactNode }) {
	return (
		<span data-slot="trace-icon" aria-hidden="true" className={ICON}>
			{children}
		</span>
	);
}

const ICON =
	"flex size-4 shrink-0 items-center justify-center [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [[data-slot=trace-title]~&]:-ml-1";

/** 줄의 말(`글 'API 키 넣기'를 읽었어요`). 넘치면 말줄임으로 자른다. */
export function TraceTitle({ children }: { children: ReactNode }) {
	return (
		<span data-slot="trace-title" className="min-w-0 truncate">
			{children}
		</span>
	);
}

export interface TraceCollapsibleProps {
	/** 처음에 펼쳐 둘지. */
	defaultOpen?: boolean;
	/** 바깥에서 펼침을 쥘 때. `onOpenChange`와 함께 준다. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** `TraceCollapsibleTrigger` 하나와 `TraceCollapsibleContent` 하나. */
	children: ReactNode;
}

/** 펼치면 자세한 내용(도구 출력 · 생각 · 하위 단계)이 보이는 줄. 출력이 아직 없는 도구 줄은 TraceLine만 둔다. */
export function TraceCollapsible({ defaultOpen, open, onOpenChange, children }: TraceCollapsibleProps) {
	return (
		<Collapsible.Root
			data-slot="trace-collapsible"
			defaultOpen={defaultOpen}
			open={open}
			onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
			className="flex w-full min-w-0 flex-col"
		>
			{children}
		</Collapsible.Root>
	);
}

/** 펼치기 단추. 진짜 <button>이고 안에 TraceLine을 담으며, 끝에 스스로 꺾쇠를 붙인다. */
export function TraceCollapsibleTrigger({ children }: { children: ReactNode }) {
	return (
		<Collapsible.Trigger
			data-slot="trace-collapsible-trigger"
			className={`group/trace-collapsible-trigger relative flex w-fit min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-mark text-left text-ink-soft outline-none transition-colors after:absolute after:inset-x-0 after:-inset-y-1 hover:text-ink has-data-[status=error]:text-danger ${focusRing}`}
		>
			{children}
			<span
				data-slot="trace-icon"
				aria-hidden="true"
				className={`${ICON} group-aria-expanded/trace-collapsible-trigger:rotate-90 motion-safe:transition-transform`}
			>
				<ChevronRight />
			</span>
		</Collapsible.Trigger>
	);
}

/** 펼친 내용. 상자 · 세로줄 없이 줄의 말과 같은 자리에서 시작한다. 긴 출력은 `<CodeBlock size="sm">`의 `maxHeight="sm"`으로 담고, 실패한 일의 출력은 `tone="error"`로 담는다. */
export function TraceCollapsibleContent({ children }: { children: ReactNode }) {
	return (
		<Collapsible.Panel
			data-slot="trace-collapsible-content"
			className="collapse-height-motion h-(--collapsible-panel-height) min-w-0 overflow-hidden data-ending-style:h-0 data-starting-style:h-0"
		>
			<div
				data-slot="trace-collapsible-content-inner"
				className="wrap-break-word mt-1.5 mb-1 min-w-0 ps-6 text-ink-soft text-type-caption leading-relaxed"
			>
				{children}
			</div>
		</Collapsible.Panel>
	);
}
