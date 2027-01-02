import { makeEntryVersion, parseEntryVersion } from "@monti-cms/core/entry-version";
import type { CoreEntry } from "../../../data/types.ts";
import type { EntryCopy } from "../../../fixtures/builders.ts";
import type { Fixtures } from "../../../fixtures/scenarios.ts";

/** 물리 사본의 순번은 날짜와 무관하다. 스키마 세대만 변경된 경우 읽을 때 새 세대를 합친다. */
export function currentVersion(state: Fixtures, collection: string, token: string): string {
	const version = parseEntryVersion(token);
	if (!version) throw new Error("메모리 글의 유효한 사본 버전이 필요하다");
	return makeEntryVersion(state.entryVersionClock?.epochs[collection] ?? version.epoch, version.revision);
}

export function copyRevision(token: string): string {
	const version = parseEntryVersion(token);
	if (!version) throw new Error("메모리 글의 유효한 사본 버전이 필요하다");
	return String(version.revision);
}

/** 버전을 한번 사용한 뒤 사본을 지워도 다시 쓰지 않는다. dryRun은 이 값을 실제 저장소에 반영하지 않는다. */
export function issueVersion(state: Fixtures, collection: string): { version: string; next: Fixtures } {
	const clock = state.entryVersionClock;
	if (!clock) throw new Error("메모리 버전 저장소를 먼저 준비해야 한다");
	const revision = BigInt(clock.revision) + 1n;
	return {
		version: makeEntryVersion(clock.epochs[collection] ?? "1", revision),
		next: { ...state, entryVersionClock: { ...clock, revision: String(revision) } },
	};
}

/** 저장 구조가 바뀐 컬렉션의 세대만 올린다. 사본 revision·수정 시각은 그대로이다. */
export function advanceEpoch(state: Fixtures, collection: string): Fixtures {
	const clock = state.entryVersionClock;
	if (!clock) throw new Error("메모리 버전 저장소를 먼저 준비해야 한다");
	const revision = String(BigInt(clock.revision) + 1n);
	return { ...state, entryVersionClock: { revision, epochs: { ...clock.epochs, [collection]: revision } } };
}

/** 데모 픽스처의 생략된 번역·발행본 버전을 보충한다. 이전 픽스처 객체와 고수위를 변경하지 않는다. */
export function prepareFixtureVersions(state: Fixtures, previous?: Fixtures): Fixtures {
	const old = previous?.entryVersionClock ?? state.entryVersionClock;
	let high = BigInt(old?.revision ?? "1");
	const epochs = { ...old?.epochs };
	const all = [...state.entries, ...state.trashedEntries];
	const include = (copy: Partial<EntryCopy>) => {
		for (const token of [copy.version, copy.published_version]) {
			const parsed = parseEntryVersion(token);
			if (!parsed) continue;
			if (parsed.revision > high) high = parsed.revision;
			if (parsed.epoch > high) high = parsed.epoch;
		}
	};
	for (const name of Object.keys(state.schema.collections)) epochs[name] ??= "1";
	for (const entry of all) {
		include(entry);
		for (const copy of Object.values(state.translations[entry.id] ?? {})) include(copy);
	}
	const used = new Set<string>();
	const valid = (token: unknown, collection: string): string => {
		const parsed = parseEntryVersion(token);
		const revision = parsed ? String(parsed.revision) : undefined;
		if (revision !== undefined && !used.has(revision)) {
			used.add(revision);
			return makeEntryVersion(epochs[collection] ?? "1", revision);
		}
		const next = String(++high);
		used.add(next);
		return makeEntryVersion(epochs[collection] ?? "1", next);
	};
	const translations = { ...state.translations };
	const publishedSnapshots = { ...state.publishedSnapshots };
	const prepare = (entry: CoreEntry): CoreEntry => {
		const { collection, id, source_locale } = entry;
		const copies = { ...translations[id] };
		const tokens = (copy: Partial<EntryCopy>, locale: string) => {
			const version = valid(copy.version, collection);
			const status = entry.locales[locale];
			const live = status === "published" || status === "changed";
			const published_version = live ? valid(copy.published_version, collection) : null;
			const key = `${id}:${locale}`;
			const snapshotKey = publishedSnapshots[key]
				? key
				: locale === source_locale && publishedSnapshots[id]
					? id
					: null;
			if (snapshotKey && live) {
				const snapshot = publishedSnapshots[snapshotKey];
				publishedSnapshots[snapshotKey] = {
					...snapshot,
					sourceRevision:
						snapshot.sourceRevision !== undefined
							? snapshot.sourceRevision
							: status === "published"
								? copyRevision(version)
								: null,
				};
			}
			return { version, published_version };
		};
		const prepared = { ...entry, ...tokens(entry, source_locale) };
		for (const locale of Object.keys(entry.locales)) {
			if (locale === source_locale) continue;
			const copy = copies[locale] ?? {};
			copies[locale] = { ...copy, ...tokens(copy, locale) };
		}
		translations[id] = copies;
		return prepared;
	};
	const entries = state.entries.map(prepare);
	const trashedEntries = state.trashedEntries.map(prepare);
	return {
		...state,
		entries,
		trashedEntries,
		translations,
		publishedSnapshots,
		entryVersionClock: { revision: String(high), epochs },
	};
}
