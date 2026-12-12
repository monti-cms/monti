import { describe, expect, it } from "vitest";
import { countChanges, type SettingsDraft } from "./settings-route.tsx";

const SAVED: SettingsDraft = {
	site: { name: "Monti 블로그", voice: "짧게", localeInUrl: "translated" },
	locales: ["ko", "en"],
};

describe("설정의 변경 수", () => {
	it("바뀐 사이트 칸마다, 더하거나 뺀 언어마다 하나씩 센다", () => {
		expect(countChanges(SAVED, SAVED)).toBe(0);
		const draft: SettingsDraft = {
			site: { ...SAVED.site, name: "새 이름", localeInUrl: "always" },
			locales: ["ko", "ja"],
		};
		expect(countChanges(SAVED, draft)).toBe(4);
	});
});
