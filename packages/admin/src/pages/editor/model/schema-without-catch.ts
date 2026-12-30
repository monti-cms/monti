import { z } from "zod";

type Schema = z.core.$ZodType;

/**
 * 어느 깊이에서든 `.catch()`를 벗긴 같은 스키마. `.catch()`는 깨진 값도 통과시키므로, 저장된 값 자체가 스키마의 입력 타입에 맞는지는 이것으로
 * 검사한다.
 */
export function withoutCatch(schema: z.ZodType): z.ZodType {
	const made = new Map<Schema, Schema | null>();
	const strip = (each: Schema): Schema => {
		const known = made.get(each);
		if (known) return known;
		// 스스로를 담는 스키마다. 다 만든 뒤에 찾는다.
		if (known === null) return z.lazy(() => made.get(each) as Schema);
		made.set(each, null);
		const { def } = (each as z.core.$ZodTypes)._zod;
		const stripped = stripDef(each, def);
		made.set(each, stripped);
		return stripped;
	};
	const stripDef = (each: Schema, def: z.core.$ZodTypes["_zod"]["def"]): Schema => {
		if (def.type === "catch") return strip(def.innerType);
		if (def.type === "lazy") return z.lazy(() => strip(def.getter()));
		return z.core.clone(each, { ...def, ...stripAll(def) } as typeof def);
	};
	/** 정의가 담은 스키마들(안쪽 타입 · 배열의 원소 · 유니온의 갈래 · 객체의 `shape`)만 벗긴 것. */
	const stripAll = (def: object) =>
		Object.fromEntries(
			Object.entries(def).flatMap(([key, value]) => {
				if (key === "checks") return [];
				if (key === "shape")
					return [[key, Object.fromEntries(Object.entries(value).map(([name, one]) => [name, stripOne(one)]))]];
				return [[key, Array.isArray(value) ? value.map(stripOne) : stripOne(value)]];
			}),
		);
	const stripOne = (value: unknown) => (value instanceof z.core.$ZodType ? strip(value) : value);
	return strip(schema) as z.ZodType;
}
