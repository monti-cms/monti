import type { Block } from "../../../../data/types.ts";
import { isSavableAttrs } from "../../model/pasted-block.ts";
import { extraAttrsOf } from "../../model/tiptap-json.ts";

// 맞춤 컨테이너의 자식인 내장 코드 블록의 속성. 정의(Zod)가 없어 저장할 수 있는 값인지 여기서 직접 검사한다.

type Attrs = Readonly<Record<string, unknown>>;

/** 객체에 적으면 프로토타입을 바꾸거나 물려받은 것을 가리는 이름. */
const PROTOTYPE_KEYS: readonly PropertyKey[] = ["__proto__", "constructor", "prototype"];

/** `{}`로 만든 것과 같은 객체. 배열이나 클래스의 인스턴스는 아니다. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (typeof value !== "object" || value === null) return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === null || prototype === Object.prototype;
}

/** 저장했다가 읽어도 그대로인 값인지. `outer`는 이 값을 감싼 것들로, 자신을 담은 값을 가려낸다. */
function isJson(value: unknown, outer: readonly unknown[] = []): boolean {
	if (value === null || typeof value === "string" || typeof value === "boolean") return true;
	if (typeof value === "number") return Number.isFinite(value);
	if (typeof value !== "object" || outer.includes(value)) return false;
	const within = [...outer, value];
	if (Array.isArray(value)) return Array.from(value).every((each) => isJson(each, within));
	return isPlainObject(value) && hasPlainKeys(value) && Object.values(value).every((each) => isJson(each, within));
}

const hasPlainKeys = (value: object): boolean =>
	Reflect.ownKeys(value).every((key) => typeof key === "string" && !PROTOTYPE_KEYS.includes(key));

/** 저장할 수 있는 속성 묶음인지. 맨 바깥의 `undefined`는 그 속성을 빼라는 뜻이라 받는다. */
export const isPlainPatch = (patch: unknown): patch is Attrs =>
	isPlainObject(patch) &&
	hasPlainKeys(patch) &&
	Object.values(patch).every((value) => value === undefined || isJson(value)) &&
	isSavableAttrs(patch);

/** 코드 블록 노드의 속성에 `patch`를 합친 것. `language`는 제 속성에, 나머지는 문서를 열 때처럼 `extraAttrs`에 담는다. 저장할 수 없으면 `null`이다. */
export function changeCodeAttrs(before: Attrs, patch: unknown): Record<string, unknown> | null {
	if (!isPlainPatch(patch)) return null;
	const { language = null, ...rest } = patch;
	if (language !== null && typeof language !== "string") return null;
	return {
		language: Object.hasOwn(patch, "language") ? language || null : (before.language ?? null),
		extraAttrs: extraAttrsOf({ ...(before.extraAttrs as Attrs | null), ...rest }, []),
	};
}

/** 블록이 차지하는 단계 수. 자식이 없으면 1이다. */
export const levelsOf = ({ children = [] }: Block): number => 1 + Math.max(0, ...children.map(levelsOf));
