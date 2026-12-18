import { romanize } from "es-hangul";

/** 제목에서 core가 받는 주소(영문 소문자 · 숫자 · `-`)를 만든다. 한글은 로마자로 바꾼다. 만들 글자가 없으면 null이다. */
export function slugFromTitle(title: string): string | null {
	// NFKD는 한글도 낱자로 풀므로 로마자로 바꾼 다음에 악센트를 뗀다.
	const plain = romanize(title.normalize("NFC")).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
	return plain.match(/[a-z0-9]+/g)?.join("-") ?? null;
}
