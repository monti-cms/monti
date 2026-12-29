import { Input as InputPrimitive } from "@base-ui/react/input";
import { Check, Copy } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { Button, Icon } from "../foundation.ts";

// shadcn/ui(base-nova) code-block을 Monti 토큰으로 옮겼다. 코드 · 도구 출력 · 로그 · 차이(diff)는 손으로 만든 <pre> 대신 이것을 쓴다.
// 겉에서 className·style을 받지 않는다: 크기·종류·최대 높이는 prop으로 고른다.

type CodeBlockSize = "default" | "sm";

export interface CodeBlockProps {
	/** `sm`은 도구 줄(Trace) 안의 출력처럼 좁은 자리. */
	size?: CodeBlockSize;
	/** `error`는 실패한 일의 원문 출력. 다른 오류와 같은 옅은 빨간 면 + 빨간 테두리 + 빨간 글자로 선다. */
	tone?: "default" | "error";
	/**
	 * 글자 하나만 주면 그 글자를 고정폭으로 보이고, 가리킬 때 복사 버튼을 띄운다(`<CodeBlock>{code}</CodeBlock>`).
	 * 머리 줄이나 줄마다의 표시가 필요하면 `CodeBlockHeader` · `CodeBlockContent` · `CodeBlockLine`을 직접 짠다.
	 */
	children: ReactNode;
}

/**
 * 코드 덩어리. 테두리를 두른 바탕색(block) 상자이고(모서리 = 복사 버튼 + 여백 2), 안의 내용 칸이 초점을 받으면 덩어리 전체에 고리가 선다.
 * 오류 출력은 `tone="error"`로 다른 오류와 같은 모양에 담는다: 같은 상태는 어디서나 같게 보인다.
 */
export function CodeBlock({ size = "default", tone = "default", children }: CodeBlockProps) {
	return (
		<div
			data-slot="code-block"
			data-size={size}
			data-tone={tone}
			data-monti-surface={tone === "error" ? undefined : "block"}
			className={`group/code-block data-[tone=error]:tone-danger relative flex w-full min-w-0 flex-col overflow-hidden rounded-around-2 border border-line bg-block text-ink text-type-control has-[>[data-slot=code-block-content]:focus-visible]:border-focus has-[>[data-slot=code-block-content]:focus-visible]:ring-3 has-[>[data-slot=code-block-content]:focus-visible]:ring-focus/16 data-[tone=error]:not-has-[>[data-slot=code-block-content]:focus-visible]:border-danger-line data-[tone=error]:bg-fill data-[size=sm]:text-type-caption data-[tone=error]:text-danger dark:has-[>[data-slot=code-block-content]:focus-visible]:ring-focus/24`}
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

/** 덩어리 맨 위 줄(36px, `sm`은 32px): 제목이나 칸과 버튼들. 왼쪽 글자와 오른쪽 아이콘이 양 끝에서 같은 거리에 선다. 회색 면과 아랫선으로 코드와 나눈다. */
export function CodeBlockHeader({ children }: { children: ReactNode }) {
	return (
		<div
			data-slot="code-block-header"
			className="flex min-h-9 min-w-0 shrink-0 items-center gap-2 border-line border-b bg-fill px-3 py-1.5 text-ink-soft group-data-[size=sm]/code-block:min-h-8 group-data-[tone=error]/code-block:border-danger-line group-data-[size=sm]/code-block:px-2.5 group-data-[size=sm]/code-block:py-1 group-data-[tone=error]/code-block:text-danger"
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
			className="min-w-0 truncate font-medium font-sans text-ink text-type-control group-data-[size=sm]/code-block:text-type-caption group-data-[tone=error]/code-block:text-danger [&_svg:not([class*='size-'])]:size-3.5 [&_svg]:pointer-events-none [&_svg]:inline-block [&_svg]:align-middle *:[svg]:me-1.5"
		>
			{children}
		</div>
	);
}

/** 언어 칸의 글자. 면도 테두리도 초점 고리도 없고, 좌우 여백은 머리 줄이 정한다. */
const LANGUAGE =
	"h-6 w-full min-w-0 border-0 bg-transparent p-0 text-ink-soft text-type-label outline-none placeholder:font-normal placeholder:text-ink-soft focus:text-ink disabled:pointer-events-none disabled:opacity-40";

export interface CodeBlockLanguageProps
	extends Omit<ComponentProps<typeof InputPrimitive>, "className" | "style" | "size"> {
	/** 읽기 전용이면 칸 없이 값을 글자로만 보인다. */
	readOnly?: boolean;
}

/** 머리 줄의 언어 칸(144px). 글만 보이는 24px 칸이다. */
export function CodeBlockLanguage({ readOnly, ...props }: CodeBlockLanguageProps) {
	if (readOnly) return <span className="min-w-0 truncate font-sans text-type-label">{props.value}</span>;
	return (
		<div className="w-36">
			<InputPrimitive data-slot="code-block-language" className={LANGUAGE} {...props} />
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
			className="-me-1.25 flex shrink-0 grow items-center justify-end gap-1 [[data-slot=code-block]>&]:absolute [[data-slot=code-block]>&]:end-2 [[data-slot=code-block]>&]:top-2 [[data-slot=code-block]>&]:z-10 [[data-slot=code-block]>&]:m-0 [[data-slot=code-block]>&]:rounded-control [[data-slot=code-block]>&]:bg-inherit [[data-slot=code-block]>&]:opacity-0 [[data-slot=code-block]>&]:pointer-coarse:opacity-100 [[data-slot=code-block]>&]:transition-opacity [[data-slot=code-block]>&]:group-focus-within/code-block:opacity-100 [[data-slot=code-block]>&]:group-hover/code-block:opacity-100"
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

/**
 * 코드가 서는 칸. 고정폭 글자로, 넘치면 제 안에서 스크롤하고 키보드로도 스크롤할 수 있게 초점을 받는다.
 * 오른쪽에 더 있으면 끝이 흐려지고(`scroll-fade-end`), 줄 번호는 왼쪽에 붙어 있어 옆으로 밀어도 남는다.
 */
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
			className={`data-wrap:wrap-anywhere scroll-fade-end m-0 min-h-0 min-w-0 overflow-auto bg-inherit py-3 text-start font-mono leading-relaxed outline-none data-wrap:whitespace-pre-wrap group-data-[size=sm]/code-block:py-2.5 ${MAX_HEIGHT[maxHeight]}`}
		>
			<code
				data-slot="code-block-code"
				className="grid min-h-lh in-data-wrap:min-w-0 min-w-max in-data-numbered:grid-cols-[auto_1fr] content-start bg-inherit not-has-data-[slot=code-block-line]:px-3 group-data-[size=sm]/code-block:not-has-data-[slot=code-block-line]:px-2.5"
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
	default: "bg-inherit",
	added: "bg-inherit text-status-published after:text-status-published after:content-['+']",
	removed: "bg-danger-soft text-danger after:text-danger after:content-['−']",
	highlighted: "bg-selected text-ink",
};

/**
 * 줄 번호 칸. 왼쪽에 붙어 있고 코드가 그 뒤로 지나가므로 줄의 바탕색으로 칠한다. 오른쪽 12px은 코드의 여백에 겹쳐 두고 끝을 흐리게 지운다.
 * 차이 표시(`+` · `−`)도 번호와 함께 붙어 있다.
 */
const NUMBER =
	"in-data-numbered:before:sticky in-data-numbered:before:col-start-1 in-data-numbered:before:row-start-1 in-data-numbered:before:start-0 in-data-numbered:before:z-1 in-data-numbered:before:-me-3 in-data-numbered:before:min-w-12 in-data-numbered:before:select-none in-data-numbered:before:bg-inherit in-data-numbered:before:ps-3 in-data-numbered:before:pe-3 in-data-numbered:before:text-end in-data-numbered:before:text-ink-soft in-data-numbered:before:fade-end-2 in-data-numbered:before:content-[counter(line)] in-data-numbered:after:sticky in-data-numbered:after:z-2 in-data-numbered:after:col-start-1 in-data-numbered:after:row-start-1 in-data-numbered:after:justify-self-start";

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
			className={`relative in-data-numbered:col-span-2 block in-data-numbered:grid min-h-lh in-data-numbered:grid-cols-subgrid in-data-numbered:[counter-increment:line] after:absolute after:start-1 after:top-0 after:select-none group-data-[size=sm]/code-block:after:start-0.5 ${NUMBER} ${LINE[variant]}`}
		>
			<span
				data-slot="code-block-line-content"
				className="in-data-numbered:col-start-2 in-data-numbered:row-start-1 block min-w-0 px-3 group-data-[size=sm]/code-block:px-2.5"
			>
				{empty ? "\n" : children}
			</span>
		</span>
	);
}

export interface CodeTextProps {
	/** 원문. */
	children: string;
}

/**
 * 상자 없이 흰 판 위에 바로 흐르는 원문. 화면 전체가 원문 하나인 자리(`DocumentCanvas`의 본문)에 쓴다.
 * 긴 줄은 접는다. 스크롤과 키보드 초점은 둘러싼 `ScrollArea`가 맡으므로 스스로 초점을 받지 않는다.
 */
export function CodeText({ children }: CodeTextProps) {
	return (
		<pre
			data-slot="code-text"
			dir="ltr"
			className="wrap-anywhere m-0 min-w-0 whitespace-pre-wrap text-start font-mono text-ink text-type-control leading-relaxed"
		>
			<code>{children}</code>
		</pre>
	);
}
