import { markdownLineEnding } from "micromark-util-character";
import type { Code, Construct, Effects, State, TokenizeContext, TokenType } from "micromark-util-types";

// 줄 단위로 이어지는 블록의 토크나이저. 여러 줄에 걸친 원문을 한 토큰으로 담는 HTML 블록과 ESM 문이 함께 쓴다.

export interface LineBlock {
	block: TokenType;
	line: TokenType;
	/** 줄 하나가 열고 닫은 짝의 차이. */
	balanceOf(line: string): number;
	/** 지금까지의 짝 차이로 보아 이 블록이 될 수 없는지. */
	refuses(line: string, balance: number, isFirst: boolean): boolean;
	/** 다음 줄이 이 블록에 이어지는지. */
	continues(next: string, balance: number): boolean;
}

/** 다음 줄을 미리 읽어 `decide`로 넘긴다. */
function lineAhead(rule: LineBlock, decide: (line: string) => boolean): Construct {
	function tokenize(this: TokenizeContext, effects: Effects, ok: State, nok: State): State {
		const line = readLine(rule, effects, (text) => (decide(text) ? ok : nok));
		const begin: State = (code) => (this.parser.lazy[this.now().line] ? nok(code) : line(code));
		return (code) => {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return begin;
		};
	}
	return { tokenize, partial: true };
}

/** 토큰 하나의 글자. 탭은 음수 코드(`-2`)와 뒤따르는 가상 공백(`-1`)으로 온다. */
export function characterOf(code: NonNullable<Code>): string {
	if (code === -1) return "";
	return code === -2 ? "\t" : String.fromCharCode(code);
}

/** 줄 하나를 끝까지 읽어 `next`에 글자를 넘긴다. 빈 줄은 토큰을 남기지 않는다. */
function readLine(rule: LineBlock, effects: Effects, next: (line: string) => State): State {
	let text = "";
	const isEnd = (code: Code) => code === null || markdownLineEnding(code);
	return start;

	function start(code: Code): State | undefined {
		text = "";
		if (isEnd(code)) return next(text)(code);
		effects.enter(rule.line);
		return inside(code);
	}
	function inside(code: Code): State | undefined {
		if (code === null || isEnd(code)) {
			effects.exit(rule.line);
			return next(text)(code);
		}
		text += characterOf(code);
		effects.consume(code);
		return inside;
	}
}

/** `rule`대로 줄을 이어 붙이는 상태를 만든다. */
export function lineBlock(rule: LineBlock, effects: Effects, ok: State, nok: State): State {
	let balance = 0;
	let isFirst = true;
	const line = readLine(rule, effects, afterLine);
	return start;

	function start(code: Code): State | undefined {
		effects.enter(rule.block);
		return line(code);
	}
	function afterLine(text: string): State {
		balance += rule.balanceOf(text);
		const isRefused = rule.refuses(text, balance, isFirst);
		isFirst = false;
		const ahead = lineAhead(rule, (following) => rule.continues(following, balance));
		return isRefused ? nok : (code) => (code === null ? end(code) : effects.check(ahead, lineEnding, end)(code));
	}
	function lineEnding(code: Code): State | undefined {
		effects.enter("lineEnding");
		effects.consume(code);
		effects.exit("lineEnding");
		return line;
	}
	function end(code: Code): State | undefined {
		effects.exit(rule.block);
		return ok(code);
	}
}
