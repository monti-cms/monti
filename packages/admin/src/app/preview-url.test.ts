import { describe, expect, it } from "vitest";
import { previewUrlOf } from "./preview-url.ts";

const urlAt = (baseUrl: string) => previewUrlOf(baseUrl, { id: "id&x=1", locale: "한국어&a=b" });

describe("previewUrlOf", () => {
	it("ADM-APP-58 미리보기 진입 URL은 <code>baseUrl</code> 끝 슬래시와 빈 루트를 정규화하고 <code>id</code>와 <code>locale</code> 쿼리 값을 인코딩한다", () => {
		const pathOf = (baseUrl: string) => urlAt(baseUrl).split("?")[0];
		// ADM-APP-58.1
		expect(["/cms/api/", "/api"].map(pathOf)).toEqual(["/cms/api/preview", "/api/preview"]);
		// ADM-APP-58.2
		expect(["", "/"].map(pathOf)).toEqual(["/preview", "/preview"]);
		// ADM-APP-58.3
		expect(urlAt("/api").split("?")[1]).toBe("id=id%26x%3D1&locale=%ED%95%9C%EA%B5%AD%EC%96%B4%26a%3Db");
	});
});
