import type { Inline, Mark, TextEffectRange } from "../types";

const markOf = ({ name, attrs }: TextEffectRange): Mark => ({ ...attrs, type: name });

/** 효과가 시작하거나 끝나는 자리마다 끊은 곳들. */
function cutsOf(length: number, effects: readonly TextEffectRange[]): number[] {
	const inside = effects.flatMap(({ from, to }) => [from, to]).filter((at) => at > 0 && at < length);
	return [...new Set([0, ...inside, length])].sort((a, b) => a - b);
}

/** 코드를 효과의 경계마다 나누고, 겹친 효과를 적힌 차례대로 마크로 붙인다. 마크가 같은 이웃은 하나로 잇는다. */
export function contentOf(code: string, effects: readonly TextEffectRange[]): Inline[] {
	const cuts = cutsOf(code.length, effects);
	const pieces: { text: string; marks: Mark[]; key: string }[] = [];
	for (const [index, to] of cuts.slice(1).entries()) {
		const from = cuts[index];
		const marks = effects.filter((effect) => effect.from <= from && effect.to >= to).map(markOf);
		const [text, key, last] = [code.slice(from, to), JSON.stringify(marks), pieces.at(-1)];
		if (last?.key === key) last.text += text;
		else pieces.push({ text, marks, key });
	}
	return pieces.map(({ text, marks }) => ({ type: "text", text, ...(marks.length > 0 ? { marks } : {}) }));
}
