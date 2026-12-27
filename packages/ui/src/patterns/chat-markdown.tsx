import { lexer, type Token, type Tokens } from "marked";
import { createContext, type ReactNode, useContext } from "react";
import { cn, focusRing } from "../lib/utils.ts";
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton } from "./code-block.tsx";

// AI의 답에 든 마크다운을 대화 글로 그린다. marked는 글을 조각(token)으로 나누는 데만 쓰고, 그리기는 모두 React 요소가 맡는다.
// HTML을 만들어 넣지 않는다: 답에 든 HTML은 쓴 글자 그대로 보이고, 그림은 불러오지 않고 설명 글자의 링크로만 남긴다.

export interface ChatMarkdownProps {
	/** 마크다운 글. 흘러드는 중이라 끝이 덜 닫혔어도(코드 울타리 · 굵게) 그릴 수 있다. */
	children: string;
	/** 코드 복사 버튼의 이름. */
	copyLabel?: string;
	copiedLabel?: string;
}

interface CopyLabels {
	copyLabel?: string;
	copiedLabel?: string;
}

/** 마크다운으로 쓴 대화 글. `ChatMessage` 안에 둔다. */
export function ChatMarkdown({ children, copyLabel, copiedLabel }: ChatMarkdownProps) {
	return (
		<div data-slot="chat-markdown" className="flex w-full min-w-0 flex-col gap-3">
			<Blocks tokens={lexer(children)} labels={{ copyLabel, copiedLabel }} />
		</div>
	);
}

/** 조각마다 원문에서 시작하는 자리를 key로 붙인다. 글이 뒤에 더 붙어도 앞 조각의 key는 그대로다. */
function withOffsets<T extends { raw: string }>(tokens: readonly T[]): { at: number; token: T }[] {
	let at = 0;
	return tokens.map((token) => {
		const start = at;
		at += token.raw.length;
		return { at: start, token };
	});
}

function Blocks({ tokens, labels }: { tokens: readonly Token[]; labels: CopyLabels }) {
	return withOffsets(tokens).map(({ at, token }) => <Block key={at} token={token as MarkedToken} labels={labels} />);
}

type MarkedToken =
	| Tokens.Blockquote
	| Tokens.Br
	| Tokens.Code
	| Tokens.Codespan
	| Tokens.Def
	| Tokens.Del
	| Tokens.Em
	| Tokens.Escape
	| Tokens.HTML
	| Tokens.Heading
	| Tokens.Hr
	| Tokens.Image
	| Tokens.Link
	| Tokens.List
	| Tokens.Paragraph
	| Tokens.Space
	| Tokens.Strong
	| Tokens.Table
	| Tokens.Tag
	| Tokens.Text;

function Block({ token, labels }: { token: MarkedToken; labels: CopyLabels }) {
	switch (token.type) {
		case "space":
		case "def":
			return null;
		case "hr":
			return <hr className="m-0 w-full border-0 border-line border-t" />;
		case "heading":
			return <Heading token={token} />;
		case "code":
			return (
				<CodeBlock>
					<CodeBlockActions>
						<CodeBlockCopyButton value={token.text} label={labels.copyLabel} copiedLabel={labels.copiedLabel} />
					</CodeBlockActions>
					<CodeBlockContent>{token.text}</CodeBlockContent>
				</CodeBlock>
			);
		case "blockquote":
			return (
				<blockquote className="m-0 flex min-w-0 flex-col gap-3 border-line border-s-2 ps-3 text-ink-soft">
					<Blocks tokens={token.tokens} labels={labels} />
				</blockquote>
			);
		case "list":
			return <List token={token as Tokens.List} labels={labels} />;
		case "table":
			return <Table token={token as Tokens.Table} />;
		case "html":
			return <p className="m-0 whitespace-pre-wrap">{token.raw.trimEnd()}</p>;
		default:
			return (
				<p className="m-0">
					<Inline tokens={"tokens" in token && token.tokens ? token.tokens : [token]} />
				</p>
			);
	}
}

/** 대화 글 안의 제목. 화면의 제목(h1 · h2) 아래에 오도록 h3부터 쓰고, 크기는 두 단계만 둔다. */
function Heading({ token }: { token: Tokens.Heading }) {
	const Tag = token.depth <= 2 ? "h3" : "h4";
	return (
		<Tag className={`m-0 ${token.depth <= 2 ? "text-type-heading-lg" : "text-type-heading"}`}>
			<Inline tokens={token.tokens} />
		</Tag>
	);
}

function List({ token, labels }: { token: Tokens.List; labels: CopyLabels }) {
	const items = withOffsets(token.items).map(({ at, token: item }) => {
		const check = item.task ? <span aria-hidden="true">{item.checked ? "☑ " : "☐ "}</span> : null;
		return (
			<li key={at} className="ps-0.5 [&>*+*]:mt-1 [&>p+p]:mt-2">
				{item.tokens[0]?.type === "text" ? null : check}
				{withOffsets(item.tokens).map(({ at: childAt, token: child }) =>
					child.type === "text" ? (
						<p key={childAt} className="m-0">
							{childAt === 0 ? check : null}
							<Inline tokens={(child as Tokens.Text).tokens ?? [child]} />
						</p>
					) : (
						<Block key={childAt} token={child as MarkedToken} labels={labels} />
					),
				)}
			</li>
		);
	});
	const look = "m-0 flex min-w-0 flex-col gap-1 ps-5";
	return token.ordered ? (
		<ol start={token.start === "" ? undefined : token.start} className={`${look} list-decimal`}>
			{items}
		</ol>
	) : (
		<ul className={`${look} list-disc`}>{items}</ul>
	);
}

const ALIGN = { left: "text-start", center: "text-center", right: "text-end" } as const;

function Table({ token }: { token: Tokens.Table }) {
	const cell = (column: number) => `border-line border-b px-2 py-1.5 ${ALIGN[token.align[column] ?? "left"]}`;
	return (
		<div className="w-full min-w-0 overflow-x-auto">
			<table className="w-full border-collapse text-type-control">
				<thead>
					<tr>
						{withColumns(token.header).map(({ column, value }) => (
							<th key={column} className={`font-semibold ${cell(column)}`}>
								<Inline tokens={value.tokens} />
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{withColumns(token.rows).map(({ column: row, value: cells }) => (
						<tr key={row}>
							{withColumns(cells).map(({ column, value }) => (
								<td key={column} className={cell(column)}>
									<Inline tokens={value.tokens} />
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** 표의 줄과 칸은 원문 글자를 갖고 있지 않아, 몇 번째인지를 key로 쓴다. */
const withColumns = <T,>(values: readonly T[]) => values.map((value, column) => ({ column, value }));

function Inline({ tokens }: { tokens: readonly Token[] }) {
	return withOffsets(tokens).map(({ at, token }) => <Mark key={at} token={token as MarkedToken} />);
}

function Mark({ token }: { token: MarkedToken }): ReactNode {
	switch (token.type) {
		case "strong":
			return (
				<strong className="font-semibold">
					<Inline tokens={token.tokens} />
				</strong>
			);
		case "em":
			return (
				<em>
					<Inline tokens={token.tokens} />
				</em>
			);
		case "del":
			return (
				<del>
					<Inline tokens={token.tokens} />
				</del>
			);
		case "codespan":
			return <code className="rounded-mark bg-fill px-1 py-0.5 font-mono text-type-control">{token.text}</code>;
		case "br":
			return <br />;
		case "link":
			return (
				<Link href={token.href}>
					<Inline tokens={token.tokens} />
				</Link>
			);
		case "image":
			return <Link href={token.href}>{token.text || token.href}</Link>;
		case "text":
			return token.tokens ? <Inline tokens={token.tokens} /> : token.text;
		case "escape":
			return token.text;
		default:
			return token.raw;
	}
}

/** 열어도 되는 주소: `http(s):` · `mailto:` · 이 관리자 안의 `#...` · 이 사이트의 `/...`. 그 밖의 주소(`javascript:` 등)는 링크로 만들지 않는다. */
const SAFE_HREF = /^(?:https?:\/\/|mailto:|#|\/(?![/\\]))[^\p{Cc}]*$/iu;

/** 이미 링크 안인지. 링크 속 링크는 HTML이 허용하지 않으므로 안쪽 것은 글자만 남긴다. */
const InsideLink = createContext(false);

function Link({ href, children }: { href: string; children: ReactNode }) {
	const nested = useContext(InsideLink);
	if (nested || !SAFE_HREF.test(href)) return <span>{children}</span>;
	const inside = href.startsWith("#");
	return (
		<a
			href={href}
			target={inside ? undefined : "_blank"}
			rel={inside ? undefined : "noopener noreferrer"}
			className={cn("rounded-mark text-ink underline underline-offset-2", focusRing)}
		>
			<InsideLink value={true}>{children}</InsideLink>
		</a>
	);
}
