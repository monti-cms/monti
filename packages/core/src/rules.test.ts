import { expect, it } from "vitest";
import { isPublicIpLiteral, normalizeKeyBaseUrl } from "./rules";

const publicIps = [
	"1.0.0.0",
	"9.255.255.255",
	"11.0.0.0",
	"100.63.255.255",
	"100.128.0.0",
	"126.255.255.255",
	"128.0.0.0",
	"169.253.255.255",
	"169.255.0.0",
	"172.15.255.255",
	"172.32.0.0",
	"191.255.255.255",
	"192.0.1.0",
	"192.0.1.255",
	"192.0.3.0",
	"192.88.98.255",
	"192.88.100.0",
	"192.167.255.255",
	"192.169.0.0",
	"198.17.255.255",
	"198.20.0.0",
	"198.51.99.255",
	"198.51.101.0",
	"203.0.112.255",
	"203.0.114.0",
	"223.255.255.255",
	"8.8.8.8",
	"2000::",
	"2000:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
	"2001:200::",
	"2001:db7:ffff:ffff:ffff:ffff:ffff:ffff",
	"2001:db9::",
	"2001:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
	"2003::",
	"3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
	"3fff:1000::",
	"3fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
	"2606:4700:4700::1111",
];

const reservedIps = [
	"0.0.0.0",
	"0.255.255.255",
	"10.0.0.0",
	"10.255.255.255",
	"100.64.0.0",
	"100.127.255.255",
	"127.0.0.0",
	"127.255.255.255",
	"169.254.0.0",
	"169.254.255.255",
	"172.16.0.0",
	"172.31.255.255",
	"192.0.0.0",
	"192.0.0.255",
	"192.0.2.0",
	"192.0.2.255",
	"192.88.99.0",
	"192.88.99.255",
	"192.168.0.0",
	"192.168.255.255",
	"198.18.0.0",
	"198.19.255.255",
	"198.51.100.0",
	"198.51.100.255",
	"203.0.113.0",
	"203.0.113.255",
	"224.0.0.0",
	"239.255.255.255",
	"240.0.0.0",
	"255.255.255.255",
	"1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
	"2001::",
	"2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff",
	"2001:db8::",
	"2001:db8:ffff:ffff:ffff:ffff:ffff:ffff",
	"2002::",
	"2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
	"3fff::",
	"3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff",
	"4000::",
	"::",
	"::1",
	"fc00::1",
	"fe80::1",
	"ff02::1",
	"64:ff9b::808:808",
];

const invalidIps = [
	"",
	"localhost",
	"notlocal.example",
	"08.8.8.8",
	"8.8.8.8.",
	"256.1.1.1",
	"0x08080808",
	"134744072",
	"8.8.8",
	"[2606:4700::1111]",
	"2606:4700::1111%eth0",
	"2606:::1111",
	"2001:4860::008.8.8.8",
	" 8.8.8.8",
	"8.8.8.8\n",
	"2606:4700::1111\n",
];

const ACCEPTED = {
	" https://api.moonshot.ai/v1/ ": "https://api.moonshot.ai/v1",
	"HTTPS://API.Moonshot.AI": "https://api.moonshot.ai",
	"https://llm.example.com:8443/v1//": "https://llm.example.com:8443/v1",
	"https://8.8.8.8/v1": "https://8.8.8.8/v1",
	"https://[2606:4700:4700::1111]/v1": "https://[2606:4700:4700::1111]/v1",
	"https://notlocal/v1": "https://notlocal/v1",
	"https://api.moonshot.ai:/v1": "https://api.moonshot.ai/v1",
	"https://api.moonshot.ai:65535/한글": "https://api.moonshot.ai:65535/%ED%95%9C%EA%B8%80",
	// 정리한 주소가 꼭 2,048자다.
	[`https://api.moonshot.ai/${"가".repeat(224)}${"a".repeat(8)}`]: `https://api.moonshot.ai/${"%EA%B0%80".repeat(224)}${"a".repeat(8)}`,
};

const PRIVATE_HOSTS = [
	...["0.0.0.0", "10.1.2.3", "100.64.0.1", "100.127.255.255", "127.0.0.1", "169.254.169.254", "172.16.0.1"],
	...["172.31.255.255", "192.0.0.1", "192.0.2.1", "192.88.99.1", "192.168.0.1", "198.18.0.1", "198.19.255.255"],
	...["198.51.100.1", "203.0.113.1", "224.0.0.1", "239.255.255.255", "240.0.0.1", "255.255.255.255"],
	...["0x7f.1", "2130706433", "017700000001", "127.0.0.1.", "%31%32%37.0.0.1"],
	...["[::]", "[::1]", "[::ffff:127.0.0.1]", "[::ffff:8.8.8.8]", "[64:ff9b::a00:1]", "[fd00::1]", "[fe80::1]"],
	...["[ff02::1]", "[100::1]", "[2001::1]", "[2001:1ff::1]", "[2001:db8::1]", "[2002:a00:1::]", "[3fff::1]"],
	...["localhost", "api.localhost", "localhost.", "printer.local", "LOCALHOST"],
];

const REJECTED = [
	...["", "   ", "api.moonshot.ai/v1", "http://api.moonshot.ai/v1", "ftp://api.moonshot.ai", "https://"],
	...["https://user@api.moonshot.ai", "https://:pass@api.moonshot.ai"],
	...["https://api.moonshot.ai/v1?key=1", "https://api.moonshot.ai/v1?", "https://api.moonshot.ai/v1#"],
	...["https://api.moonshot.ai/v 1", "https://api.moonshot.ai/\nv1", `https://api.moonshot.ai/${"a".repeat(2048)}`],
	...["https://api.moonshot.ai:0/v1", "https://api.moonshot.ai:000", "https://api.moonshot.ai:65536/v1"],
	...[`https://api.moonshot.ai/${"가".repeat(260)}`, `https://api.moonshot.ai/${"가".repeat(224)}${"a".repeat(9)}`],
	...PRIVATE_HOSTS.map((host) => `https://${host}/v1`),
];

it("KEY-URL-10 서버와 브라우저가 같은 공개 IP 분류 및 키 주소 정리 규칙을 사용한다", () => {
	// KEY-URL-10.1
	expect({ allowed: publicIps.map(isPublicIpLiteral), denied: reservedIps.map(isPublicIpLiteral) }).toEqual({
		allowed: publicIps.map(() => true),
		denied: reservedIps.map(() => false),
	});
	// KEY-URL-10.2
	expect(
		[
			...invalidIps,
			"::ffff:8.8.8.8",
			"2001:db8::8.8.8.8",
			"2001:4860::8.8.8.8",
			"2001:4860:0:0:0:0:8.8.8.8",
			"2606:4700:0:0:0:0:0:1111",
			"2606:4700:abcd:abcd:abcd:abcd:123.123.123.123",
		].map(isPublicIpLiteral),
	).toEqual([...invalidIps.map(() => false), false, false, true, true, true, true]);
	// KEY-URL-10.3
	expect([Object.keys(ACCEPTED).map(normalizeKeyBaseUrl), Object.values(ACCEPTED).map(normalizeKeyBaseUrl)]).toEqual([
		Object.values(ACCEPTED),
		Object.values(ACCEPTED),
	]);
	// KEY-URL-10.4
	expect(REJECTED.filter((url) => normalizeKeyBaseUrl(url) !== undefined)).toEqual([]);
});
