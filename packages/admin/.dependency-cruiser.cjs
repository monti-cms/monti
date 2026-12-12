// Import rules of `@monti-cms/admin`: admin -> ui, core (types and the client shape only), render.
// Internal FSD Lite layers (0 -> 3): shared <- entities <- pages <- app (unidirectional; **/model/** is pure TS).

module.exports = {
	forbidden: [
		{
			name: "only-known-packages",
			comment:
				"The admin depends on ui, core, render only among the Monti packages (no next, cli, storage, transfer, blocks, mdx, seo).",
			severity: "error",
			from: {},
			to: {
				path: [
					"node_modules/@monti-cms/(next|cli|storage-s3|transfer|blocks|mdx|seo)/",
					"^(\\.\\./)+(next|cli|storage-s3|transfer|blocks|mdx|seo)/",
				],
			},
		},
		{
			name: "core-is-types-only",
			comment: "core is a server package: the admin takes its types only (`import type`), never its runtime.",
			severity: "error",
			from: {},
			to: { path: ["node_modules/@monti-cms/core/", "^(\\.\\./)+core/"], dependencyTypesNot: ["type-only"] },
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
			comment: "Layer 0 (src/shared/) stays domain-free: never import entities, pages, screens or app.",
			severity: "error",
			from: { path: "^src/shared/" },
			to: { path: "^src/(entities|pages|screens|app)/" },
		},
		{
			name: "entities-imports-no-pages-or-app",
			comment: "Layer 1 (src/entities/) imports shared or sibling entities only: never import pages, screens or app.",
			severity: "error",
			from: { path: "^src/entities/" },
			to: { path: "^src/(pages|screens|app)/" },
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
			name: "model-is-pure-ts",
			comment:
				"Any **/model/** segment holds pure domain TS: never import React, DOM libs, router, icons, or @monti-cms/ui.",
			severity: "error",
			from: { path: "^src/(entities|pages)/[^/]+/model/" },
			to: {
				path: "node_modules/(react|react-dom|@monti-cms/ui|@tanstack/react-router|lucide-react)",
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
		doNotFollow: { path: "node_modules" },
	},
};
