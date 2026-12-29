import { parseDocument } from "yaml";
import { InputError } from "../input-error.ts";
import { assertSafeValue, isRecord, type Value } from "../values.ts";

function parseYaml(source: string): unknown {
	try {
		const document = parseDocument(source, { schema: "core", logLevel: "silent" });
		if (document.errors.length === 0) return document.toJS();
	} catch {
		// 아래에서 고정된 메시지로 거절한다. 파서의 메시지에는 원문이 들어 있다.
	}
	throw new InputError("프런트매터가 올바른 YAML이 아니다");
}

/** YAML 프런트매터를 읽는다. 비어 있으면 빈 객체다. */
export function readFrontmatter(source: string): Value {
	const value = parseYaml(source) ?? {};
	if (!isRecord(value)) throw new InputError("프런트매터는 키와 값의 묶음이어야 한다");
	assertSafeValue(value);
	return value;
}
