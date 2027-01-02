import { expect, it } from "vitest";
import { normalizeBaseUrl as coreNormalizeBaseUrl } from "../../../../core/src/resources/keys/base-url.ts";
import { normalizeBaseUrl } from "./base-url.ts";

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

/** 거절과 허용의 경계에 선 주소들. 기대값을 적지 않고 core와 같은지만 본다. */
const EDGES = ["100.63.255.255", "100.128.0.0", "172.15.255.255", "172.32.0.0", "198.17.0.1", "198.20.0.1", "223.1.1.1"]
	.concat(["[2001:200::1]", "[2001:db7::1]", "[2003::1]", "[3ffe::1]", "[3fff:1000::1]", "[4000::1]", "[1fff::1]"])
	.concat(["[2001:0:1:2:3:4:5:6]", "[2a00:1:2:3:4:5:6:7]", "1.2.3.4.5", "xn--9q8h.local.example", "a_b.example"])
	.map((host) => `https://${host}/v1`);

it("공개 https 주소는 앞뒤 공백과 끝의 /를 떼어 돌려준다", () => {
	expect(Object.keys(ACCEPTED).map(normalizeBaseUrl)).toEqual(Object.values(ACCEPTED));
});

it("돌려준 주소를 다시 넣으면 그대로 돌려준다", () => {
	expect(Object.values(ACCEPTED).map(normalizeBaseUrl)).toEqual(Object.values(ACCEPTED));
});

it("https가 아니거나 자격 증명 · 쿼리 · 해시 · 로컬 호스트가 들어 있는 주소는 거절한다", () => {
	expect(REJECTED.filter((url) => normalizeBaseUrl(url) !== undefined)).toEqual([]);
});

it("모든 주소의 판정이 core와 같다", () => {
	const urls = [...Object.keys(ACCEPTED), ...REJECTED, ...EDGES];
	expect(urls.map(normalizeBaseUrl)).toEqual(urls.map(coreNormalizeBaseUrl));
});
