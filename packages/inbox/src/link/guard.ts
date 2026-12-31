import { BlockList, isIP } from "node:net";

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

/** 공개 인터넷의 서버가 쓰지 않는 IPv4 대역(IANA 특수 목적 주소): 사설망·루프백·링크 로컬·CGNAT·문서용·멀티캐스트·예약. */
const RESERVED_IPV4: readonly [network: string, prefix: number][] = [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
];

/**
 * 공개 유니캐스트(`2000::/3`) 가운데 막는 대역: 특수 목적(Teredo 포함)과 6to4, 문서용. 다른 IPv6 대역은 모두 막으므로 루프백·사설망·
 * 링크 로컬·멀티캐스트와 IPv4를 품은 주소(`::ffff:0:0/96`, `64:ff9b::/96`)는 여기에 적지 않는다.
 */
const RESERVED_IPV6: readonly [network: string, prefix: number][] = [
	["2001::", 23],
	["2001:db8::", 32],
	["2002::", 16],
	["3fff::", 20],
];

function blockListOf(ranges: readonly [string, number][], family: "ipv4" | "ipv6"): BlockList {
	const list = new BlockList();
	for (const [network, prefix] of ranges) list.addSubnet(network, prefix, family);
	return list;
}

const reservedIpv4 = blockListOf(RESERVED_IPV4, "ipv4");
const reservedIpv6 = blockListOf(RESERVED_IPV6, "ipv6");
const globalIpv6 = blockListOf([["2000::", 3]], "ipv6");

/** 공개 인터넷의 IP인지. IP가 아닌 글자도 거절한다. */
function isPublicIp(address: string): boolean {
	if (isIP(address) === 4) return !reservedIpv4.check(address, "ipv4");
	if (isIP(address) !== 6) return false;
	return globalIpv6.check(address, "ipv6") && !reservedIpv6.check(address, "ipv6");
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
