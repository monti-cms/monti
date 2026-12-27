import { Readable } from "node:stream";
import { isAllowedType, isFileKey, isInlineType } from "@/lib/files/policy";
import { localFiles, openStored, type StoredFile, type StoreFailure, storeUpload } from "@/lib/files/storage";
import { verifiedTicket } from "@/lib/files/ticket";
import config from "@/monti.config";

// 미디어 파일의 주소. `GET`은 누구에게나 파일을 내주고, `PUT`은 관리자가 발급받은 서명된 주소로 온 파일 하나만 받는다.

interface Context {
	params: Promise<{ key: string }>;
}

const FAILURES: Record<StoreFailure, number> = { spent: 409, "wrong-size": 400 };

/** 미디어를 이 폴더에 두는 사이트인지. 저장소를 끄거나 다른 것으로 바꾸면 이 주소는 닫힌다. */
const isOpen = config.storage === localFiles;

function refuse(status: number): Response {
	return new Response(null, { status, headers: { "cache-control": "no-store" } });
}

/** 저장된 형식만 믿는다. 이미지가 아니면 내려받게 하고, 어떤 파일도 이 사이트의 출처로 스크립트를 실행하지 못하게 막는다. */
function headersOf({ mime, size }: StoredFile): Record<string, string> {
	return {
		"content-type": isAllowedType(mime) ? mime : "application/octet-stream",
		"content-length": String(size),
		"content-disposition": isInlineType(mime) ? "inline" : "attachment",
		"content-security-policy": "default-src 'none'; sandbox",
		"x-content-type-options": "nosniff",
		// 키 하나의 파일은 바뀌지 않는다. 교체하면 새 키를 쓴다.
		"cache-control": "public, max-age=31536000, immutable",
	};
}

async function serve({ params }: Context, withBody: boolean): Promise<Response> {
	const { key } = await params;
	const stored = isOpen && isFileKey(key) ? await openStored(key) : null;
	if (stored === null) return refuse(404);
	const headers = headersOf(stored);
	if (!withBody) {
		await stored.handle.close();
		return new Response(null, { headers });
	}
	const body = Readable.toWeb(stored.handle.createReadStream()) as ReadableStream<Uint8Array>;
	return new Response(body, { headers });
}

export function GET(_request: Request, context: Context): Promise<Response> {
	return serve(context, true);
}

export function HEAD(_request: Request, context: Context): Promise<Response> {
	return serve(context, false);
}

export async function PUT(request: Request, { params }: Context): Promise<Response> {
	const { key } = await params;
	if (!isOpen || !isFileKey(key)) return refuse(404);
	const ticket = verifiedTicket(key, new URL(request.url).searchParams);
	if (ticket === null) return refuse(403);
	if (request.headers.get("content-type") !== ticket.mime) return refuse(415);
	if (Number(request.headers.get("content-length") ?? 0) > ticket.size) return refuse(413);
	if (request.body === null) return refuse(400);
	const failure = await storeUpload(ticket, request.body);
	return failure === null ? new Response(null, { status: 201 }) : refuse(FAILURES[failure]);
}
