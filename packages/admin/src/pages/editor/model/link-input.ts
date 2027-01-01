import { isSafeUrl } from "../../../shared/lib/safe-url.ts";

/** `example.dev` · `sub.example.dev:8080/docs?q=1`처럼 점으로 나뉜 도메인으로 시작하는 주소. 끝 이름은 글자로만 된 두 자 이상이다. */
const DOMAIN = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?::\d{1,5})?(?:[/?#].*)?$/u;

/** 입력한 링크 주소를 저장할 모양으로 다듬는다. 도메인만 적으면 `https://`를 붙이고, 위험하거나 주소가 아니면 `null`이다. */
export function normalizeLinkInput(raw: string): string | null {
	const typed = raw.trim();
	if (/\s/.test(typed)) return null;
	if (isSafeUrl(typed)) return typed;
	const completed = `https://${typed}`;
	return DOMAIN.test(typed) && isSafeUrl(completed) ? completed : null;
}

/** 붙여넣은 글이 `https://`로 시작하는 주소 하나면 그 주소다. `v1.2` 같은 글을 링크로 잘못 보지 않게 도메인만 적힌 것은 받지 않는다. */
export function pastedLink(text: string): string | null {
	return /^https?:\/\//i.test(text.trim()) ? normalizeLinkInput(text) : null;
}
