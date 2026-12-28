import { constants } from "node:fs";
import { type FileHandle, mkdir, open, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageAdapter } from "@monti-cms/core";
import { assertAcceptable, assertFileKey } from "./policy";
import { type UploadTicket, uploadUrl } from "./ticket";

// 파일 하나는 폴더 바로 아래에서 이름을 바꾸며 한 방향으로만 나아간다. 이름 바꾸기는 한 요청만 성공하므로 이것이 허가의 상태다.
//
//   <키>.ticket   업로드를 허가했고 아직 쓰지 않았다
//   <키>.part     허가를 쓴 요청 하나가 받는 중이다
//   <키>          다 받았다
//
// `<키>.type`은 허가할 때 적는 그 파일의 형식이다. 지우기는 같은 순서로 셋을 모두 지운다. 그래서 지운 뒤에는 서명이 아직 유효해도 쓸
// 허가가 없고, 받는 중이던 요청은 마지막 이름을 바꾸지 못한다. 상태가 디스크에 있어 서버를 다시 띄워도 같다.

/** 미디어 파일을 두는 폴더. */
function rootDir(): string {
	return path.resolve(/* turbopackIgnore: true */ process.env.MONTI_FILES || ".monti/files");
}

/** `key`의 파일 경로. 키가 UUID라 늘 저장 폴더 바로 아래다. */
function fileOf(key: string): string {
	assertFileKey(key);
	return path.join(rootDir(), key);
}

function hasCode(error: unknown, ...codes: string[]): boolean {
	return codes.includes(String(Object(error).code));
}

/** 읽으려고 연 일반 파일과 그 크기. 없거나, 폴더 밖을 가리킬 수 있는 심볼릭 링크면 `null`이다. */
async function openFile(file: string): Promise<{ handle: FileHandle; size: number } | null> {
	try {
		const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
		const stats = await handle.stat();
		if (stats.isFile()) return { handle, size: stats.size };
		await handle.close();
		return null;
	} catch (error) {
		if (hasCode(error, "ENOENT", "ELOOP")) return null;
		throw error;
	}
}

/** 저장된 파일: 다 쓰고 나면 `handle`을 닫아야 한다. */
export interface StoredFile {
	handle: FileHandle;
	mime: string;
	size: number;
}

/** `key`의 파일을 연다. 없으면 `null`이다. */
export async function openStored(key: string): Promise<StoredFile | null> {
	const file = fileOf(key);
	const type = await openFile(`${file}.type`);
	if (type === null) return null;
	const mime = await type.handle.readFile("utf8").finally(() => type.handle.close());
	const stored = await openFile(file);
	return stored && { ...stored, mime };
}

/** 올리기를 거절한 이유: 허가를 이미 썼거나 지웠거나, 받은 크기가 허가와 다르다. */
export type StoreFailure = "spent" | "wrong-size";

/** `body`를 끝까지 `handle`에 쓴다. 허가한 `size`를 넘는 순간 그만두고, 정확히 `size`바이트일 때만 `true`다. */
async function writeBody(handle: FileHandle, body: ReadableStream<Uint8Array>, size: number): Promise<boolean> {
	let written = 0;
	for await (const chunk of body) {
		written += chunk.byteLength;
		if (written > size) return false;
		await handle.writeFile(chunk);
	}
	return written === size;
}

/** 이름을 바꾼다. 바꿀 파일이 없으면(다른 요청이 먼저 바꿨거나 지웠으면) `false`다. */
async function moved(from: string, to: string): Promise<boolean> {
	try {
		await rename(from, to);
		return true;
	} catch (error) {
		if (hasCode(error, "ENOENT")) return false;
		throw error;
	}
}

/** 이미 있는 `part`에 `body`를 쓴다. 새로 만들지 않으므로, 그사이 지워졌으면 `"spent"`다. */
async function receive(part: string, body: ReadableStream<Uint8Array>, size: number): Promise<StoreFailure | null> {
	let handle: FileHandle;
	try {
		handle = await open(part, constants.O_WRONLY | constants.O_NOFOLLOW);
	} catch (error) {
		if (hasCode(error, "ENOENT")) return "spent";
		throw error;
	}
	const complete = await writeBody(handle, body, size).finally(() => handle.close());
	return complete ? null : "wrong-size";
}

/**
 * 허가받은 파일을 저장한다. 허가는 한 번만 쓴다: 받다가 실패해도 되돌리지 않으므로 다시 올리려면 새 허가를 받는다. 되돌리면 그사이
 * 지운 허가가 살아날 수 있다.
 */
export async function storeUpload(
	{ key, size }: UploadTicket,
	body: ReadableStream<Uint8Array>,
): Promise<StoreFailure | null> {
	const file = fileOf(key);
	const part = `${file}.part`;
	if (!(await moved(`${file}.ticket`, part))) return "spent";
	let stored = false;
	try {
		const failure = await receive(part, body, size);
		if (failure !== null) return failure;
		stored = await moved(part, file);
		return stored ? null : "spent";
	} finally {
		if (!stored) await rm(part, { force: true });
	}
}

async function ticket(key: string, info: { mime: string; size: number }) {
	const file = fileOf(key);
	assertAcceptable(info);
	const address = uploadUrl(key, info);
	await mkdir(rootDir(), { recursive: true });
	await writeFile(`${file}.type`, info.mime, { flag: "wx" });
	try {
		await writeFile(`${file}.ticket`, "", { flag: "wx" });
	} catch (error) {
		// 허가 없이 형식만 남기지 않는다.
		await rm(`${file}.type`, { force: true });
		throw error;
	}
	return { url: address, headers: { "content-type": info.mime } };
}

async function stat(key: string) {
	const stored = await openStored(key);
	if (stored === null) return null;
	await stored.handle.close();
	return { mime: stored.mime, size: stored.size };
}

function url(key: string): string {
	assertFileKey(key);
	return `/media/${key}`;
}

/** 파일과 아직 쓰지 않은 허가를 지운다. 이미 없으면 성공이고, 권한 같은 다른 오류는 던진다. 순서는 파일이 나아가는 순서다. */
async function remove(key: string): Promise<void> {
	const file = fileOf(key);
	for (const name of [`${file}.ticket`, `${file}.part`, file, `${file}.type`]) await rm(name, { force: true });
}

/** 미디어 파일을 이 컴퓨터의 폴더(`MONTI_FILES`, 기본 `.monti/files`)에 두는 저장소. `app/media/[key]/route.ts`가 받고 내준다. */
export const localFiles: StorageAdapter = { ticket, stat, url, remove };
