import type { z } from "zod";
import type {
	EffectContext,
	EffectOperation,
	Operation,
	ReadContext,
	ReadOperation,
	ResourceTree,
	WriteContext,
	WriteOperation,
} from "./types";

/** 세 정의 함수가 함께 받는 것: 입력 스키마, 실행 함수, 민감 여부. */
interface Definition<TInput, TOutput, TContext> {
	input: z.ZodType<TInput>;
	/** 비밀번호·토큰·API 키·서명된 URL처럼 민감한 값이 오가는 작업이면 `true`. */
	sensitive?: true;
	run: (input: TInput, ctx: TContext) => Promise<TOutput>;
}

/** `kind`의 Operation. `sensitive`는 `true`일 때만 담아, 민감하지 않은 작업에는 그 키가 없다. */
function operationOf<K extends Operation["kind"], TInput, TOutput, TContext>(
	kind: K,
	def: Definition<TInput, TOutput, TContext>,
) {
	const operation = { kind, input: def.input, run: def.run };
	return def.sensitive === true ? { ...operation, sensitive: true as const } : operation;
}

/** Defines a read: it runs without a transaction and sends no event. */
export function defineRead<TInput, TOutput, R extends ResourceTree = Record<never, never>>(
	def: Definition<TInput, TOutput, ReadContext<R>>,
): ReadOperation<TInput, TOutput, R> {
	return operationOf("read", def);
}

/** 쓰기 Operation을 정의한다: 트랜잭션 안에서 실행되며 커밋 뒤 이벤트를 통지한다(`sensitive` 제외). */
export function defineWrite<TInput, TOutput, R extends ResourceTree = Record<never, never>>(
	def: Definition<TInput, TOutput, WriteContext<R>>,
): WriteOperation<TInput, TOutput, R> {
	return operationOf("write", def);
}

/**
 * 외부 효과 Operation을 정의한다: DB 롤백으로 되돌릴 수 없는 일을 트랜잭션 없이 실행하고, 성공한 뒤 이벤트를
 * 통지한다(`sensitive` 제외). `transaction`·`dryRun` 콜백에는 보이지 않는다.
 */
export function defineEffect<TInput, TOutput, R extends ResourceTree = Record<never, never>>(
	def: Definition<TInput, TOutput, EffectContext<R>>,
): EffectOperation<TInput, TOutput, R> {
	return operationOf("effect", def);
}

/** Whether a node of the resource tree is an operation rather than a resource holding more nodes. */
export function isOperation(node: Operation | ResourceTree): node is Operation {
	return typeof node.run === "function";
}
