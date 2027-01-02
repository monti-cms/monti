import { COLLECTION_ICONS } from "@monti-cms/core/icons";
import { normalizeKeyBaseUrl } from "@monti-cms/core/rules";
import { invalidatesEpoch, semanticOf } from "@monti-cms/core/schema-semantic";
import { z } from "zod";
import type {
	CoreApiKey as ApiKey,
	Collection,
	CoreOut,
	Doc,
	Field,
	KeyServiceInfo,
	CoreMediaDetail as MediaDetail,
	Schema,
	CoreTemplate as Template,
} from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { advanceEpoch } from "./entry-version.ts";
import { found, type Handlers, replaced } from "./store.ts";

const isoTimestamp = z.iso.datetime({ offset: true });

function isControlCode(code: number): boolean {
	return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

function isValidLocale(code: string): boolean {
	if (code.length === 0 || /\s/.test(code) || code.includes("/") || code.includes("\\")) return false;
	return [...code].every((character) => !isControlCode(character.codePointAt(0) as number));
}

function rejectInvalidLocales(locales: readonly string[]): void {
	if (locales.length === 0 || !locales.every(isValidLocale)) {
		throw new AdminClientError("BAD_REQUEST", "올바른 언어 목록이 아니다");
	}
	if (new Set(locales.map((code) => code.toLowerCase())).size !== locales.length) {
		throw new AdminClientError("BAD_REQUEST", "언어 목록에 대소문자만 다른 중복 코드가 있다");
	}
}

/** core처럼 목록에 없는 아이콘 이름을 거절한다. */
function rejectInvalidIcons(collections: Schema["collections"]): void {
	const isKnown = ({ icon }: Collection) => icon === undefined || COLLECTION_ICONS.includes(icon);
	if (!Object.values(collections).every(isKnown)) throw new AdminClientError("BAD_REQUEST", "목록에 없는 아이콘이다");
}

function canonical(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	if (typeof value === "object" && value !== null) {
		const entries = Object.entries(value)
			.filter(([, item]) => item !== undefined)
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
			.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`);
		return `{${entries.join(",")}}`;
	}
	return JSON.stringify(value);
}

/** 키 순서도 스키마의 일부인 목록을 순서쌍 배열로 바꾼다. `canonical`은 객체의 키 순서를 버리지만 배열의 순서는 지킨다. */
function ordered<T>(items: Record<string, T>, normalize: (item: T) => unknown): [string, unknown][] {
	return Object.entries(items).map(([key, item]) => [key, normalize(item)]);
}

const orderedField = (field: Field): unknown =>
	field.type === "conditional" ? { ...field, options: ordered(field.options, orderedFields) } : field;

/** 컬렉션 하나나 분기 하나. 그 안 필드의 순서를 지킨다. */
function orderedFields({ fields, ...rest }: Pick<Collection, "fields">): unknown {
	return { ...rest, fields: ordered(fields, orderedField) };
}

/** core와 같이 컬렉션 · 필드 · 분기 · 하위 필드의 순서까지 견준다. 정의 하나 안의 속성 순서는 보지 않는다. */
const canonicalCollections = (collections: Schema["collections"]): string =>
	canonical(ordered(collections, orderedFields));

function rejectStaleSchema(
	expected: { locales?: readonly string[]; collections?: Schema["collections"] } | undefined,
	current: Schema,
): void {
	if (expected === undefined) return;
	if (expected.locales === undefined && expected.collections === undefined) {
		throw new AdminClientError("BAD_REQUEST", "기준 스키마에는 locales 또는 collections 중 하나 이상이 있어야 한다");
	}
	if (expected.locales !== undefined) rejectInvalidLocales(expected.locales);
	if (expected.collections !== undefined) rejectInvalidIcons(expected.collections);
	if (expected.locales !== undefined && canonical(expected.locales) !== canonical(current.locales)) {
		throw new AdminClientError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
	if (
		expected.collections !== undefined &&
		canonicalCollections(expected.collections) !== canonicalCollections(current.collections)
	) {
		throw new AdminClientError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
	}
}

// `schema` · `config` · `keys` · `templates` · `session`의 메모리 작업.
// 키의 비밀값은 저장하지 않고 끝 네 자리만 남긴다(core도 원문을 돌려주지 않는다). 흉내 내지 않는 것: `keys.check`는 등록된
// 서비스면 그 서비스에 묻지 않고 늘 통과한다.

function requireDev(state: { dev: boolean }): void {
	if (!state.dev) throw new AdminClientError("FORBIDDEN", "개발 서버에서만 설정과 스키마를 바꿀 수 있다");
}

export const schema: Handlers<"schema"> = {
	get: (state) => ({ out: state.schema }),
	update: (state, input) => {
		requireDev(state);
		if (input.locales === undefined && input.collections === undefined) {
			throw new AdminClientError("BAD_REQUEST", "locales 또는 collections 중 하나 이상을 지정해야 한다");
		}
		if (input.locales !== undefined) rejectInvalidLocales(input.locales);
		rejectInvalidIcons(input.collections ?? {});
		rejectStaleSchema(input.expected, state.schema);
		const nextSchema: Schema = structuredClone({
			locales: input.locales ?? state.schema.locales,
			collections: input.collections ?? state.schema.collections,
		});
		let next: Fixtures = { ...state, schema: nextSchema };
		for (const [name, definition] of Object.entries(nextSchema.collections)) {
			const previous = state.schema.collections[name];
			if (!previous || invalidatesEpoch(semanticOf(previous), semanticOf(definition))) next = advanceEpoch(next, name);
		}
		return { out: nextSchema, next };
	},
};

/** 저장소가 있다는 표시. 서버의 저장소는 함수뿐이라 HTTP의 JSON에서는 `{}`로 온다. */
const memoryStorage = {} as NonNullable<CoreOut<"config", "get">["storage"]>;

export const config: Handlers<"config"> = {
	get: (state) => ({
		out: { name: state.siteName, dev: state.dev, storage: state.storage ? memoryStorage : undefined },
	}),
	update: (state, input) => {
		requireDev(state);
		if (input.name.length === 0) {
			throw new AdminClientError("BAD_REQUEST", "사이트 이름은 비어 있을 수 없다");
		}
		return { out: { name: input.name }, next: { ...state, siteName: input.name } };
	},
};

/**
 * core처럼 입력받은 `base_url`을 저장할 모양으로 바꾼다. 주소를 받지 않는 서비스에 주거나(`info`가 없으면 등록되지 않은 서비스다),
 * 공개 `https://` 주소가 아니면 거절한다.
 */
function checkedBaseUrl(info: KeyServiceInfo | undefined, value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	const baseUrl = info?.baseUrl === true ? normalizeKeyBaseUrl(value) : undefined;
	if (baseUrl === undefined) throw new AdminClientError("BAD_REQUEST", "이 키에 쓸 수 없는 base_url이다");
	return baseUrl;
}

/** `checkedBaseUrl`과 같지만, 주소를 받는 서비스인데 주소가 없으면 거절한다. */
function requiredBaseUrl(info: KeyServiceInfo, value: string | undefined): string | undefined {
	if (info.baseUrl === true && value === undefined) {
		throw new AdminClientError("BAD_REQUEST", `"${info.service}" 키에는 base_url이 있어야 한다`);
	}
	return checkedBaseUrl(info, value);
}

/** core처럼 `service`에 새로 연결할 키의 주소를 정한다. 등록된 서비스여야 하고, 주소를 받지 않는 서비스면 `null`이다. */
function newConnectionUrl(info: KeyServiceInfo | undefined, service: string, value: string | undefined): string | null {
	if (info === undefined) throw new AdminClientError("BAD_REQUEST", `"${service}" 키를 쓰는 플러그인이 없다`);
	return requiredBaseUrl(info, value) ?? null;
}

/** `keys`의 작업. core처럼 등록된 서비스(`services`)의 키만 새로 받고, 확인도 그 서비스만 한다. */
export function keyHandlers(services: readonly KeyServiceInfo[]): Handlers<"keys"> {
	const infoOf = (service: string) => services.find((item) => item.service === service);
	return {
		list: (state) => ({ out: state.keys }),
		services: () => ({ out: services.map((item) => ({ ...item })) }),
		create: (state, input) => {
			if (input.service.length === 0 || input.name.length === 0 || input.secret.length === 0) {
				throw new AdminClientError("BAD_REQUEST", "서비스·이름·비밀값은 비어 있을 수 없다");
			}
			const base_url = newConnectionUrl(infoOf(input.service), input.service, input.base_url);
			if (state.keys.some((item) => item.name === input.name)) {
				throw new AdminClientError("CONFLICT", `같은 이름의 키가 이미 있다: ${input.name}`);
			}
			const key: ApiKey = {
				id: crypto.randomUUID(),
				service: input.service,
				name: input.name,
				last4: input.secret.slice(-4),
				base_url,
				created_at: new Date(),
			};
			return { out: key, next: { ...state, keys: [key, ...state.keys] } };
		},
		update: (state, input) => {
			if (input.name.length === 0 || input.secret === "") {
				throw new AdminClientError("BAD_REQUEST", "이름과 비밀값은 비어 있을 수 없다");
			}
			const key = found(state.keys, input.id, "키");
			const service = input.service ?? key.service;
			const base_url =
				service === key.service
					? (checkedBaseUrl(infoOf(service), input.base_url) ?? key.base_url)
					: newConnectionUrl(infoOf(service), service, input.base_url);
			if (input.secret === undefined && (service !== key.service || base_url !== key.base_url)) {
				throw new AdminClientError("BAD_REQUEST", "공급자나 주소를 바꾸려면 새 비밀 키도 함께 입력해야 한다");
			}
			if (state.keys.some((item) => item.id !== input.id && item.name === input.name)) {
				throw new AdminClientError("CONFLICT", `같은 이름의 키가 이미 있다: ${input.name}`);
			}
			const next = { ...key, service, name: input.name, last4: input.secret?.slice(-4) ?? key.last4, base_url };
			return { out: next, next: { ...state, keys: replaced(state.keys, input.id, () => next) } };
		},
		delete: (state, input) => {
			found(state.keys, input.id, "키");
			return { out: undefined, next: { ...state, keys: state.keys.filter((key) => key.id !== input.id) } };
		},
		check: (state, input) => {
			if ("id" in input && "base_url" in input) {
				throw new AdminClientError("BAD_REQUEST", "저장된 키는 저장된 주소로만 확인한다");
			}
			const key = "id" in input ? found(state.keys, input.id, "키") : { service: input.service, base_url: null };
			const info = infoOf(key.service);
			if (info === undefined) {
				throw new AdminClientError("NOT_FOUND", `"${key.service}" 키를 확인하는 플러그인이 없다`);
			}
			const stored = info.baseUrl === true ? key.base_url : null;
			requiredBaseUrl(info, "id" in input ? (stored ?? undefined) : input.base_url);
			return { out: { ok: true } };
		},
	};
}

export const templates: Handlers<"templates"> = {
	list: (state, input) => ({
		out: state.templates.filter((item) => input?.collection === undefined || item.collection === input.collection),
	}),
	get: (state, input) => ({ out: found(state.templates, input.id, "템플릿") }),
	create: (state, input) => {
		if (!Object.hasOwn(state.schema.collections, input.collection)) {
			throw new AdminClientError("BAD_REQUEST", `"${input.collection}" 컬렉션이 없다`);
		}
		if (input.name.length === 0) {
			throw new AdminClientError("BAD_REQUEST", "템플릿 이름은 비어 있을 수 없다");
		}
		if (state.templates.some((item) => item.collection === input.collection && item.name === input.name)) {
			throw new AdminClientError("CONFLICT", `같은 이름의 템플릿이 이미 있다: ${input.name}`);
		}
		const now = new Date();
		const template: Template = {
			id: crypto.randomUUID(),
			collection: input.collection,
			name: input.name,
			content: input.content as Doc,
			created_at: now,
			updated_at: now,
		};
		return { out: template, next: { ...state, templates: [template, ...state.templates] } };
	},
	update: (state, input) => {
		if (input.name === "") {
			throw new AdminClientError("BAD_REQUEST", "템플릿 이름은 비어 있을 수 없다");
		}
		const template = found(state.templates, input.id, "템플릿");
		if (input.expected_updated_at !== undefined) {
			if (!isoTimestamp.safeParse(input.expected_updated_at).success) {
				throw new AdminClientError("BAD_REQUEST", "올바른 ISO 8601 시각 형식이 아니다");
			}
			if (new Date(input.expected_updated_at).getTime() !== template.updated_at.getTime()) {
				throw new AdminClientError("CONFLICT", "읽어 둔 뒤 다른 수정이 먼저 저장되었다");
			}
		}
		const nextName = input.name ?? template.name;
		if (
			state.templates.some(
				(item) => item.id !== template.id && item.collection === template.collection && item.name === nextName,
			)
		) {
			throw new AdminClientError("CONFLICT", `같은 이름의 템플릿이 이미 있다: ${nextName}`);
		}
		const next = {
			...template,
			name: nextName,
			content: input.content === undefined ? template.content : (input.content as Doc),
			updated_at: new Date(Math.max(Date.now(), template.updated_at.getTime() + 1)),
		};
		return { out: next, next: { ...state, templates: replaced(state.templates, input.id, () => next) } };
	},
	delete: (state, input) => {
		found(state.templates, input.id, "템플릿");
		const rest = state.templates.filter((item) => item.id !== input.id);
		const unused = (file: MediaDetail): MediaDetail => ({
			...file,
			uses: file.uses.filter((use) => use.source_kind !== "template" || use.source_id !== input.id),
		});
		const next = {
			...state,
			templates: rest,
			media: state.media.map(unused),
			trashedMedia: state.trashedMedia.map(unused),
		};
		return { out: undefined, next };
	},
};

/** 로그인 상태(데모는 기본으로 로그인한 채 시작한다). `session.create`는 픽스처 관리자의 이메일과 비어 있지 않은 비밀번호를 들인다. */
export function sessionHandlers(initialSignedIn = true): Handlers<"session"> {
	let signedIn = initialSignedIn;
	return {
		get: (state) => ({ out: { admin: signedIn ? state.admin : null } }),
		create: (state, input) => {
			if (input.email !== state.admin.email || input.password === "")
				throw new AdminClientError("UNAUTHORIZED", "이메일이나 비밀번호가 맞지 않다");
			return {
				out: { ok: true },
				commit: () => {
					signedIn = true;
				},
			};
		},
		delete: () => ({
			out: undefined,
			commit: () => {
				signedIn = false;
			},
		}),
	};
}
