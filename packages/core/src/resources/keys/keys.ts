import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MontiError } from "../../engine/errors";
import { defineRead, defineWrite } from "../../engine/operation";
import type { RegisteredKeyService } from "../../engine/plugins";
import type { KeyServiceInfo, ReadContext, WriteContext } from "../../engine/types";
import { normalizeKeyBaseUrl } from "../../rules";
import { decryptSecret, encryptSecret } from "./secret";

/** 키 저장소가 보여 주는 키: 비밀값은 절대 보여 주지 않는다. */
interface StoredKey {
	id: string;
	service: string;
	name: string;
	last4: string;
	/** 키마다 API 주소를 받는 서비스의 주소. 다른 서비스의 키는 `null`이다. */
	base_url: string | null;
	created_at: Date;
}

const SHOWN = ["id", "service", "name", "last4", "base_url", "created_at"] as const;

async function listKeys(_input: unknown, ctx: ReadContext): Promise<StoredKey[]> {
	return ctx.db.selectFrom("api_keys").select(SHOWN).execute();
}

/** 서비스가 키마다 API 주소를 받는지(`baseUrl: true`). 등록되지 않은 서비스는 받지 않는다. */
function takesBaseUrl(registered: RegisteredKeyService | undefined): boolean {
	return registered?.info.baseUrl === true;
}

/**
 * 입력받은 `base_url`을 저장하고 쓸 모양으로 바꾼다. 주소를 받지 않는 서비스에는 줄 수 없어서, 공식 주소가 정해진 서비스의 키를 다른
 * 곳으로 보낼 수 없다.
 */
function checkedBaseUrl(registered: RegisteredKeyService | undefined, value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	if (!takesBaseUrl(registered)) throw new MontiError("BAD_REQUEST", "이 서비스의 키에는 `base_url`을 줄 수 없습니다");
	const baseUrl = normalizeKeyBaseUrl(value);
	if (baseUrl === undefined) {
		throw new MontiError(
			"BAD_REQUEST",
			"`base_url`은 자격 증명·쿼리·해시가 없는 공개 호스트의 `https://` 주소여야 합니다",
		);
	}
	return baseUrl;
}

/** `checkedBaseUrl`과 같지만, 주소를 받는 서비스인데 주소가 없으면 거절한다. */
function requiredBaseUrl(registered: RegisteredKeyService, value: string | undefined): string | undefined {
	if (takesBaseUrl(registered) && value === undefined) {
		throw new MontiError("BAD_REQUEST", `"${registered.info.service}" 키에는 \`base_url\`이 있어야 합니다`);
	}
	return checkedBaseUrl(registered, value);
}

/** `service`에 새로 연결할 키의 주소. 등록된 서비스여야 하고, 주소는 그 서비스가 받을 때만, 받으면 반드시 준다. */
function newConnectionUrl(services: RegisteredKeyService[], service: string, value: string | undefined) {
	const registered = registeredService(services, service);
	if (registered === undefined) throw new MontiError("BAD_REQUEST", `"${service}" 키를 쓰는 플러그인이 없습니다`);
	return requiredBaseUrl(registered, value);
}

const createInput = z.object({
	service: z.string().min(1),
	name: z.string().min(1),
	secret: z.string().min(1),
	base_url: z.string().optional(),
});

/**
 * `keys.create`: 키의 비밀값을 엔진의 암호화 비밀값(`masterSecret`)으로 암호화해 저장한다. 등록된 키 서비스의 키만 받고, 주소를
 * 받는 서비스면 `base_url`도 저장한다. 이름 중복은 DB 고유 제약이 `CONFLICT`로 막는다.
 */
function createWith(services: RegisteredKeyService[], masterSecret: string | undefined) {
	return async function createKey(input: z.infer<typeof createInput>, ctx: WriteContext): Promise<StoredKey> {
		const { service, name } = input;
		const base_url = newConnectionUrl(services, service, input.base_url);
		const key = { id: randomUUID(), service, name, last4: input.secret.slice(-4), base_url };
		return ctx.db
			.insertInto("api_keys")
			.values({ ...key, secret: encryptSecret(masterSecret, input.secret) })
			.returning(SHOWN)
			.executeTakeFirstOrThrow();
	};
}

const updateInput = z.object({
	id: z.string(),
	service: z.string().optional(),
	name: z.string().min(1),
	secret: z.string().min(1).optional(),
	base_url: z.string().optional(),
});

/** 수정할 키의 저장된 서비스와 주소. 행을 잠그고 읽어, 겹친 수정은 이 수정이 커밋된 뒤의 값과 견준다. */
async function lockedKey(db: WriteContext["db"], id: string): Promise<{ service: string; base_url: string | null }> {
	const columns = ["service", "base_url"] as const;
	const row = await db.selectFrom("api_keys").select(columns).where("id", "=", id).forUpdate().executeTakeFirst();
	if (row === undefined) throw new MontiError("NOT_FOUND", "이 `id`의 키가 없습니다");
	return row;
}

/**
 * `keys.update`: 이름을 바꾸고, 비밀값이 주어지면 암호화한 비밀값과 `last4`를, `service`나 `base_url`이 주어지면 연결할 곳을 바꾼다.
 * 저장된 비밀값이 다른 공급자나 새 주소로 나가지 않도록, 연결할 곳을 저장된 것과 다르게 바꾸려면 비밀값도 새로 받아야 한다. 서비스를
 * 바꾸면 주소는 새 키를 만들 때와 같이 받고, 주소를 받지 않는 서비스면 저장된 주소를 비운다.
 */
function updateWith(services: RegisteredKeyService[], masterSecret: string | undefined) {
	return async function updateKey(input: z.infer<typeof updateInput>, ctx: WriteContext): Promise<StoredKey> {
		const stored = await lockedKey(ctx.db, input.id);
		const service = input.service ?? stored.service;
		const base_url =
			service === stored.service
				? (checkedBaseUrl(registeredService(services, service), input.base_url) ?? stored.base_url)
				: (newConnectionUrl(services, service, input.base_url) ?? null);
		if (input.secret === undefined && (service !== stored.service || base_url !== stored.base_url)) {
			throw new MontiError("BAD_REQUEST", "공급자나 주소를 바꾸려면 새 비밀 키도 함께 입력해야 합니다");
		}
		// 서비스와 주소는 새 비밀값과 함께만 쓴다.
		const replaced =
			input.secret === undefined
				? {}
				: { secret: encryptSecret(masterSecret, input.secret), last4: input.secret.slice(-4), service, base_url };
		return ctx.db
			.updateTable("api_keys")
			.set({ name: input.name, ...replaced })
			.where("id", "=", input.id)
			.returning(SHOWN)
			.executeTakeFirstOrThrow();
	};
}

const idInput = z.object({ id: z.string() });

async function deleteKey(input: z.infer<typeof idInput>, ctx: WriteContext): Promise<void> {
	const deleted = await ctx.db.deleteFrom("api_keys").where("id", "=", input.id).returning("id").executeTakeFirst();
	if (deleted === undefined) throw new MontiError("NOT_FOUND", "No key has this id");
}

function registeredService(services: RegisteredKeyService[], service: string): RegisteredKeyService | undefined {
	return services.find((candidate) => candidate.info.service === service);
}

/** `keys.services`: 등록된 키 서비스의 정보를 등록 순서대로, 부를 때마다 새로 복사해 돌려준다. 확인 함수는 넣지 않는다. */
function servicesWith(services: RegisteredKeyService[]) {
	return async function listServices(): Promise<KeyServiceInfo[]> {
		return services.map(({ info }) => ({ ...info }));
	};
}

const checkInput = z.union([
	z.object({ service: z.string(), secret: z.string(), base_url: z.string().optional() }),
	z.strictObject({ id: z.string() }),
]);

/**
 * `keys.check`: 플러그인의 키 서비스로 새로 입력한 비밀값이나 저장된 키의 비밀값을 확인한다. 주소를 받는 서비스면 확인 함수에 주소도
 * 넘긴다. 저장된 비밀값은 저장된 주소로만 보내므로, `id`와 `base_url`을 함께 주면 거절한다.
 */
function checkWith(services: RegisteredKeyService[], masterSecret: string | undefined) {
	return async function checkKey(input: z.infer<typeof checkInput>, ctx: ReadContext): Promise<{ ok: true }> {
		const key = "id" in input ? await storedSecret(ctx.db, masterSecret, input.id) : { ...input, baseUrl: null };
		const { service, secret } = key;
		const registered = registeredService(services, service);
		if (registered === undefined) throw new MontiError("NOT_FOUND", `"${service}" 키를 확인하는 플러그인이 없습니다`);
		const stored = takesBaseUrl(registered) ? key.baseUrl : null;
		const baseUrl = requiredBaseUrl(registered, "id" in input ? (stored ?? undefined) : input.base_url);
		try {
			await (baseUrl === undefined ? registered.check(secret) : registered.check(secret, { baseUrl }));
		} catch {
			throw new MontiError("BAD_REQUEST", `"${service}" 연결 확인이 키를 거절했습니다`);
		}
		return { ok: true };
	};
}

/** 저장된 키의 서비스와 주소, 엔진의 암호화 비밀값으로 복호화한 비밀값. */
async function storedSecret(
	db: ReadContext["db"],
	masterSecret: string | undefined,
	id: string,
): Promise<{ service: string; secret: string; baseUrl: string | null }> {
	const columns = ["service", "secret", "base_url"] as const;
	const row = await db.selectFrom("api_keys").select(columns).where("id", "=", id).executeTakeFirst();
	if (row === undefined) throw new MontiError("NOT_FOUND", "이 `id`의 키가 없습니다");
	return { service: row.service, secret: decryptSecret(masterSecret, row.secret), baseUrl: row.base_url };
}

/** 저장된 키를 쓰는 콜백이 비밀값과 함께 받는 것. `baseUrl`은 저장된 `base_url`이고, 주소가 없는 키면 `null`이다. */
export interface StoredKeyContext {
	baseUrl: string | null;
}

/**
 * `withStoredKey`: 저장된 키 `key.id`의 복호화한 비밀값과 주소(없으면 `null`)를 `use`에 넘기고 `use`의 결과를
 * 돌려준다. 저장된 서비스가 `key.service`와 다르면 거절한다. `use`가 던진 오류는 감싸지 않고 그대로 나간다.
 */
function useStoredWith(masterSecret: string | undefined) {
	return async function withStoredKey<T>(
		db: ReadContext["db"],
		key: { id: string; service: string },
		use: (apiKey: string, context: StoredKeyContext) => Promise<T>,
	): Promise<T> {
		const { service, secret, baseUrl } = await storedSecret(db, masterSecret, key.id);
		if (service !== key.service) throw new MontiError("BAD_REQUEST", `이 키는 "${key.service}" 서비스의 키가 아닙니다`);
		return use(secret, { baseUrl });
	};
}

const list = defineRead({ input: z.object({}), run: listKeys });
const remove = defineWrite({ input: idInput, run: deleteKey });

/**
 * `keys` 리소스(`resource`)와, 서버 코드가 저장된 키의 비밀값을 꺼내 쓰는 `withStoredKey`. `services`·`create`·`update`·`check`는
 * 플러그인이 등록한 키 서비스를 쓴다. 암호화 비밀값(`secret`)은 설정(`ctx.config`)에 두지 않고 이 클로저에만 담아, 키를 암호화·복호화하는
 * 작업만 쓴다. `withStoredKey`는 Operation이 아니어서 명세에 나오지 않고, 읽을 DB를 첫 인자로 받는다.
 */
export function createKeys(registered: RegisteredKeyService[], secret?: string) {
	const services = defineRead({ input: z.object({}), sensitive: true, run: servicesWith(registered) });
	const create = defineWrite({ input: createInput, sensitive: true, run: createWith(registered, secret) });
	const update = defineWrite({ input: updateInput, sensitive: true, run: updateWith(registered, secret) });
	const check = defineRead({ input: checkInput, sensitive: true, run: checkWith(registered, secret) });
	return { resource: { list, services, create, update, delete: remove, check }, withStoredKey: useStoredWith(secret) };
}
