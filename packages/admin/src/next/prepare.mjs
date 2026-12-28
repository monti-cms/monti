import { existsSync } from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
import { findPackage, hasExport, isPackageName } from "./package-exports.mjs";
import { writePluginFiles } from "./plugin-files.mjs";

const NOTICE = "`withMonti`와 `monti prepare`가 `monti.config.ts`의 `plugins`로 만든다. 손으로 고치지 않는다.";

/** jiti로 TypeScript 설정 파일을 불러온다. 같은 프로세스에서 고친 설정을 다시 읽도록 모듈을 캐시하지 않는다. */
function importWithJiti(file) {
	return createJiti(file, { moduleCache: false }).import(file);
}

/** 설정 파일에 등록된 플러그인의 이름 가운데 패키지 이름인 것을 등록 순서대로 한 번씩. */
async function pluginNames(file, loader) {
	if (!existsSync(file)) throw new Error(`설정 파일이 없다: ${file}`);
	const loaded = await loader(file);
	if (!Object.hasOwn(loaded, "default")) throw new Error(`설정 파일에 default export가 없다: ${file}`);
	const names = (loaded.default?.plugins ?? []).map((plugin) => plugin?.name);
	return [...new Set(names.filter(isPackageName))];
}

function scriptOf(plugins) {
	const imports = plugins.map((name, index) => `import plugin${index} from "${name}/admin";\n`);
	const list = plugins.map((_name, index) => `plugin${index}`).join(", ");
	return `// ${NOTICE}
import type { AdminPlugin } from "@monti-cms/admin";
${imports.join("")}
export const adminPlugins: AdminPlugin[] = [${list}];
export default adminPlugins;
`;
}

function styleOf(css) {
	const imports = css.map((name) => `@import "${name}/admin.css";\n`);
	return `/* ${NOTICE} */\n@import "@monti-cms/admin/base.css";\n${imports.join("")}`;
}

/** `prepareAdminPlugins`가 하는 일. 돌려주는 것에 설치된 플러그인 패키지 전부(`installed`, 화면이 없는 것도)가 더 있다. */
export async function prepare({
	cwd = process.cwd(),
	configFile = "monti.config.ts",
	outDir = ".monti",
	loader = importWithJiti,
} = {}) {
	const root = path.resolve(cwd);
	const target = path.resolve(root, outDir);
	const names = await pluginNames(path.resolve(root, configFile), loader);
	// 생성 파일이 가져올 패키지이므로 그 폴더에서 찾는다.
	const packages = names.map((name) => ({ name, dir: findPackage(name, target) })).filter(({ dir }) => dir);
	const having = (subpath, conditions) =>
		packages.filter(({ dir }) => hasExport(dir, subpath, conditions)).map(({ name }) => name);
	const plugins = having("./admin", ["import", "default"]);
	// Tailwind가 CSS의 `@import`를 풀 때 보는 조건이다. `import`에만 있는 스타일은 Tailwind가 찾지 못해 빌드가 깨진다.
	const css = having("./admin.css", ["style", "default"]);
	await writePluginFiles(root, target, { "admin-plugins.ts": scriptOf(plugins), "admin.css": styleOf(css) });
	return { outDir: target, plugins, css, installed: packages.map(({ name }) => name) };
}

/**
 * `monti.config.ts`의 플러그인 가운데 관리자 화면(`./admin`)과 스타일(`./admin.css`)을 내보내는 패키지를 찾아 `.monti/admin-plugins.ts`와
 * `.monti/admin.css`를 만든다. `withMonti`와 `monti prepare`가 함께 쓴다.
 */
export async function prepareAdminPlugins(options) {
	const { outDir, plugins, css } = await prepare(options);
	return { outDir, plugins, css };
}
