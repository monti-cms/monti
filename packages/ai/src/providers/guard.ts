import { BlockList, isIP } from "node:net";

/** core가 저장하는 `base_url`의 최대 글자 수. */
const MAX_URL_LENGTH = 2048;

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
 * 공개 유니캐스트(`2000::/3`) 가운데 막는 대역: 특수 목적(Teredo 포함)과 문서용, 6to4. 다른 IPv6 대역은 모두 막으므로 루프백·사설망·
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
