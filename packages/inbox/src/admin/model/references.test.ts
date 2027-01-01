import { expect, it } from "vitest";
import {
	isLinkedTo,
	isUsedIn,
	linksWith,
	mergeReferences,
	splitByUse,
	withoutPending,
	withPending,
} from "./references.ts";

const AT = "2027-01-01T00:00:00.000Z";
const here = { collection: "posts", entry_id: "e1" };
const other = { collection: "posts", entry_id: "e2" };
/** ID가 같아도 컬렉션이 다르면 다른 글이다. */
const namesake = { collection: "pages", entry_id: "e1" };

const piece = (id: string, used_at?: string | null, change: { pinned_at?: string; created_at?: string } = {}) => ({
	id,
	pinned_at: null,
	created_at: AT,
	entries: [{ ...other, used_at: AT }, ...(used_at === undefined ? [] : [{ ...here, used_at }])],
	...change,
});
const idsOf = (items: readonly { id: string }[]) => items.map(({ id }) => id);

it("INB-ADM-47 조각의 글 연결 · 사용 표시 계산은 지금 글의 것만 읽고 바꾼다", () => {
	const elsewhere = [
		{ ...other, used_at: AT },
		{ ...namesake, used_at: AT },
	];
	const unused = [...elsewhere, { ...here, used_at: null }];
	// INB-ADM-47.1
	expect([isLinkedTo(elsewhere, here), isLinkedTo(unused, here)]).toEqual([false, true]);
	// INB-ADM-47.1
	expect([isUsedIn(elsewhere, here), isUsedIn(unused, here), isUsedIn([{ ...here, used_at: AT }], here)]).toEqual([
		false,
		false,
		true,
	]);
	// INB-ADM-47.2
	expect(linksWith(unused, here, { used: true })).toStrictEqual([other, namesake, { ...here, used: true }]);
	// INB-ADM-47.2
	expect([linksWith(elsewhere, here, {}), linksWith(unused, here, null)]).toStrictEqual([
		[other, namesake, here],
		[other, namesake],
	]);

	const { left, used } = splitByUse([piece("a", AT), piece("b", null), piece("c", AT), piece("d")], here);
	// INB-ADM-47.3
	expect([idsOf(left), idsOf(used)]).toEqual([
		["b", "d"],
		["a", "c"],
	]);

	const pending = withPending(withPending([], piece("a"), null), piece("b"), null);
	// INB-ADM-47.4
	expect(withPending(pending, piece("a"), AT).map(({ item, used_at }) => [item.id, used_at])).toEqual([
		["b", null],
		["a", AT],
	]);
	// INB-ADM-47.4
	expect(withoutPending(pending, ["a", "z"]).map(({ item }) => item.id)).toEqual(["b"]);

	const merged = mergeReferences(
		[piece("old", null, { created_at: "2026-12-01T00:00:00.000Z" }), piece("both", AT)],
		[
			{ item: piece("both"), used_at: null },
			{ item: piece("newer", undefined, { created_at: "2027-01-02T00:00:00.000Z" }), used_at: AT },
			{ item: piece("pinned", undefined, { pinned_at: AT, created_at: "2026-11-01T00:00:00.000Z" }), used_at: null },
		],
		here,
	);
	// INB-ADM-47.5
	expect(merged.map(({ id, entries }) => [id, isUsedIn(entries, here)])).toEqual([
		["pinned", false],
		["newer", true],
		["both", true],
		["old", false],
	]);
	// INB-ADM-47.5
	expect(merged.every(({ entries }) => isLinkedTo(entries, here) && isLinkedTo(entries, other))).toBe(true);
});
