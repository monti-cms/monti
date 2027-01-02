// Import rules of `@monti-cms/admin`: admin -> ui, core (types and the client shape only), http (client entry only), render.
// Internal FSD Lite layers (0 -> 3): shared <- entities <- pages <- app (unidirectional; **/model/** is pure TS).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "only-known-packages",
			comment:
				"admin 런타임은 @monti-cms/(core|ui|render|http)만 허용한다. 플러그인 서버 패키지와 그 밖의 @monti-cms/* 패키지는 금지한다.",
			severity: "error",
			from: { pathNot: "(?<!\\.browser)\\.test\\.ts$" },
			to: {
				path: ["(^|/)node_modules/@monti-cms/(?!(?:core|ui|render|http)/)", "^\\.\\./(?!src/|core/|ui/|render/|http/)"],
			},
		},
		{
			name: "only-known-packages-tests",
			comment: "Node unit tests in admin may additionally import @monti-cms/http for client type parity.",
			severity: "error",
			from: { path: "(?<!\\.browser)\\.test\\.ts$" },
			to: {
				path: ["(^|/)node_modules/@monti-cms/(?!(?:core|ui|render|http)/)", "^\\.\\./(?!src/|core/|ui/|render/|http/)"],
			},
		},
		{
			name: "http-client-only",
			comment:
				"브라우저 런타임 코드(`src/next/admin-client.tsx` 포함)는 `@monti-cms/http/client`(src/client.ts, src/client/)만 가져온다. 서버 입구(루트, handler/, routing/, protocol/)는 `src/next/` 서버 모듈과 Node 단위 테스트에서만 허용한다.",
			severity: "error",
			from: { pathNot: "(?<!\\.browser)\\.test\\.ts$|^src/next/(?!admin-client\\.tsx$)" },
			to: {
				path: [
					"(^|/)node_modules/@monti-cms/http/(?!src/client(?:\\.ts$|/))",
					"^(\\.\\./)+http/(?!src/client(?:\\.ts$|/))",
				],
			},
		},
		{
			name: "no-next-in-browser-code",
			comment:
				"브라우저 관리자 코드(`src/index.ts`, `src/app/`, `src/pages/`, `src/entities/`, `src/shared/`)는 `src/next/`와 `next/*`를 가져오지 않는다.",
			severity: "error",
			from: { pathNot: "^src/next/" },
			to: {
				path: ["^src/next/", "(^|/)node_modules/next(/|$)"],
			},
		},
		{
			name: "next-client-no-server-code",
			comment:
				"클라이언트 래퍼(`src/next/admin-client.tsx`)는 직접이든 거쳐서든 `src/next/` 서버 모듈, `next/*`, `@monti-cms/http` 서버 입구에 닿지 않는다.",
			severity: "error",
			from: { path: "^src/next/admin-client\\.tsx$" },
			to: {
				path: [
					"^src/next/(?!admin-client\\.tsx$)",
					"(^|/)node_modules/next(/|$)",
					"(^|/)node_modules/@monti-cms/http/(?!src/client(?:\\.ts$|/))",
					"^(\\.\\./)+http/(?!src/client(?:\\.ts$|/))",
				],
				reachable: true,
			},
		},
		{
			name: "next-no-admin-css",
			comment: "`src/next/`는 `src/styles.css`를 암묵적으로 가져오지 않는다(API 라우트와 공개 페이지의 CSS 유입 방지).",
			severity: "error",
			from: { path: "^src/next/" },
			to: {
				path: "^src/styles\\.css$",
				reachable: true,
			},
		},
		{
			name: "next-server-no-admin-app",
			comment:
				"`src/next/`의 서버 전용 모듈(`route.ts`, `preview.ts`, `preview-bar.tsx`, `revalidation.ts`)은 관리자 화면 앱(`src/app/`, `src/pages/`, `src/entities/`)에 닿지 않는다.",
			severity: "error",
			from: { path: "^src/next/(?!admin-page\\.tsx$|admin-client\\.tsx$|index\\.ts$).*", pathNot: "\\.test\\.ts$" },
			to: {
				path: "^src/(app|pages|entities)/",
				reachable: true,
			},
		},
		{
			name: "public-entry-no-demo-code",
			comment:
				"공개 진입점(`src/index.ts`, `src/app/monti-admin.tsx`, `src/next/index.ts`, `src/next/admin-page.tsx`)은 직접이든 거쳐서든 픽스처 · 메모리 클라이언트 · 데모 앱에 닿지 않는다.",
			severity: "error",
			from: { path: "^src/(index\\.ts|app/monti-admin\\.tsx|next/(index\\.ts|admin-page\\.tsx))$" },
			to: {
				path: "^src/(fixtures/|shared/api/memory(/|-client\\.ts$)|app/monti-admin-demo\\.tsx$)",
				reachable: true,
			},
		},
		{
			name: "core-is-types-only",
			comment: "core는 서버 패키지다. admin은 그 타입만(`import type`) 가져오고 실행 코드는 가져오지 않는다.",
			severity: "error",
			// Node에서 도는 단위 테스트(`*.test.ts`)는 브라우저 번들에 들어가지 않으므로 뺀다(http의 core 규칙 두 개와 같은 방식).
			// 브라우저에서 도는 `*.browser.test.ts`는 그대로 묶는다.
			from: { pathNot: "(?<!\\.browser)\\.test\\.ts$" },
			// `icons.ts`·`entry-version.ts`·`schema/semantic.ts`·`rules.ts`는 서버 실행 코드 의존성이 없는 순수 모듈이라 브라우저에서 실행해도 된다(docs/refactor/admin.md §4).
			to: {
				path: ["node_modules/@monti-cms/core/", "^(\\.\\./)+core/"],
				pathNot: "(^|/)core/src/(?:icons|entry-version|resources/schema/semantic|rules)\\.ts$",
				dependencyTypesNot: ["type-only"],
			},
		},
		{
			name: "no-raw-headless-in-admin",
			comment: "Admin composes @monti-cms/ui only: never import @base-ui/react, @shadcn/react, or Radix directly.",
			severity: "error",
			from: {},
			to: { path: "node_modules/(@base-ui|@shadcn|@radix-ui|radix-ui|shadcn)" },
		},
		{
			name: "shared-imports-no-upper-layers",
			comment: "Layer 0 (src/shared/) stays domain-free: never import entities, pages or app.",
			severity: "error",
			from: { path: "^src/shared/" },
			to: { path: "^src/(entities|pages|app)/" },
		},
		{
			name: "entities-imports-no-pages-or-app",
			comment: "Layer 1 (src/entities/) imports shared or sibling entities only: never import pages or app.",
			severity: "error",
			from: { path: "^src/entities/" },
			to: { path: "^src/(pages|app)/" },
		},
		{
			name: "pages-imports-no-app",
			comment: "Layer 2 (src/pages/) imports entities and shared only: never import app.",
			severity: "error",
			from: { path: "^src/pages/" },
			to: { path: "^src/app/" },
		},
		{
			name: "pages-no-cross-page-imports",
			comment:
				"A page slice never imports another page slice directly; lift shared pieces to src/entities/ or src/shared/.",
			severity: "error",
			from: { path: "^src/pages/([^/]+)/" },
			to: { path: "^src/pages/(?!$1/)[^/]+/" },
		},
		{
			name: "model-imports-no-view-code",
			comment:
				"model/은 화면 코드(.tsx), ui/ · api/ 조각, app/, 브라우저 저장소 설정(shared/settings/)을 가져오지 않는다.",
			severity: "error",
			from: { path: "^src/(entities|pages)/[^/]+/model/" },
			to: {
				path: ["\\.tsx$", "^src/app/", "^src/(shared|entities/[^/]+|pages/[^/]+)/(ui|api)/", "^src/shared/settings/"],
			},
		},
		{
			name: "model-imports-only-pure-packages",
			comment:
				"model/은 순수 TS다. 바깥 패키지는 이 허용 목록(zod, es-hangul, vitest, core 타입)만 쓴다. 새로 쓰려면 이 목록에 이유와 함께 더한다.",
			severity: "error",
			from: { path: "^src/(entities|pages)/[^/]+/model/" },
			to: {
				dependencyTypes: ["npm", "npm-dev", "npm-peer", "npm-optional", "npm-no-pkg", "npm-unknown", "core"],
				pathNot: "(^|/)node_modules/(zod|es-hangul|vitest|@monti-cms/core)/",
			},
		},
		{
			name: "runtime-imports-no-tests",
			comment: "Runtime code never imports a test file.",
			severity: "error",
			from: { pathNot: "\\.test\\.tsx?$" },
			to: { path: "\\.test\\.tsx?$" },
		},
		{
			name: "no-circular-imports",
			comment: "A cycle of imports, also one made only of `import type`.",
			severity: "error",
			from: {},
			to: { circular: true },
		},
	],
	options: {
		tsPreCompilationDeps: true,
		tsConfig: { fileName: "tsconfig.json" },
	},
};
