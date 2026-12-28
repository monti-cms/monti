import { closeSync, constants, fstatSync, openSync, readFileSync, statSync } from "node:fs";
import { constants as os } from "node:os";
import path from "node:path";

const PACKAGE_NAME = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;

/** npm 패키지 이름으로 쓸 수 있는지. 경로를 벗어나거나 생성 파일의 문자열을 끊는 글자는 여기서 걸린다. */
export function isPackageName(name) {
	return typeof name === "string" && PACKAGE_NAME.test(name);
}

/** 읽을 수 있는 길에 있는 파일인지. 돌고 도는 링크나 권한 때문에 볼 수 없으면 Node와 Tailwind처럼 없는 것으로 본다. */
function isFile(file) {
	try {
		return statSync(file).isFile();
	} catch {
		return false;
	}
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

/** 이름 있는 파이프를 열어도 멈추지 않는다. Windows에는 없는 값이다. */
const READ = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);
/** 소켓처럼 열 수 없는 특수 파일을 열 때의 오류 번호. macOS의 `EOPNOTSUPP`는 Node가 이름을 몰라 `code`로는 알아볼 수 없다. */
const SPECIAL_ERRNOS = new Set([-os.errno.ENXIO, -os.errno.EOPNOTSUPP]);

function openManifest(file) {
	try {
		return openSync(file, READ);
	} catch (error) {
		if (SPECIAL_ERRNOS.has(error.errno)) throw new SyntaxError(`일반 파일이 아니다: ${file}`);
		throw error;
	}
}

/**
 * 폴더 `dir`의 `package.json`의 내용. 깨졌거나 파이프 · 소켓 같은 특수 파일이면 `SyntaxError`를, 없거나 폴더이거나 볼 수 없으면 `code`가 있는 파일
 * 시스템 오류를 던진다. 확인한 것과 읽는 것이 같은 파일이도록 한 번만 연다.
 */
function readManifest(dir) {
	const file = path.join(dir, "package.json");
	const fd = openManifest(file);
	try {
		const found = fstatSync(fd);
		if (!found.isFile() && !found.isDirectory()) throw new SyntaxError(`일반 파일이 아니다: ${file}`);
		// 폴더면 여기서 `EISDIR`이 난다.
		return JSON.parse(readFileSync(fd, "utf8"));
	} finally {
		closeSync(fd);
	}
}

/** 패키지가 `subpath`(`./admin` 등)를 그 이름 그대로 이 조건들로 내보내고 그 파일이 실제로 있는지. */
export function hasExport(packageDir, subpath, conditions) {
	const target = targetOf(Object(Object(readManifest(packageDir)).exports)[subpath], conditions);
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

/** `exports`의 키 가운데 `subpath`에 맞는 것: 똑같은 키, 없으면 `*` 앞이 가장 긴 패턴(같으면 더 긴 키), 그것도 없으면 `./`. */
function styleKeyOf(exports, subpath) {
	const keys = Object.keys(exports);
	// 잘못된 키가 하나라도 있으면 Tailwind는 통째로 실패한다.
	if (keys.some((key) => key !== "." && !key.startsWith("./"))) return undefined;
	const prefixLength = (key) => key.indexOf("*");
	const [pattern] = keys
		.filter((key) => {
			const [prefix, suffix, ...others] = key.split("*");
			const isPattern = suffix !== undefined && others.length === 0;
			return isPattern && key.length <= subpath.length && subpath.startsWith(prefix) && subpath.endsWith(suffix);
		})
		.sort((a, b) => prefixLength(b) - prefixLength(a) || b.length - a.length);
	return [subpath, pattern, "./"].find((key) => keys.includes(key));
}

/** 패턴 `key`에서 `*`가 `subpath`의 어느 글을 가리키는지. */
function starOf(key, subpath) {
	const [prefix, suffix] = key.split("*");
	return subpath.slice(prefix.length, subpath.length - suffix.length);
}

/** 폴더 `dir`이나 그 위의 가장 가까운 `package.json`이 있는 폴더와 그 내용. 깨졌으면 던지고, 없거나 볼 수 없으면 Tailwind처럼 더 위를 본다. */
function nearestManifest(dir) {
	try {
		return { root: dir, manifest: readManifest(dir) };
	} catch (error) {
		// 파일 시스템 오류에만 `code`가 있다.
		if (error.code === undefined) throw error;
	}
	const parent = path.dirname(dir);
	return parent === dir ? undefined : nearestManifest(parent);
}

/** 폴더 `dir`의 `package.json`이 `style`로 가리키는 경로. 내용이 객체가 아니면 Tailwind처럼 실패하도록 던진다. */
function mainStyleOf(dir) {
	const nearest = nearestManifest(dir);
	if (nearest?.root !== dir) return undefined;
	if (Object(nearest.manifest) !== nearest.manifest) throw new SyntaxError(`package.json이 객체가 아니다: ${dir}`);
	const { style } = nearest.manifest;
	return typeof style === "string" && !["", ".", "./"].includes(style) ? path.join(dir, style) : undefined;
}

/**
 * Tailwind가 `file`에서 스타일을 찾는지: 그 파일, `.css`를 붙인 파일(`/`로 끝나면 이 둘은 보지 않는다), 폴더의 `style`이 가리키는 것, 끝내 없으면
 * 거쳐 온 폴더의 `index`. 같은 경로로 되돌아오면 `index`가 있어도 실패한다. 다만 폴더가 저 자신을 `/`까지 붙여(`././`) 가리키면 `style`이 없는
 * 것과 같다. 지나는 길의 `package.json`이 JSON이 아니면 던진다.
 */
function hasStyleFile(file) {
	const folders = [];
	const seen = new Set();
	for (let next = file; next !== undefined; next = mainStyleOf(folders.at(-1))) {
		nearestManifest(path.dirname(next));
		const isFolder = next.endsWith(path.sep);
		if (!isFolder && (isFile(next) || isFile(`${next}.css`))) return true;
		if (seen.has(next)) return false;
		seen.add(next);
		const dir = path.resolve(next);
		if (dir === folders.at(-1)) break;
		folders.push(dir);
	}
	return folders.some((dir) => isFile(path.join(dir, "index")) || isFile(path.join(dir, "index.css")));
}

/** `run`이 읽은 `package.json`이 깨져 있으면 거짓이다. */
function isTrueWithValidJson(run) {
	try {
		return run();
	} catch (error) {
		if (error instanceof SyntaxError) return false;
		throw error;
	}
}

/**
 * Tailwind 4.3.3이 이 패키지의 `subpath` 스타일을 찾는지. Tailwind의 해석기(`enhanced-resolve`)는 Node와 다르다: 배열에 글도 객체도 아닌 값이나
 * 키와 맞지 않게 `/`로 끝나는 경로가 하나라도 있으면 통째로 실패하고, 파일이 없으면 확장자와 폴더의 대표 스타일까지 찾는다.
 */
export function hasStyle(packageDir, subpath) {
	const exports = Object(Object(readManifest(packageDir)).exports);
	const key = styleKeyOf(exports, subpath);
	if (key === undefined) return false;
	const isFolder = key.endsWith("/");
	const paths = stylePathsOf(exports[key]);
	if (paths.some((item) => typeof item !== "string" || item.endsWith("/") !== isFolder)) return false;
	const fill = (item) => {
		if (isFolder) return item + subpath.slice(key.length);
		return key.includes("*") ? item.replaceAll("*", () => starOf(key, subpath)) : item;
	};
	const target = paths.map(fill).find(isPackagePath);
	if (target === undefined) return false;
	// 대상 폴더의 `package.json`이 깨진 플러그인 하나 때문에 다른 플러그인까지 멈추지 않게 한다. Tailwind도 이런 스타일은 찾지 못한다.
	return isTrueWithValidJson(() => hasStyleFile(path.join(packageDir, target)));
}
