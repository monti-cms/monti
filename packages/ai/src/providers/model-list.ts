import { z } from "zod";
import type { AiModelInfo, AiProviderId } from "./types";

/** `openai`: `data[].id`. */
const openaiModels = z.object({ data: z.array(z.object({ id: z.string() })) });

/** `anthropic`: `data[].{ id, display_name }`. */
const anthropicModels = z.object({ data: z.array(z.object({ id: z.string(), display_name: z.string() })) });

/** `google`: `models[].{ name, displayName? }`. `name`은 `models/` 접두사가 붙은 ID다. */
const googleModels = z.object({
	models: z.array(z.object({ name: z.string(), displayName: z.string().optional() })),
});

/** `openrouter`: `data[].{ id, name }`. */
const openrouterModels = z.object({ data: z.array(z.object({ id: z.string(), name: z.string() })) });

/** `openai-compatible`: `data[].{ id, name? }`. `name`은 일부 공급자만 준다. */
const compatibleModels = z.object({ data: z.array(z.object({ id: z.string(), name: z.string().nullish() })) });

/** 공급자 형식의 모델 목록 응답 본문을 `AiModelInfo[]`로 바꾼다. 형식이 다르면 응답 본문을 담지 않은 오류를 던진다. */
export function modelsOf(service: AiProviderId, body: unknown): AiModelInfo[] {
	function read<T>(schema: z.ZodType<T>): T {
		const { success, data } = schema.safeParse(body);
		if (!success) throw new Error(`"${service}" 공급자 API가 모델 목록이 아닌 응답을 보냈습니다`);
		return data;
	}
	switch (service) {
		case "openai":
			return read(openaiModels).data;
		case "anthropic":
			return read(anthropicModels).data.map((model) => ({ id: model.id, name: model.display_name }));
		case "google":
			return read(googleModels).models.map(({ name, displayName }) => {
				const id = name.replace(/^models\//, "");
				return displayName === undefined ? { id } : { id, name: displayName };
			});
		case "openrouter":
			return read(openrouterModels).data;
		case "openai-compatible":
			return read(compatibleModels).data.map(({ id, name }) => (name ? { id, name } : { id }));
	}
}
