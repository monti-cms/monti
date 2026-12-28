import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { screenModeScript } from "../screen-mode.ts";
import { elementsOf } from "./__test__/element-tree.ts";
import { AdminApp } from "./admin-client.tsx";
import { AdminPage } from "./admin-page.tsx";

// 브라우저 관리자 앱 전체를 Node에서 불러오지 않는다. 여기서는 어떤 요소를 어떤 props로 놓는지만 본다.
vi.mock("./admin-client.tsx", () => ({ AdminApp: () => null }));

const robots = expect.objectContaining({
	type: "meta",
	props: { name: "robots", content: "noindex, nofollow" },
});

describe("AdminPage 핵심 요구사항", () => {
	it("ADM-NXT-63 관리자 페이지는 검색 차단 메타 태그, 첫 그림 전 화면 모드 스크립트, 직렬화 옵션을 받은 기본 클라이언트 앱을 렌더링한다", () => {
		const elements = elementsOf(AdminPage({ baseUrl: "/cms/api", basePath: "/cms", credentials: "include" }));
		const script = elements.findIndex((element) => element.type === "script");
		const app = elements.findIndex((element) => element.type === AdminApp);
		// ADM-NXT-63.1
		expect(elements).toContainEqual(robots);
		// ADM-NXT-63.2
		expect({ text: elements[script]?.props.children, beforeApp: script < app }).toEqual({
			text: screenModeScript(),
			beforeApp: true,
		});
		// ADM-NXT-63.3
		expect(elements[app]?.props).toStrictEqual({ baseUrl: "/cms/api", basePath: "/cms", credentials: "include" });
	});

	it("ADM-NXT-64 플러그인을 쓰는 사이트가 클라이언트 자식을 넘기면 기본 앱 대신 그 자식을 메타 태그와 스크립트 뒤에 렌더링한다", () => {
		const customAdmin = createElement("main", { id: "custom-admin" });
		const elements = elementsOf(AdminPage({ children: customAdmin }));
		// ADM-NXT-64.1
		expect(elements).toEqual(
			expect.arrayContaining([
				robots,
				expect.objectContaining({ type: "script", props: { children: screenModeScript() } }),
			]),
		);
		// ADM-NXT-64.2
		expect(elements.slice(elements.findIndex((element) => element.type === "script") + 1)).toEqual([customAdmin]);
	});
});
