import { describe, expect, it } from "vitest";
import { resolvePluginMediaUses } from "./media-uses.ts";

describe("플러그인 미디어 사용처", () => {
	it("ADM-PLG-39 등록된 플러그인의 미디어 사용처 렌더러를 추리고 예약 종류·빈 문자열·중복 종류·중복 플러그인을 제외한다", () => {
		const firstInbox = { kind: "inbox" };
		const notes = { kind: "notes" };
		const plugins = [
			{ name: "inbox", mediaUses: [{ kind: "entry" }, { kind: "" }, firstInbox, { kind: "inbox" }] },
			{ name: "bare" },
			{ name: "notes", mediaUses: [{ kind: "template" }, { kind: "  " }, notes] },
			{ name: "inbox", mediaUses: [{ kind: "duplicate-plugin-kind" }] },
		];
		const resolved = resolvePluginMediaUses(plugins);
		// ADM-PLG-39.1
		expect(resolved.map((use) => [firstInbox, notes].indexOf(use))).toEqual([0, 1]);
	});
});
