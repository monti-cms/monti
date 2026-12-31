import { Parser } from "htmlparser2";

/** `<head>`에서 읽은 값: 이름(소문자)마다 처음 나온 `<meta>`의 내용과, 첫 `<title>`의 글자. */
interface Head {
	metas: Map<string, string>;
	title: string;
}

/** 링크 미리보기에 쓰는 문서 정보. 없으면 `null`이다. */
interface Metadata {
	title: string | null;
	description: string | null;
	image: string | null;
	site_name: string | null;
}

/**
 * `<head>` 안에서 요소가 겹칠 수 있는 깊이. 파서가 열린 요소 목록의 맨 앞에 요소를 넣으므로, 닫지 않은 태그만 이어지는 문서는
 * 태그 수의 제곱에 비례해 서버를 멈춘다. 이보다 깊으면 거기서 그만 읽는다.
 */
const MAX_DEPTH = 256;

/** HTML 규격상 `<head>` 안에서 나올 수 있는 태그. 이외 태그가 열리면 `</head>`·`<body>`가 생략됐더라도 본문이 시작된 것으로 본다. */
const HEAD_ELEMENTS = new Set([
	"html",
	"head",
	"base",
	"basefont",
	"bgsound",
	"link",
	"meta",
	"title",
	"noscript",
	"noframes",
	"style",
	"script",
	"template",
]);

/**
 * 문서의 `<head>`를 읽는다. `</head>`나 `<body>`, 또는 `<head>`에 속하지 않는 본문 태그가 나오면 멈춰, 본문에 든 `<title>`·`<meta>`는
 * 보지 않는다. `xmlMode`는 XHTML처럼 스스로 닫는 태그가 있는 XML 문법으로 읽는다.
 */
function readHead(markup: string, xmlMode: boolean): Head {
	const metas = new Map<string, string>();
	const titles: string[] = [];
	const open: string[] = [];
	function onopentag(name: string, { property, name: named, content }: Record<string, string>): void {
		const tag = name.toLowerCase();
		open.push(tag);
		if (!HEAD_ELEMENTS.has(tag) || open.length > MAX_DEPTH) {
			parser.pause();
			return;
		}
		if (tag === "title") titles.push("");
		const key = (property ?? named)?.toLowerCase();
		if (tag === "meta" && key !== undefined && content && !metas.has(key)) metas.set(key, content.trim());
	}
	function ontext(text: string): void {
		if (open.at(-1) === "title") titles.push(`${titles.pop()}${text}`);
	}
	function onclosetag(name: string): void {
		open.pop();
		if (name.toLowerCase() === "head") parser.pause();
	}
	const parser = new Parser({ onopentag, ontext, onclosetag }, { xmlMode });
	parser.end(markup);
	return { metas, title: (titles[0] ?? "").trim() };
}

/** 문서의 `<head>`에서 미리보기 정보를 고른다: Open Graph, Twitter 카드, 기본 태그 순이다. */
export function metadataOf(markup: string, xmlMode: boolean): Metadata {
	const { metas, title } = readHead(markup, xmlMode);
	const first = (...names: string[]) => names.map((name) => metas.get(name)).find(Boolean) ?? null;
	return {
		title: first("og:title", "twitter:title") ?? (title || null),
		description: first("og:description", "twitter:description", "description"),
		image: first("og:image", "twitter:image"),
		site_name: first("og:site_name"),
	};
}
