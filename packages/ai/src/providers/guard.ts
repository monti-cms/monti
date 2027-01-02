import { isIP } from "node:net";
import { isPublicIpLiteral } from "@monti-cms/core/rules";

/** core가 저장하는 `base_url`의 최대 글자 수. */
const MAX_URL_LENGTH = 2048;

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
 * `baseUrl`을 요청 경로를 붙일 모양(끝의 `/` 없음)으로 돌려준다. 자격 증명·쿼리·해시가 없는 `https:` 주소가 아니거나, 호스트가 공개
 * IP가 아닌 IP거나, 포트가 `0`이거나, 주소가 너무 길면 `undefined`다. 이름이 가리키는 IP는 요청할 때 `publicAddressesOf`로 확인한다.
 */
export function safeBaseUrl(baseUrl: string): string | undefined {
	if (baseUrl.length > MAX_URL_LENGTH || /[\s?#]/.test(baseUrl) || !URL.canParse(baseUrl)) return undefined;
	const url = new URL(baseUrl);
	if (url.protocol !== "https:" || url.username + url.password !== "") return undefined;
	const host = hostOf(url);
	if (isIP(host) !== 0 && !isPublicIp(host)) return undefined;
	const normalized = url.href.replace(/\/+$/, "");
	return url.port === "0" || normalized.length > MAX_URL_LENGTH ? undefined : normalized;
}

/**
 * `url`의 호스트가 가리키는 IP들. 하나라도 공개 IP가 아니면 던진다. 부르는 쪽은 돌려받은 IP로만 연결해, 그사이 DNS 응답이 바뀌어도
 * 검증하지 않은 IP에 닿지 않게 한다.
 */
export async function publicAddressesOf(url: URL, resolve: Resolve): Promise<string[]> {
	const host = hostOf(url);
	const addresses = isIP(host) === 0 ? await resolve(host) : [host];
	if (addresses.length === 0 || !addresses.every(isPublicIp)) throw new Error("공개 IP가 아닌 호스트입니다");
	return addresses;
}
