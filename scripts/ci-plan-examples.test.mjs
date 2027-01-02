import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { computeCiPlan, loadWorkspacePackages } from "./ci-plan.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packages = loadWorkspacePackages(rootDir);
const plan = (changedFiles) => computeCiPlan({ packages, changedFiles });

describe("예제 블로그 CI", () => {
	it("dev·main 전체 실행과 공용 설정 변경에도 예제 블로그를 빌드한다", () => {
		assert.equal(computeCiPlan({ packages, runAll: true }).buildBlog, true);
		assert.equal(plan(["pnpm-lock.yaml"]).buildBlog, true);
	});

	it("예제 블로그 자체 변경은 제품 테스트·스토리를 추가하지 않고 블로그 빌드를 실행한다", () => {
		const result = plan(["examples/blog/site/pages.tsx"]);
		assert.equal(result.buildBlog, true);
		assert.equal(result.hasDbTests, false);
		assert.equal(result.hasUnitTests, false);
		assert.equal(result.hasStories, false);
	});

	it("예제의 직접·간접 의존 패키지 변경은 블로그 빌드에 전파한다", () => {
		for (const file of [
			"packages/admin/src/next/preview-bar.tsx",
			"packages/core/src/resources/entries/entries.ts",
			"packages/http/src/client/request.ts",
			"packages/seo/src/metadata.ts",
			"packages/revisions/src/index.ts",
			"packages/transfer/src/index.ts",
		]) {
			assert.equal(plan([file]).buildBlog, true, file);
		}
	});

	it("예제가 의존하지 않는 플러그인이나 문서 변경은 블로그 빌드를 건너뛴다", () => {
		for (const file of ["packages/inbox/src/index.ts", "packages/blocks/src/index.ts", "docs/refactor/admin.md"]) {
			assert.equal(plan([file]).buildBlog, false, file);
		}
	});
});
