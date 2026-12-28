import type { NextConfig } from "next";

export { type PrepareAdminPluginsOptions, type PreparedAdminPlugins, prepareAdminPlugins } from "./prepare.mjs";

/** `next.config`가 내보낼 수 있는 모양: 객체, 또는 객체를 돌려주는(비동기도 되는) 함수. */
export type UserNextConfig =
	| NextConfig
	| ((phase: string, context: { defaultConfig: NextConfig }) => NextConfig | Promise<NextConfig>);

export function withMonti(
	userConfig?: UserNextConfig,
	options?: { cwd?: string },
): (phase: string, context: { defaultConfig: NextConfig }) => Promise<NextConfig>;
