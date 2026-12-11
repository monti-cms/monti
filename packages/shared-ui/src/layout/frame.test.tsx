// @vitest-environment happy-dom
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Document, TrashCan } from "../icons.ts";
import { PageBanner } from "../patterns/page-banner.tsx";
import { Sidebar, SidebarGroup, SidebarItem } from "../patterns/sidebar.tsx";
import { Banner } from "../primitives/banner.tsx";
import { Button } from "../primitives/button.tsx";
import { mount } from "../test/dom.ts";
import { Frame, PageColumn } from "./frame.tsx";
import { SidePanel } from "./side-panel.tsx";

let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});
const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

function Nav({ rail = false, onRailChange }: { rail?: boolean; onRailChange?: (rail: boolean) => void }) {
	return (
		<Sidebar label="관리자 메뉴" title="몬티 블로그" rail={rail} onRailChange={onRailChange}>
			<SidebarGroup>
				<SidebarItem icon={<Document />} label="글" end={148} current href="#posts">
					<SidebarItem depth={1} label="에세이" end={12} href="#essay" />
				</SidebarItem>
				<SidebarItem
					icon={<TrashCan />}
					label="활동 기록"
					end={25}
					endLabel="실패"
					endTone="warning"
					href="#activity"
				/>
			</SidebarGroup>
		</Sidebar>
	);
}

describe("Sidebar", () => {
	it("지금 있는 곳은 aria-current, 폴더 행은 깊이를 갖고, 접기 버튼이 레일로 접는다", async () => {
		const onRailChange = vi.fn();
		const view = mount(<Nav onRailChange={onRailChange} />);
		cleanup = view.unmount;
		expect(view.container.querySelector("[aria-current=page]")?.textContent).toContain("글");
		expect(view.container.querySelector(".mt-nav[data-depth='1']")?.textContent).toContain("에세이");
		await act(async () => view.container.querySelector<HTMLButtonElement>(".mt-sidebar-head button")?.click());
		expect(onRailChange).toHaveBeenCalledWith(true);
	});

	it("레일에서는 이름을 숨기고 아이콘만 남기며(이름은 접근성 이름), 폴더 트리는 없다", () => {
		const view = mount(<Nav rail />);
		cleanup = view.unmount;
		const rows = [...view.container.querySelectorAll(".mt-nav")];
		expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual(["글", "활동 기록"]);
		expect(view.container.querySelector(".mt-nav[data-depth]")).toBeNull();
		expect(view.container.querySelector(".mt-sidebar-title")).toBeNull();
		expect(view.container.querySelector(".mt-nav-alert")).not.toBeNull();
	});
});

describe("SidePanel", () => {
	it("키보드로 ×를 누르면 닫히고 포커스가 패널을 연 컨트롤로 돌아간다", async () => {
		function Page() {
			const [open, setOpen] = useState(false);
			return (
				<>
					<Button onClick={() => setOpen(true)}>열기</Button>
					{open && (
						<SidePanel title="cover.jpg" label="파일" onClose={() => setOpen(false)}>
							본문
						</SidePanel>
					)}
				</>
			);
		}
		const view = mount(<Page />);
		cleanup = view.unmount;
		const opener = view.container.querySelector("button") as HTMLButtonElement;
		opener.focus();
		await act(async () => opener.click());
		const close = view.container.querySelector<HTMLButtonElement>(".mt-side-panel-head button");
		expect(close?.getAttribute("aria-label")).toBe("Close");
		await act(async () => close?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })));
		await act(frame);
		expect(view.container.querySelector(".mt-side-panel")).toBeNull();
		expect(document.activeElement).toBe(opener);
	});
});

describe("Frame", () => {
	it("사이드바, 띠 자리(틀의 띠 다음 페이지의 띠), 페이지, 옆 패널 순서로 선다", async () => {
		const view = mount(
			<Frame
				sidebar={<Nav />}
				banner={<Banner title="로그인이 풀렸습니다" tone="danger" />}
				panel={<SidePanel label="파일">본문</SidePanel>}
			>
				<PageColumn width="list">
					<PageBanner>
						<Banner title="읽을 수 없는 키" />
					</PageBanner>
					페이지
				</PageColumn>
			</Frame>,
		);
		cleanup = view.unmount;
		await act(frame);
		const banners = [...view.container.querySelectorAll(".mt-banner-area .mt-banner")].map((each) => each.textContent);
		expect(banners).toEqual(["로그인이 풀렸습니다", "읽을 수 없는 키"]);
		expect(view.container.querySelector("main .mt-page-column")?.getAttribute("data-width")).toBe("list");
		const row = view.container.querySelector(".mt-frame-row");
		expect(row?.lastElementChild?.tagName).toBe("ASIDE");
	});
});
