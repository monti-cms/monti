#!/usr/bin/env node
// 변경 파일과 워크스페이스 의존 그래프를 읽어 CI의 test(db/unit) · stories · 예제 빌드 실행 계획을 계산한다.
//
//   node scripts/ci-plan.mjs --all
//   node scripts/ci-plan.mjs --base <sha> --head <sha>

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** PostgreSQL 없이 순수 Node(또는 Playwright만)로 끝나는 단위 테스트 패키지. 여기에 없는 새 테스트 패키지는 안전하게 DB 잡으로 보낸다. */
const NON_DB_TEST_PACKAGES = new Set(["admin", "blocks", "render", "seo", "storage-s3"]);

/** 단위 테스트(`scripts.test`)에서 Playwright Chromium을 띄우는 패키지(`ADM-NXT-76`, `ADM-NXT-78`). */
const UNIT_PLAYWRIGHT_PACKAGES = new Set(["admin"]);

/** manifest에는 없지만 통합 테스트가 다른 패키지 소스를 직접 읽는 경우(`ADM-NXT-78`: `admin` 테스트가 `blocks` 소스를 복사). */
const EXTRA_TEST_TRIGGERS = { blocks: ["admin"] };

/** `stories`를 여러 러너로 나누어 돌릴 패키지별 샤드 수. */
const STORY_SHARDS = { admin: 4 };

/** `core`는 보통 타입 전용으로만 쓰이지만, 아래 파일은 브라우저(admin) 런타임 계약이다. */
const CORE_RUNTIME_BROWSER_FILES = new Set(["packages/core/src/icons.ts", "packages/core/package.json"]);

/** 바뀌면 전체 테스트·스토리를 모두 돌려야 하는 공용 파일. */
const GLOBAL_PATTERNS = [
	/^package\.json$/,
	/^pnpm-lock\.yaml$/,
	/^pnpm-workspace\.yaml$/,
	/^tsconfig.*\.json$/,
	/^\.github\//,
	/^scripts\/ci-plan\.mjs$/,
];

const WORKSPACE_FILE = /^(packages|examples)\/([^/]+)\//;

/** 패키지 이름은 기존처럼 짧게, 예제 이름은 패키지와 충돌하지 않도록 경로를 붙인다. */
function workspaceDir(root, name) {
	return root === "packages" ? name : `${root}/${name}`;
}

function changedWorkspace(file) {
	const match = WORKSPACE_FILE.exec(file);
	return match === null ? undefined : workspaceDir(match[1], match[2]);
}

/** `packages/*` · `examples/*`의 워크스페이스 manifest와 내부 의존성을 읽는다. */
export function loadWorkspacePackages(rootDir) {
	const packages = [];
	const dirByName = new Map();
	const raw = [];
	for (const root of ["packages", "examples"]) {
		const parent = path.join(rootDir, root);
		if (!existsSync(parent)) continue;
		const dirs = readdirSync(parent, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.sort();
		for (const name of dirs) {
			const file = path.join(parent, name, "package.json");
			if (!existsSync(file)) continue;
			const pkg = JSON.parse(readFileSync(file, "utf8"));
			if (typeof pkg.name !== "string") continue;
			const dir = workspaceDir(root, name);
			dirByName.set(pkg.name, dir);
			raw.push({ dir, pkg });
		}
	}

	for (const { dir, pkg } of raw) {
		const depNames = Object.keys({
			...pkg.dependencies,
			...pkg.devDependencies,
			...pkg.peerDependencies,
		});
		const wsDeps = [...new Set(depNames.map((name) => dirByName.get(name)).filter(Boolean))].sort();
		packages.push({
			dir,
			name: pkg.name,
			hasTest: typeof pkg.scripts?.test === "string" && pkg.scripts.test.length > 0,
			hasStories: typeof pkg.scripts?.["test:stories"] === "string" && pkg.scripts["test:stories"].length > 0,
			wsDeps,
		});
	}
	return packages;
}

/** `seeds`에서 역방향 의존 그래프를 따라 영향 받는 모든 패키지를 모은다. */
function expandDependents(seeds, packages, { ignoreCoreEdges = false } = {}) {
	const rev = new Map(packages.map(({ dir }) => [dir, []]));
	for (const pkg of packages) {
		for (const dep of pkg.wsDeps) {
			if (ignoreCoreEdges && dep === "core") continue;
			rev.get(dep)?.push(pkg.dir);
		}
	}
	const visited = new Set(seeds);
	const queue = [...seeds];
	while (queue.length > 0) {
		const current = queue.shift();
		for (const dependent of rev.get(current) ?? []) {
			if (visited.has(dependent)) continue;
			visited.add(dependent);
			queue.push(dependent);
		}
	}
	return visited;
}

/** 패키지별 `stories` 매트릭스 항목을 만든다. 샤드가 2개 이상이면 `admin 1/4` 형태로 쪼갠다. */
function buildStoriesMatrix(storyPackages) {
	const entries = [];
	for (const pkg of storyPackages) {
		const total = STORY_SHARDS[pkg.dir] ?? 1;
		if (total <= 1) {
			entries.push({ id: pkg.dir, name: pkg.dir, package: pkg.dir, shard: "" });
			continue;
		}
		for (let index = 1; index <= total; index += 1) {
			entries.push({
				id: `${pkg.dir}-${index}-of-${total}`,
				name: `${pkg.dir} ${index}/${total}`,
				package: pkg.dir,
				shard: `${index}/${total}`,
			});
		}
	}
	return entries;
}

const toFilters = (packages) => packages.map(({ name }) => `--filter ${name}`).join(" ");

/** 변경 파일 목록과 워크스페이스 메타데이터로 CI 실행 계획을 계산한다. */
export function computeCiPlan({ packages, changedFiles = [], runAll = false }) {
	const knownDirs = new Set(packages.map(({ dir }) => dir));
	const hasDeletedOrUnknownPackage = changedFiles.some((file) => {
		const dir = changedWorkspace(file);
		return dir !== undefined && !knownDirs.has(dir);
	});
	const isGlobal =
		runAll ||
		hasDeletedOrUnknownPackage ||
		changedFiles.some((file) => GLOBAL_PATTERNS.some((pattern) => pattern.test(file)));

	let testAffected;
	let storyAffected;

	if (isGlobal) {
		testAffected = new Set(knownDirs);
		storyAffected = new Set(knownDirs);
	} else {
		const testSeeds = new Set();
		const storySeeds = new Set();
		for (const file of changedFiles) {
			if (CORE_RUNTIME_BROWSER_FILES.has(file) && knownDirs.has("admin")) {
				storySeeds.add("admin");
			}
			const dir = changedWorkspace(file);
			if (dir === undefined) continue;
			testSeeds.add(dir);
			if (dir !== "core") storySeeds.add(dir);
		}
		testAffected = expandDependents(testSeeds, packages);
		for (const [source, extras] of Object.entries(EXTRA_TEST_TRIGGERS)) {
			if (!testAffected.has(source)) continue;
			for (const target of extras) {
				if (knownDirs.has(target)) testAffected.add(target);
			}
		}
		storyAffected = expandDependents(storySeeds, packages, { ignoreCoreEdges: true });
	}

	const dbTests = packages.filter(
		(pkg) => pkg.hasTest && !NON_DB_TEST_PACKAGES.has(pkg.dir) && testAffected.has(pkg.dir),
	);
	const unitTests = packages.filter(
		(pkg) => pkg.hasTest && NON_DB_TEST_PACKAGES.has(pkg.dir) && testAffected.has(pkg.dir),
	);
	const storyPackages = packages.filter((pkg) => pkg.hasStories && storyAffected.has(pkg.dir));
	const storiesMatrix = buildStoriesMatrix(storyPackages);

	return {
		runAll: isGlobal,
		dbTests: dbTests.map(({ dir }) => dir),
		unitTests: unitTests.map(({ dir }) => dir),
		storyPackages: storyPackages.map(({ dir }) => dir),
		hasDbTests: dbTests.length > 0,
		dbTestFilters: toFilters(dbTests),
		hasUnitTests: unitTests.length > 0,
		unitTestFilters: toFilters(unitTests),
		unitNeedsPlaywright: unitTests.some(({ dir }) => UNIT_PLAYWRIGHT_PACKAGES.has(dir)),
		hasStories: storiesMatrix.length > 0,
		buildBlog: testAffected.has("examples/blog"),
		storiesMatrix,
	};
}

/** `-z --no-renames`로 한글 경로 따옴표 이스케이프와 패키지 간 이동 누락을 막는다. */
export function parseNulPaths(output) {
	return output.split("\0").filter(Boolean);
}

function readChangedFiles(rootDir, base, head) {
	const output = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", base, head], {
		cwd: rootDir,
		encoding: "utf8",
	});
	return parseNulPaths(output);
}

function parseArgs(argv) {
	let runAll = false;
	let base = "";
	let head = "HEAD";
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === "--all") runAll = true;
		else if (arg === "--base") base = argv[++i] ?? "";
		else if (arg === "--head") head = argv[++i] ?? "HEAD";
	}
	return { runAll, base, head };
}

function main() {
	const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
	const { runAll, base, head } = parseArgs(process.argv.slice(2));
	const packages = loadWorkspacePackages(rootDir);
	const changedFiles = runAll || !base ? [] : readChangedFiles(rootDir, base, head);
	const plan = computeCiPlan({ packages, changedFiles, runAll: runAll || !base });

	const lines = [
		`has_db_tests=${plan.hasDbTests}`,
		`db_test_filters=${plan.dbTestFilters}`,
		`has_unit_tests=${plan.hasUnitTests}`,
		`unit_test_filters=${plan.unitTestFilters}`,
		`unit_needs_playwright=${plan.unitNeedsPlaywright}`,
		`has_stories=${plan.hasStories}`,
		`build_blog=${plan.buildBlog}`,
		`stories_matrix=${JSON.stringify(plan.storiesMatrix)}`,
	];

	process.stdout.write(`${lines.join("\n")}\n`);
	process.stderr.write(
		`CI plan (${plan.runAll ? "all" : `${changedFiles.length} changed files`}): db=[${plan.dbTests.join(", ")}] unit=[${plan.unitTests.join(", ")}] stories=[${plan.storiesMatrix.map(({ name }) => name).join(", ")}] blog=${plan.buildBlog}\n`,
	);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main();
}
