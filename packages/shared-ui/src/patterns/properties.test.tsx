// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { markup } from "../test/dom.ts";
import { CountRow, DescriptionItem, DescriptionList } from "./description-list.tsx";
import { PropertyGroup } from "./property-group.tsx";
import { Section } from "./section.tsx";
import { SettingRow } from "./setting-row.tsx";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

describe("Section", () => {
	it("제목으로 이름 붙은 절이고, 마지막 · stacked · dense 절은 아래 선이 없다", () => {
		const doc = parse(
			markup(
				<>
					<Section title="사이트">a</Section>
					<Section title="주소" last>
						b
					</Section>
					<Section title="편집기" stacked>
						c
					</Section>
					<Section title="도구" dense>
						d
					</Section>
				</>,
			),
		);
		const sections = [...doc.querySelectorAll("section")];
		expect(sections.map((section) => section.hasAttribute("data-ruled"))).toEqual([true, false, false, false]);
		const first = sections[0];
		expect(doc.getElementById(first?.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("사이트");
	});
});

describe("SettingRow", () => {
	it("위험한 줄은 네모 짜임(안의 버튼 6px)이고, 이름과 풀이를 함께 그린다", () => {
		const doc = parse(markup(<SettingRow tone="danger" title="컬렉션 지우기" description="30일 안에 되살립니다." />));
		const row = doc.querySelector(".mt-setting-row");
		expect(row?.getAttribute("data-shape")).toBe("square");
		expect(row?.querySelector(".mt-setting-row-title")?.textContent).toBe("컬렉션 지우기");
		expect(row?.querySelector(".mt-setting-row-description")?.textContent).toBe("30일 안에 되살립니다.");
	});
});

describe("DescriptionList", () => {
	it("dt/dd 짝이고, 메모는 summary에서만 붙는다", () => {
		const doc = parse(
			markup(
				<>
					<DescriptionList>
						<DescriptionItem label="종류" note="무시">
							글 발행
						</DescriptionItem>
					</DescriptionList>
					<DescriptionList variant="summary">
						<DescriptionItem label="글" note="초안 12">
							148
						</DescriptionItem>
					</DescriptionList>
					<CountRow label="글" count={3} />
				</>,
			),
		);
		const [plain, summary] = [...doc.querySelectorAll("dl")];
		expect(plain?.querySelector("dt")?.textContent).toBe("종류");
		expect(plain?.querySelector(".mt-dl-note")).toBeNull();
		expect(summary?.querySelector(".mt-dl-note")?.textContent).toBe("초안 12");
		expect(doc.querySelector(".mt-count-row-count")?.textContent).toBe("3");
	});
});

describe("PropertyGroup", () => {
	it("이름이 있으면 그 이름으로 이름 붙고, 없으면 이름 없는 묶음이다", () => {
		const doc = parse(
			markup(
				<>
					<PropertyGroup title="발행">x</PropertyGroup>
					<PropertyGroup>y</PropertyGroup>
				</>,
			),
		);
		const [named, bare] = [...doc.querySelectorAll("section")];
		expect(doc.getElementById(named?.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("발행");
		expect(bare?.hasAttribute("aria-labelledby")).toBe(false);
	});
});
