import { lstat, mkdir, readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { MontiError } from "@monti-cms/core";
import type { ReadFileOptions, TransferSource, TransferTarget } from "../types";
import { assertMaxBytes, normalizePath } from "./path";

/** `error`가 Node 파일 미존재(`ENOENT`)인지. */
function isNotFound(error: unknown): boolean {
	return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "ENOENT";
}

/** `target`이 `rootReal` 안(또는 그 자체)인지 검사하고, 벗어나면 `BAD_REQUEST`를 던진다. */
function assertInside(rootReal: string, targetReal: string, relPath: string): void {
	const prefix = rootReal.endsWith(path.sep) ? rootReal : `${rootReal}${path.sep}`;
	if (targetReal !== rootReal && !targetReal.startsWith(prefix)) {
		throw new MontiError("BAD_REQUEST", `기준 디렉터리 밖으로 벗어나는 경로다: "${relPath}"`);
	}
}

/** 심볼릭 링크가 `rootReal` 밖을 가리키는지 확인하고 실제 경로를 돌려준다(대상이 깨진 링크여도 거절). */
async function checkLinkTarget(rootReal: string, fullPath: string, relPath: string): Promise<string> {
	let resolved: string;
	try {
		resolved = await realpath(fullPath);
	} catch {
		throw new MontiError("BAD_REQUEST", `기준 디렉터리 밖이나 잘못된 심볼릭 링크다: "${relPath}"`);
	}
	assertInside(rootReal, resolved, relPath);
	return resolved;
}

/** `relPath`의 모든 경로 세그먼트를 따라가며 이미 존재하는 심볼릭 링크가 `rootReal` 밖을 가리키지 않는지 확인한다. */
async function checkPathSegments(rootReal: string, relPath: string): Promise<string> {
	let current = rootReal;
	for (const segment of relPath.split("/")) {
		current = path.join(current, segment);
		try {
			const info = await lstat(current);
			if (info.isSymbolicLink()) await checkLinkTarget(rootReal, current, relPath);
		} catch (error) {
			if (isNotFound(error)) return path.join(rootReal, ...relPath.split("/"));
			throw error;
		}
	}
	return current;
}

/** `dir` 아래 일반 파일들의 상대 경로를 수집하며, 기준 디렉터리 밖 이탈과 심볼릭 링크 순환을 차단한다. */
async function collectFiles(
	rootReal: string,
	dir: string,
	prefix: string,
	out: string[],
	visited: Set<string>,
): Promise<void> {
	const entries = await readdir(dir);
	for (const name of entries) {
		const rel = prefix === "" ? name : `${prefix}/${name}`;
		const full = path.join(dir, name);
		const info = await lstat(full);
		if (info.isSymbolicLink()) {
			const resolved = await checkLinkTarget(rootReal, full, rel);
			const target = await stat(resolved);
			if (target.isDirectory()) {
				if (visited.has(resolved)) throw new MontiError("BAD_REQUEST", `디렉터리 심볼릭 링크에 순환이 있다: "${rel}"`);
				visited.add(resolved);
				await collectFiles(rootReal, resolved, rel, out, visited);
			} else if (target.isFile()) {
				out.push(rel);
			}
		} else if (info.isDirectory()) {
			visited.add(await realpath(full));
			await collectFiles(rootReal, full, rel, out, visited);
		} else if (info.isFile()) {
			out.push(rel);
		}
	}
}

/** 로컬 디렉터리에 파일을 쓰는 `TransferTarget`. 상위 폴더를 자동 생성하며 심볼릭 링크 이탈을 차단한다. */
export function dirTarget(rootDir: string): TransferTarget {
	async function write(relPath: string, data: Uint8Array | string): Promise<void> {
		const normalized = normalizePath(relPath);
		await mkdir(rootDir, { recursive: true });
		const rootReal = await realpath(rootDir);
		const full = await checkPathSegments(rootReal, normalized);
		await mkdir(path.dirname(full), { recursive: true });
		const parentReal = await realpath(path.dirname(full));
		assertInside(rootReal, parentReal, normalized);
		await writeFile(full, data);
	}
	return { write };
}

/** 로컬 디렉터리에서 파일을 읽는 `TransferSource`. 심볼릭 링크 이탈과 `maxBytes` 초과 읽기를 사전에 차단한다. */
export function dirSource(rootDir: string): TransferSource {
	async function list(): Promise<string[]> {
		const rootReal = await realpath(rootDir);
		const files: string[] = [];
		await collectFiles(rootReal, rootReal, "", files, new Set([rootReal]));
		return files.sort();
	}
	async function read(relPath: string, options?: ReadFileOptions): Promise<Uint8Array | null> {
		const normalized = normalizePath(relPath);
		const limit = options?.maxBytes === undefined ? undefined : assertMaxBytes(options.maxBytes);
		const rootReal = await realpath(rootDir);
		const full = await checkPathSegments(rootReal, normalized);
		return readSafeFile(rootReal, full, normalized, limit);
	}
	return { list, read };
}

async function readSafeFile(
	rootReal: string,
	full: string,
	relPath: string,
	limit: number | undefined,
): Promise<Uint8Array | null> {
	let targetReal: string;
	try {
		targetReal = await realpath(full);
	} catch (error) {
		if (isNotFound(error)) return null;
		throw error;
	}
	assertInside(rootReal, targetReal, relPath);
	const info = await stat(targetReal);
	if (!info.isFile()) return null;
	if (limit !== undefined && info.size > limit) {
		throw new MontiError("BAD_REQUEST", `파일 크기가 상한(${limit}바이트)을 넘는다: ${relPath}`);
	}
	return new Uint8Array(await readFile(targetReal));
}
