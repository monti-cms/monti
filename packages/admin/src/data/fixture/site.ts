import type { Block } from "@monti-cms/core";
import type { Core, Schema, TranslationStatus } from "../types.ts";
import type { FixtureContext } from "./context.ts";
import type { EntryRow, FixtureState, Seen } from "./state.ts";
import { copyOf, fail } from "./util.ts";

// 스키마 · 설정 · 키 · 세션 · 관리자 · 번역 상태의 fixture: core와 같은 입력·출력·실패.

export function fixtureSchema({ state }: FixtureContext): Core["schema"] {
	return {
		get: async () => copyOf(state.schema),
		update: async (input) => {
			if (!state.config.dev) fail("FORBIDDEN", "개발 서버에서만 스키마를 바꾼다");
			state.schema = copyOf(input as Schema);
			return copyOf(state.schema);
		},
	};
}

export function fixtureConfig({ state }: FixtureContext): Core["config"] {
	return {
		get: async () => copyOf(state.config),
		update: async (input) => {
			if (!state.config.dev) fail("FORBIDDEN", "개발 서버에서만 설정을 바꾼다");
			state.config.name = input.name;
			return { name: input.name };
		},
	};
}

export function fixtureKeys({ state, now, newId }: FixtureContext): Core["keys"] {
	const found = (id: string) => {
		const key = state.keys.get(id);
		if (key === undefined) fail("NOT_FOUND", "No key has this id");
		return key;
	};
	const out = ({ rejects: _r, ...key }: ReturnType<typeof found>) => copyOf(key);
	return {
		list: async () => [...state.keys.values()].map(out),
		create: async (input) => {
			const key = {
				id: newId(),
				service: input.service,
				name: input.name,
				last4: input.secret.slice(-4),
				created_at: now(),
			};
			state.keys.set(key.id, key);
			return out(key);
		},
		update: async (input) => {
			const key = found(input.id);
			key.name = input.name;
			if (input.secret !== undefined) Object.assign(key, { last4: input.secret.slice(-4), rejects: false });
			return out(key);
		},
		delete: async (input) => {
			found(input.id);
			state.keys.delete(input.id);
		},
		// fixture의 키 서비스: 저장된 키는 `rejects`, 새 비밀값은 "bad"가 들어 있으면 거절한다.
		check: async (input) => {
			const key = "id" in input ? found(input.id) : undefined;
			const service = key?.service ?? ("service" in input ? input.service : "");
			const rejected = key === undefined ? "secret" in input && input.secret.includes("bad") : key.rejects === true;
			if (rejected) fail("BAD_REQUEST", `"${service}" 연결 확인이 키를 거절했습니다`);
			return { ok: true as const };
		},
	};
}

/** fixture의 세션 토큰: 하나뿐이다(로그인하면 생기고 로그아웃하면 사라진다). */
const FIXTURE_TOKEN = "fixture-session";

export function fixtureSession({ state }: FixtureContext): Core["session"] {
	return {
		get: async () => ({
			admin: state.signedIn && state.admin !== null ? { id: state.admin.id, email: state.admin.email } : null,
		}),
		create: async (input) => {
			if (state.admin === null || input.email !== state.admin.email || input.password !== state.admin.password) {
				fail("UNAUTHORIZED", "이메일 또는 비밀번호가 틀렸습니다");
			}
			state.signedIn = true;
			return { token: FIXTURE_TOKEN };
		},
		delete: async () => {
			state.signedIn = false;
		},
	};
}

export function fixtureAdmin({ state, newId }: FixtureContext): Core["admin"] {
	return {
		create: async (input) => {
			if (state.admin !== null) fail("CONFLICT", "관리자가 이미 있다");
			state.admin = { id: newId(), email: input.email, password: input.password };
			state.signedIn = true;
			return { id: state.admin.id, email: input.email, token: FIXTURE_TOKEN };
		},
		update: async (input) => {
			if (state.admin === null) fail("NOT_FOUND", "관리자가 없다");
			if (input.currentPassword !== state.admin.password) fail("UNAUTHORIZED", "현재 비밀번호가 틀렸습니다");
			Object.assign(state.admin, { email: input.email, password: input.password });
			state.signedIn = false;
			return { id: state.admin.id, email: input.email };
		},
	};
}

// ---- 번역 상태: 번역 언어마다 확인해 둔 원문을 지금의 원문과 비교한다 ----

type Status = "unseen" | "seen" | "outdated";

function translationOf(state: FixtureState, id: string, locale: string) {
	const row = state.entries.get(id);
	if (row === undefined || row.trashed_at !== null) fail("NOT_FOUND", "글을 찾을 수 없다");
	if (locale === row.source_locale || !row.locales.has(locale)) fail("NOT_FOUND", "번역 언어가 아니다");
	return row;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function statusOf(state: FixtureState, row: EntryRow, locale: string): TranslationStatus {
	const source = row.locales.get(row.source_locale)?.draft;
	const seen: Seen = state.seen.get(`${row.id}:${locale}`) ?? { fields: {}, blocks: {} };
	const status = (recorded: boolean, value: unknown, now: unknown): Status =>
		!recorded ? "unseen" : same(value, now) ? "seen" : "outdated";
	const fields = Object.fromEntries(
		Object.keys(state.schema.collections[row.collection].fields).map((key) => {
			const recorded = Object.hasOwn(seen.fields, key);
			return [
				key,
				{
					status: status(recorded, seen.fields[key], source?.fields[key]),
					...(recorded ? { seen_value: seen.fields[key] } : {}),
				},
			];
		}),
	);
	const blocks = (source?.body?.blocks ?? []).map((block: Block) => {
		const record = seen.blocks[block.id];
		return {
			id: block.id,
			status: status(record !== undefined, record?.value, block),
			...(record?.link === undefined ? {} : { link: record.link }),
			...(record?.exclude ? { exclude: true as const } : {}),
		};
	});
	return copyOf({ id: row.id, collection: row.collection, locale, source_locale: row.source_locale, fields, blocks });
}

export function fixtureTranslationStatus({ state }: FixtureContext): Core["translationStatus"] {
	return {
		get: async (input) => statusOf(state, translationOf(state, input.id, input.locale), input.locale),
		list: async (input = {}) =>
			[...state.entries.values()]
				.filter((row) => row.trashed_at === null)
				.filter(
					(row) =>
						(input.id === undefined || row.id === input.id) &&
						(input.collection === undefined || row.collection === input.collection),
				)
				.flatMap((row) =>
					[...row.locales.keys()]
						.filter((locale) => locale !== row.source_locale && (input.locale === undefined || locale === input.locale))
						.map((locale) => {
							const found = statusOf(state, row, locale);
							const all = [...Object.values(found.fields), ...found.blocks].map((unit) => unit.status);
							return {
								id: row.id,
								collection: row.collection,
								locale,
								source_locale: row.source_locale,
								outdated_count: all.filter((s) => s === "outdated").length,
								unseen_count: all.filter((s) => s === "unseen").length,
							};
						}),
				),
		update: async (input) => {
			const row = translationOf(state, input.id, input.locale);
			const source = row.locales.get(row.source_locale)?.draft;
			const key = `${row.id}:${input.locale}`;
			const seen: Seen = copyOf(state.seen.get(key) ?? { fields: {}, blocks: {} });
			for (const [field, mark] of Object.entries(input.fields ?? {})) {
				if (mark === null) delete seen.fields[field];
				else seen.fields[field] = copyOf(source?.fields[field]);
			}
			for (const [blockId, change] of Object.entries(input.blocks ?? {})) {
				const block = source?.body?.blocks.find((b) => b.id === blockId);
				if (block === undefined) fail("BAD_REQUEST", `원문에 없는 블록이다: ${blockId}`);
				if (change === null) delete seen.blocks[blockId];
				else seen.blocks[blockId] = { value: copyOf(block), ...(change as object) };
			}
			state.seen.set(key, seen);
			return statusOf(state, row, input.locale);
		},
	};
}
