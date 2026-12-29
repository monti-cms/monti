import { createHash } from "node:crypto";
import { MontiError } from "@monti-cms/core";
import type { EntryFileRef } from "./schema.ts";

/** 그대로 경로에 쓸 수 있는 이름. 대소문자를 구분하지 않는 디스크에서도 겹치지 않는다. */
const PLAIN_NAME = /^(?!__)[a-z0-9_-]+$/;

/** 글 파일의 경로: `entries/<컬렉션>/<글 id>/<상태>/<언어>.mdx`. */
const ENTRY_FILE = /^entries\/[^/]+\/[^/]+\/(?:draft|published)\/[^/]+\.mdx$/;

function encodeName(name: string): string {
	if (PLAIN_NAME.test(name)) return name;
	return `__${createHash("sha256").update(name).digest("hex").slice(0, 32)}`;
}

export function entryFilePath({ collection, entryId, state, locale }: Omit<EntryFileRef, "file">): string {
	return `entries/${encodeName(collection)}/${entryId}/${state}/${encodeName(locale)}.mdx`;
}

function assertEntryPath(file: string): void {
	const isEscaping = file.split("/").some((segment) => segment === "." || segment === "..");
	if (!ENTRY_FILE.test(file) || isEscaping || /[\\\0]/.test(file)) {
		throw new MontiError("BAD_REQUEST", "manifest.json의 글 파일 경로가 올바르지 않다");
	}
}

/** 글 파일의 경로가 올바르고, 대소문자를 구분하지 않는 디스크에서 같은 경로나 같은 글 · 언어 · 상태가 두 번 나오지 않는지 확인한다. */
export function assertEntryFiles(refs: readonly EntryFileRef[]): void {
	const seen = new Set<string>();
	for (const { collection, entryId, locale, state, file } of refs) {
		assertEntryPath(file);
		const copy = JSON.stringify([collection, entryId.toLowerCase(), locale, state]);
		const place = file.toLowerCase();
		if (seen.has(place) || seen.has(copy)) throw new MontiError("BAD_REQUEST", "manifest.json에 중복된 글 파일이 있다");
		seen.add(place).add(copy);
	}
}
