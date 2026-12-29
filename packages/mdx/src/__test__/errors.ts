import { MontiError } from "@monti-cms/core";

/** 던진 `MontiError`의 코드. 던지지 않았거나 다른 오류면 그 사실을 적은 글이다. */
export function errorCodeOf(run: () => unknown): string {
	try {
		run();
	} catch (error) {
		return codeOf(error);
	}
	return "던지지 않음";
}

export function codeOf(error: unknown): string {
	return error instanceof MontiError ? error.code : `MontiError 아님: ${error}`;
}
