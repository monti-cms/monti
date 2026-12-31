import type { CommentSyntax } from "../types";

const SLASHES: CommentSyntax = { prefix: "//", postfix: "" };

/** `//`를 쓰지 않는 언어와 별칭. MDX의 주석은 식 안의 JS 주석이다. */
const SYNTAXES: readonly [prefix: string, postfix: string, languages: string][] = [
	[
		"#",
		"",
		"python py yaml yml toml bash sh shell zsh fish shellscript dockerfile docker ruby rb perl r makefile make nginx dotenv env powershell ps1 graphql gql ini conf elixir julia nim coffee tcl",
	],
	["--", "", "sql lua haskell hs elm ada"],
	["<!--", "-->", "html xml svg vue svelte markdown md handlebars"],
	["{/*", "*/}", "mdx"],
	["/*", "*/", "css postcss scss less"],
	[";", "", "lisp clojure clj scheme elisp asm nasm"],
	["%", "", "latex tex erlang matlab"],
	["%%", "", "mermaid"],
];

const BY_LANGUAGE = new Map<string, CommentSyntax>(
	SYNTAXES.flatMap(([prefix, postfix, languages]) =>
		languages.split(" ").map((language) => [language, { prefix, postfix }] as const),
	),
);

/** 언어의 주석을 여닫는 글자. 모르는 언어는 `//`다. */
export const commentSyntax = (language: string | undefined): CommentSyntax =>
	BY_LANGUAGE.get(language?.toLowerCase() ?? "") ?? SLASHES;

/** 지시자로 읽는 주석들. 그 언어의 주석과 `//`다. */
export const readableSyntaxes = (language: string | undefined): CommentSyntax[] => [
	...new Set([commentSyntax(language), SLASHES]),
];
