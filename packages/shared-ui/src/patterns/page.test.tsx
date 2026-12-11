// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Banner } from "../primitives/banner.tsx";
import { markup, mount } from "../test/dom.ts";
import { Empty, EmptyStep } from "./empty.tsx";
import { BannerArea, PageBanner } from "./page-banner.tsx";
import { PageHeader, PagePath } from "./page-header.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

describe("PageHeader", () => {
	it("제목은 h1이고 잘리는 상자에 담지 않으며(줄 바꿈), 주소만 잘리는 값이다", () => {
		const doc = new DOMParser().parseFromString(
			markup(<PageHeader title="게시글" address="/posts/:slug" note="5 / 26편" />),
			"text/html",
		);
		expect(doc.querySelector("h1")?.textContent).toBe("게시글");
		expect(doc.querySelector("h1 .mt-cut")).toBeNull();
		expect(doc.querySelector(".mt-page-header-address .mt-cut")?.hasAttribute("data-mono")).toBe(true);
		expect(doc.querySelector(".mt-page-header")?.getAttribute("data-layout")).toBe("ruled");
	});
});

describe("PagePath", () => {
	it("연 폴더는 aria-current, 위 폴더는 누르면 돌아가고, 접은 폴더는 ⋯ 메뉴에 있다", async () => {
		const onRoot = vi.fn();
		const onHidden = vi.fn();
		const view = mount(
			<PagePath
				label="폴더 경로"
				steps={[{ label: "미디어", onSelect: onRoot }, { label: "표지", onSelect: onHidden }, { label: "지역별" }]}
				fold={1}
				foldLabel="가린 폴더"
				current="대표 사진"
			/>,
		);
		cleanup = view.unmount;
		expect(view.container.querySelector("[aria-current=page]")?.textContent).toBe("대표 사진");
		const steps = [...view.container.querySelectorAll<HTMLButtonElement>(".mt-page-path-step")];
		expect(steps.map((step) => step.textContent)).toEqual(["미디어", "지역별"]);
		await act(async () => steps[0]?.click());
		expect(onRoot).toHaveBeenCalledOnce();
		const fold = view.container.querySelector("button[aria-label='가린 폴더']") as HTMLButtonElement;
		await act(async () => fold.click());
		await settle();
		const hidden = [...document.querySelectorAll<HTMLElement>(".mt-menu-row")].find(
			(row) => row.textContent === "표지",
		);
		await act(async () => hidden?.click());
		expect(onHidden).toHaveBeenCalledOnce();
	});
});

describe("Empty", () => {
	it("일은 href가 있으면 링크, 없으면 버튼이고, 번호는 순서가 있을 때만 그린다", async () => {
		const onSelect = vi.fn();
		const view = mount(
			<Empty title="아직 글이 없습니다">
				<EmptyStep onSelect={onSelect}>새 글 쓰기</EmptyStep>
				<EmptyStep href="#import" number="02">
					가져오기
				</EmptyStep>
			</Empty>,
		);
		cleanup = view.unmount;
		const [first, second] = [...view.container.querySelectorAll<HTMLElement>(".mt-empty-step")];
		expect(first?.tagName).toBe("BUTTON");
		expect(second?.tagName).toBe("A");
		expect(first?.querySelector(".mt-empty-step-number")).toBeNull();
		expect(second?.querySelector(".mt-empty-step-number")?.textContent).toBe("02");
		await act(async () => first?.click());
		expect(onSelect).toHaveBeenCalledOnce();
	});
});

describe("BannerArea · PageBanner", () => {
	it("페이지의 띠는 화면 맨 위 라이브 영역에, 틀의 띠 아래로 그려진다", async () => {
		const view = mount(
			<BannerArea banner={<Banner title="로그인이 풀렸습니다" tone="danger" />}>
				<main>
					<PageBanner>
						<Banner title="읽을 수 없는 키가 있습니다" />
					</PageBanner>
				</main>
			</BannerArea>,
		);
		cleanup = view.unmount;
		await settle();
		const area = view.container.querySelector(".mt-banner-area") as HTMLElement;
		expect(area.getAttribute("aria-live")).toBe("polite");
		expect([...area.querySelectorAll(".mt-banner")].map((each) => each.textContent)).toEqual([
			"로그인이 풀렸습니다",
			"읽을 수 없는 키가 있습니다",
		]);
		expect(view.container.querySelector("main .mt-banner")).toBeNull();
	});

	it("띠 자리가 없으면 적힌 자리에 그리고, 든 것이 없으면 아무것도 그리지 않는다", () => {
		expect(markup(<PageBanner />)).toBe("");
		expect(markup(<PageBanner>{false}</PageBanner>)).toBe("");
		expect(
			markup(
				<PageBanner>
					<Banner title="저장하지 못했습니다" />
				</PageBanner>,
			),
		).toContain("저장하지 못했습니다");
	});
});
