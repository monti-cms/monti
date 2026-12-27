import type { Monti } from "@monti-cms/core";
import { cookies, draftMode } from "next/headers";
import { SESSION_COOKIE } from "./session-cookie.ts";

export interface DraftPreviewOptions {
	/** 세션 쿠키 이름(기본 `"monti_session"`). `adminRoute`의 `cookie.name`을 바꿨으면 같은 값을 준다. */
	cookieName?: string;
}

/**
 * 지금 요청에 초안을 보여도 되는지. `entries.get`의 `draft`에 그대로 넘긴다. 초안 모드가 꺼져 있으면 쿠키를 읽지 않아 페이지의
 * 정적 캐시가 유지된다. 초안 모드 쿠키만으로는 열지 않고, 관리자 세션을 확인하지 못하면 발행본을 보인다.
 */
export async function isDraftPreview(monti: Monti, options: DraftPreviewOptions = {}): Promise<boolean> {
	if (!(await draftMode()).isEnabled) return false;
	const token = (await cookies()).get(options.cookieName ?? SESSION_COOKIE)?.value;
	if (token === undefined) return false;
	try {
		return (await monti.session.get({ token })).admin !== null;
	} catch {
		return false;
	}
}
