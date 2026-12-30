// Next.js 설정 파일이 Node에서 바로 불러오는 출구. `node_modules`에서는 Node가 TypeScript를 풀지 않으므로 여기와 여기서
// 가져오는 파일은 순수한 JavaScript이고, `next` · React · 관리자 화면을 가져오지 않는다. 타입은 옆의 `.d.mts`에 있다.
import path from "node:path";
import { prepare } from "./prepare.mjs";

export { prepareAdminPlugins } from "./prepare.mjs";

const PLUGINS = "@monti-cms/admin/plugins";
const STYLES = "@monti-cms/admin/styles.css";
const BLOCKS = "@monti-cms/admin/blocks";

/** TypeScript 소스 그대로라 Next.js가 함께 변환해야 하는 Monti의 패키지. */
const MONTI_PACKAGES = ["@monti-cms/admin", "@monti-cms/core", "@monti-cms/http", "@monti-cms/render", "@monti-cms/ui"];

/** 맞춤 블록 파일이 있을 때만 함께 변환하는 패키지. 그 파일이 블록 정의를 여기서 가져온다. */
const BLOCK_PACKAGES = ["@monti-cms/blocks"];

/** 빌드한 사이트를 돌리기만 하는 단계(`next start`). `next/constants`를 불러오지 않으려고 값을 그대로 적는다. */
const PRODUCTION_SERVER = "phase-production-server";

/**
 * 사용자의 webpack 별칭(객체나 배열, 모양은 그대로 둔다)에 Monti의 것을 더한다. webpack은 적힌 순서로 맞는 첫 별칭을 쓰므로 맨 앞에 적고,
 * 그 아래 경로의 사용자 별칭을 가리지 않도록 이름이 정확히 같을 때만(`$` · `onlyModule`) 맞게 한다.
 */
function mergeAlias(user, files) {
	const entries = Object.entries(files);
	if (Array.isArray(user)) return [...entries.map(([name, alias]) => ({ name, alias, onlyModule: true })), ...user];
	const exact = Object.fromEntries(entries.map(([name, alias]) => [`${name}$`, alias]));
	// 뒤에 한 번 더 적는 것은 같은 키의 사용자 별칭을 덮기 위해서다.
	return { ...exact, ...user, ...exact };
}

/** 사용자의 `webpack` 훅을 먼저 돌리고 별칭을 더하는 훅. */
function webpackHook(userHook, files) {
	return (config, context) => {
		const result = userHook ? userHook(config, context) : config;
		result.resolve = { ...result.resolve, alias: mergeAlias(result.resolve?.alias, files) };
		return result;
	};
}

/**
 * Next.js 설정에 관리자를 잇는다: `monti.config.ts`에 등록한 플러그인의 화면과 스타일을 `<AdminPage />`와 `@monti-cms/admin/styles.css`에
 * 붙이고, `monti.blocks.tsx`(또는 `.ts`)의 맞춤 블록 · 마크를 `<AdminPage />`에 넘기며, 변환할 패키지를 `transpilePackages`에 더한다.
 */
export function withMonti(userConfig = {}, { cwd = process.cwd() } = {}) {
	return async (phase, context) => {
		const config = typeof userConfig === "function" ? await userConfig(phase, context) : userConfig;
		// 이미 묶은 것을 돌리는 단계라 이을 것이 없다. 운영 서버에는 `monti.config.ts`나 쓸 수 있는 폴더가 없을 수도 있다.
		if (phase === PRODUCTION_SERVER) return config;
		const { outDir, installed, blocks } = await prepare({ cwd });
		const files = {
			[PLUGINS]: "admin-plugins.ts",
			[STYLES]: "admin.css",
			...(blocks && { [BLOCKS]: "admin-blocks.ts" }),
		};
		const aliases = (locate) => Object.fromEntries(Object.entries(files).map(([name, file]) => [name, locate(file)]));
		const external = new Set(config.serverExternalPackages);
		const added = [...MONTI_PACKAGES, ...(blocks ? BLOCK_PACKAGES : []), ...installed].filter(
			(name) => !external.has(name),
		);
		return {
			...config,
			transpilePackages: [...new Set([...(config.transpilePackages ?? []), ...added])],
			turbopack: {
				...config.turbopack,
				// Turbopack은 별칭의 절대 경로를 받지 않아 프로젝트에서 본 상대 경로로 적는다.
				resolveAlias: { ...config.turbopack?.resolveAlias, ...aliases((file) => `./.monti/${file}`) },
			},
			webpack: webpackHook(
				config.webpack,
				aliases((file) => path.join(outDir, file)),
			),
		};
	};
}
