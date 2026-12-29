import { directive } from "micromark-extension-directive";
import type { Code, Construct, Effects, Extension, State, TokenizeContext } from "micromark-util-types";
import { MAX_BLOCK_DEPTH } from "../constants.ts";
import { InputError } from "../input-error.ts";

const COLON = 58;

/** 줄바꿈을 뜻하는 코드(CR · LF · CRLF)는 -3 이하다. */
const isLineEnding = (code: Code): boolean => code !== null && code < -2;

/**
 * 안쪽 내용은 한 단계씩 통째로 다시 토큰화되므로, 깊이를 막지 않으면 걸리는 시간이 입력 크기의 제곱으로 는다. 바깥 지시자를 다 읽은
 * 뒤에 그 안쪽을 읽으니, 줄마다 감싼 지시자의 수를 적어 두면 안쪽 지시자가 자기 단계를 안다.
 */
function depthLimited(container: Construct): Construct {
	const depths = new Map<number, number>();

	function record(first: number, last: number): void {
		const depth = (depths.get(first) ?? 0) + 1;
		if (depth > MAX_BLOCK_DEPTH) throw new InputError(`지시자는 ${MAX_BLOCK_DEPTH}단계보다 깊이 중첩할 수 없다`);
		for (let line = first + 1; line <= last; line += 1) depths.set(line, depth);
	}

	function tokenize(this: TokenizeContext, effects: Effects, ok: State, nok: State): State {
		const first = this.now().line;
		const finish = (code: Code): State | undefined => {
			const { line } = this.now();
			// 줄바꿈까지 읽고 끝났으면 지금 줄은 지시자 밖이다.
			record(first, isLineEnding(this.previous) ? line - 1 : line);
			return ok(code);
		};
		return container.tokenize.call(this, effects, finish, nok);
	}
	return { ...container, tokenize };
}

/** 컨테이너 지시자의 중첩을 제한한 지시자 문법. 읽는 글마다 새로 만든다. */
export function directiveSyntax(): Extension {
	const { text, flow } = directive();
	const [container, ...rest] = [flow?.[COLON] ?? []].flat();
	return { text, flow: { [COLON]: container ? [depthLimited(container), ...rest] : rest } };
}
