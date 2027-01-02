import type { Kysely, Transaction } from "kysely";
import type { z } from "zod";
import type { Database, Migration } from "../db/types";
import type { CollectionIcon } from "../icons";
import type { BlockDefinition, MarkDefinition } from "../rich-text/types";

/** The shape of the user schema (`monti.schema.ts`): the content languages and the collections with their fields. */
export interface Schema {
	locales: string[];
	collections: Record<string, CollectionSchema>;
}

/** A collection: `body` gives its entries a rich-text body; `label`, `description` and `icon` are shown in the admin. */
export interface CollectionSchema {
	body?: boolean;
	label?: string;
	description?: string;
	/** One of `COLLECTION_ICONS`. Without it the admin picks its default icon. */
	icon?: CollectionIcon;
	fields: Record<string, FieldSchema>;
}

/** What every field may set, whatever its `type`. */
interface FieldMeta {
	required?: boolean;
	label?: string;
	description?: string;
}

interface TextField extends FieldMeta {
	type: "text";
	max?: number;
}

interface NumberField extends FieldMeta {
	type: "number";
}

interface BooleanField extends FieldMeta {
	type: "boolean";
}

interface DateField extends FieldMeta {
	type: "date";
}

interface SelectField extends FieldMeta {
	type: "select";
	options: string[];
	many?: boolean;
}

interface MediaField extends FieldMeta {
	type: "media";
	many?: boolean;
}

interface RelationField extends FieldMeta {
	type: "relation";
	/** The collection the field points to. */
	to: string;
	many?: boolean;
}

/** A field that holds one value: every type but `conditional`. */
export type ValueFieldSchema =
	| TextField
	| NumberField
	| BooleanField
	| DateField
	| SelectField
	| MediaField
	| RelationField;

/** A field whose sub-fields depend on the chosen option; the sub-fields hold values only, so it does not nest. */
interface ConditionalFieldSchema extends FieldMeta {
	type: "conditional";
	options: Record<string, { fields: Record<string, ValueFieldSchema> }>;
}

export type FieldSchema = ValueFieldSchema | ConditionalFieldSchema;

/** 미리보기 주소를 정할 때 받는 글의 초안. `Entry` 가운데 주소에 쓰는 값만 적는다. */
export interface PreviewEntry {
	id: string;
	collection: string;
	locale: string;
	source_locale: string;
	slug: string | null;
	published_at: Date | null;
	fields: Record<string, unknown>;
}

/** 글의 미리보기 주소: `:slug` · `:locale` · `:id`가 든 경로(`"/posts/:slug"`)이거나, 초안을 받아 경로를 돌려주는 함수. */
export type PreviewTarget = string | ((entry: PreviewEntry) => string | null | undefined);

/** The site settings (`monti.config.ts`). */
export interface MontiConfig<R extends ResourceTree = Record<never, never>> {
	name: string;
	/** Whether this is a dev server: only a dev server changes the schema and the config. */
	dev?: boolean;
	/** Block types added to the built-in ones; one with a built-in's `type` replaces it. */
	blocks?: readonly BlockDefinition[];
	/** Mark types added to the built-in ones; one with a built-in's `type` replaces it. */
	marks?: readonly MarkDefinition[];
	/** Where the media files live; without it the media resource is refused. */
	storage?: StorageAdapter;
	/** 컬렉션마다 초안을 미리 볼 사이트의 주소. 적은 컬렉션만 관리자에 미리보기 단추가 보인다. */
	preview?: Record<string, PreviewTarget | undefined>;
	/** The server plugins, in the order their migrations run. */
	plugins?: Plugin<R>[];
}

/**
 * The object store of the media files. Which MIME types and sizes it accepts is the adapter's own policy: `ticket`
 * rejects what it does not accept.
 */
export interface StorageAdapter {
	/** A one-time upload to `key`: the client sends the file to `url` with `headers`. */
	ticket(key: string, info: { mime: string; size: number }): Promise<{ url: string; headers: Record<string, string> }>;
	/** The uploaded file at `key`, or null when there is none. */
	stat(key: string): Promise<{ mime: string; size: number } | null>;
	/** Where the file at `key` is read from. */
	url(key: string): string;
	/**
	 * Removes the file at `key`; a key with no file is a success. The adapter turns only the provider's exact not-found
	 * error into a success: permission, auth and network errors are thrown.
	 */
	remove(key: string): Promise<void>;
}

/** The schema and config the engine starts with, and the files it writes their changes to. */
export interface MontiState<R extends ResourceTree = Record<never, never>> {
	schema: Schema;
	config: MontiConfig<R>;
	schemaFile: string;
	configFile: string;
}

/** What a read's `run` gets: the database, outside any transaction when the read is called directly. */
export interface ReadContext<R extends ResourceTree = Record<never, never>> {
	db: Kysely<Database> | Transaction<Database>;
	schema: Schema;
	config: MontiConfig;
	/** The same adapter as `config.storage`. */
	storage?: StorageAdapter;
	/** 코어 기본 리소스의 읽기 작업만 노출한다(같은 DB/트랜잭션 공유, 플러그인 제외). */
	core: MontiReadClient<R>;
}

/** What a write's `run` gets: a write always runs inside a transaction. */
export interface WriteContext<R extends ResourceTree = Record<never, never>> extends ReadContext<R> {
	db: Transaction<Database>;
	/** 코어 기본 리소스의 읽기·쓰기 작업(같은 트랜잭션·단계·이벤트 큐 공유, 플러그인·외부 효과 제외). */
	core: MontiReadClient<R> & MontiTransactionClient<R>;
	/**
	 * 잠금 차례를 받은 뒤 최신 이전 스키마로 다음 스키마를 계산해 트랜잭션 사본을 바꾼다. 다른 스키마·설정 변경과 차례를
	 * 지키며, 커밋 뒤 공유 상태와 파일에 반영된다. 계산된 스키마는 사본으로 담는다.
	 */
	setSchema: (change: (previous: Schema) => Schema) => Promise<{ previous: Schema; next: Schema }>;
	/** 전체 컬렉션의 정의를 사용하는 쓰기가 커밋까지 같은 단계의 정의 잠금을 유지한다. */
	holdSchemaDefinition: () => Promise<void>;
	/** 트랜잭션의 사이트 이름 사본을 바꾼다. 다른 스키마·설정 변경과 차례를 지키며, 커밋 뒤 공유 상태와 파일에 반영된다. */
	setConfig: (config: Pick<MontiConfig, "name">) => Promise<void>;
}

/**
 * 외부 효과의 `run`이 받는 것: 엔진 트랜잭션 밖의 DB. 여러 문장을 묶어야 하면 `run` 안에서 직접 `db.transaction()`을
 * 연다.
 */
export interface EffectContext<R extends ResourceTree = Record<never, never>> extends ReadContext<R> {
	db: Kysely<Database>;
	/** 코어 기본 리소스의 읽기·쓰기·외부 효과 작업(트랜잭션 밖 실행, 플러그인 제외). */
	core: MontiReadClient<R> & MontiClient<R>;
}

/** `state`가 만드는 `core` 클라이언트 부착 전 읽기·외부 효과 맥락. */
export type BaseEffectContext = Omit<EffectContext, "core">;

/** `stage`가 만드는 `core` 클라이언트 부착 전 쓰기 맥락. */
export type BaseWriteContext = Omit<WriteContext, "core">;

/** One transaction's copy of the schema and config: its changes reach the shared state and the files only on `commit`. */
export interface Stage {
	context(db: Transaction<Database>): BaseWriteContext;
	/** 커밋 전에 바뀐 파일의 자리를 확인하고 새 내용을 임시 파일로 써 둔다. 쓸 수 없으면 던져 트랜잭션을 롤백시킨다. */
	prepare(): Promise<void>;
	/** 커밋 뒤 임시 파일을 제자리로 바꾸고 사본의 변경을 공유 상태에 반영한다. 바꾼 순서대로. */
	commit(): Promise<void>;
	/** 남은 임시 파일을 지우고 차례를 넘긴다. 커밋·롤백·`dryRun`과 상관없이 끝에 부른다. */
	release(): Promise<void>;
}

export interface ReadOperation<TInput, TOutput, R extends ResourceTree = Record<never, never>> {
	kind: "read";
	input: z.ZodType<TInput>;
	/** 비밀번호·토큰·API 키·서명된 URL처럼 민감한 값이 오가는 작업: 명세에 표시되고 이벤트를 통지하지 않는다. */
	sensitive?: true;
	run(input: TInput, ctx: ReadContext<R>): Promise<TOutput>;
}

export interface WriteOperation<TInput, TOutput, R extends ResourceTree = Record<never, never>> {
	kind: "write";
	input: z.ZodType<TInput>;
	/** 비밀번호·토큰·API 키·서명된 URL처럼 민감한 값이 오가는 작업: 명세에 표시되고 이벤트를 통지하지 않는다. */
	sensitive?: true;
	run(input: TInput, ctx: WriteContext<R>): Promise<TOutput>;
}

/** DB 롤백으로 되돌릴 수 없는 외부 부수효과 작업: 트랜잭션 없이 실행하고 `transaction`·`dryRun`에는 보이지 않는다. */
export interface EffectOperation<TInput, TOutput, R extends ResourceTree = Record<never, never>> {
	kind: "effect";
	input: z.ZodType<TInput>;
	/** 비밀번호·토큰·API 키·서명된 URL처럼 민감한 값이 오가는 작업: 명세에 표시되고 이벤트를 통지하지 않는다. */
	sensitive?: true;
	run(input: TInput, ctx: EffectContext<R>): Promise<TOutput>;
}

export type Operation<R extends ResourceTree = Record<never, never>> =
	| ReadOperation<unknown, unknown, R>
	| WriteOperation<unknown, unknown, R>
	| EffectOperation<unknown, unknown, R>;

/** The resource tree: its key path to an operation (`entries.get`) is the operation's name. */
export interface ResourceTree {
	[key: string]: Operation | ResourceTree;
}

export type ErrorCode = "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";

/** 쓰기가 커밋된 뒤, 또는 외부 효과가 성공한 뒤 구독자에게 보낸다. */
export interface MontiEvent<TInput = unknown, TOutput = unknown> {
	/** The operation's key path in the resource tree, e.g. "entries.publish". */
	operation: string;
	input: TInput;
	output: TOutput;
}

export type EventListener = (event: MontiEvent) => void | Promise<void>;

/** The calls of a resource tree: each operation becomes `(input) => Promise<output>` at the same key path. */
export type MontiClient<R extends ResourceTree> = { [K in keyof R]: ClientNode<R[K]> };

/** One node of `MontiClient`, mapped member by member so a node typed `Operation | ResourceTree` maps too. */
type ClientNode<N> = N extends
	| ReadOperation<infer I, infer O, infer _R>
	| WriteOperation<infer I, infer O, infer _R>
	| EffectOperation<infer I, infer O, infer _R>
	? Call<I, O>
	: N extends ResourceTree
		? MontiClient<N>
		: never;

/** One operation's call: an input that accepts `undefined` or `{}` may be left out (`Record<never, never>` is `{}`). */
type Call<I, O> = [undefined] extends [I]
	? (input?: I) => Promise<O>
	: Record<never, never> extends I
		? (input?: I) => Promise<O>
		: (input: I) => Promise<O>;

/** 리소스 트리의 읽기만, 같은 키 경로로: `ReadContext.core`가 받는 것. 쓰기와 외부 효과는 보이지 않는다. */
export type MontiReadClient<R extends ResourceTree> = {
	[K in keyof R as R[K] extends { kind: "write" } | { kind: "effect" } ? never : K]: ReadClientNode<R[K]>;
};

/** `MontiReadClient`의 한 노드. */
type ReadClientNode<N> =
	N extends ReadOperation<infer I, infer O, infer _R>
		? Call<I, O>
		: N extends ResourceTree
			? MontiReadClient<N>
			: never;

/** 리소스 트리의 읽기와 쓰기만, 같은 키 경로로: `transaction` 콜백과 `WriteContext.core`가 받는 것. 외부 효과는 보이지 않는다. */
export type MontiTransactionClient<R extends ResourceTree> = {
	[K in keyof R as R[K] extends { kind: "effect" } ? never : K]: TransactionClientNode<R[K]>;
};

/** `MontiTransactionClient`의 한 노드: `ClientNode`처럼 항목별로 매핑해 `Operation | ResourceTree`도 처리한다. */
type TransactionClientNode<N> = N extends
	| ReadOperation<infer I, infer O, infer _R>
	| WriteOperation<infer I, infer O, infer _R>
	? Call<I, O>
	: N extends ResourceTree
		? MontiTransactionClient<N>
		: never;

/** 리소스 트리의 쓰기만, 같은 키 경로로: `dryRun` 콜백이 받는 것. 읽기와 외부 효과는 보이지 않는다. */
export type MontiWriteClient<R extends ResourceTree> = {
	[K in keyof R as R[K] extends { kind: "read" } | { kind: "effect" } ? never : K]: WriteClientNode<R[K]>;
};

/** One node of `MontiWriteClient`, mapped member by member like `ClientNode`. */
type WriteClientNode<N> =
	N extends WriteOperation<infer I, infer O, infer _R>
		? Call<I, O>
		: N extends ResourceTree
			? MontiWriteClient<N>
			: never;

export type Monti<R extends ResourceTree = Record<never, never>> = MontiClient<R> & {
	/**
	 * 콜백의 호출들을 한 트랜잭션에서 실행하고, 커밋된 뒤 그 이벤트를 호출 순서대로 통지한다. `trx`는 그 트랜잭션의 DB다:
	 * 플러그인은 `trx`로 자기 테이블을 Operation 쓰기와 함께 커밋한다. `trx`로 직접 실행한 쿼리의 DB 오류는 콜백이 잡아도
	 * 트랜잭션을 실패시킨다.
	 */
	transaction<T>(fn: (tx: MontiTransactionClient<R>, trx: Transaction<Database>) => Promise<T>): Promise<T>;
	/** 콜백의 쓰기를 실제와 같이 실행한 뒤 롤백한다: 이벤트를 통지하지 않는다. `trx`는 `transaction`의 것과 같다. */
	dryRun<T>(fn: (tx: MontiWriteClient<R>, trx: Transaction<Database>) => Promise<T>): Promise<T>;
	/** 커밋된 쓰기와 성공한 외부 효과의 구독자를 더한다(`sensitive` 작업 제외). 돌려준 함수는 구독을 해제한다. */
	onEvent(listener: EventListener): () => void;
	/** 진행 중인 모든 `onEvent` 구독자(연쇄 이벤트 포함)가 끝날 때까지 기다린다. 구독자 오류로 실패하지 않는다. */
	flushEvents(): Promise<void>;
	/** Every operation of the resource tree, plugin operations included. */
	spec(): OperationSpec[];
};

/** `monti.spec()`의 작업 하나: 키 경로, 종류, 민감 여부(민감한 작업에만 있다), 입력의 JSON Schema. */
export interface OperationSpec {
	name: string;
	kind: Operation["kind"];
	sensitive?: true;
	input: Record<string, unknown>;
}

/**
 * 플러그인이 키를 필요로 하는 외부 서비스. `service`는 저장된 키와 짝짓는 식별자이고, `label`과 `description`은 관리자 화면이
 * 보여 주는 이름과 설명이다. `check`는 `secret`으로 연결되면 끝나고, 아니면 거절한다.
 */
export interface KeyServiceDefinition {
	service: string;
	label?: string;
	description?: string;
	/** `true`면 이 서비스의 키마다 API 주소(`base_url`)를 함께 받는다(OpenAI 호환 API처럼 주소가 정해지지 않은 서비스). */
	baseUrl?: boolean;
	/** `context.baseUrl`은 `baseUrl: true`인 서비스에서만 오는, 형식 검사를 마친 API 주소다. */
	check(secret: string, context?: KeyCheckContext): Promise<void>;
}

/** 연결 확인 함수가 비밀값과 함께 받는 것. */
export interface KeyCheckContext {
	baseUrl?: string;
}

/** `keys.services`가 돌려주는 등록된 키 서비스 하나: 정의에서 `check`를 빼고, 등록한 플러그인의 이름(`plugin`)을 더한다. */
export interface KeyServiceInfo {
	service: string;
	/** 정의에 이름이 없으면 `service`다. */
	label: string;
	description?: string;
	/** 키마다 API 주소를 받는 서비스에만 있다. */
	baseUrl?: true;
	plugin: string;
}

/**
 * A server plugin: the operations it adds to the resource tree, its key services, the migrations of its tables and its
 * subscriber to committed writes.
 */
export interface Plugin<R extends ResourceTree = Record<never, never>> {
	name: string;
	operations?: Record<string, Record<string, Operation<R>>>;
	keyServices?: KeyServiceDefinition[];
	/** core의 단계 다음에 배열 순서대로 한 번씩, 플러그인의 `name`을 출처(`source`)로 삼아 실행한다. */
	migrations?: Migration[];
	onEvent?(event: MontiEvent, ctx: { monti: Monti<R> }): void | Promise<void>;
}
