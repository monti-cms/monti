import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { computeCiPlan, loadWorkspacePackages, parseNulPaths } from "./ci-plan.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packages = loadWorkspacePackages(rootDir);

describe("scripts/ci-plan", () => {
	it("전체 실행(dev·main 또는 공용 설정 변경)은 mdx 포함 모든 DB·단위 테스트와 admin 4샤드 포함 전체 스토리를 포함한다", () => {
		const full = computeCiPlan({ packages, runAll: true });
		assert.equal(full.hasDbTests, true);
		assert.equal(full.hasUnitTests, true);
		assert.equal(full.unitNeedsPlaywright, true);
		assert.equal(full.hasStories, true);
		assert.ok(full.dbTests.includes("core"));
		assert.ok(full.dbTests.includes("inbox"));
		assert.ok(full.dbTests.includes("mdx"));
		assert.equal(full.unitTests.includes("mdx"), false);
		assert.ok(full.unitTests.includes("admin"));
		assert.ok(full.unitTests.includes("blocks"));

		const adminShards = full.storiesMatrix.filter((entry) => entry.package === "admin");
		assert.deepEqual(
			adminShards.map(({ id, name, shard }) => ({ id, name, shard })),
			[
				{ id: "admin-1-of-4", name: "admin 1/4", shard: "1/4" },
				{ id: "admin-2-of-4", name: "admin 2/4", shard: "2/4" },
				{ id: "admin-3-of-4", name: "admin 3/4", shard: "3/4" },
				{ id: "admin-4-of-4", name: "admin 4/4", shard: "4/4" },
			],
		);
		// GitHub upload-artifact는 아티팩트 이름에 `/`를 허용하지 않는다.
		for (const entry of full.storiesMatrix) {
			assert.equal(entry.id.includes("/"), false);
		}

		const byLockfile = computeCiPlan({ packages, changedFiles: ["pnpm-lock.yaml"] });
		assert.deepEqual(byLockfile, full);

		const byWorkflow = computeCiPlan({ packages, changedFiles: [".github/workflows/ci.yml"] });
		assert.deepEqual(byWorkflow, full);
	});

	it("문서만 바뀌면 DB·단위 테스트와 스토리를 모두 건너뛴다", () => {
		const plan = computeCiPlan({ packages, changedFiles: ["docs/refactor/admin.md", "README.md"] });
		assert.equal(plan.hasDbTests, false);
		assert.equal(plan.hasUnitTests, false);
		assert.equal(plan.unitNeedsPlaywright, false);
		assert.equal(plan.hasStories, false);
		assert.deepEqual(plan.storiesMatrix, []);
	});

	it("blocks만 바뀌면 Postgres 없이 blocks와 admin Next.js 통합 테스트(Playwright) 및 blocks 스토리만 실행한다", () => {
		const plan = computeCiPlan({ packages, changedFiles: ["packages/blocks/src/react/code-block.tsx"] });
		assert.equal(plan.hasDbTests, false);
		assert.deepEqual(plan.unitTests, ["admin", "blocks"]);
		assert.equal(plan.unitNeedsPlaywright, true);
		assert.deepEqual(plan.storyPackages, ["blocks"]);
		assert.deepEqual(plan.storiesMatrix, [{ id: "blocks", name: "blocks", package: "blocks", shard: "" }]);
	});

	it("seo만 바뀌면 Postgres·Playwright 없이 seo 단위 테스트와 seo 스토리만 실행한다", () => {
		const plan = computeCiPlan({ packages, changedFiles: ["packages/seo/src/fields.ts"] });
		assert.equal(plan.hasDbTests, false);
		assert.deepEqual(plan.unitTests, ["seo"]);
		assert.equal(plan.unitNeedsPlaywright, false);
		assert.deepEqual(plan.storyPackages, ["seo"]);
	});

	it("inbox만 바뀌면 inbox DB 테스트와 inbox 브라우저 테스트만 실행하고 단위 테스트는 건너뛴다", () => {
		const plan = computeCiPlan({ packages, changedFiles: ["packages/inbox/src/index.ts"] });
		assert.deepEqual(plan.dbTests, ["inbox"]);
		assert.equal(plan.hasUnitTests, false);
		assert.deepEqual(plan.storiesMatrix, [{ id: "inbox", name: "inbox", package: "inbox", shard: "" }]);
	});

	it("admin만 바뀌면 ui 스토리와 무관한 core·http DB 테스트는 건너뛰고 admin(4샤드)과 의존 플러그인만 실행한다", () => {
		const plan = computeCiPlan({ packages, changedFiles: ["packages/admin/src/pages/settings/ui/form-actions.tsx"] });
		assert.equal(plan.dbTests.includes("core"), false);
		assert.equal(plan.dbTests.includes("http"), false);
		assert.deepEqual(plan.dbTests, ["ai", "cli", "inbox", "mdx", "revisions"]);
		assert.deepEqual(plan.unitTests, ["admin", "blocks", "seo"]);
		assert.equal(plan.unitNeedsPlaywright, true);
		assert.equal(plan.storyPackages.includes("ui"), false);
		assert.deepEqual(plan.storyPackages, ["admin", "ai", "blocks", "inbox", "mdx", "revisions", "seo"]);
		assert.equal(plan.storiesMatrix.filter((e) => e.package === "admin").length, 4);
	});

	it("core 일반 파일 변경은 테스트를 전파하되 스토리는 건너뛰고, icons.ts와 core/package.json 변경은 admin 스토리까지 전파한다", () => {
		const coreNormal = computeCiPlan({ packages, changedFiles: ["packages/core/src/resources/schema/schema.ts"] });
		assert.ok(coreNormal.dbTests.includes("core"));
		assert.ok(coreNormal.unitTests.includes("admin"));
		assert.equal(coreNormal.hasStories, false);

		for (const file of ["packages/core/src/icons.ts", "packages/core/package.json"]) {
			const plan = computeCiPlan({ packages, changedFiles: [file] });
			assert.ok(plan.dbTests.includes("core"));
			assert.ok(plan.storyPackages.includes("admin"));
			assert.equal(plan.storyPackages.includes("ui"), false);
		}
	});

	it("한글 경로와 삭제된 패키지 경로도 누락 없이 처리한다", () => {
		const paths = parseNulPaths("packages/seo/src/한글.ts\0packages/blocks/src/이동.ts\0");
		assert.deepEqual(paths, ["packages/seo/src/한글.ts", "packages/blocks/src/이동.ts"]);
		const koreanPlan = computeCiPlan({ packages, changedFiles: paths });
		assert.deepEqual(koreanPlan.storyPackages, ["blocks", "seo"]);

		const deletedPkg = computeCiPlan({ packages, changedFiles: ["packages/removed-pkg/src/index.ts"] });
		assert.equal(deletedPkg.runAll, true);
		assert.equal(deletedPkg.hasDbTests, true);
		assert.equal(deletedPkg.hasStories, true);
	});

	it("공용 테스트 DB 변경은 모든 PostgreSQL fixture 소비자의 테스트를 실행한다", () => {
		const plan = computeCiPlan({ packages, changedFiles: ["packages/test-db/src/index.ts"] });
		for (const pkg of ["ai", "cli", "core", "http", "inbox", "revisions", "transfer", "test-db"]) {
			assert.ok(plan.dbTests.includes(pkg), pkg);
		}
	});

	it("알 수 없는 새 테스트 패키지가 추가되면 기본으로 Postgres가 있는 DB 잡에 안전하게 배정한다", () => {
		const synthetic = [
			...packages,
			{ dir: "analytics", name: "@monti-cms/analytics", hasTest: true, hasStories: false, wsDeps: ["core"] },
		];
		const plan = computeCiPlan({ packages: synthetic, changedFiles: ["packages/analytics/src/index.ts"] });
		assert.deepEqual(plan.dbTests, ["analytics"]);
		assert.equal(plan.hasUnitTests, false);
	});
});
