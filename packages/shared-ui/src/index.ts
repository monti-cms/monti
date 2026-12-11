import { type ColorName, color } from "./tokens.generated.ts";

export * from "./tokens.generated.ts";

/** `var(--monti-bg-page)`: the CSS reference of a colour token. */
export function cssVar(name: ColorName): `var(${string})` {
	return `var(${color[name].cssVar})`;
}

export * from "./primitives/index.ts";
