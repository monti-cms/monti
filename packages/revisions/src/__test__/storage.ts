import type { StorageAdapter } from "@monti-cms/core";

interface FileInfo {
	mime: string;
	size: number;
}

/** 테스트용 메모리 저장소: `startUpload`가 발급한 키를 `seed`로 올린 뒤 `media.create`를 통과시킨다. */
export function createMemoryStorage(): StorageAdapter & { seed: (key: string, info: FileInfo) => void } {
	const files = new Map<string, FileInfo>();
	return {
		seed(key, info) {
			files.set(key, info);
		},
		async ticket(key, info) {
			return { url: `memory://upload/${key}`, headers: { "content-type": info.mime } };
		},
		async stat(key) {
			return files.get(key) ?? null;
		},
		url(key) {
			return `memory://${key}`;
		},
		async remove(key) {
			files.delete(key);
		},
	};
}
