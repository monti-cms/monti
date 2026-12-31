import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
import { findPackage, hasExport, hasStyle, isPackageName } from "./package-exports.mjs";
import { isInside, isSymlink, writePluginFiles } from "./plugin-files.mjs";

const NOTICE = "`withMonti`와 `monti prepare`가 `monti.config.ts`의 `plugins`로 만든다. 손으로 고치지 않는다.";
/** 사이트의 맞춤 블록 · 마크를 적는 파일. 둘 다 있으면 앞의 것을 쓴다. */
const BLOCK_FILES = ["monti.blocks.tsx", "monti.blocks.ts"];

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

/** 프로젝트의 맞춤 블록 파일 이름. 없으면 `undefined`이고, 프로젝트 밖을 가리키는 심볼릭 링크면 던진다. */
function blocksFile(root) {
	const name = BLOCK_FILES.find((file) => isSymlink(path.join(root, file)) || existsSync(path.join(root, file)));
	if (name === undefined) return;
	const file = path.join(root, name);
	if (isSymlink(file) && !(existsSync(file) && isInside(realpathSync(root), realpathSync(file)))) {
		throw new Error(`심볼릭 링크로 프로젝트 밖을 가리키는 파일은 쓰지 않는다: ${file}`);
	}
	if (!statSync(file).isFile()) throw new Error(`파일이 아니다: ${file}`);
	return name;
}

/** 이름 붙인 내보내기가 기본 내보내기의 같은 항목보다 앞선다. 펼쳐서 읽으면 없는 내보내기를 묶는 도구가 경고하지 않는다. */
function blocksOf(root, target, name) {
	const relative = path.relative(target, path.join(root, name)).split(path.sep).join("/");
	const from = relative.startsWith("../") ? relative : `./${relative}`;
	return `// ${NOTICE.replace("`monti.config.ts`의 `plugins`로", `\`${name}\`로`)}
import type { MontiAdminProps } from "@monti-cms/admin";
import * as source from ${JSON.stringify(from)};

type SiteBlocks = Pick<MontiAdminProps, "blocks" | "marks" | "components" | "editorComponents" | "editorMarks" | "codeEditor">;
const named: SiteBlocks & { default?: SiteBlocks } = { ...source };
const site: SiteBlocks = {
	blocks: named.blocks ?? named.default?.blocks,
	marks: named.marks ?? named.default?.marks,
	components: named.components ?? named.default?.components,
	editorComponents: named.editorComponents ?? named.default?.editorComponents,
	editorMarks: named.editorMarks ?? named.default?.editorMarks,
	codeEditor: named.codeEditor ?? named.default?.codeEditor,
};
export default site;
`;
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
	const having = (isExported) => packages.filter(({ dir }) => isExported(dir)).map(({ name }) => name);
	const plugins = having((dir) => hasExport(dir, "./admin", ["import", "default"]));
	// Tailwind가 찾지 못하는 스타일을 적으면 빌드가 깨진다.
	const css = having((dir) => hasStyle(dir, "./admin.css"));
	const blocks = blocksFile(root);
	await writePluginFiles(root, target, {
		"admin-plugins.ts": scriptOf(plugins),
		"admin.css": styleOf(css),
		"admin-blocks.ts": blocks && blocksOf(root, target, blocks),
	});
	return { outDir: target, plugins, css, ...(blocks && { blocks }), installed: packages.map(({ name }) => name) };
}

/**
 * `monti.config.ts`의 플러그인 가운데 관리자 화면(`./admin`)과 스타일(`./admin.css`)을 내보내는 패키지를 찾아 `.monti/admin-plugins.ts`와
 * `.monti/admin.css`를 만든다. 프로젝트에 `monti.blocks.tsx`(또는 `.ts`)가 있으면 `.monti/admin-blocks.ts`도 만든다. `withMonti`와 `monti prepare`가 함께 쓴다.
 */
export async function prepareAdminPlugins(options) {
	const { installed: _installed, ...prepared } = await prepare(options);
	return prepared;
}
