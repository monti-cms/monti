import { describe, expect, it, vi } from "vitest";
import { createRouterAddress } from "./router-address.ts";

describe("createRouterAddress", () => {
	it("회귀: navigate는 옵션에서 replace만 쓰고, 섞여 들어온 href 같은 값은 검사한 자리를 덮지 못한다", () => {
		const navigate = vi.fn(async () => {});
		const address = createRouterAddress({ navigate } as unknown as Parameters<typeof createRouterAddress>[0], "/admin");
		const smuggled = { replace: true, href: "https://evil.example", to: "/trash", reloadDocument: true };
		address.navigate("/tools/keys", smuggled);
		address.navigate("/media");
		expect(navigate.mock.calls).toStrictEqual([
			[{ href: "/admin/tools/keys", replace: true }],
			[{ href: "/admin/media", replace: undefined }],
		]);
	});
});
