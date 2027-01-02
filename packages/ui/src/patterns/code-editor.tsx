import { ChevronDown, ChevronRight } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button, Icon } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { cn, focusRing } from "../lib/utils.ts";
import { CodeBlockHeader } from "./code-block.tsx";

// 본문에서 바로 고치는 코드 블록의 모양. 색칠 · 줄 효과 · 접기를 정하는 일은 쓰는 쪽이 맡고, 여기서는 줄마다 정확히 24px인 칸만 그린다.

/** 줄 하나의 높이(px). `leading-6` · `h-6`과 같다. */
const ROW = 24;

export interface CodeEditorFrameProps extends Omit<ComponentProps<"div">, "className" | "style"> {
	/** 머리 줄에 놓을 것: 언어(`CodeBlockLanguage readOnly`), 파일 이름(`CodeBlockTitle`), 읽기 전용의 복사 버튼(`CodeBlockActions`). */
	head: ReactNode;
}

/** 고치는 코드 블록의 상자. `CodeBlock`과 같은 테두리 · 바탕 · 머리 줄이고, 도구는 상자 밖에 뜬다(`Anchored` + `FloatingBar`). */
export function CodeEditorFrame({ head, children, ...props }: CodeEditorFrameProps) {
	return (
		<div
			data-slot="code-editor-frame"
			data-monti-surface="block"
			className="relative flex w-full min-w-0 flex-col overflow-hidden rounded-around-2 border border-line bg-block text-ink text-type-control"
			{...props}
		>
			<div contentEditable={false} className="select-none">
				<CodeBlockHeader>{head}</CodeBlockHeader>
			</div>
			{children}
		</div>
	);
}

/** 편집기가 글자에 붙인 표시(`data-*`)의 모양. 점선 밑줄 · 점선 테두리는 글자 폭을 바꾸지 않는다. */
const TEXT_EFFECTS = [
	// 색을 주지 않은 조각은 흐린 글자다: 초점을 둔 줄이 있을 때 나머지 줄이 이렇게 선다.
	"[&_[data-token]]:text-(--shiki-light,var(--monti-ink-soft)) dark:[&_[data-token]]:text-(--shiki-dark,var(--monti-ink-soft))",
	// 글자 색을 지정한 사이트 마크 안에서는 문법 색 대신 마크의 글자 색을 물려받는다.
	"[&_[data-color]_[data-token]]:text-inherit dark:[&_[data-color]_[data-token]]:text-inherit",
	"[&_[data-code-hidden]]:hidden",
	"[&_:is([data-effect=bold],[data-monti-mark=bold])]:font-bold",
	"[&_:is([data-effect=italic],[data-monti-mark=italic])]:italic",
	"[&_:is([data-effect=strike],[data-monti-mark=strike])]:line-through",
	"[&_:is([data-effect=underline],[data-monti-mark=underline])]:underline",
	"[&_:is([data-effect=codeTip],[data-monti-mark=codeTip])]:underline [&_:is([data-effect=codeTip],[data-monti-mark=codeTip])]:decoration-dotted [&_:is([data-effect=codeTip],[data-monti-mark=codeTip])]:underline-offset-4",
	"[&_:is([data-effect=codeFold],[data-monti-mark=codeFold])]:rounded-mark [&_:is([data-effect=codeFold],[data-monti-mark=codeFold])]:outline-1 [&_:is([data-effect=codeFold],[data-monti-mark=codeFold])]:outline-line-strong [&_:is([data-effect=codeFold],[data-monti-mark=codeFold])]:outline-dashed",
	"[&_[data-code-wavy]]:underline [&_[data-code-wavy]]:decoration-wavy [&_[data-code-wavy]]:underline-offset-4",
	"[&_[data-code-wavy=warning]]:decoration-status-dot-changed [&_[data-code-wavy=error]]:decoration-danger",
];

export interface CodeEditorAreaProps {
	/** 줄 번호 칸: 보이는 줄마다 `CodeNumber` 하나. */
	gutter: ReactNode;
	/** 코드 뒤의 바탕: 보이는 줄마다 `CodeGround` 하나. */
	grounds: ReactNode;
	/** 닫힌 접기의 요약(`CodeAside`). 코드를 옆으로 밀어도 오른쪽 끝에 남는다. */
	aside?: ReactNode;
	/** 줄 번호로 줄을 고르는 중. 글의 커서를 숨긴다. */
	picking?: boolean;
	/** 편집기의 글 칸(`<NodeViewContent as="code" />`) 또는 읽기 전용 코드. */
	children: ReactNode;
}

/**
 * 코드가 서는 칸. 줄 번호 · 바탕 · 코드가 모두 24px 줄이라 긴 줄(접지 않고 옆으로 스크롤) · 빈 줄 · 접은 줄에서도 어긋나지 않고, 이웃한 줄의
 * 바탕 사이에 틈이 없다.
 */
export function CodeEditorArea({ gutter, grounds, aside, picking = false, children }: CodeEditorAreaProps) {
	return (
		<div data-slot="code-editor-area" dir="ltr" className="flex min-w-0 py-2 font-mono leading-6">
			<div data-slot="code-editor-gutter" contentEditable={false} className="flex flex-none select-none flex-col">
				{gutter}
			</div>
			<div className="relative min-w-0 flex-1">
				<div data-slot="code-editor-scroll" className="overflow-x-auto overflow-y-hidden">
					<div className="relative w-max min-w-full">
						<div
							aria-hidden="true"
							contentEditable={false}
							className="pointer-events-none absolute inset-x-0 top-0 flex select-none flex-col"
						>
							{grounds}
						</div>
						<pre
							data-slot="code-editor-text"
							data-picking={picking || undefined}
							className={cn(
								"relative m-0 whitespace-pre bg-transparent p-0 ps-2 pe-4 font-mono text-inherit leading-6 [tab-size:2] data-picking:caret-transparent",
								// 편집기의 글 칸은 제 요소에 `white-space: pre-wrap`을 직접 적는다.
								"[&_[data-node-view-content]]:whitespace-pre! [&_code]:block [&_code]:min-h-6 [&_code]:bg-transparent [&_code]:p-0 [&_code]:font-mono [&_code]:text-inherit [&_code]:leading-6 [&_code]:outline-none",
								TEXT_EFFECTS,
							)}
						>
							{children}
						</pre>
					</div>
				</div>
				{aside}
			</div>
		</div>
	);
}

/** 줄 하나의 결. `neutral`은 강조, `dim`은 초점을 둔 줄이 있을 때의 나머지 줄, `picked`는 줄 번호로 고른 줄이다. */
export type CodeLineTone = "neutral" | "focus" | "dim" | "plus" | "minus" | "warning" | "error" | "picked";

/** 바탕은 글자를 읽는 데 방해되지 않게 가장 옅은 면만 쓰고, 무엇인지는 줄 번호 앞의 띠 색이 알린다. */
const GROUND: Record<CodeLineTone, string> = {
	neutral: "bg-fill",
	focus: "",
	dim: "",
	plus: "bg-fill",
	minus: "bg-danger-soft",
	warning: "bg-fill",
	error: "bg-danger-soft",
	picked: "bg-fill-hover",
};

const BAR: Partial<Record<CodeLineTone, string>> = {
	neutral: "bg-line-strong",
	focus: "bg-ink",
	plus: "bg-status-published",
	minus: "bg-danger",
	warning: "bg-status-changed",
	error: "bg-danger",
};

export interface CodeGroundProps {
	tone?: CodeLineTone;
}

/** 코드 한 줄의 바탕. */
export function CodeGround({ tone }: CodeGroundProps) {
	return <div data-slot="code-ground" data-tone={tone} className={cn("h-6 w-full flex-none", tone && GROUND[tone])} />;
}

export interface CodeNumberFold {
	open: boolean;
	/** 버튼 이름(`2번째 줄부터 접기`). */
	label: string;
	onToggle: () => void;
}

export interface CodeNumberProps extends Omit<ComponentProps<"div">, "className" | "style" | "children"> {
	number: number;
	tone?: CodeLineTone;
	/** 줄 번호로 고른 줄. 바탕은 고른 색이 되고, 효과의 띠는 남는다. */
	picked?: boolean;
	/** 더한 줄 · 뺀 줄의 표시. */
	mark?: "+" | "−";
	/** 접기가 하나라도 있는 블록이면 켠다. 모든 줄에 접기 칸을 비워 번호가 한 줄로 선다. */
	folds?: boolean;
	/** 이 줄에서 시작하는 접기의 여닫는 버튼. */
	fold?: CodeNumberFold;
	/** 열린 접기에서 첫 줄 아래의 줄: 안쪽 줄은 `mid`, 마지막 줄은 `end`. */
	edge?: "mid" | "end";
	/** 번호를 보이지 않는다. 고칠 수 있으면 누르고 끄는 자리는 남는다. */
	numbersOff?: boolean;
	/** 번호로 줄을 고를 수 없다. */
	readOnly?: boolean;
	/** 본문의 글이 가리키는 줄. 번호 오른쪽에 작은 점이 선다. */
	linked?: boolean;
	/** 이 줄을 골라야 하는 중. 번호가 단추가 되어 Tab으로 닿고, Enter와 Space도 `onClick`을 부른다. 꺼 둔 번호도 보인다. */
	pickable?: boolean;
}

function FoldCell({ fold, edge }: Pick<CodeNumberProps, "fold" | "edge">) {
	return (
		<span data-slot="code-number-fold" className="relative flex size-6 flex-none items-center justify-center">
			{edge && !fold ? (
				<span
					aria-hidden="true"
					data-edge={edge}
					className={cn(
						"pointer-events-none absolute start-1/2 border-line-strong border-s",
						edge === "end" ? "top-0 h-1/2 w-1.5 border-b" : "inset-y-0",
					)}
				/>
			) : null}
			{fold ? (
				<button
					type="button"
					aria-expanded={fold.open}
					aria-label={fold.label}
					title={fold.label}
					onPointerDown={(event) => event.stopPropagation()}
					onMouseDown={(event) => event.preventDefault()}
					onClick={fold.onToggle}
					className={cn(
						"state-layer inline-flex size-6 cursor-pointer items-center justify-center rounded-mark border-0 bg-transparent p-0 text-inherit outline-none",
						focusRing,
					)}
				>
					<Icon icon={fold.open ? ChevronDown : ChevronRight} size="sm" />
				</button>
			) : null}
		</span>
	);
}

/** 코드 한 줄의 번호. 접기 버튼이나 접힌 범위의 세로선, 번호, `+` · `−` 표시, 연결된 줄의 점이 차례로 선다. */
export function CodeNumber(props: CodeNumberProps) {
	const uiText = useUiMessages();
	const {
		number,
		tone,
		picked = false,
		mark,
		folds,
		fold,
		edge,
		numbersOff = false,
		readOnly = false,
		linked = false,
		pickable = false,
		...rest
	} = props;
	const ground = picked ? "picked" : tone;
	const digits = {
		"data-slot": "code-number-digits",
		className: cn("min-w-[2ch] text-end", numbersOff && !pickable && "invisible"),
	};
	return (
		<div
			data-slot="code-number"
			data-line={number}
			data-tone={tone}
			data-picked={picked || undefined}
			data-linked={linked || undefined}
			data-pickable={pickable || undefined}
			className={cn(
				"relative flex h-6 flex-none items-center gap-0.5 ps-2 pe-1 text-ink-soft tabular-nums",
				ground && GROUND[ground],
				((tone && tone !== "dim") || picked) && "text-ink",
				readOnly ? "cursor-default" : "cursor-pointer touch-none hover:text-ink",
			)}
			{...rest}
		>
			{tone && BAR[tone] ? (
				<span aria-hidden="true" className={cn("pointer-events-none absolute inset-y-0 start-0 w-0.5", BAR[tone])} />
			) : null}
			{folds ? <FoldCell fold={fold} edge={edge} /> : null}
			{pickable ? (
				<button
					type="button"
					aria-label={uiText.numberLine(number)}
					{...digits}
					className={cn(
						"m-0 h-full cursor-pointer rounded-mark border-0 bg-transparent p-0 font-[inherit] text-inherit outline-none",
						digits.className,
						focusRing,
					)}
				>
					{number}
				</button>
			) : (
				<span {...digits}>{number}</span>
			)}
			<span aria-hidden="true" data-slot="code-number-mark" className="w-[1ch] flex-none text-center">
				{mark}
			</span>
			{linked ? (
				<span
					aria-hidden="true"
					data-slot="code-number-link"
					className="pointer-events-none absolute end-0 top-1/2 size-1 -translate-y-1/2 rounded-full bg-ink-soft"
				/>
			) : null}
		</div>
	);
}

export interface CodeAsideProps {
	/** 보이는 줄 가운데 몇 번째 줄 옆인지. 0부터 센다. */
	row: number;
	onOpen: () => void;
	/** `접힌 3줄` */
	children: ReactNode;
}

/** 닫힌 접기의 첫 줄 오른쪽 끝에 서는 버튼. 누르면 펼친다. */
export function CodeAside({ row, onOpen, children }: CodeAsideProps) {
	return (
		<div
			data-slot="code-aside"
			contentEditable={false}
			className="absolute end-2 z-1 flex h-6 select-none items-center font-sans"
			// 줄의 자리는 실행할 때 정해진다.
			style={{ top: row * ROW }}
		>
			<Button variant="secondary" size="xs" onMouseDown={(event) => event.preventDefault()} onClick={onOpen}>
				{children}
			</Button>
		</div>
	);
}
