import { expect, it } from "vitest";
import { mdx } from "./index.ts";

it("MDX-PLG-1 `mdx()`는 `withMonti`가 관리자 화면과 스타일을 자동 연결할 수 있는 패키지 이름의 표시 플러그인을 반환한다", () => {
	const plugin = mdx();
	// MDX-PLG-1.1
	expect(plugin.name).toBe("@monti-cms/mdx");
	// MDX-PLG-1.2
	expect(Object.keys(plugin)).toEqual(["name"]);
});
