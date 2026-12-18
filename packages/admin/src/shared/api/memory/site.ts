import type { ApiKey, Doc, Entry, MediaDetail, Template } from "../../../data/types.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";
import { AdminClientError } from "../client.ts";
import { found, type Handlers, replaced } from "./store.ts";

// `schema` · `config` · `keys` · `templates` · `translationStatus` · `session`의 메모리 작업.
// 키의 비밀값은 저장하지 않고 끝 네 자리만 남긴다(core도 원문을 돌려주지 않는다). 흉내 내지 않는 것: `keys.check`는 서비스에
// 묻지 않고 늘 통과하고, `translationStatus.update`는 확인 기록을 남기지 않고 지금 상태만 돌려준다.

export const schema: Handlers<"schema"> = {
	get: (state) => ({ out: state.schema }),
	update: (state, input) => ({ out: input, next: { ...state, schema: input } }),
};

export const config: Handlers<"config"> = {
	get: (state) => ({ out: { name: state.siteName } }),
	update: (state, input) => ({ out: { name: input.name }, next: { ...state, siteName: input.name } }),
};

export const keys: Handlers<"keys"> = {
	list: (state) => ({ out: state.keys }),
	create: (state, input) => {
		const key: ApiKey = {
			id: crypto.randomUUID(),
			service: input.service,
			name: input.name,
			last4: input.secret.slice(-4),
			created_at: new Date(),
		};
		return { out: key, next: { ...state, keys: [key, ...state.keys] } };
	},
	update: (state, input) => {
		const key = found(state.keys, input.id, "키");
		const next = { ...key, name: input.name, last4: input.secret?.slice(-4) ?? key.last4 };
		return { out: next, next: { ...state, keys: replaced(state.keys, input.id, () => next) } };
	},
	delete: (state, input) => {
		found(state.keys, input.id, "키");
		return { out: undefined, next: { ...state, keys: state.keys.filter((key) => key.id !== input.id) } };
	},
	check: (state, input) => {
		if ("id" in input) found(state.keys, input.id, "키");
		return { out: { ok: true } };
	},
};

export const templates: Handlers<"templates"> = {
	list: (state, input) => ({
		out: state.templates.filter((item) => input?.collection === undefined || item.collection === input.collection),
	}),
	get: (state, input) => ({ out: found(state.templates, input.id, "템플릿") }),
	create: (state, input) => {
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
		const template = found(state.templates, input.id, "템플릿");
		const next = {
			...template,
			name: input.name ?? template.name,
			content: input.content === undefined ? template.content : (input.content as Doc),
			updated_at: new Date(),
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

/** 번역 언어 하나의 상태: 픽스처는 확인 기록을 따로 두지 않으므로 필드는 모두 아직 확인하지 않음(`unseen`)이다. */
function statusOf(state: Fixtures, entry: Entry, locale: string) {
	const keys = Object.keys(state.schema.collections[entry.collection]?.fields ?? {});
	const { id, collection, source_locale } = entry;
	const fields = Object.fromEntries(keys.map((key) => [key, { status: "unseen" as const }]));
	return { id, collection, locale, source_locale, fields, blocks: [] };
}

/** 번역 언어가 있는 글. 원문 언어나 없는 언어면 `NOT_FOUND`. */
function translated(state: Fixtures, input: { id: string; locale: string }): Entry {
	const entry = found(state.entries, input.id, "글");
	if (entry.source_locale !== input.locale && input.locale in entry.locales) return entry;
	throw new AdminClientError("NOT_FOUND", `번역 언어가 없다: ${input.locale}`);
}

export const translationStatus: Handlers<"translationStatus"> = {
	get: (state, input) => ({ out: statusOf(state, translated(state, input), input.locale) }),
	list: (state, input = {}) => {
		const rows = state.entries.filter(
			(entry) =>
				(input.id === undefined || entry.id === input.id) &&
				(input.collection === undefined || entry.collection === input.collection),
		);
		const out = rows.flatMap((entry) =>
			Object.keys(entry.locales)
				.filter((locale) => locale !== entry.source_locale && (input.locale === undefined || input.locale === locale))
				.map((locale) => {
					const { fields, blocks: _blocks, ...rest } = statusOf(state, entry, locale);
					return { ...rest, outdated_count: 0, unseen_count: Object.keys(fields).length };
				}),
		);
		return { out };
	},
	update: (state, input) => ({ out: statusOf(state, translated(state, input), input.locale) }),
};

/** 로그인 상태(데모는 로그인한 채 시작한다). `session.create`는 픽스처 관리자의 이메일이면 비밀번호를 보지 않고 들인다. */
export function sessionHandlers(): Handlers<"session"> {
	let signedIn = true;
	return {
		get: (state) => ({ out: { admin: signedIn ? state.admin : null } }),
		create: (state, input) => {
			if (input.email !== state.admin.email)
				throw new AdminClientError("UNAUTHORIZED", "이메일이나 비밀번호가 맞지 않다");
			signedIn = true;
			return { out: { token: crypto.randomUUID() } };
		},
		delete: () => {
			signedIn = false;
			return { out: undefined };
		},
	};
}
