import { z } from "zod";
import { defineRead, defineWrite } from "../../engine/operation";
import type { MontiConfig, ReadContext, WriteContext } from "../../engine/types";

const nameInput = z.object({ name: z.string().min(1) });

/** `config.get`의 결과: 사이트 설정과, `preview`에 주소를 정해 둔 컬렉션의 이름들. */
interface ConfigView extends MontiConfig {
	previewCollections?: string[];
}

/** 값이 경로나 함수인 컬렉션의 이름들. */
function previewable(preview: NonNullable<MontiConfig["preview"]>): string[] {
	return Object.keys(preview).filter((name) => ["string", "function"].includes(typeof preview[name]));
}

/**
 * 설정의 사본: 받은 쪽이 고쳐도 엔진의 설정은 그대로다. 저장소·플러그인은 함수를 가진 객체라 그대로 가리킨다. `preview`는 열거되지
 * 않는 속성이라 서버 코드만 읽는다. JSON으로 쓸 때 빠져, 이름이 `toJSON`인 컬렉션의 함수도 불리지 않는다.
 */
async function getConfig(_input: unknown, ctx: ReadContext): Promise<ConfigView> {
	const { preview, ...rest } = ctx.config;
	if (preview === undefined) return rest;
	const view: ConfigView = { ...rest, previewCollections: previewable(preview) };
	return Object.defineProperty(view, "preview", { value: { ...preview }, enumerable: false });
}

async function updateConfig(input: z.infer<typeof nameInput>, ctx: WriteContext): Promise<{ name: string }> {
	await ctx.setConfig(input);
	return input;
}

/** `config` 리소스: `update`는 개발 서버에서만 사이트 이름을 바꾼다. */
export const config = {
	get: defineRead({ input: z.object({}), run: getConfig }),
	update: defineWrite({ input: nameInput, run: updateConfig }),
};
