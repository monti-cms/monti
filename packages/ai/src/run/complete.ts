import { MontiError } from "@monti-cms/core";
import { generateText, type JSONSchema7, jsonSchema, type LanguageModel, Output, type Schema } from "ai";
import { z } from "zod";
import { getSettings } from "../db/settings";
import { storedModel } from "../providers/models";
import type { AiEngine, CompleteInput } from "./types";

/** 구조화 출력의 감싼 모양: 요청한 스키마의 값이 `value`에 든다. */
interface Wrapped {
	value: unknown;
}

/** 사이트 기본 키·모델로 부르는 언어 모델. 기본 키나 모델이 비어 있으면 `BAD_REQUEST`다. */
export async function defaultModel(engine: Pick<AiEngine, "db" | "monti">): Promise<LanguageModel> {
	const { keyId, model } = await getSettings(engine.db);
	if (keyId === null || model === null) throw new MontiError("BAD_REQUEST", "기본 AI 키와 모델이 설정되지 않았습니다");
	return storedModel({ db: engine.db, monti: engine.monti, keyId, model });
}

/**
 * 기본 키·모델로 도구도 대화 저장도 없이 한 번 생성한다. `schema`가 없으면 텍스트를, 있으면 그 스키마로 검증한 값을 `value`로
 * 돌려준다. `signal`이 취소되면 요청을 멈추고 취소 오류를 던진다.
 */
export async function complete(
	engine: Pick<AiEngine, "db" | "monti">,
	input: CompleteInput,
): Promise<{ value: unknown }> {
	const model = await defaultModel(engine);
	const request = { model, prompt: input.prompt, abortSignal: input.signal };
	try {
		if (input.schema === undefined) return { value: (await generateText(request)).text };
		const result = await generateText({ ...request, output: Output.object({ schema: wrappedSchema(input.schema) }) });
		return { value: result.output.value };
	} catch (error) {
		if (input.signal?.aborted) throw input.signal.reason;
		if (error instanceof MontiError) throw error;
		throw new Error("AI 생성 요청을 처리하지 못했습니다");
	}
}

/**
 * `schema`를 `{ value }` 객체 스키마로 감싼다: OpenAI·Anthropic 구조화 출력은 최상위가 객체여야 한다. 안쪽의 `$schema`·`$defs`·
 * `definitions`는 참조가 풀리도록 바깥으로 올린다. 응답은 같은 스키마로 만든 Zod 검증기로 확인한다.
 */
function wrappedSchema(schema: Record<string, unknown>): Schema<Wrapped> {
	const { $schema, $defs, definitions, ...inner } = schema;
	const draft = $schema ?? (definitions === undefined ? undefined : "http://json-schema.org/draft-07/schema#");
	const wrapped: JSONSchema7 = {
		...(draft === undefined ? {} : { $schema: draft }),
		type: "object",
		properties: { value: inner },
		required: ["value"],
		additionalProperties: false,
		...($defs === undefined ? {} : { $defs }),
		...(definitions === undefined ? {} : { definitions }),
	} as JSONSchema7;
	const validator = z.fromJSONSchema(wrapped);
	function validate(value: unknown) {
		const parsed = validator.safeParse(value);
		return parsed.success
			? { success: true as const, value: parsed.data as Wrapped }
			: { success: false as const, error: parsed.error };
	}
	return jsonSchema<Wrapped>(wrapped, { validate });
}
