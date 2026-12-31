import type { LineEffect } from "./types";
import { ANCHOR } from "./values";

// 코드 연결이 가리키는 줄의 이름(`anchor`)을 붙이고 떼는 함수.

/** `effects`의 이름과 `reserved`에 없는 가장 앞의 `c1`, `c2`, …. 끊긴 연결이 부르는 이름을 `reserved`로 넘기면 새 줄에 잘못 이어지지 않는다. */
export function nextAnchorId(effects: readonly LineEffect[], reserved: Iterable<string> = []): string {
	const taken = new Set<string | undefined>(reserved);
	for (const { name, attrs } of effects) if (name === ANCHOR) taken.add(attrs?.id);
	let number = 1;
	while (taken.has(`c${number}`)) number += 1;
	return `c${number}`;
}

/** 정확히 `start`번째 줄부터 `end`번째 줄 앞까지 붙은 이름과 줄 효과들. 이름이 없는 줄이면 새 이름을 더한다. */
export function ensureAnchor(
	effects: readonly LineEffect[],
	{ start, end }: Pick<LineEffect, "start" | "end">,
	reserved?: Iterable<string>,
): { id: string; lines: LineEffect[] } {
	const held = effects.find((each) => each.name === ANCHOR && each.start === start && each.end === end)?.attrs?.id;
	if (held) return { id: held, lines: [...effects] };
	const id = nextAnchorId(effects, reserved);
	return { id, lines: [...effects, { name: ANCHOR, start, end, attrs: { id } }] };
}

/** 이름이 `id`인 `anchor`만 뺀 줄 효과들. */
export const removeAnchor = (effects: readonly LineEffect[], id: string): LineEffect[] =>
	effects.filter(({ name, attrs }) => name !== ANCHOR || attrs?.id !== id);
