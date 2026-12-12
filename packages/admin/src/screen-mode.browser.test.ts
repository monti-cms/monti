import { afterEach, describe, expect, it } from "vitest";
import { screenModeScript } from "./screen-mode.ts";

afterEach(() => {
	localStorage.clear();
	document.documentElement.removeAttribute("data-theme");
});

describe("screenModeScript", () => {
	it("저장한 모드를 첫 그림 전에 html의 data-theme에 건다", () => {
		localStorage.setItem("monti.admin.screenMode", JSON.stringify("dark"));
		new Function(screenModeScript())();
		expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
	});

	it("저장한 모드가 없거나 잘못되면 시스템의 모드를 건다", () => {
		localStorage.setItem("monti.admin.screenMode", "{broken");
		new Function(screenModeScript())();
		expect(["light", "dark"]).toContain(document.documentElement.getAttribute("data-theme"));
		localStorage.removeItem("monti.admin.screenMode");
		new Function(screenModeScript())();
		expect(["light", "dark"]).toContain(document.documentElement.getAttribute("data-theme"));
	});
});
