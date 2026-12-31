import type { LineEffect } from "./types";
import { COLLAPSE } from "./values";

type Lines = Pick<LineEffect, "start" | "end">;

const crosses = (a: Lines, b: Lines) => a.start < b.start && b.start < a.end && a.end < b.end;

/** 함께 둘 수 없는 두 접기인지. 시작 줄이 같거나 서로 엇갈리면 그렇고, 하나가 다른 하나를 품으면 괜찮다. */
export const foldsClash = (a: Lines, b: Lines): boolean => a.start === b.start || crosses(a, b) || crosses(b, a);

/** 앞의 접기와 함께 둘 수 없는 접기를 뺀다. */
export function withoutClashes(effects: readonly LineEffect[]): LineEffect[] {
	const folds: LineEffect[] = [];
	return effects.filter((effect) => {
		if (effect.name !== COLLAPSE) return true;
		if (folds.some((fold) => foldsClash(fold, effect))) return false;
		folds.push(effect);
		return true;
	});
}
