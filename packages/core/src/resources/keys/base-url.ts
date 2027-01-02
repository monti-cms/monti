import { BlockList, isIP } from "node:net";

/** 주소에 담을 수 있는 최대 글자 수. 한글 경로처럼 정리하면서 길어지는 주소가 있어, 정리한 주소도 이 길이를 넘을 수 없다. */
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

/** 이 서버나 같은 네트워크를 가리키는 이름인지: `localhost`, `*.localhost`, `*.local`. */
function isLocalName(host: string): boolean {
	return [".localhost", ".local"].some((suffix) => `.${host}`.endsWith(suffix));
}

/** 공개 인터넷의 호스트로 볼 수 있는지. IP는 공개 대역만, 이름은 로컬 이름이 아니면 받는다(이름이 가리키는 IP는 보지 않는다). */
function isPublicHost(hostname: string): boolean {
	const host = hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "");
	if (isIP(host) === 4) return !reservedIpv4.check(host, "ipv4");
	if (isIP(host) === 6) return globalIpv6.check(host, "ipv6") && !reservedIpv6.check(host, "ipv6");
	return !isLocalName(host);
}

/**
 * 키와 함께 저장하는 API 주소. 앞뒤 공백과 끝의 `/`를 뗀 주소를 돌려주고, 자격 증명·쿼리·해시가 없는 공개 호스트의 `https:`
 * 주소가 아니거나 포트가 `0`이면 `undefined`다. 호스트는 URL 파서가 풀어 쓴 값(`0x7f.1` → `127.0.0.1`)으로 본다. 돌려준 주소를
 * 다시 넣으면 그대로 나온다.
 */
export function normalizeBaseUrl(value: string): string | undefined {
	const text = value.trim();
	if (text.length > MAX_URL_LENGTH || /[\s?#]/.test(text) || !URL.canParse(text)) return undefined;
	const url = new URL(text);
	if (url.protocol !== "https:" || url.username + url.password !== "" || !isPublicHost(url.hostname)) return undefined;
	const normalized = url.href.replace(/\/+$/, "");
	return url.port === "0" || normalized.length > MAX_URL_LENGTH ? undefined : normalized;
}
