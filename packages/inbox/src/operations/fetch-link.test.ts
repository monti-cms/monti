import type { RequestListener } from "node:http";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import type { MontiError } from "@monti-cms/core";
import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf, codesOf } from "../__test__/database";
import { openSite, type Site } from "../__test__/site";
import { html, openTlsWeb, openWeb, PUBLIC_IP, PUBLIC_IPV6, redirect, routes, type Web } from "../__test__/web";
import { fetchPreview } from "../link/fetch";
import { inboxOf } from "../plugin";

let site: Site;
let webs: Web[];

beforeEach(async () => {
	webs = [];
	site = await openSite();
});

afterEach(async () => {
	await Promise.all(webs.map((web) => web.close()));
	await site.close();
});

/** 테스트가 끝나면 닫을 로컬 서버. */
async function opened<T extends Web>(starting: Promise<T>): Promise<T> {
	const web = await starting;
	webs.push(web);
	return web;
}

const page = (head: string, body = "") => `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;

/** 거절된 실행이 던진 오류. 성공하면 테스트를 실패시킨다. */
async function failureOf(run: Promise<unknown>): Promise<MontiError> {
	return run.then(
		() => Promise.reject(new Error("거절되지 않았다")),
		(error: MontiError) => error,
	);
}

/** 사용자에게 보이는 오류 내용. */
const shown = ({ message, details }: MontiError) => `${message} ${JSON.stringify(details)}`;

it("INB-LNK-1 HTML과 XHTML 페이지의 head에서 Open Graph 메타를 우선 추출하고 body 안 가짜 메타는 무시한다", async () => {
	// 닫힌 요소가 많은 head도 끝까지 읽는다.
	const head = `
		${'<link rel="preload" href="/a.js">'.repeat(300)}
		<title>문서 제목</title>
		<meta name="twitter:title" content="트위터 제목">
		<meta name="description" content="기본 설명">
		<meta property="og:title" content="오픈 그래프 &amp; 제목">
		<meta property="og:image" content="/images/cover.png">
		<meta property="og:site_name" content="예제 사이트">`;
	const fake = '<title>가짜</title><meta property="og:description" content="가짜 설명">';
	const described = page(`${head}<meta property="og:description" content="오픈 그래프 설명">`, fake);
	// XML 문법이다: 스스로 닫는 `<script/>` 뒤의 `<title>`도 head의 제목이다.
	const xhtml = `<?xml version="1.0" encoding="UTF-8"?>
		<html xmlns="http://www.w3.org/1999/xhtml">
		<head><script src="a.js"/><title>머리 제목</title></head>
		<body><title>가짜</title><meta property="og:title" content="가짜"/><meta name="description" content="가짜"/></body>
		</html>`;
	const listener = routes({
		"/posts/html": html(described),
		"/posts/xhtml": (_request, response) => {
			response.setHeader("content-type", "application/xhtml+xml").end(xhtml);
		},
	});
	const { network } = await opened(openWeb(listener));

	const fromHtml = await fetchPreview("http://site.test/posts/html", network);
	const fromXhtml = await fetchPreview("http://site.test/posts/xhtml", network);

	// INB-LNK-1.1
	expect(fromHtml).toEqual({
		url: "http://site.test/posts/html",
		title: "오픈 그래프 & 제목",
		description: "오픈 그래프 설명",
		image: "http://site.test/images/cover.png",
		site_name: "예제 사이트",
	});
	// INB-LNK-1.2
	expect(fromXhtml).toEqual({
		url: "http://site.test/posts/xhtml",
		title: "머리 제목",
		description: null,
		image: null,
		site_name: "site.test",
	});
});

it("INB-LNK-2 Open Graph가 없으면 Twitter 카드와 기본 head 메타 순으로 제목·설명·이미지·사이트명을 채운다", async () => {
	const basics = '<TITLE>\n\t기본 제목\n</TITLE><META NAME="Description" CONTENT=" 기본 설명 ">';
	const fake = '<meta property="og:title" content="가짜"><meta property="og:image" content="/fake.png">';
	const twitter = `
		<meta name="twitter:title" content="트위터 제목">
		<meta name="twitter:description" content="트위터 설명">
		<meta name="twitter:image" content="https://cdn.test/card.png">`;
	const { network } = await opened(
		openWeb(
			routes({
				// HTML은 `<body>`나 `<head>` 태그를 생략할 수 있다: 어느 쪽이든 본문의 메타는 보지 않는다.
				"/twitter": html(`<!DOCTYPE html><html><head>${basics}${twitter}</head><p>본문</p>${fake}`),
				"/basic": html(`<!DOCTYPE html>${basics}<body>${fake}</body>`),
			}),
		),
	);

	const fromTwitter = await fetchPreview("http://site.test/twitter", network);
	const fromBasics = await fetchPreview("http://site.test/basic", network);

	// INB-LNK-2.1
	expect(fromTwitter).toEqual({
		url: "http://site.test/twitter",
		title: "트위터 제목",
		description: "트위터 설명",
		image: "https://cdn.test/card.png",
		site_name: "site.test",
	});
	// INB-LNK-2.2
	expect(fromBasics).toEqual({
		url: "http://site.test/basic",
		title: "기본 제목",
		description: "기본 설명",
		image: null,
		site_name: "site.test",
	});
});

it("INB-LNK-3 리다이렉트는 상대 주소를 포함해 최대 3회까지 따라가고 최종 주소 기준으로 이미지와 사이트명을 계산한다", async () => {
	const listener = routes({
		"/a/start": redirect("next?step=2"),
		"/a/next": redirect("/b/third"),
		"/b/third": redirect("http://final.test/posts/last"),
		"/posts/last": html(page('<title>마지막</title><meta property="og:image" content="cover.png">')),
	});
	const { network } = await opened(openWeb(listener));

	const link = await fetchPreview("http://start.test/a/start", network);

	// INB-LNK-3.1
	expect(link.url).toBe("http://final.test/posts/last");
	// INB-LNK-3.2
	expect(link).toMatchObject({ image: "http://final.test/posts/cover.png", site_name: "final.test", title: "마지막" });
});

it("INB-LNK-4 HTML이 아닌 응답은 본문을 파싱하지 않고 최종 주소와 호스트명만 돌려준다", async () => {
	const { network } = await opened(
		openWeb((_request, response) => {
			response.setHeader("content-type", "application/json").end("<title>가짜</title>");
		}),
	);

	const link = await fetchPreview("http://api.test/data", network);

	// INB-LNK-4.1
	expect(link).toEqual({
		url: "http://api.test/data",
		title: null,
		description: null,
		image: null,
		site_name: "api.test",
	});
});

it("INB-LNK-5 허용되지 않은 스킴·자격 증명 포함·제어 문자·길이 초과 주소는 요청을 보내지 않고 거절한다", async () => {
	const base = "http://example.com/";
	const urls = [
		"javascript:alert(1)",
		"file:///etc/passwd",
		"ftp://example.com",
		Object.assign(new URL(base), { username: "user", password: "pass" }).href,
		"http://exa\tmple.com/",
		base.padEnd(2049, "a"),
	];

	const { network } = await opened(openWeb(html(page("<title>응답</title>"))));
	// 리다이렉트로도 받는 주소들은 입력 검사 없이도 거절한다. 제어 문자는 URL 파서가 지우므로 입력에서만 거절한다.
	const guarded = urls.filter((url) => !url.includes("\t"));

	const codes = await codesOf([
		...urls.map((url) => () => site.inbox.fetchLink({ url })),
		...guarded.map((url) => () => fetchPreview(url, network)),
	]);

	// INB-LNK-5.1
	expect(codes).toEqual(codes.map(() => "BAD_REQUEST"));
});

it("INB-LNK-6 루프백·사설망·링크 로컬·CGNAT·미지정·멀티캐스트·예약 IP와 사설 IP가 섞인 DNS 응답은 연결 전에 차단한다", async () => {
	const web = await opened(openWeb(html(page("<title>내부</title>"))));
	const unsafeAnswers = [
		[PUBLIC_IP, "10.0.0.1"],
		["2606:4700:abcd:abcd:abcd:abcd:12.12.12.12%scope0"],
		["2606:4700:abcd:abcd:abcd:abcd:123.123.123.123%scope0"],
	];
	const local = [`http://localhost:${web.port}/`, "http://localhost/"];
	const urls = [
		`http://127.0.0.1:${web.port}/`,
		"http://10.0.0.1/",
		"http://172.16.0.1/",
		"http://192.168.1.1/",
		"http://169.254.169.254/latest/meta-data/",
		"http://100.64.0.1/",
		"http://0.0.0.0/",
		"http://224.0.0.1/",
		"http://[::]/",
		"http://[::1]/",
		"http://[fc00::1]/",
		"http://[fe80::1]/",
		"http://[ff02::1]/",
		"http://[::ffff:127.0.0.1]/",
		"http://[::ffff:93.184.216.34]/",
	];

	const codes = await codesOf([
		...[...urls, ...local].map((url) => () => site.inbox.fetchLink({ url })),
		// IP 주소들을 연결을 세는 커넥터로도 조회해, 연결에 실패해서가 아니라 연결하기 전에 거절하는지 본다.
		...urls.map((url) => () => fetchPreview(url, web.network)),
		...unsafeAnswers.map(
			(addresses) => () => fetchPreview("http://mixed.test/", { ...web.network, resolve: async () => addresses }),
		),
	]);

	// INB-LNK-6.1
	expect(codes).toEqual(codes.map(() => "BAD_REQUEST"));
	// INB-LNK-6.2
	expect({ accepted: web.accepted(), connected: web.connected }).toEqual({ accepted: 0, connected: [] });
});

it("INB-LNK-7 사설망 리다이렉트와 DNS 재바인딩을 막고 각 홉에서 검증된 IP로 원래 Host와 TLS SNI를 유지해 연결한다", async () => {
	const inward = await opened(openWeb(redirect("http://127.0.0.1/?secret=tok")));
	const publicIps = [
		PUBLIC_IPV6,
		"2606:4700:abcd:abcd:abcd:abcd:123.123.123.123",
		"2606:4700:abcd:abcd:abcd:abcd:1.12.12.12%scope0",
	];
	let answers: string[][] = [];
	const hosts: (string | undefined)[] = [];
	const rebinding = await opened(
		openWeb(
			(request, response) => {
				hosts.push(request.headers.host);
				html(page("<title>공개 글</title>"))(request, response);
			},
			async () => answers.shift() ?? [],
		),
	);
	let served = 0;
	const secure = await opened(
		openTlsWeb("secure.test", (request, response) => {
			served += 1;
			html(page("<title>가로챈 글</title>"))(request, response);
		}),
	);

	const refused = await failureOf(fetchPreview("http://start.test/", inward.network));
	const pinned = [];
	for (const address of publicIps) {
		answers = [[address], ["127.0.0.1"]];
		pinned.push(await fetchPreview("http://rebind.test:8080/", rebinding.network));
	}
	const untrusted = await codeOf(fetchPreview("https://secure.test/", secure.network));

	// INB-LNK-7.1
	expect({
		code: refused.code,
		connected: inward.connected,
		leaked: ["127.0.0.1", "secret=tok"].filter((secret) => shown(refused).includes(secret)),
	}).toEqual({ code: "BAD_REQUEST", connected: [`${PUBLIC_IP} 80`], leaked: [] });
	// INB-LNK-7.2
	expect({ titles: pinned.map((link) => link.title), connected: rebinding.connected, hosts }).toEqual({
		titles: publicIps.map(() => "공개 글"),
		connected: publicIps.map((address) => `${address} 8080`),
		hosts: publicIps.map(() => "rebind.test:8080"),
	});
	// INB-LNK-7.3
	expect({ untrusted, connected: secure.connected, names: secure.names, served }).toEqual({
		untrusted: "BAD_REQUEST",
		connected: [`${PUBLIC_IP} 443`],
		names: ["secure.test"],
		served: 0,
	});
});

it("INB-LNK-8 리다이렉트 4회 이상·Location 누락·실패 HTTP 상태·연결 실패는 내부 정보를 숨기고 거절한다", async () => {
	const content = page("<title>내용</title>");
	const listener = routes({
		"/1": redirect("/2"),
		"/2": redirect("/3"),
		"/3": redirect("/4"),
		"/4": redirect("/5"),
		"/5": html(content),
		// 없는 `Location`을 글자로 읽으면 닿는 주소.
		"/undefined": html(content),
		"/nowhere": (request, response) => {
			response.statusCode = 302;
			html(content)(request, response);
		},
		"/broken": (request, response) => {
			response.statusCode = 500;
			response.setHeader("location", "/5");
			html(content)(request, response);
		},
		"/closed": (request) => {
			request.socket.destroy();
		},
	});
	const { network } = await opened(openWeb(listener));

	const errors: MontiError[] = [];
	for (const path of ["/1", "/nowhere", "/broken", "/closed"]) {
		errors.push(await failureOf(fetchPreview(`http://site.test${path}`, network)));
	}

	// INB-LNK-8.1
	expect(errors.map((error) => error.code)).toEqual(errors.map(() => "BAD_REQUEST"));
	// INB-LNK-8.2
	expect(errors.map(shown).filter((text) => /127\.0\.0\.1|93\.184|\bat\s|\.ts\b|node:/.test(text))).toEqual([]);
});

it("INB-LNK-9 여러 홉에 걸친 전체 응답 시간이 5초를 넘으면 중단하고 거절한다", async () => {
	const late =
		(listener: RequestListener): RequestListener =>
		(request, response) => {
			setTimeout(() => listener(request, response), 2800);
		};
	const { network } = await opened(
		openWeb(routes({ "/first": late(redirect("/second")), "/second": late(html(page("<title>늦은 글</title>"))) })),
	);

	const code = await codeOf(fetchPreview("http://slow.test/first", network));

	// INB-LNK-9.1
	expect(code).toBe("BAD_REQUEST");
});

it("INB-LNK-10 `</head>`에서 읽기를 조기 중단하고 압축 해제 후 `<head>`가 2 MiB까지는 허용하며 넘으면 거절한다", async () => {
	const limit = 2 * 1024 * 1024;
	const exactHead = (bytes: number) => {
		const prefix = "<!doctype html><html><head><title>size</title>";
		const suffix = "</head>";
		return Buffer.from(`${prefix}${" ".repeat(bytes - prefix.length - suffix.length)}${suffix}`);
	};
	const unclosedHead = (bytes: number) =>
		Buffer.from("<!doctype html><html><head><title>size</title>".padEnd(bytes, " "));
	const largeBody = Buffer.from(`${page("<title>size</title>")}${"x".repeat(limit + 64_000)}`);
	const over = unclosedHead(limit + 1);
	const encoded =
		(encoding: string, body: Buffer): RequestListener =>
		(_request, response) => {
			response.writeHead(200, { "content-type": "text/html", "content-encoding": encoding }).end(body);
		};
	const small = exactHead(1024);
	const { network } = await opened(
		openWeb(
			routes({
				"/exact": html(exactHead(limit).toString()),
				"/large-body": html(largeBody.toString()),
				"/small/gzip": encoded("gzip", gzipSync(small)),
				"/small/deflate": encoded("deflate", deflateSync(small)),
				"/small/br": encoded("br", brotliCompressSync(small)),
				"/over/identity": html(over.toString()),
				"/over/gzip": encoded("gzip", gzipSync(over)),
				"/over/deflate": encoded("deflate", deflateSync(over)),
				"/over/br": encoded("br", brotliCompressSync(over)),
			}),
		),
	);
	const titleAt = async (path: string) => (await fetchPreview(`http://site.test${path}`, network)).title;

	// 작은 압축 응답과 큰 본문은 읽는다: 초과 응답 거절의 까닭이 압축이나 `</head>` 이후 본문이 아님을 함께 보인다.
	const titles = [];
	for (const path of ["/exact", "/large-body", "/small/gzip", "/small/deflate", "/small/br"]) {
		titles.push(await titleAt(path));
	}
	const codes = await codesOf(
		["identity", "gzip", "deflate", "br"].map((encoding) => () => titleAt(`/over/${encoding}`)),
	);

	// INB-LNK-10.1
	expect(titles).toEqual(["size", "size", "size", "size", "size"]);
	// INB-LNK-10.2
	expect(codes).toEqual(codes.map(() => "BAD_REQUEST"));
});

it("INB-LNK-11 추출한 이미지 주소가 허용되지 않은 스킴이나 길이 상한을 넘으면 버리고 나머지 메타만 돌려준다", async () => {
	const images = ["javascript:alert(1)", "data:image/png;base64,AA", "https://cdn.test/".padEnd(2049, "a")];
	const { network } = await opened(
		openWeb((request, response) => {
			const image = images[Number(request.url?.slice(1))];
			const head = `<meta property="og:title" content="제목"><meta property="og:image" content="${image}">`;
			html(page(head))(request, response);
		}),
	);

	const links = [];
	for (const index of images.keys()) links.push(await fetchPreview(`http://site.test/${index}`, network));

	// INB-LNK-11.1
	expect(links.map(({ title, image }) => ({ title, image }))).toEqual(
		images.map(() => ({ title: "제목", image: null })),
	);
});

it("INB-LNK-12 링크 미리보기와 승격은 작업 명세에 각각 외부 효과와 쓰기로 등록된다", async () => {
	const kinds = Object.fromEntries(site.monti.spec().map(({ name, kind }) => [name, kind]));
	const hasFetchLink = (client: object) => "fetchLink" in Object(Reflect.get(client, "inbox"));
	const exposed = [
		hasFetchLink(site.monti),
		await site.monti.transaction(async (tx) => hasFetchLink(tx) || "fetchLink" in inboxOf(tx)),
		await site.monti.dryRun(async (tx) => hasFetchLink(tx) || "fetchLink" in inboxOf(tx)),
	];

	// INB-LNK-12.1
	expect({ fetchLink: kinds["inbox.fetchLink"], promote: kinds["inbox.promote"] }).toEqual({
		fetchLink: "effect",
		promote: "write",
	});
	// INB-LNK-12.2
	expect(exposed).toEqual([true, false, false]);
});
