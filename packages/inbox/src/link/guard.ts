import { isIP } from "node:net";
import { isPublicIpLiteral } from "@monti-cms/core/rules";

/** 주소에 담을 수 있는 최대 글자 수. */
export const MAX_URL_LENGTH = 2048;

function hasControl(value: string): boolean {
	return [...value].some((character) => character <= "\u001f" || character === "\u007f");
}

/**
 * 길이 상한 안의 `http:`·`https:` 절대 주소인지. URL 파서는 탭·줄바꿈을 지우고 읽으므로 제어 문자(U+0000~U+001F, U+007F)는 받은
 * 글자 그대로에서 찾는다.
 */
export function isHttpUrl(url: string): boolean {
	return url.length <= MAX_URL_LENGTH && !hasControl(url) && /^https?:\/\//i.test(url) && URL.canParse(url);
}

/** Node가 검증한 IP의 scope만 숫자 분류에서 제외한다. 실제 접속 주소는 바꾸지 않는다. */
function isPublicIp(address: string): boolean {
	return isIP(address) !== 0 && isPublicIpLiteral(address.split("%", 1)[0]);
}

/** 이름을 IP로 바꾸는 DNS 조회. */
export type Resolve = (hostname: string) => Promise<string[]>;

/** `url`의 호스트. IPv6 주소를 감싼 대괄호는 뗀다. */
export function hostOf(url: URL): string {
	return url.hostname.replace(/^\[|\]$/g, "");
}

/**
 * 요청을 보낼 주소를 해석한다. 리다이렉트는 상대 주소일 수 있어 `base`를 기준으로 읽는다. 사용자 자격 증명이 든 주소와
 * `isHttpUrl`이 아닌 주소는 던진다.
 */
export function targetOf(address: string, base?: URL): URL {
	if (hasControl(address)) throw new Error("제어 문자가 든 주소다");
	const url = new URL(address, base);
	if (!isHttpUrl(url.href)) throw new Error("http 또는 https 주소가 아니다");
	if (url.username + url.password !== "") throw new Error("자격 증명이 든 주소다");
	return url;
}

/**
 * `url`에 연결할 IP 하나. 호스트가 가리키는 IP가 하나라도 공개 IP가 아니면 던진다. 부르는 쪽은 돌려받은 IP로만 연결해, 그사이
 * DNS 응답이 바뀌어도 검증하지 않은 IP에 닿지 않게 한다.
 */
export async function publicAddressOf(url: URL, resolve: Resolve): Promise<string> {
	const host = hostOf(url);
	const addresses = isIP(host) === 0 ? await resolve(host) : [host];
	const [first] = addresses;
	if (first === undefined || !addresses.every(isPublicIp)) throw new Error("공개 IP가 아닌 호스트다");
	return first;
}
