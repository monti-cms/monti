import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "../lib/utils.ts";

// shadcn/ui(base-nova) trace를 Monti 토큰으로 옮겼다. AI가 한 일(생각 · 도구 실행 · 읽은 글)은 줄 하나에 하나씩 TraceLine으로 보인다.
// 줄이 무언가를 하게 하려면 줄을 그 일의 단추로 감싼다(펼치기는 TraceCollapsibleTrigger, 링크는 <a>). 줄 자신을 단추로 만들지 않는다.

/** AI가 한 일의 묶음. 이어진 도구 실행 한 번을 하나로 묶는다. 승인을 기다리는 요청은 이 안에 두지 않는다. */
export function Trace({ children }: { children: ReactNode }) {
	return (
		<div
			data-slot="trace"
			className="flex w-full min-w-0 flex-col gap-2 *:has-[>[data-slot=trace-line]]:flex *:has-[>[data-slot=trace-line]]:w-fit *:has-[>[data-slot=trace-line]]:min-w-0 *:has-[>[data-slot=trace-line]]:max-w-full *:has-[>[data-slot=trace-line]]:rounded-mark *:has-[>[data-slot=trace-line]]:text-left *:has-[>[data-slot=trace-line]]:outline-none *:has-[>[data-slot=trace-line]]:focus-visible:outline-1 *:has-[>[data-slot=trace-line]]:focus-visible:outline-focus *:has-[>[data-slot=trace-line]]:focus-visible:outline-solid *:has-[>[data-slot=trace-line]]:focus-visible:outline-offset-0 *:has-[>[data-slot=trace-line]]:focus-visible:ring-4 *:has-[>[data-slot=trace-line]]:focus-visible:ring-focus/16 dark:*:has-[>[data-slot=trace-line]]:focus-visible:ring-focus/24"
		>
			{children}
		</div>
	);
}

export type TraceStatus = "running" | "error" | "pending";

export interface TraceLineProps {
	/** `running`은 하는 중(제목이 숨 쉬듯 깜빡인다), `error`는 실패, `pending`은 아직 시작하지 않은 단계. 끝난 일은 비워 둔다. */
	status?: TraceStatus;
	children: ReactNode;
}

/** AI가 한 일 한 줄: 아이콘 · 제목, 그리고 개수나 걸린 시간 같은 덧말. 링크나 펼치기 단추 안에 있으면 가리킬 때 짙어진다. */
export function TraceLine({ status, children }: TraceLineProps) {
	return (
		<span
			data-slot="trace-line"
			data-status={status}
			className="flex w-fit min-w-0 max-w-full in-[a,button]:cursor-pointer items-center gap-2 in-[a:hover,button:hover]:text-ink text-ink-soft text-type-control transition-colors data-[status=error]:in-[a:hover,button:hover]:text-danger data-[status=error]:text-danger data-[status=pending]:text-ink-soft motion-safe:data-[status=running]:*:data-[slot=trace-title]:animate-pulse"
		>
			{children}
		</span>
	);
}

/** 줄 앞 아이콘(16px). 링크나 겹쳐 열리는 창으로 이어지는 줄이면 제목 뒤에도 하나 둔다. */
export function TraceIcon({ children }: { children: ReactNode }) {
	return (
		<span data-slot="trace-icon" aria-hidden="true" className={ICON}>
			{children}
		</span>
	);
}

const ICON =
	"flex size-4 shrink-0 items-center justify-center [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [[data-slot=trace-title]~&]:-ml-1";

/** 줄 제목(`글 3편 읽음`). 넘치면 말줄임으로 자른다. */
export function TraceTitle({ children }: { children: ReactNode }) {
	return (
		<span data-slot="trace-title" className="min-w-0 truncate">
			{children}
		</span>
	);
}

/** 제목 뒤 덧말: 개수 · 걸린 시간 · 바뀐 줄 수. */
export function TraceDescription({ children }: { children: ReactNode }) {
	return (
		<span data-slot="trace-description" className="shrink-0 text-ink-soft tabular-nums">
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
			className={`group/trace-collapsible-trigger flex w-fit min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-mark text-left text-ink-soft outline-none transition-colors hover:text-ink has-data-[status=error]:text-danger ${focusRing}`}
		>
			{children}
			<span
				data-slot="trace-icon"
				aria-hidden="true"
				className={`${ICON} transition-transform group-aria-expanded/trace-collapsible-trigger:rotate-90`}
			>
				<ChevronRight />
			</span>
		</Collapsible.Trigger>
	);
}

/** 펼친 내용. 왼쪽 세로줄 안쪽에 들여 선다. 긴 출력은 `<CodeBlock size="sm">`의 `maxHeight="sm"`으로 담는다. */
export function TraceCollapsibleContent({ children }: { children: ReactNode }) {
	return (
		<Collapsible.Panel
			data-slot="trace-collapsible-content"
			className="h-(--collapsible-panel-height) min-w-0 overflow-hidden transition-[height] duration-200 data-ending-style:h-0 data-starting-style:h-0"
		>
			<div
				data-slot="trace-collapsible-content-inner"
				className="wrap-break-word mt-2 mb-1 ml-[calc(--spacing(2)-1px)] min-w-0 border-line-soft border-l pr-1 pl-4 text-ink-soft text-type-control leading-relaxed"
			>
				{children}
			</div>
		</Collapsible.Panel>
	);
}
