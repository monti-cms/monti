import { readFile } from "node:fs/promises";
import type { Kysely, Transaction } from "kysely";
import { lockSchemaChanges, tryLockSchemaDefinition } from "../db/locks";
import type { Database } from "../db/types";
import { configWithName } from "./config-file";
import { MontiError } from "./errors";
import { type FileChange, fileChanges } from "./file-swap";
import { schemaText } from "./schema-file";
import type { BaseEffectContext, BaseWriteContext, MontiConfig, MontiState, Schema, Stage } from "./types";

/** 차례를 기다려 받는 잠금: 받은 함수를 부르면 다음 차례로 넘어간다. */
type Acquire = () => Promise<() => void>;

/** 한 엔진 안의 차례 줄: 먼저 받은 쪽이 풀어야 다음 쪽이 받는다. */
function createQueue(): Acquire {
	let tail: Promise<void> = Promise.resolve();
	return function acquire() {
		let unlock = (): void => {};
		const turn = new Promise<void>((resolve) => {
			unlock = resolve;
		});
		const ready = tail.then(() => unlock);
		tail = tail.then(() => turn);
		return ready;
	};
}

/** 공유하는 스키마와 설정: 읽기는 이것을 보고, 트랜잭션마다 자기 단계(stage)에서 바꾼다. */
export function createState(initial: MontiState) {
	const shared = { ...initial };
	const acquire = createQueue();
	/** 엔진 트랜잭션 밖의 맥락: 직접 부른 읽기와 외부 효과가 받는다. */
	function readContext(db: Kysely<Database>): BaseEffectContext {
		return { db, schema: shared.schema, config: shared.config, storage: shared.config?.storage };
	}
	/** 트랜잭션 하나의 단계. */
	function stage(): Stage {
		return stageOf(shared, acquire);
	}
	return { readContext, stage };
}

/**
 * 단계의 스키마 정의 잠금을 한 곳에서 관리한다. 전체 컬렉션 쓰기는 비차단 공유 잠금, 정의 변경은 배타 잠금을 받는다.
 * 공유 잠금을 이미 가진 단계의 배타 전환만 기다리지 않는다(두 단계가 동시에 전환하며 교착되는 것을 막는다).
 * 배타 DB 잠금 뒤에는 기존 엔진 차례 줄을 받고, 커밋 뒤 파일 교체까지 쥔다.
 */
function changeLock(acquire: Acquire) {
	let definition: Promise<void> | undefined;
	let held: Promise<() => void> | undefined;
	function requireLock(locked: boolean): void {
		if (!locked) throw new MontiError("CONFLICT", "다른 작업이 전체 컬렉션 정의를 고정하고 있다");
	}
	async function holdDefinition(db: Transaction<Database>): Promise<void> {
		if (held !== undefined) {
			await held;
			return;
		}
		definition ??= tryLockSchemaDefinition(db, "shared").then(requireLock);
		await definition;
	}
	async function hold(db: Transaction<Database>): Promise<void> {
		held ??= (
			definition === undefined
				? lockSchemaChanges(db)
				: definition.then(() => tryLockSchemaDefinition(db, "exclusive")).then(requireLock)
		).then(acquire);
		await held;
	}
	function release(): void {
		held?.then((unlock) => unlock(), ignore);
	}
	return { hold, holdDefinition, release };
}

type ChangeLock = ReturnType<typeof changeLock>;

function ignore(): void {}

/** 스키마 파일의 변경: 새 스키마의 글자로 바꾸고 공유 스키마에 반영한다. */
function schemaChange(shared: MontiState, schema: Schema): FileChange {
	async function text(): Promise<string> {
		return schemaText(schema);
	}
	function apply(): void {
		shared.schema = schema;
	}
	return { file: shared.schemaFile, text, apply };
}

/** 설정 파일의 변경: 준비할 때 파일을 읽어 사이트 이름 자리만 바꾸고 공유 설정에 반영한다. */
function configChange(shared: MontiState, changed: MontiConfig): FileChange {
	async function text(): Promise<string> {
		return configWithName(await readFile(shared.configFile, "utf8"), changed.name);
	}
	function apply(): void {
		shared.config = changed;
	}
	return { file: shared.configFile, text, apply };
}

/** 단계가 고쳐 쓰는 사본과, 이 단계가 스키마를 이미 바꿨는지. */
interface StageCopy {
	schema: Schema;
	config: MontiConfig;
	schemaSet: boolean;
}

/**
 * 단계의 `setSchema`: 잠금을 잡은 뒤의 최신 이전 스키마를 `change`에 넘겨 다음 스키마를 계산한다. 이 단계가 아직 바꾸지
 * 않았으면 단계를 만들 때 본 사본은 앞선 단계의 커밋 전일 수 있으므로 공유 스키마를 본다. 계산된 스키마는 사본으로 담아,
 * 호출자가 고쳐도 엔진이 바뀌지 않는다. `change`가 던지면 사본과 파일 변경을 건드리지 않는다.
 */
function schemaSetter(shared: MontiState, copy: StageCopy, files: ReturnType<typeof fileChanges>, lock: ChangeLock) {
	return async function setSchema(
		db: Transaction<Database>,
		change: (previous: Schema) => Schema,
	): Promise<{ previous: Schema; next: Schema }> {
		allowChanges(copy.config);
		await lock.hold(db);
		const previous = copy.schemaSet ? copy.schema : shared.schema;
		const stored = structuredClone(change(previous));
		Object.assign(copy, { schema: stored, schemaSet: true });
		files.add(schemaChange(shared, stored));
		return { previous, next: stored };
	};
}

function stageOf(shared: MontiState, acquire: Acquire): Stage {
	const copy: StageCopy = { schema: shared.schema, config: shared.config, schemaSet: false };
	const files = fileChanges();
	const lock = changeLock(acquire);
	const setSchema = schemaSetter(shared, copy, files, lock);
	async function setConfig(db: Transaction<Database>, changed: Pick<MontiConfig, "name">): Promise<void> {
		allowChanges(copy.config);
		await lock.hold(db);
		copy.config = { ...copy.config, name: changed.name };
		files.add(configChange(shared, copy.config));
	}
	function context(db: Transaction<Database>): BaseWriteContext {
		const changes: Pick<BaseWriteContext, "setSchema" | "setConfig" | "holdSchemaDefinition"> = {
			setSchema: setSchema.bind(null, db),
			holdSchemaDefinition: lock.holdDefinition.bind(null, db),
			setConfig: setConfig.bind(null, db),
		};
		return { db, schema: copy.schema, config: copy.config, storage: copy.config?.storage, ...changes };
	}
	/** 임시 파일을 지우다 실패해도 차례는 넘긴다: 넘기지 않으면 엔진의 다음 스키마·설정 변경이 영영 기다린다. */
	async function release(): Promise<void> {
		try {
			await files.discard();
		} finally {
			lock.release();
		}
	}
	return { context, prepare: files.prepare, commit: files.commit, release };
}

/** Only a dev server changes the schema and the config. */
function allowChanges(config: MontiConfig): void {
	if (config.dev !== true) throw new MontiError("FORBIDDEN", "Only a dev server changes the schema and the config");
}
