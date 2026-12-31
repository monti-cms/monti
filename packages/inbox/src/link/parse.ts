import { Parser } from "htmlparser2";

/** 링크 미리보기에 쓰는 문서 정보. 없으면 `null`이다. */
export interface Metadata {
	title: string | null;
	description: string | null;
	image: string | null;
	site_name: string | null;
}

/** 스트리밍 `<head>` 파서. `isDone()`이 참이 되면 남은 본문을 더 받지 않고 `end()`로 메타데이터를 꺼낼 수 있다. */
export interface HeadParser {
	isDone(): boolean;
	write(chunk: string): void;
	end(): Metadata;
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

function pickMetadata(metas: Map<string, string>, rawTitle: string): Metadata {
	const first = (...names: string[]) => names.map((name) => metas.get(name)).find(Boolean) ?? null;
	const title = rawTitle.trim();
	return {
		title: first("og:title", "twitter:title") ?? (title || null),
		description: first("og:description", "twitter:description", "description"),
		image: first("og:image", "twitter:image"),
		site_name: first("og:site_name"),
	};
}

function recordMeta(metas: Map<string, string>, { property, name, content }: Record<string, string>): void {
	const key = (property ?? name)?.toLowerCase();
	if (key !== undefined && content && !metas.has(key)) metas.set(key, content.trim());
}

/**
 * 문서의 `<head>`를 조각 단위로 읽는다. `</head>`나 `<body>`, 또는 `<head>`에 속하지 않는 본문 태그가 나오면 즉시 멈춰, 본문에 든
 * `<title>`·`<meta>`를 보지 않고 호출자가 남은 응답 본문도 중단할 수 있게 한다.
 */
export function createHeadParser(xmlMode: boolean): HeadParser {
	const metas = new Map<string, string>();
	const titles: string[] = [];
	const open: string[] = [];
	let done = false;
	const stop = () => {
		done = true;
		parser.pause();
	};
	const onopentag = (name: string, attrs: Record<string, string>) => {
		const tag = name.toLowerCase();
		open.push(tag);
		if (!HEAD_ELEMENTS.has(tag) || open.length > MAX_DEPTH) {
			stop();
			return;
		}
		if (tag === "title") titles.push("");
		if (tag === "meta") recordMeta(metas, attrs);
	};
	const ontext = (text: string) => {
		if (open.at(-1) === "title") titles.push(`${titles.pop()}${text}`);
	};
	const onclosetag = (name: string) => {
		open.pop();
		if (name.toLowerCase() === "head") stop();
	};
	const parser = new Parser({ onopentag, ontext, onclosetag }, { xmlMode });
	const isDone = () => done;
	const write = (chunk: string) => {
		if (!done) parser.write(chunk);
	};
	const end = () => {
		if (!done) parser.end();
		return pickMetadata(metas, titles[0] ?? "");
	};
	return { isDone, write, end };
}
