import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Column, DataTable, FilterBar, StatusLabel, TableEmpty } from "../index.ts";

interface Row {
	id: string;
	name: string;
}
const columns: Column<Row>[] = [{ id: "name", header: "이름", render: (row) => row.name }];
const rows: Row[] = [
	{ id: "a", name: "가" },
	{ id: "b", name: "나" },
];

describe("DataTable", () => {
	it("selected를 주면 체크 칸이 서고 고른 행이 표시된다", () => {
		const html = renderToStaticMarkup(
			<DataTable aria-label="t" columns={columns} rows={rows} getKey={(r) => r.id} selected={new Set(["a"])} />,
		);
		expect(html).toContain("monti-table-check");
		expect(html.match(/data-selected/g)?.length).toBe(1);
	});

	it("selected가 없으면 체크 칸이 없다", () => {
		const html = renderToStaticMarkup(<DataTable aria-label="t" columns={columns} rows={rows} getKey={(r) => r.id} />);
		expect(html).not.toContain("monti-table-check");
	});

	it("rowActions는 행마다 그려진다", () => {
		const html = renderToStaticMarkup(
			<DataTable aria-label="t" columns={columns} rows={rows} getKey={(r) => r.id} rowActions={() => <i>…</i>} />,
		);
		expect(html.match(/<i>…<\/i>/g)?.length).toBe(2);
	});
});

describe("FilterBar, StatusLabel, TableEmpty", () => {
	it("칩마다 지우기 이름이 붙는다", () => {
		const html = renderToStaticMarkup(<FilterBar chips={[{ id: "s", label: "상태", value: "발행됨" }]} />);
		expect(html).toContain("상태 필터 지우기");
		expect(html).toContain("발행됨");
	});

	it("상태 이름을 보인다", () => {
		expect(renderToStaticMarkup(<StatusLabel tone="changed" />)).toContain("바뀜");
	});

	it("설명이 없으면 설명 줄이 없다", () => {
		expect(renderToStaticMarkup(<TableEmpty title="비었어요" />)).not.toContain("description");
	});
});
