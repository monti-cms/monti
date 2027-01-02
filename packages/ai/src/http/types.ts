import type { Monti } from "@monti-cms/core";
import type { MontiAi } from "../run/types";

export interface AiHttpCookieOptions {
	/** 세션 쿠키 이름 (기본: `"monti_session"`). 빈 문자열·공백·`;`·`=`·ASCII 제어 문자는 생성 시 거절한다. */
	name?: string;
}

export interface AiHttpHandlerOptions {
	ai: MontiAi;
	monti: Pick<Monti, "session">;
	/** 핸들러가 마운트된 접두 경로 (기본: `"/api/ai"`). `""`·`"/"`는 루트, 끝 슬래시는 뗀다. `?`·`#`가 있으면 생성 시 거절한다. */
	basePath?: string;
	/** 세션 쿠키 설정 (`@monti-cms/http`와 동일한 기본 이름 `"monti_session"`). */
	cookie?: AiHttpCookieOptions;
	/** 내부 오류의 안전한 서버 기록 콜백. 생략하면 console.error로 기록한다. */
	onError?: (event: { handler: "ai-http"; code: "INTERNAL_ERROR"; operation: string | null }) => void | Promise<void>;
}

export type AiHttpHandler = (request: Request) => Promise<Response>;

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type RouteName =
	| "settings.get"
	| "settings.update"
	| "models.list"
	| "conversations.list"
	| "conversations.create"
	| "conversations.get"
	| "conversations.delete"
	| "run";

export type RouteResult =
	| { kind: "match"; name: RouteName; id?: string }
	| { kind: "method_not_allowed"; allow: readonly HttpMethod[] }
	| { kind: "not_found" };

export interface HttpErrorBody {
	error: {
		code: string;
		message: string;
		details?: unknown;
	};
}
