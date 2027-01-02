/** 키 API 주소를 정리하기 전후에 사용하는 길이 상한. */
const MAX_KEY_BASE_URL_LENGTH = 2048;

/** 공개 인터넷의 서버가 쓰지 않는 IPv4 특수 목적·예약 대역. */
const RESERVED_IPV4: readonly [string, number][] = [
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

function ipv4Number(address: string): number {
	return address.split(".").reduce((total, part) => total * 256 + Number(part), 0);
}

function isIpv4(address: string): boolean {
	return (
		/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(address) &&
		address.split(".").every((part) => Number(part) <= 255)
	);
}

function isPublicIpv4(address: string): boolean {
	const value = ipv4Number(address);
	return !RESERVED_IPV4.some(([network, prefix]) => {
		const size = 2 ** (32 - prefix);
		return Math.floor(value / size) === Math.floor(ipv4Number(network) / size);
	});
}

/** 올바른 IPv6 리터럴을 URL 파서로 정리한 뒤 공개 유니캐스트와 기존 특수 목적 대역을 견준다. */
function isPublicIpv6(address: string): boolean {
	if (address.length > 45 || !address.includes(":") || !/^[0-9a-f:.]+$/i.test(address)) return false;
	const url = `http://[${address}]/`;
	if (!URL.canParse(url)) return false;
	const canonical = new URL(url).hostname.slice(1, -1);
	const [first, second] = canonical.split("::")[0].split(":");
	const high = Number.parseInt(first || "0", 16);
	const next = Number.parseInt(second || "0", 16);
	if (high < 0x2000 || high > 0x3fff || high === 0x2002) return false;
	if (high === 0x2001) return next >= 0x200 && next !== 0xdb8;
	return high !== 0x3fff || next >= 0x1000;
}

/** 범위 표기·scope·대괄호 없는 엄격한 IP 리터럴만 판정한다. DNS 조회 또는 연결 검증을 대신하지 않는다. */
export function isPublicIpLiteral(address: string): boolean {
	if (address !== address.trim()) return false;
	return isIpv4(address) ? isPublicIpv4(address) : isPublicIpv6(address);
}

/** URL 파서가 풀어 쓴 호스트의 저장 시점 검증. 이름이 가리키는 실제 IP는 요청 시 서버가 확인한다. */
function isPublicKeyHost(hostname: string): boolean {
	if (hostname.startsWith("[")) return isPublicIpLiteral(hostname.slice(1, -1));
	const host = hostname.replace(/\.+$/, "");
	if (/^\d+(\.\d+){3}$/.test(host)) return isPublicIpLiteral(host);
	return ![".localhost", ".local"].some((suffix) => `.${host}`.endsWith(suffix));
}

/** 저장형 API 키 주소를 정리한다. 브라우저와 서버 저장 검증이 같은 규칙을 사용한다. */
export function normalizeKeyBaseUrl(value: string): string | undefined {
	const text = value.trim();
	if (text.length > MAX_KEY_BASE_URL_LENGTH || /[\s?#]/.test(text) || !URL.canParse(text)) return undefined;
	const url = new URL(text);
	if (url.protocol !== "https:" || url.username + url.password !== "" || !isPublicKeyHost(url.hostname))
		return undefined;
	const normalized = url.href.replace(/\/+$/, "");
	return url.port === "0" || normalized.length > MAX_KEY_BASE_URL_LENGTH ? undefined : normalized;
}

/** 코어에서 방문자에게 보이는 콘텐츠·구조를 바꿀 수 있는 작업. 그 밖의 리소스는 호출자가 정책을 결정한다. */
export function changesPublicContent({ operation, input }: { operation: string; input: unknown }): boolean | undefined {
	if (operation === "entries.update") return Object(input).folder_id !== undefined;
	const resource = operation.split(".")[0];
	if (!["entries", "folders", "media", "trash", "schema", "config"].includes(resource)) return undefined;
	return !CONTENT_ADMIN_ONLY.has(operation);
}

const CONTENT_ADMIN_ONLY = new Set([
	"entries.create",
	"entries.duplicate",
	"entries.addLocale",
	"folders.create",
	"folders.update",
	"media.create",
]);

/** 본문 블록의 예약 미디어 참조 속성. 중복을 유지하고 문자열 ID를 정규화한다. 서버와 화면은 같은 참조 규칙을 쓴다. */
export function mediaReferenceIds(attrs: unknown): string[] {
	if (typeof attrs !== "object" || attrs === null || Array.isArray(attrs)) return [];
	const { mediaId, mediaIds } = attrs as Record<string, unknown>;
	const ids: string[] = [];
	if (typeof mediaId === "string") ids.push(mediaId.toLowerCase());
	if (Array.isArray(mediaIds)) {
		for (const id of mediaIds) if (typeof id === "string") ids.push(id.toLowerCase());
	}
	return ids;
}

/** 업로드 허가의 공개 거절 상세. 공급자 응답·입력 원문·서명값은 포함하지 않는다. */
export type UploadRejectionDetails =
	| { reason: "upload_mime_not_allowed" }
	| { reason: "upload_size_out_of_range"; min_bytes: number; max_bytes: number };

function positiveBytes(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** 브라우저가 신뢰할 수 있는 정해진 상세만 읽어 새 객체로 반환한다. 알 수 없는 오류는 일반 실패로 남긴다. */
export function readUploadRejectionDetails(details: unknown): UploadRejectionDetails | undefined {
	if (details === null || typeof details !== "object" || Array.isArray(details)) return undefined;
	try {
		const fields = Object.getOwnPropertyDescriptors(details);
		const reason = fields.reason?.value;
		const keys = Reflect.ownKeys(fields);
		if (reason === "upload_mime_not_allowed" && keys.length === 1) return { reason };
		const min = fields.min_bytes?.value;
		const max = fields.max_bytes?.value;
		if (
			reason === "upload_size_out_of_range" &&
			keys.length === 3 &&
			positiveBytes(min) &&
			positiveBytes(max) &&
			min <= max
		) {
			return { reason, min_bytes: min, max_bytes: max };
		}
	} catch {
		// 임의 어댑터가 준 검사할 수 없는 객체도 상세 없이 처리한다.
	}
	return undefined;
}
