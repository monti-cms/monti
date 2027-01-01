import type { MediaUseSpec } from "./types.ts";
import { firstOfEach } from "./unique.ts";

// 미디어 `쓰는 곳`에 플러그인 출처를 그리는 항목 추리기.

/** 관리자가 직접 그리는 출처 종류. 플러그인은 바꿔 그릴 수 없다. */
const BUILTIN_KINDS = new Set(["entry", "template"]);

/** 등록된 플러그인들의 미디어 사용처 항목을 등록 순서대로 추린다. 내장 종류와 빈 이름은 빼고, 겹치는 플러그인 · 종류는 먼저 등록한 것만 남긴다. */
export function resolvePluginMediaUses<U extends MediaUseSpec>(
	plugins: readonly { name: string; mediaUses?: readonly U[] }[],
): U[] {
	const uses = firstOfEach(plugins, (plugin) => plugin.name).flatMap((plugin) => plugin.mediaUses ?? []);
	return firstOfEach(
		uses.filter(({ kind }) => kind.trim() !== "" && !BUILTIN_KINDS.has(kind)),
		({ kind }) => kind,
	);
}
