import { constants } from "node:fs";
import { access, type FileHandle, mkdir, open, rename, rm } from "node:fs/promises";
import path from "node:path";
import { MontiError, type StorageAdapter } from "@monti-cms/core";
import { assertAcceptable, isFileKey } from "./policy";
import { type UploadTicket, uploadUrl } from "./ticket";

// 파일 하나는 폴더 바로 아래의 `<키>`이고, 그 형식은 `<키>.type`에 있다. 받는 중인 파일은 `<키>.part`다.

/** 미디어 파일을 두는 폴더. */
function rootDir(): string {
	return path.resolve(/* turbopackIgnore: true */ process.env.MONTI_FILES || ".monti/files");
}

/** `key`의 파일 경로. 키가 UUID라 늘 저장 폴더 바로 아래다. */
function fileOf(key: string): string {
	if (!isFileKey(key)) throw new MontiError("BAD_REQUEST", "올바른 파일 키가 아니다");
	return path.join(rootDir(), key);
}

function hasCode(error: unknown, ...codes: string[]): boolean {
	return codes.includes(String(Object(error).code));
}

/** 읽으려고 연 일반 파일. 없거나, 폴더 밖을 가리킬 수 있는 심볼릭 링크면 `null`이다. */
async function openFile(file: string): Promise<FileHandle | null> {
	try {
		const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
		if ((await handle.stat()).isFile()) return handle;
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
	const mime = await type.readFile("utf8").finally(() => type.close());
	const handle = await openFile(file);
	return handle === null ? null : { handle, mime, size: (await handle.stat()).size };
}

/** 올리기를 거절한 이유: 이미 파일이 있거나, 받은 크기가 허가와 다르다. */
export type StoreFailure = "taken" | "wrong-size";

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

async function exists(file: string): Promise<boolean> {
	try {
		await access(file);
		return true;
	} catch (error) {
		if (hasCode(error, "ENOENT")) return false;
		throw error;
	}
}

/**
 * 허가받은 파일을 저장한다. `<키>.part`를 새로 만든 요청만 쓰고, 다 받은 뒤에 이름을 바꾼다. 그래서 같은 허가를 다시 쓰거나 두 번
 * 겹쳐 보내도 이미 있는 파일을 덮어쓰지 못하고, 받다 만 파일은 보이지 않는다.
 */
export async function storeUpload(
	{ key, mime, size }: UploadTicket,
	body: ReadableStream<Uint8Array>,
): Promise<StoreFailure | null> {
	const file = fileOf(key);
	const part = `${file}.part`;
	await mkdir(rootDir(), { recursive: true });
	let handle: FileHandle;
	try {
		handle = await open(part, "wx");
	} catch (error) {
		if (hasCode(error, "EEXIST")) return "taken";
		throw error;
	}
	try {
		if (await exists(file)) return "taken";
		if (!(await writeBody(handle, body, size))) return "wrong-size";
		await writeType(file, mime);
		await rename(part, file);
		return null;
	} finally {
		await handle.close();
		await rm(part, { force: true });
	}
}

async function writeType(file: string, mime: string): Promise<void> {
	await rm(`${file}.type`, { force: true });
	const handle = await open(`${file}.type`, "wx");
	await handle.writeFile(mime).finally(() => handle.close());
}

async function ticket(key: string, info: { mime: string; size: number }) {
	assertAcceptable(info);
	return { url: uploadUrl(key, info), headers: { "content-type": info.mime } };
}

async function stat(key: string) {
	const stored = await openStored(key);
	if (stored === null) return null;
	await stored.handle.close();
	return { mime: stored.mime, size: stored.size };
}

function url(key: string): string {
	return `/media/${key}`;
}

/** 파일을 지운다. 이미 없으면 성공이고, 권한 같은 다른 오류는 던진다. */
async function remove(key: string): Promise<void> {
	const file = fileOf(key);
	for (const name of [file, `${file}.type`, `${file}.part`]) await rm(name, { force: true });
}

/** 미디어 파일을 이 컴퓨터의 폴더(`MONTI_FILES`, 기본 `.monti/files`)에 두는 저장소. `app/media/[key]/route.ts`가 받고 내준다. */
export const localFiles: StorageAdapter = { ticket, stat, url, remove };
