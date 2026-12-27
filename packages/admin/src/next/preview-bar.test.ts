import { PreviewBanner } from "@monti-cms/ui/preview-bar";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { elementsOf } from "./__test__/element-tree.ts";
import { PreviewBar } from "./preview-bar.tsx";

const next = vi.hoisted(() => ({ draftMode: vi.fn(), cookies: vi.fn() }));
vi.mock("next/headers", () => next);

beforeEach(() => {
	next.draftMode.mockResolvedValue({ isEnabled: true });
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("PreviewBar 핵심 요구사항", () => {
	it("ADM-NXT-32 초안 모드가 꺼져 있으면 미리보기 막대는 아무것도 그리지 않고 쿠키를 읽지 않는다", async () => {
		next.draftMode.mockResolvedValue({ isEnabled: false });
		const result = await PreviewBar();
		// ADM-NXT-32.1
		expect(result).toBeNull();
		// ADM-NXT-32.2
		expect(next.cookies).not.toHaveBeenCalled();
	});

	it("ADM-NXT-33 초안 모드가 켜져 있으면 미리보기 막대가 검색 차단 메타 태그와 비프리페치 종료 링크를 그린다", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const elements = elementsOf(
			await PreviewBar({ apiPath: "/cms/api/", labels: { preview: "초안 미리보기", exit: "미리보기 끝내기" } }),
		);
		const banner = { label: "초안 미리보기", exitLabel: "미리보기 끝내기", exitHref: "/cms/api/preview/exit" };
		const links = elementsOf(PreviewBanner(banner)).filter((element) => element.type === "a");
		// ADM-NXT-33.1
		expect(elements).toContainEqual(
			expect.objectContaining({ type: "meta", props: { name: "robots", content: "noindex, nofollow" } }),
		);
		// ADM-NXT-33.2
		expect(elements).toContainEqual(expect.objectContaining({ type: PreviewBanner, props: banner }));
		// ADM-NXT-33.3
		expect(links.map((link) => link.props.href)).toEqual(["/cms/api/preview/exit"]);
		// ADM-NXT-33.4
		expect(fetchSpy).not.toHaveBeenCalled();
	});
});

describe("PreviewBar 경계 · 방어 검증", () => {
	it("ADM-NXT-37 미리보기 막대에 외부 출처 API 경로를 넘기면 거절한다", async () => {
		// ADM-NXT-37.1
		await expect(PreviewBar({ apiPath: "https://evil.example/api" })).rejects.toThrow("안전하지 않은 API 경로");
	});

	it("ADM-NXT-38 미리보기 막대에 쿼리 문자열이 붙은 API 경로를 넘기면 거절한다", async () => {
		// ADM-NXT-38.1
		await expect(PreviewBar({ apiPath: "/api?x=1" })).rejects.toThrow("안전하지 않은 API 경로");
	});

	it("ADM-NXT-39 미리보기 막대에 프로토콜 상대 API 경로를 넘기면 거절한다", async () => {
		// ADM-NXT-39.1
		await expect(PreviewBar({ apiPath: "//evil.example/api" })).rejects.toThrow("안전하지 않은 API 경로");
	});

	it("ADM-NXT-40 미리보기 막대에 해시가 붙은 API 경로를 넘기면 거절한다", async () => {
		// ADM-NXT-40.1
		await expect(PreviewBar({ apiPath: "/api#frag" })).rejects.toThrow("안전하지 않은 API 경로");
	});

	it("ADM-NXT-41 미리보기 막대에 역슬래시가 포함된 API 경로를 넘기면 거절한다", async () => {
		// ADM-NXT-41.1
		await expect(PreviewBar({ apiPath: "/\\evil.example/api" })).rejects.toThrow("안전하지 않은 API 경로");
	});
});
