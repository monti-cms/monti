import { type Monti, MontiError, type OperationSpec } from "@monti-cms/core";
import { type JSONSchema7, jsonSchema, type Tool, tool } from "ai";
import { z } from "zod";
import type { BuildToolsOptions, BuiltTools } from "./types";

/** 코어·플러그인 작업 하나의 호출. */
type Call = (input: unknown) => Promise<unknown>;

/**
 * `monti.spec()`의 작업을 AI SDK 도구로 바꾼다. `sensitive: true` 작업과 `exclude`에 적은 작업은 빼고, `<resource>.<action>`을
 * `<resource>_<action>` 이름으로 쓴다. 읽기는 바로 실행하고 쓰기·외부 효과는 사용자 승인을 받는다. `exclude`에 명세에 없는 작업이나
 * 리소스가 있거나, 두 작업의 도구 이름이 겹치면 `BAD_REQUEST`다.
 */
export function buildTools(monti: Monti, options: BuildToolsOptions = {}): BuiltTools {
	const specs = monti.spec();
	const excluded = excludedNames(specs, options.exclude ?? []);
	const built: BuiltTools = { tools: {}, toolApproval: {} };
	for (const spec of specs) {
		if (spec.sensitive === true || excluded.has(spec.name)) continue;
		const moveOnly = options.entryUpdate === "move-only" && spec.name === "entries.update";
		const name = moveOnly ? "entries_move" : spec.name.replaceAll(".", "_");
		if (Object.hasOwn(built.tools, name))
			throw new MontiError("BAD_REQUEST", `도구 이름 "${name}"이 두 작업에서 겹친다`);
		const call = callOf(monti, spec.name);
		built.tools[name] = moveOnly ? moveToolOf(call, spec.input) : toolOf(call, objectSchema(spec.input));
		built.toolApproval[name] = spec.kind === "read" ? "not-applicable" : "user-approval";
	}
	return built;
}

/** `exclude`의 각 항목이 가리키는 작업 이름들. `<resource>.*`는 그 리소스의 모든 작업이다. 아무 작업도 가리키지 않으면 `BAD_REQUEST`다. */
function excludedNames(specs: OperationSpec[], targets: readonly string[]): Set<string> {
	const names = specs.map((spec) => spec.name);
	const excluded = new Set<string>();
	for (const target of targets) {
		const matched = names.filter((name) => isTarget(name, target));
		if (matched.length === 0) throw new MontiError("BAD_REQUEST", `제외할 "${target}"이 작업 명세에 없다`);
		for (const name of matched) excluded.add(name);
	}
	return excluded;
}

/** 작업 이름 `name`이 제외 항목 `target`에 드는지: `<resource>.*`는 그 리소스의 모든 작업, 그 밖은 같은 이름의 작업이다. */
function isTarget(name: string, target: string): boolean {
	const parts = target.split(".");
	return parts.length === 2 && parts[1] === "*" ? name.startsWith(`${parts[0]}.`) : name === target;
}

/** 작업 하나의 도구: 객체로 맞춘 입력 스키마와, 실제 작업을 불러 결과를 JSON으로 안전하게 정리하는 `execute`. */
function toolOf(call: Call, schema: JSONSchema7, description?: string): Tool {
	async function execute(input: unknown, options?: { abortSignal?: AbortSignal }): Promise<unknown> {
		options?.abortSignal?.throwIfAborted();
		try {
			return jsonSafe(await call(input));
		} catch (error) {
			if (options?.abortSignal?.aborted) throw options.abortSignal.reason;
			if (error instanceof MontiError) throw error;
			throw new Error("작업을 실행하는 중 오류가 발생했습니다");
		}
	}
	return tool({ description, inputSchema: jsonSchema(schema), execute });
}

/** 폴더 이동 도구는 내용 수정 입력을 통과시키지 않는다. 값의 유효성은 코어 작업이 확인한다. */
const moveBoundary = z.strictObject({ ids: z.unknown(), folder_id: z.unknown() });

/** 코어 `entries.update` 명세에서 두 키만 가지는 폴더 이동 분기를 쓴다. 분기가 바뀌면 엔진 시작을 거절한다. */
function moveSchema(input: Record<string, unknown>): JSONSchema7 {
	const branches = input.anyOf ?? input.oneOf;
	const move = Array.isArray(branches)
		? (branches as JSONSchema7[]).find(
				(branch) =>
					branch.type === "object" &&
					branch.additionalProperties === false &&
					Object.keys(branch.properties ?? {}).length === 2 &&
					Object.hasOwn(branch.properties ?? {}, "ids") &&
					Object.hasOwn(branch.properties ?? {}, "folder_id") &&
					branch.required?.length === 2 &&
					branch.required.includes("ids") &&
					branch.required.includes("folder_id"),
			)
		: undefined;
	if (!move) throw new MontiError("BAD_REQUEST", "글 폴더 이동의 작업 명세를 찾을 수 없습니다");
	return move;
}

function moveToolOf(call: Call, input: Record<string, unknown>): Tool {
	return toolOf(
		async (input) => {
			const parsed = moveBoundary.safeParse(input);
			if (!parsed.success) throw new MontiError("BAD_REQUEST", "글 폴더 이동에는 ids와 folder_id만 입력할 수 있습니다");
			return call(parsed.data);
		},
		moveSchema(input),
		"글을 지정한 폴더로 옮깁니다. folder_id가 null이면 루트로 옮기며 글 내용은 바꾸지 않습니다.",
	);
}

/** `monti`에서 `<resource>.<action>` 작업의 호출. */
function callOf(monti: Monti, name: string): Call {
	const [resource, action] = name.split(".");
	const actions: Record<string, Call> = Reflect.get(monti, resource);
	return actions[action];
}

/**
 * 최상위가 `anyOf`·`oneOf`인 입력 스키마를 최상위 `type: "object"`로 바꾼다. 갈래마다의 `properties`는 하나로 합쳐 남긴다. 실제 입력
 * 검증은 작업을 실행할 때 코어가 한다.
 */
function objectSchema(input: Record<string, unknown>): JSONSchema7 {
	const { anyOf, oneOf, ...rest } = input;
	const branches = anyOf ?? oneOf;
	if (!Array.isArray(branches)) return input;
	const properties = Object.assign({}, ...branches.map((branch) => branch.properties));
	return { ...rest, type: "object", properties };
}

/** `value`를 JSON으로 옮길 수 있는 값으로 정리한다: 함수는 빠지고, 조상을 다시 가리키는 순환 참조는 그 자리를 비운다. */
function jsonSafe(value: unknown): unknown {
	return JSON.parse(JSON.stringify({ value }, withoutCycles())).value;
}

/**
 * `JSON.stringify`의 replacer: 지금 쓰는 값의 조상 경로를 따라가며, 조상을 다시 가리키는 값을 뺀다. 원시값은 자식이 없어 다음 형제에서
 * 경로가 잘리므로 함께 넣어도 된다.
 */
function withoutCycles(): (this: unknown, key: string, value: unknown) => unknown {
	const ancestors: unknown[] = [];
	return function replace(this: unknown, _key: string, value: unknown): unknown {
		ancestors.length = ancestors.indexOf(this) + 1;
		if (ancestors.includes(value)) return undefined;
		ancestors.push(value);
		return value;
	};
}
