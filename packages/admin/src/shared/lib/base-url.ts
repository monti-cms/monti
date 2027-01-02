/** core `resources/keys/base-url.ts`의 사본(기준은 core, `base-url.test.ts`가 지킨다). 브라우저에서 돌도록 `node:net` 없이 계산한다. */
const MAX_URL_LENGTH = 2048;

/** 공개 인터넷의 서버가 쓰지 않는 IPv4 대역: 사설망 · 루프백 · 링크 로컬 · CGNAT · 문서용 · 멀티캐스트 · 예약. */
const RESERVED_IPV4 = [
	"0.0.0.0/8",
	"10.0.0.0/8",
	"100.64.0.0/10",
	"127.0.0.0/8",
	"169.254.0.0/16",
	"172.16.0.0/12",
	"192.0.0.0/24",
	"192.0.2.0/24",
	"192.88.99.0/24",
	"192.168.0.0/16",
	"198.18.0.0/15",
	"198.51.100.0/24",
	"203.0.113.0/24",
	"224.0.0.0/4",
	"240.0.0.0/4",
];

function ipv4Number(address: string): number {
	return address.split(".").reduce((total, part) => total * 256 + Number(part), 0);
}

function isReservedIpv4(address: string): boolean {
	return RESERVED_IPV4.some((range) => {
		const [network, prefix] = range.split("/");
		const size = 2 ** (32 - Number(prefix));
		return Math.floor(ipv4Number(address) / size) === Math.floor(ipv4Number(network) / size);
	});
}

/** 공개 유니캐스트(`2000::/3`)이면서 특수 목적(`2001::/23`) · 문서용(`2001:db8::/32`, `3fff::/20`) · 6to4(`2002::/16`)가 아닌지. */
function isPublicIpv6(address: string): boolean {
	const head = address.split("::")[0].split(":");
	const [first, second] = [head[0], head[1]].map((part) => Number.parseInt(part || "0", 16));
	if (first < 0x2000 || first > 0x3fff || first === 0x2002) return false;
	if (first === 0x2001) return second >= 0x200 && second !== 0xdb8;
	return first !== 0x3fff || second >= 0x1000;
}

/** URL 파서가 풀어 쓴 호스트가 공개 인터넷의 것인지. 이름은 `localhost` · `*.localhost` · `*.local`만 거절한다. */
function isPublicHost(hostname: string): boolean {
	if (hostname.startsWith("[")) return isPublicIpv6(hostname.slice(1, -1));
	const host = hostname.replace(/\.+$/, "");
	if (/^\d+(\.\d+){3}$/.test(host)) return !isReservedIpv4(host);
	return ![".localhost", ".local"].some((suffix) => `.${host}`.endsWith(suffix));
}

/**
 * 키와 함께 저장하는 API 주소. 앞뒤 공백과 끝의 `/`를 뗀 주소를 돌려주고, 자격 증명 · 쿼리 · 해시가 없는 공개 호스트의 `https:` 주소가
 * 아니거나, 포트가 `0`이거나, 정리한 주소가 너무 길면 `undefined`다.
 */
export function normalizeBaseUrl(value: string): string | undefined {
	const text = value.trim();
	if (text.length > MAX_URL_LENGTH || /[\s?#]/.test(text) || !URL.canParse(text)) return undefined;
	const url = new URL(text);
	if (url.protocol !== "https:" || url.username + url.password !== "" || !isPublicHost(url.hostname)) return undefined;
	const normalized = url.href.replace(/\/+$/, "");
	return url.port === "0" || normalized.length > MAX_URL_LENGTH ? undefined : normalized;
}
