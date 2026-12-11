// Import rules of `@monti-cms/admin` (plan §3.1): admin -> shared-ui, core (types and the client shape only), render.

module.exports = {
	forbidden: [
		{
			name: "no-old-ui",
			comment: "The old @monti-cms/ui is replaced by @monti-cms/shared-ui; the admin never imports it.",
			severity: "error",
			from: {},
			to: { path: ["node_modules/@monti-cms/ui/", "^(\\.\\./)+ui/"] },
		},
		{
			name: "only-known-packages",
			comment:
				"The admin depends on shared-ui, core, render only among the Monti packages (no ai, http, next, cli, storage).",
			severity: "error",
			from: {},
			to: {
				path: [
					"node_modules/@monti-cms/(ai|http|next|cli|storage-s3|transfer|blocks|mdx|seo)/",
					"^(\\.\\./)+(ai|http|next|cli|storage-s3|transfer|blocks|mdx|seo)/",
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
			name: "headless-is-base-ui",
			comment: "Headless primitives come from Base UI only: no Radix, no shadcn.",
			severity: "error",
			from: {},
			to: { path: "node_modules/(@radix-ui|radix-ui|shadcn)" },
		},
		{
			name: "screens-see-the-data-layer-only",
			comment: "Screens reach core through src/data (hooks and types), never through an adapter directly.",
			severity: "error",
			from: { path: "^src/(screens|app)/" },
			to: { path: "^src/data/(fixture|http)/" },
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
