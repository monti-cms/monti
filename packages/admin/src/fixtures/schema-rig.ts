import type { Collection, Field, In, Schema } from "../data/types.ts";
import type { AdminClient } from "../shared/api/client.ts";
import { createMemoryClient, type MemoryClient, type MemoryClientOptions } from "../shared/api/memory-client.ts";
import { createStoryQueryClient } from "./story-helpers.ts";

// 스키마를 고치는 화면의 스토리가 함께 쓰는 스키마와, `schema` 호출을 적어 두는 메모리 클라이언트.

type Collections = Schema["collections"];
type SchemaUpdate = In<"schema", "update">;
type ConfigUpdate = In<"config", "update">;

export const TITLE: Field = { type: "text", label: "제목", required: true, max: 80 };
export const KIND = { type: "select", label: "갈래", options: ["공지", "소식", "후기"] } satisfies Field;
const URL_FIELD = { type: "text", label: "주소" } satisfies Field;

/** 분기 `영상`(하위 필드 `url`) · `그림`(하위 필드 `file`)이 있는 조건부 필드. */
export const HERO = {
	type: "conditional",
	label: "머리",
	options: { 영상: { fields: { url: URL_FIELD } }, 그림: { fields: { file: { type: "media", label: "파일" } } } },
} satisfies Field;

export const TAGS: Collection = { label: "태그", fields: { name: { type: "text", label: "이름표" } } };
export const AUTHORS: Collection = { label: "작성자들", fields: { name: { type: "text", label: "이름표" } } };

export function postsOf(fields: Collection["fields"], description?: string): Collection {
	return { label: "글", ...(description && { description }), body: true, fields };
}

/** 언어 `ko` · `en`과 이 컬렉션들을 지닌 스키마. */
function schemaOf(collections: Collections): Schema {
	return { locales: ["ko", "en"], collections };
}

export interface SchemaRigOptions extends Pick<MemoryClientOptions, "dev" | "failOn" | "signedIn"> {
	collections: Collections;
	/** `schema.update`가 서버에 닿기 전에 부른다. 기다리거나 던질 수 있다. */
	beforeUpdate?: () => Promise<void> | void;
	/** `config.update`가 서버에 닿기 전에, 몇 번째 호출인지(1부터)와 함께 부른다. */
	beforeRename?: (count: number) => void;
	/** `schema.get`이 서버에 닿기 전에, 몇 번째 호출인지(1부터)와 함께 부른다. */
	beforeGet?: (count: number) => void;
}

export interface SchemaRig {
	client: MemoryClient;
	queryClient: ReturnType<typeof createStoryQueryClient>;
	/** 처음 스키마. */
	start: Schema;
	/** `schema.update`가 받은 입력들. */
	updates: SchemaUpdate[];
	/** `config.update`가 받은 입력들. */
	renames: ConfigUpdate[];
	getCount: () => number;
	/** 서버가 지금 지닌 스키마. */
	saved: () => Schema;
	/** 다른 창에서 먼저 저장한 것처럼 서버의 컬렉션을 바꾼다. */
	editServer: (change: (collections: Collections) => Collections) => void;
}

function spySchema(
	base: AdminClient["schema"],
	rig: { updates: SchemaUpdate[]; gets: number },
	options: SchemaRigOptions,
) {
	return {
		get: async (input) => {
			rig.gets += 1;
			options.beforeGet?.(rig.gets);
			return base.get(input);
		},
		update: async (input) => {
			rig.updates.push(structuredClone(input));
			await options.beforeUpdate?.();
			return base.update(input);
		},
	} satisfies AdminClient["schema"];
}

export function createSchemaRig(options: SchemaRigOptions): SchemaRig {
	const { collections, beforeUpdate: _update, beforeRename, beforeGet: _get, ...memory } = options;
	const client = createMemoryClient({ dev: true, ...memory });
	const start = schemaOf(collections);
	client.updateSnapshot((prev) => ({ ...prev, schema: structuredClone(start) }));
	const calls = { updates: [] as SchemaUpdate[], gets: 0 };
	Object.assign(client.schema, spySchema({ ...client.schema }, calls, options));
	const renames: ConfigUpdate[] = [];
	const { update: rename } = client.config;
	client.config.update = async (input) => {
		renames.push(input);
		beforeRename?.(renames.length);
		return rename(input);
	};
	return {
		client,
		queryClient: createStoryQueryClient(),
		start,
		updates: calls.updates,
		renames,
		getCount: () => calls.gets,
		saved: () => client.getSnapshot().schema,
		editServer: (change) =>
			client.updateSnapshot((prev) => ({
				...prev,
				schema: { ...prev.schema, collections: change(structuredClone(prev.schema.collections)) },
			})),
	};
}

/** `session`을 뺀 모든 작업의 호출 이름(`entries.list`)을 `calls`에 적는다. */
export function recordCalls(client: AdminClient, calls: string[]) {
	const { session: _session, ...resources } = client;
	for (const [resource, actions] of Object.entries(resources)) {
		if (typeof actions !== "object") continue;
		for (const [action, run] of Object.entries(actions as Record<string, (...args: unknown[]) => unknown>)) {
			Object.assign(actions, {
				[action]: (...args: unknown[]) => {
					calls.push(`${resource}.${action}`);
					return run(...args);
				},
			});
		}
	}
}
