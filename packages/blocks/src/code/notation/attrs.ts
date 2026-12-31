const ATTRS = /^(?:[A-Za-z][\w-]*(?:="(?:[^"\\]|\\.)*")?(?:\s+|$))*$/s;
const ATTR = /([A-Za-z][\w-]*)(?:=("(?:[^"\\]|\\.)*"))?/gs;

/** 따옴표 안의 글. JSON으로 읽을 수 없으면 적힌 그대로다. */
export function readQuoted(quoted: string): string {
	try {
		return JSON.parse(quoted);
	} catch {
		return quoted.slice(1, -1);
	}
}

/** 지시자 뒤의 `open id="c1"` 같은 속성. 속성이 아닌 것이 섞여 있으면 `undefined`다. */
export function readAttrs(source: string): Map<string, string | true> | undefined {
	if (!ATTRS.test(source)) return undefined;
	return new Map([...source.matchAll(ATTR)].map(([, name, quoted]) => [name, quoted ? readQuoted(quoted) : true]));
}

/** 켠 것과 글만 적는다. */
export const writeAttrs = (attrs: object = {}): string[] =>
	Object.entries(attrs).flatMap(([name, value]) => {
		if (value === true) return [name];
		return typeof value === "string" ? [`${name}=${JSON.stringify(value)}`] : [];
	});
