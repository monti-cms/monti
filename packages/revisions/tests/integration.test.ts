import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Doc, migrateMonti, type Schema, startMonti } from "@monti-cms/core";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../src/__test__/database";
import { reviewedPublication } from "../src/__test__/publication";
import { createMemoryStorage } from "../src/__test__/storage";
import { revisions, revisionsOf } from "../src/index";

const paragraph = (text: string): Doc => ({
	blocks: [{ id: "p1", type: "paragraph", content: [{ type: "text", text }] }],
});

let testDb: TestDatabase;
let dir: string;
let schemaFile: string;
let configFile: string;

beforeEach(async () => {
	testDb = await createTestDatabase();
	dir = await mkdtemp(path.join(tmpdir(), "monti-rev-int-"));
	schemaFile = path.join(dir, "monti.schema.ts");
	configFile = path.join(dir, "monti.config.ts");
	await writeFile(configFile, 'export default { name: "통합 테스트", dev: true };\n');
});

afterEach(async () => {
	await testDb.drop();
	await rm(dir, { recursive: true, force: true });
});

it("발행·수정·스키마 진화·시험 복원·복원 재발행·보관 한도·휴지통 복원 및 영구 삭제 전체 흐름이 일관되게 동작한다", async () => {
	const initialSchema: Schema = {
		locales: ["ko", "en"],
		collections: {
			posts: {
				body: true,
				fields: {
					title: { type: "text" },
					legacy: { type: "text" },
					cover: { type: "media" },
				},
			},
		},
	};
	await writeFile(schemaFile, `export default ${JSON.stringify(initialSchema)};\n`);
	const storage = createMemoryStorage();
	const config = { name: "통합 테스트", dev: true, storage, plugins: [revisions({ maxPerLocale: 2 })] };
	await migrateMonti({ db: testDb.db, schema: initialSchema, config });
	const monti = startMonti({ db: testDb.db, schema: initialSchema, config, schemaFile, configFile });

	// 1. 미디어 업로드 후 v1·v2 발행
	const ticket = await monti.media.startUpload({ mime_type: "image/png", size: 64 });
	storage.seed(ticket.key, { mime: "image/png", size: 64 });
	const cover = await monti.media.create({ key: ticket.key, filename: "cover.png" });

	const post = await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "hello-v1",
		fields: { title: "첫 버전", legacy: "사라질 값", cover: cover.id },
		body: {
			blocks: [
				{ id: "p1", type: "paragraph", content: [{ type: "text", text: "첫 본문" }] },
				{ id: "img1", type: "image", attrs: { mediaId: cover.id, alt: "표지" } },
			],
		},
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.entries.update({
		id: post.id,
		locale: "ko",
		slug: "hello-v2",
		fields: { title: "둘째 버전", legacy: "둘째 값" },
		body: paragraph("둘째 본문"),
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();

	const revClient = revisionsOf(monti);
	const initialList = await revClient.list({ entry_id: post.id, locale: "ko", order: "asc" });
	expect(initialList.items.map((item) => item.version)).toEqual([1, 2]);
	const v1Summary = initialList.items[0];
	const v1Detail = await revClient.get({ id: v1Summary.id });
	expect(v1Detail.fields).toEqual({ title: "첫 버전", legacy: "사라질 값", cover: cover.id });

	// 2. 스키마에서 legacy 제거 + 표지 미디어 휴지통 이동 + 다른 글이 hello-v1 슬러그 차지
	await monti.schema.update({
		locales: ["ko", "en"],
		collections: {
			posts: {
				body: true,
				fields: { title: { type: "text" }, cover: { type: "media" } },
			},
		},
	});
	await monti.trash.move({ id: cover.id });
	await monti.entries.create({
		collection: "posts",
		locale: "ko",
		slug: "hello-v1",
		fields: { title: "슬러그 점유 글" },
	});

	// 3. dryRun으로 복원 미리보기 → 경고 확인, 작업본 불변
	const preview = await monti.dryRun((tx) => revisionsOf(tx).restore({ id: v1Summary.id }));
	expect(preview.warnings).toEqual([
		{ kind: "dropped_field", path: "legacy" },
		{ kind: "dropped_reference", path: "cover", refId: cover.id },
		{ kind: "dropped_reference", path: "body", refId: cover.id },
		{ kind: "slug_conflict", requested: "hello-v1", kept: "hello-v2" },
	]);
	expect((await monti.entries.get({ id: post.id, locale: "ko", draft: true })).fields).toEqual({ title: "둘째 버전" });

	// 4. 실제 작업본 복원 후 재발행 → v3 기록 및 maxPerLocale=2에 따라 v1 정리
	const restored = await revClient.restore({ id: v1Summary.id });
	expect(restored.entry.slug).toBe("hello-v2");
	expect(restored.entry.fields).toEqual({ title: "첫 버전" });
	expect(restored.entry.body).toEqual({
		blocks: [
			{ id: "p1", type: "paragraph", content: [{ type: "text", text: "첫 본문" }] },
			{ id: "img1", type: "image", attrs: { alt: "표지" } },
		],
	});
	await monti.entries.publish(await reviewedPublication(monti, post.id, "ko"));
	await monti.flushEvents();

	const afterRepublish = await revClient.list({ entry_id: post.id, locale: "ko", order: "asc" });
	expect(afterRepublish.items.map((item) => item.version)).toEqual([2, 3]);

	// 5. 휴지통 이동·복원은 이력을 유지하고, 영구 삭제 시 정리된다
	await monti.trash.move({ id: post.id });
	await monti.flushEvents();
	expect((await revClient.list({ entry_id: post.id, locale: "ko" })).total).toBe(2);

	await monti.trash.restore({ id: post.id });
	await monti.trash.move({ id: post.id });
	await monti.trash.delete({ id: post.id });
	await monti.flushEvents();
	expect((await revClient.list({ entry_id: post.id, locale: "ko" })).total).toBe(0);
});
