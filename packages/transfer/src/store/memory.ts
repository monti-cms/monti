import { MontiError } from "@monti-cms/core";
import type { ReadFileOptions, TransferSource, TransferTarget } from "../types";
import { assertMaxBytes, normalizePath } from "./path";

const encoder = new TextEncoder();

/** 문자열이나 버퍼를 저장소 내부용 새 `Uint8Array` 사본으로 복사한다. */
function copyBytes(data: Uint8Array | string): Uint8Array {
	return typeof data === "string" ? encoder.encode(data) : Uint8Array.from(data);
}

/** 메모리 기반 `TransferTarget & TransferSource`. 입출력 버퍼는 매번 복사해 외부 변이로부터 격리한다. */
export function memoryStore(initial?: Readonly<Record<string, Uint8Array | string>>): TransferTarget & TransferSource {
	const files = new Map<string, Uint8Array>();
	if (initial !== undefined) {
		for (const [key, value] of Object.entries(initial)) {
			files.set(normalizePath(key), copyBytes(value));
		}
	}
	async function write(path: string, data: Uint8Array | string): Promise<void> {
		files.set(normalizePath(path), copyBytes(data));
	}
	async function list(): Promise<string[]> {
		return [...files.keys()].sort();
	}
	async function read(path: string, options?: ReadFileOptions): Promise<Uint8Array | null> {
		const normalized = normalizePath(path);
		const limit = options?.maxBytes === undefined ? undefined : assertMaxBytes(options.maxBytes);
		const stored = files.get(normalized);
		if (stored === undefined) return null;
		if (limit !== undefined && stored.byteLength > limit) {
			throw new MontiError("BAD_REQUEST", `파일 크기가 상한(${limit}바이트)을 넘는다: ${normalized}`);
		}
		return Uint8Array.from(stored);
	}
	return { write, list, read };
}
