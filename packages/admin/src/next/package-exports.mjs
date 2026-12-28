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

/** Node의 규칙대로 조건을 적힌 순서로 보아 고른 경로. 맞는 조건이 `null`이면 막힌 것이라 뒤의 조건을 보지 않는다. */
function targetOf(target, conditions) {
	if (target === null || typeof target !== "object") return target;
	for (const [condition, value] of Object.entries(target)) {
		if (!conditions.includes(condition)) continue;
		const found = targetOf(value, conditions);
		if (found !== undefined) return found;
	}
	return undefined;
}

/** 패키지가 `subpath`(`./admin` 등)를 이 조건들로 내보내고 그 파일이 실제로 있는지. */
export function hasExport(packageDir, subpath, conditions) {
	const { exports } = JSON.parse(readFileSync(path.join(packageDir, "package.json"), "utf8"));
	const target = targetOf(Object(exports)[subpath], conditions);
	return typeof target === "string" && target.startsWith("./") && isFile(path.join(packageDir, target));
}
