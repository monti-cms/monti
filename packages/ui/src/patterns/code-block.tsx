import { Check, Copy } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button, Icon } from "../foundation.ts";

// shadcn/ui(base-nova) code-block을 Monti 토큰으로 옮겼다. 코드 · 도구 출력 · 로그 · 차이(diff)는 손으로 만든 <pre> 대신 이것을 쓴다.
// 겉에서 className·style을 받지 않는다: 크기·종류·최대 높이는 prop으로 고른다.

type CodeBlockVariant = "default" | "destructive";
type CodeBlockSize = "default" | "sm";

const BLOCK: Record<CodeBlockVariant, string> = {
	default: "border-border bg-surface-2 text-ink",
	destructive: "border-danger/30 bg-danger-soft text-danger",
};

export interface CodeBlockProps {
	/** `destructive`는 오류 출력. 덩어리 색을 따로 칠하지 않고 이것을 쓴다. */
	variant?: CodeBlockVariant;
	/** `sm`은 도구 줄(Trace) 안의 출력처럼 좁은 자리. */
	size?: CodeBlockSize;
	/**
	 * 글자 하나만 주면 그 글자를 고정폭으로 보이고, 가리킬 때 복사 버튼을 띄운다(`<CodeBlock>{code}</CodeBlock>`).
	 * 머리 줄이나 줄마다의 표시가 필요하면 `CodeBlockHeader` · `CodeBlockContent` · `CodeBlockLine`을 직접 짠다.
	 */
	children: ReactNode;
}

/** 코드 덩어리. 채운 면(surface-2) 위 테두리 상자이고, 안의 내용 칸이 초점을 받으면 덩어리 전체에 고리가 선다. */
export function CodeBlock({ variant = "default", size = "default", children }: CodeBlockProps) {
	return (
		<div
			data-slot="code-block"
			data-variant={variant}
			data-size={size}
			className={`group/code-block relative flex w-full min-w-0 flex-col overflow-hidden rounded-lg border text-type-control has-[>[data-slot=code-block-content]:focus-visible]:border-focus has-[>[data-slot=code-block-content]:focus-visible]:ring-3 has-[>[data-slot=code-block-content]:focus-visible]:ring-focus/16 data-[size=sm]:text-type-caption dark:has-[>[data-slot=code-block-content]:focus-visible]:ring-focus/24 ${BLOCK[variant]}`}
		>
			{typeof children === "string" ? (
				<>
					<CodeBlockActions>
						<CodeBlockCopyButton value={children} />
					</CodeBlockActions>
					<CodeBlockContent>{children}</CodeBlockContent>
				</>
			) : (
				children
			)}
		</div>
	);
}

/** 덩어리 맨 위 줄: 제목과 버튼들. */
export function CodeBlockHeader({ children }: { children: ReactNode }) {
	return (
		<div
			data-slot="code-block-header"
			className="flex min-w-0 shrink-0 items-center gap-2 px-3 pt-3 text-label group-data-[size=sm]/code-block:px-2.5 group-data-[size=sm]/code-block:pt-2.5 group-data-[variant=destructive]/code-block:text-danger"
		>
			{children}
		</div>
	);
}

/** 머리 줄의 제목(파일 이름 · `출력`). 앞에 아이콘을 둘 수 있다. */
export function CodeBlockTitle({ children }: { children: ReactNode }) {
	return (
		<div
			data-slot="code-block-title"
			className="min-w-0 truncate font-medium font-sans text-ink text-type-control group-data-[size=sm]/code-block:text-type-caption group-data-[variant=destructive]/code-block:text-danger [&_svg:not([class*='size-'])]:size-3.5 [&_svg]:pointer-events-none [&_svg]:inline-block [&_svg]:align-middle *:[svg]:me-1.5"
		>
			{children}
		</div>
	);
}

/**
 * 버튼 칸. 머리 줄 안에서는 오른쪽 끝에 서고, 머리 줄 없이 덩어리에 바로 두면 오른쪽 위에 떠서 가리키거나 초점이 들어올 때만 보인다
 * (터치 화면에서는 늘 보인다).
 */
export function CodeBlockActions({ children }: { children: ReactNode }) {
	return (
		<div
			data-slot="code-block-actions"
			className="-my-1 ms-auto -me-1.5 flex shrink-0 items-center gap-1 [[data-slot=code-block]>&]:absolute [[data-slot=code-block]>&]:end-2 [[data-slot=code-block]>&]:top-2 [[data-slot=code-block]>&]:z-10 [[data-slot=code-block]>&]:m-0 [[data-slot=code-block]>&]:rounded-sm [[data-slot=code-block]>&]:bg-surface-1 [[data-slot=code-block]>&]:opacity-0 [[data-slot=code-block]>&]:pointer-coarse:opacity-100 [[data-slot=code-block]>&]:shadow-1 [[data-slot=code-block]>&]:transition-opacity [[data-slot=code-block]>&]:group-focus-within/code-block:opacity-100 [[data-slot=code-block]>&]:group-hover/code-block:opacity-100"
		>
			{children}
		</div>
	);
}

export interface CodeBlockCopyButtonProps {
	/** 복사할 글자. */
	value: string;
	/** 버튼 이름. 복사한 뒤 2초 동안은 `copiedLabel`로 바뀐다. */
	label?: string;
	copiedLabel?: string;
}

/** 복사 버튼. 누르면 2초 동안 체크 표시로 바뀌고, 화면 읽기 프로그램에 `복사했어요`를 알린다. */
export function CodeBlockCopyButton({ value, label = "복사", copiedLabel = "복사했어요" }: CodeBlockCopyButtonProps) {
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (!copied) return;
		const timeout = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timeout);
	}, [copied]);

	return (
		<>
			<Button
				data-slot="code-block-copy-button"
				data-copied={copied || undefined}
				variant="quiet"
				size="xs"
				iconOnly
				aria-label={copied ? copiedLabel : label}
				onClick={() => {
					navigator.clipboard
						.writeText(value)
						.then(() => setCopied(true))
						.catch(() => {});
				}}
			>
				<Icon icon={copied ? Check : Copy} size="sm" />
			</Button>
			<span aria-live="polite" className="sr-only">
				{copied ? copiedLabel : ""}
			</span>
		</>
	);
}

const MAX_HEIGHT = { none: "", sm: "max-h-64", md: "max-h-96" } as const;

export interface CodeBlockContentProps {
	/** 글자 하나(줄마다 나눠 보인다) 또는 `CodeBlockLine`들. */
	children: ReactNode;
	/** 긴 줄을 접는다. 도구 출력과 오류에 쓴다. */
	wrap?: boolean;
	/** 줄 번호를 붙인다. 소스 코드에 쓴다. */
	lineNumbers?: boolean;
	/** 파일 중간의 조각이면 첫 줄 번호. */
	startLine?: number;
	/** 이 높이를 넘으면 칸 안에서 스크롤한다. sm 256px · md 384px. 도구 줄 안 출력은 `sm`. */
	maxHeight?: keyof typeof MAX_HEIGHT;
}

/** 코드가 서는 칸. 고정폭 글자로, 넘치면 제 안에서 스크롤하고 키보드로도 스크롤할 수 있게 초점을 받는다. */
export function CodeBlockContent({
	children,
	wrap = false,
	lineNumbers = false,
	startLine = 1,
	maxHeight = "none",
}: CodeBlockContentProps) {
	return (
		<pre
			data-slot="code-block-content"
			data-wrap={wrap || undefined}
			data-numbered={lineNumbers || undefined}
			dir="ltr"
			// biome-ignore lint/a11y/noNoninteractiveTabindex: shadcn과 같이, 넘치는 코드 칸을 키보드로 스크롤하도록 초점을 받는다.
			tabIndex={0}
			// 줄 번호 세기(CSS counter)의 시작값은 실행할 때 정해지는 값이라 속성으로 준다.
			style={{ counterReset: `line ${startLine - 1}` }}
			className={`data-wrap:wrap-break-word m-0 min-h-0 min-w-0 overflow-auto px-3 py-3 text-start font-mono leading-relaxed outline-none [scrollbar-width:thin] group-has-data-[slot=code-block-header]/code-block:pt-2 data-wrap:whitespace-pre-wrap group-data-[size=sm]/code-block:px-2.5 group-data-[size=sm]/code-block:py-2.5 group-data-[size=sm]/code-block:group-has-data-[slot=code-block-header]/code-block:pt-1.5 ${MAX_HEIGHT[maxHeight]}`}
		>
			<code
				data-slot="code-block-code"
				className="grid min-h-lh in-data-wrap:min-w-0 min-w-max in-data-numbered:grid-cols-[auto_1fr] content-start"
			>
				{lineNumbers && typeof children === "string"
					? (() => {
							const seen = new Map<string, number>();
							return children
								.replace(/\n$/, "")
								.split("\n")
								.map((line) => {
									const count = (seen.get(line) ?? 0) + 1;
									seen.set(line, count);
									return <CodeBlockLine key={`${line}\0${count}`}>{line}</CodeBlockLine>;
								});
						})()
					: children}
			</code>
		</pre>
	);
}

export type CodeBlockLineVariant = "default" | "added" | "removed" | "highlighted";

const LINE: Record<CodeBlockLineVariant, string> = {
	default: "",
	added: "bg-status-published-bg text-status-published after:text-status-published after:content-['+']",
	removed: "bg-danger-soft text-danger after:text-danger after:content-['−']",
	highlighted: "bg-primary-soft text-primary-soft-ink",
};

export interface CodeBlockLineProps {
	/** `added` · `removed`는 차이(diff)의 더한 줄 · 뺀 줄(앞에 `+` · `−`가 선다), `highlighted`는 눈여겨볼 줄. */
	variant?: CodeBlockLineVariant;
	children?: ReactNode;
}

/** 코드 한 줄. 줄 번호를 켜면 앞 칸에 번호가 선다. */
export function CodeBlockLine({ variant = "default", children }: CodeBlockLineProps) {
	// 빈 줄은 줄바꿈 글자를 담아 두어야 골라 복사할 때 빈 줄이 남는다.
	const empty =
		children === undefined ||
		children === null ||
		children === "" ||
		(Array.isArray(children) && children.length === 0);
	return (
		<span
			data-slot="code-block-line"
			data-variant={variant}
			className={`relative in-data-numbered:col-span-2 -mx-3 block in-data-numbered:grid min-h-lh in-data-numbered:grid-cols-subgrid in-data-numbered:gap-x-3 px-3 in-data-numbered:[counter-increment:line] before:min-w-6 in-data-numbered:before:select-none before:text-end before:text-muted in-data-numbered:before:content-[counter(line)] after:absolute after:start-1 after:top-0 after:select-none group-data-[size=sm]/code-block:-mx-2.5 group-data-[size=sm]/code-block:px-2.5 ${LINE[variant]}`}
		>
			<span data-slot="code-block-line-content" className="min-w-0">
				{empty ? "\n" : children}
			</span>
		</span>
	);
}
