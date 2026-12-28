import { readFileSync, statSync } from "node:fs";
import path from "node:path";

const PACKAGE_NAME = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;

/** npm 패키지 이름으로 쓸 수 있는지. 경로를 벗어나거나 생성 파일의 문자열을 끊는 글자는 여기서 걸린다. */
export function isPackageName(name) {
	return typeof name === "string" && PACKAGE_NAME.test(name);
}

function isFile(file) {
	return statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
}

/** `from`에서 위로 올라가며 `node_modules`에서 찾은 패키지 폴더. `./package.json`을 내보내지 않는 패키지도 찾도록 파일로 찾는다. */
export function findPackage(name, from) {
	const dir = path.join(from, "node_modules", name);
	if (isFile(path.join(dir, "package.json"))) return dir;
	const parent = path.dirname(from);
	return parent === from ? undefined : findPackage(name, parent);
}

/** Node가 거절하는 경로 칸: `.`과 `..`(`%2e`로 적은 것도), `node_modules`. */
const INVALID_SEGMENT = /^(?:(?:\.|%2e){1,2}|node_modules)$/i;

/** 패키지 안의 파일을 가리키는 `./` 경로인지. */
function isPackagePath(target) {
	return (
		typeof target === "string" &&
		target.startsWith("./") &&
		!target
			.slice(2)
			.split(/[\\/]/)
			.some((segment) => INVALID_SEGMENT.test(segment))
	);
}

/**
 * Node의 규칙(`PACKAGE_TARGET_RESOLVE`)대로 고른 경로. `null`은 막혔거나 잘못된 대상이라 뒤의 조건을 보지 않는 것이고, `undefined`는 맞는
 * 조건이 없어 뒤의 조건을 마저 보는 것이다. 배열은 쓸 수 있는 첫 경로를 고르며, 막히거나 잘못된 것은 건너뛴다.
 */
function targetOf(target, conditions) {
	if (Array.isArray(target)) {
		const found = target.map((item) => targetOf(item, conditions));
		const isUnmatched = found.length > 0 && found.every((item) => item === undefined);
		return found.find((item) => typeof item === "string") ?? (isUnmatched ? undefined : null);
	}
	if (target === null || typeof target !== "object") return isPackagePath(target) ? target : null;
	for (const [condition, value] of Object.entries(target)) {
		if (!conditions.includes(condition)) continue;
		const found = targetOf(value, conditions);
		if (found !== undefined) return found;
	}
	return undefined;
}

/** 패키지가 `package.json`의 `exports`에 적은 `subpath`의 대상. */
function exportOf(packageDir, subpath) {
	const { exports } = JSON.parse(readFileSync(path.join(packageDir, "package.json"), "utf8"));
	return Object(exports)[subpath];
}

/** 패키지가 `subpath`(`./admin` 등)를 이 조건들로 내보내고 그 파일이 실제로 있는지. */
export function hasExport(packageDir, subpath, conditions) {
	const target = targetOf(exportOf(packageDir, subpath), conditions);
	return typeof target === "string" && isFile(path.join(packageDir, target));
}

function isMapping(target) {
	return typeof target === "object" && target !== null && !Array.isArray(target);
}

/** Tailwind가 CSS의 `@import`를 풀 때 보는 조건 `style`과 `default`로 고른 대상. 고른 객체 안에 맞는 조건이 없으면 뒤의 조건을 마저 본다. */
function styleTargetOf(mapping) {
	for (const [condition, value] of Object.entries(mapping)) {
		if (condition !== "style" && condition !== "default") continue;
		const found = isMapping(value) ? styleTargetOf(value) : value;
		if (found !== undefined) return found;
	}
	return undefined;
}

/** 대상이 가리키는 CSS 경로를 적힌 순서로. 배열에 든 `null` 같은 값은 그대로 남기고, 배열 속 배열은 Tailwind처럼 건너뛴다. */
function stylePathsOf(target) {
	const chosen = isMapping(target) ? styleTargetOf(target) : target;
	if (typeof chosen === "string") return [chosen];
	if (!Array.isArray(chosen)) return [];
	return chosen.flatMap((item) => {
		if (Array.isArray(item)) return [];
		return isMapping(item) ? stylePathsOf(item) : [item];
	});
}

/**
 * Tailwind 4.3.3이 이 패키지의 `subpath` 스타일을 찾는지. Tailwind의 해석기(`enhanced-resolve`)는 Node와 다르다: 배열에 글도 객체도 아닌 값이나
 * `/`로 끝나는 경로가 하나라도 있으면 통째로 실패하고, 파일이 없으면 `.css`를 붙인 것과 폴더의 `index.css`를 찾는다.
 */
export function hasStyle(packageDir, subpath) {
	const paths = stylePathsOf(exportOf(packageDir, subpath));
	if (paths.some((item) => typeof item !== "string" || item.endsWith("/"))) return false;
	const target = paths.find(isPackagePath);
	if (target === undefined) return false;
	return [target, `${target}.css`, `${target}/index.css`].some((file) => isFile(path.join(packageDir, file)));
}
