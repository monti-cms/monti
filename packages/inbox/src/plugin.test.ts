import { afterEach, beforeEach, expect, it } from "vitest";
import { codeOf } from "./__test__/database";
import { itemRows, openSite, type Site } from "./__test__/site";
import { inboxOf } from "./plugin";

let site: Site;

beforeEach(async () => {
	site = await openSite();
});

afterEach(async () => {
	await site.close();
});

it("INB-HLP-1 헬퍼와 작업 명세는 인박스 작업과 단건·다건 분기 규칙을 실행 문맥에 맞게 노출한다", async () => {
	const operations = {
		monti: Object.keys(inboxOf(site.monti)).sort(),
		transaction: await site.monti.transaction(async (tx) => Object.keys(inboxOf(tx)).sort()),
		dryRun: await site.monti.dryRun(async (tx) => Object.keys(inboxOf(tx)).sort()),
	};
	const spec = site.monti.spec();
	const inputOf = (name: string) => spec.find((operation) => operation.name === name)?.input;

	const writes = ["create", "delete", "promote", "update"];
	const inTransaction = [...writes, "get", "list", "tags"].sort();
	const describing = (text: string) => expect.objectContaining({ description: expect.stringContaining(text) });
	/** 갈래 하나: 받는 속성마다 단건·다건 가운데 어느 쪽인지 설명한다. */
	const branch = (rule: string, required: string[], optional: string[] = []) => ({
		type: "object",
		description: expect.stringContaining(rule),
		properties: Object.fromEntries([...required, ...optional].map((key) => [key, describing(rule)])),
		required,
		additionalProperties: false,
	});
	const optional = ["title", "link", "body", "tags", "status", "pinned", "entries", "expected_updated_at"];
	// INB-HLP-1.1
	expect(operations).toEqual({
		monti: [...inTransaction, "fetchLink"].sort(),
		transaction: inTransaction,
		dryRun: writes,
	});
	// INB-HLP-1.2
	expect([inputOf("inbox.update"), inputOf("inbox.delete")]).toEqual([
		expect.objectContaining({ anyOf: [branch("단건", ["id"], optional), branch("다건", ["ids", "status"])] }),
		expect.objectContaining({ anyOf: [branch("단건", ["id"]), branch("다건", ["ids"])] }),
	]);
});

it("INB-HLP-2 시험 실행 안에서 조각을 만들어도 종료 후 DB에는 남지 않는다", async () => {
	const item = await site.monti.dryRun(async (tx) => inboxOf(tx).create({ title: "시험 조각" }));

	// INB-HLP-2.1
	expect(item).toMatchObject({ title: "시험 조각", id: expect.stringMatching(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-/) });
	// INB-HLP-2.2
	expect(await itemRows(site.db)).toEqual([]);
});

it("INB-HLP-3 인박스 플러그인이 등록되지 않은 엔진에서는 헬퍼를 사용할 수 없다", async () => {
	const plain = site.engine({ plugins: [] });

	const code = await codeOf((async () => inboxOf(plain))());

	// INB-HLP-3.1
	expect(code).toBe("BAD_REQUEST");
});
