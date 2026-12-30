import { z } from "zod";

type Schema = z.core.$ZodType;
type Strip = (schema: Schema) => Schema;

function stripValue(value: unknown, strip: Strip): unknown {
	if (Array.isArray(value)) return value.map((each) => stripValue(each, strip));
	return value instanceof z.core.$ZodType ? strip(value) : value;
}

/** 스키마의 정의에서 그것이 담은 스키마들(안쪽 타입 · 배열의 원소 · 유니온의 갈래 · 객체의 `shape`)만 벗긴 것. */
function stripDef<D extends object>(def: D, strip: Strip): D {
	const stripOwn = ([key, own]: [string, PropertyDescriptor]): [string, PropertyDescriptor] => {
		const { get, value } = own;
		if (key === "checks") return [key, own];
		if (key === "shape") {
			const shape = Object.entries(get ? get.call(def) : value).map(([name, each]) => [name, stripValue(each, strip)]);
			return [key, { value: Object.fromEntries(shape), enumerable: true, configurable: true }];
		}
		// `defaultValue`처럼 읽으면 사이트의 콜백을 부르는 것이 있으므로, Zod가 읽을 때까지 읽지 않는다.
		return [
			key,
			get ? { ...own, get: () => stripValue(get.call(def), strip) } : { ...own, value: stripValue(value, strip) },
		];
	};
	const own = Object.entries(Object.getOwnPropertyDescriptors(def));
	return Object.defineProperties({}, Object.fromEntries(own.map(stripOwn))) as D;
}

/** 스키마 하나를 벗긴다. 붙어 있던 검사(`.refine()` 등)는 남긴다. */
function stripOuter(schema: Schema, strip: Strip): Schema {
	const { def } = (schema as z.core.$ZodTypes)._zod;
	if (def.type === "catch") {
		const inner = strip(def.innerType) as z.ZodType;
		return def.checks ? inner.check(...(def.checks as z.core.$ZodCheck<unknown>[])) : inner;
	}
	if (def.type === "lazy") {
		const { type, checks, error } = def;
		const { _zod: lazy } = schema as z.core.$ZodLazy;
		return z.core.clone(schema, { type, checks, error, getter: () => strip(lazy.innerType) } as typeof def);
	}
	return z.core.clone(schema, stripDef(def, strip));
}

/**
 * 어느 깊이에서든 `.catch()`를 벗긴 같은 스키마. `.catch()`는 깨진 값도 통과시키므로, 저장된 값 자체가 스키마의 입력 타입에 맞는지는 이것으로
 * 검사한다.
 */
export function withoutCatch(schema: z.ZodType): z.ZodType {
	const made = new Map<Schema, Schema | null>();
	const strip: Strip = (each) => {
		const known = made.get(each);
		if (known) return known;
		// 스스로를 담는 스키마다. 다 만든 뒤에 찾는다.
		if (known === null) return z.lazy(() => made.get(each) as Schema);
		made.set(each, null);
		const stripped = stripOuter(each, strip);
		made.set(each, stripped);
		return stripped;
	};
	return strip(schema) as z.ZodType;
}
