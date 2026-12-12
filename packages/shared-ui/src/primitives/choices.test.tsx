import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Checkbox, Radio, RadioGroup, Switch, Tab, TabList, TabPanel, Tabs } from "../index.ts";

describe("Checkbox", () => {
	it("라벨이 있으면 label로 감싼다", () => {
		expect(renderToStaticMarkup(<Checkbox label="동의" />)).toContain("<label");
	});

	it("켜짐 상태를 표시한다", () => {
		expect(renderToStaticMarkup(<Checkbox label="a" defaultChecked />)).toContain('data-checked=""');
	});
});

describe("Switch", () => {
	it("role=switch로 선다", () => {
		expect(renderToStaticMarkup(<Switch label="a" />)).toContain('role="switch"');
	});
});

describe("Radio", () => {
	it("묶음 안에서 고른 값만 켜진다", () => {
		const html = renderToStaticMarkup(
			<RadioGroup defaultValue="a">
				<Radio value="a" label="첫째" />
				<Radio value="b" label="둘째" />
			</RadioGroup>,
		);
		expect(html.match(/aria-checked="true"/g)?.length).toBe(1);
	});
});

describe("Tabs", () => {
	it("개수를 옆에 붙인다", () => {
		const html = renderToStaticMarkup(
			<Tabs defaultValue="a">
				<TabList>
					<Tab value="a" count={3}>
						글
					</Tab>
				</TabList>
				<TabPanel value="a">내용</TabPanel>
			</Tabs>,
		);
		expect(html).toContain('data-slot="tab-count"');
		expect(html).toContain("내용");
	});
});
