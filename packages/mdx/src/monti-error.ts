import { MontiError } from "@monti-cms/core";
import { InputError } from "./input-error.ts";

/** `run`이 던진 `InputError`를 `BAD_REQUEST` `MontiError`로 바꾼다. 재귀가 스택을 넘긴 입력도 너무 깊은 입력으로 거절한다. */
export function withMontiError<T>(run: () => T): T {
	try {
		return run();
	} catch (error) {
		if (error instanceof InputError) throw new MontiError("BAD_REQUEST", error.message);
		if (error instanceof RangeError) throw new MontiError("BAD_REQUEST", "중첩이 너무 깊다");
		throw error;
	}
}
