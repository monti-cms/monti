// Import rules of @monti-cms/mdx (docs/refactor/mdx.md).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "no-test-helpers-in-production",
			comment: "Production code never imports test helpers under src/__test__/.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.tsx?$|/__test__/)" },
			to: { path: "^src/__test__/" },
		},
		{
			name: "root-never-imports-admin",
			comment: "Root entry code never imports the browser admin subpath.",
			severity: "error",
			from: { path: "^src/(?!admin/)" },
			to: { path: "^src/admin/" },
		},
		{
			name: "root-no-ui-or-framework-packages",
			comment: "Root runtime code never imports React, Next.js, UI, admin, or DB packages.",
			severity: "error",
			from: { path: "^src/(?!admin/)", pathNot: "\\.test\\.ts$" },
			to: { path: "node_modules/(react|react-dom|next|kysely|pg|@monti-cms/(?:admin|ui))(/|$)" },
		},
		{
			name: "admin-core-is-type-only",
			comment: "Admin UI imports @monti-cms/core only as types (never pulls core runtime into browser).",
			severity: "error",
			from: { path: "^src/admin/" },
			to: {
				path: ["node_modules/@monti-cms/core/", "^(\\.\\./)+core/"],
				dependencyTypesNot: ["type-only"],
			},
		},
		{
			name: "admin-no-server-or-headless-packages",
			comment: "Admin UI never imports server, Node built-in, transfer, or raw headless UI libraries.",
			severity: "error",
			from: { path: "^src/admin/", pathNot: "\\.test\\.tsx?$" },
			to: {
				path: [
					"^node:",
					"node_modules/(kysely|pg|next|@base-ui|@shadcn|@radix-ui|@monti-cms/transfer)(/|$)",
					"^(\\.\\./)+transfer/",
				],
			},
		},
		{
			name: "admin-model-is-pure",
			comment: "src/admin/model/ is pure TS: no React, UI packages, or view components.",
			severity: "error",
			from: { path: "^src/admin/model/", pathNot: "\\.test\\.ts$" },
			to: {
				path: [
					"\\.tsx$",
					"^src/admin/(ui/|plugin\\.tsx|index\\.ts)",
					"node_modules/(react|react-dom|@monti-cms/ui|@tanstack|lucide-react)/",
				],
			},
		},
		{
			name: "nobody-imports-root-index",
			comment: "Nothing inside src/ imports src/index.ts except *.test.ts.",
			severity: "error",
			from: { path: "^src/", pathNot: "\\.test\\.tsx?$" },
			to: { path: "^src/index\\.ts$" },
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
