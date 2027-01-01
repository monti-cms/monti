import { expect, it } from "vitest";
import { addToTray, isInTray, refreshTray, removeFromTray, toggleInTray } from "./tray.ts";

const pieces = (...ids: string[]) => ids.map((id) => ({ id, title: id }));
const idsOf = (tray: readonly { id: string }[]) => tray.map(({ id }) => id);

it("INB-ADM-35 초안 바구니에 담기 · 빼기 · 토글 · 고친 값 반영을 계산한다", () => {
	const tray = pieces("a", "b");
	// INB-ADM-35.1
	expect(idsOf(addToTray(tray, pieces("b", "c", "c", "d")))).toEqual(["a", "b", "c", "d"]);
	// INB-ADM-35.1
	expect(idsOf(addToTray(tray, pieces(...Array.from({ length: 60 }, (_, index) => `n${index}`)))).slice(-1)).toEqual([
		"n47",
	]);
	// INB-ADM-35.2
	expect([idsOf(removeFromTray(tray, ["a"])), removeFromTray(tray, ["z"]) === tray]).toEqual([["b"], true]);
	// INB-ADM-35.2
	expect([
		idsOf(toggleInTray(tray, { id: "a", title: "a" })),
		idsOf(toggleInTray(tray, { id: "c", title: "c" })),
	]).toEqual([["b"], ["a", "b", "c"]]);
	// INB-ADM-35.2
	expect([isInTray(tray, "a"), isInTray(tray, "z")]).toEqual([true, false]);
	// INB-ADM-35.3
	expect(refreshTray(tray, { id: "a", title: "새 제목" })).toEqual([
		{ id: "a", title: "새 제목" },
		{ id: "b", title: "b" },
	]);
	// INB-ADM-35.3
	expect(refreshTray(tray, { id: "z", title: "없는 것" })).toBe(tray);
});
