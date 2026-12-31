import type { CodeBlockAttrs } from "../shape";
import { readQuoted } from "./attrs";

type MetaAttrs = Pick<CodeBlockAttrs, "title" | "lineNumbers" | "meta">;

/** 빈칸으로 나뉜 메타의 조각. 따옴표 안의 빈칸에서는 나누지 않는다. */
const TOKEN = /\s*(?:[^\s"']|"(?:[^"\\]|\\.)*"|'[^']*')+/g;
const TITLE = /^title=(".*"|'.*')$/s;
const LINE_NUMBERS = /^(?:showLineNumbers|lnum)(=false)?$/;

/** 펜스의 메타에서 파일 이름과 줄 번호를 읽는다. 뒤에 적은 것이 앞의 것을 덮고, 모르는 것은 `meta`에 남는다. */
export function readMeta(meta: string | null | undefined): MetaAttrs {
	const read: MetaAttrs = {};
	const rest = (meta ?? "").replace(TOKEN, (whole) => {
		const token = whole.trimStart();
		const title = TITLE.exec(token);
		const lineNumbers = LINE_NUMBERS.exec(token);
		if (title) read.title = readQuoted(title[1]);
		else if (lineNumbers) read.lineNumbers = lineNumbers[1] ? undefined : true;
		else return whole;
		return "";
	});
	return {
		...(read.title ? { title: read.title } : {}),
		...(read.lineNumbers ? { lineNumbers: true } : {}),
		...(rest.trim() ? { meta: rest.trim() } : {}),
	};
}

/** 파일 이름과 줄 번호, 나머지 메타를 펜스의 메타로 적는다. */
export const writeMeta = ({ title, lineNumbers, meta }: MetaAttrs): string =>
	[title && `title=${JSON.stringify(title)}`, lineNumbers && "showLineNumbers", meta].filter(Boolean).join(" ");
