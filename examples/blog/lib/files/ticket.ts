import { createHmac, timingSafeEqual } from "node:crypto";
import { MontiError } from "@monti-cms/core";

/** 업로드 허가가 유효한 시간. */
const TICKET_MS = 10 * 60 * 1000;

/** 서명에 쓰는 `MONTI_SECRET`의 최소 길이. */
const MIN_SECRET_LENGTH = 32;

/** 업로드 허가: 이 키에, 이 형식과 크기의 파일 하나를, 이 시각까지. */
export interface UploadTicket {
	key: string;
	mime: string;
	size: number;
	expires: number;
}

/** 서명 비밀값. 없거나 짧으면 `undefined`이고, 그때는 허가를 발급하지도 받지도 않는다. */
function secretOf(): string | undefined {
	const secret = process.env.MONTI_SECRET ?? "";
	return secret.length >= MIN_SECRET_LENGTH ? secret : undefined;
}

/** 허가의 모든 값을 묶은 서명. 첫 칸은 같은 비밀값을 쓰는 다른 서명과 섞이지 않게 하는 용도 이름이다. */
function signatureOf(secret: string, { key, mime, size, expires }: UploadTicket): Buffer {
	const text = JSON.stringify(["monti-blog-upload", key, mime, size, expires]);
	return createHmac("sha256", secret).update(text).digest();
}

/** 파일을 올릴 서명된 주소. */
export function uploadUrl(key: string, { mime, size }: { mime: string; size: number }): string {
	const secret = secretOf();
	if (secret === undefined) {
		throw new MontiError("BAD_REQUEST", `파일을 올리려면 MONTI_SECRET을 ${MIN_SECRET_LENGTH}자 이상으로 정해야 한다`);
	}
	const expires = Date.now() + TICKET_MS;
	const signature = signatureOf(secret, { key, mime, size, expires }).toString("hex");
	return `/media/${key}?${new URLSearchParams({ mime, size: String(size), expires: String(expires), signature })}`;
}

/** `key`로 온 업로드 주소의 허가. 서명이 맞지 않거나 시간이 지났으면 `null`이다. */
export function verifiedTicket(key: string, params: URLSearchParams): UploadTicket | null {
	const secret = secretOf();
	if (secret === undefined) return null;
	const ticket = {
		key,
		mime: params.get("mime") ?? "",
		size: Number(params.get("size")),
		expires: Number(params.get("expires")),
	};
	const expected = signatureOf(secret, ticket);
	const given = Buffer.from(params.get("signature") ?? "", "hex");
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
	return Date.now() < ticket.expires ? ticket : null;
}
