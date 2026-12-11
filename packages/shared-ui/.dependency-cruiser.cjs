// Import rules of `@monti-cms/shared-ui`.

module.exports = {
	forbidden: [
		{
			name: "src-imports-no-scripts",
			comment: "The runtime (src/) never imports the build scripts: the scripts only produce files for it.",
			severity: "error",
			from: { path: "^src/" },
			to: { path: "^scripts/" },
		},
		{
			name: "lib-imports-no-entry-scripts",
			comment:
				"scripts/lib/ holds the pure helpers; the entry scripts (scripts/*.ts) import them, never the other way round.",
			severity: "error",
			from: { path: "^scripts/lib/" },
			to: { path: "^scripts/[^/]+\\.ts$" },
		},
		{
			name: "src-is-pure",
			comment:
				"The design system draws only: no data, core, renderer or admin code (admin -> shared-ui, never the other way round).",
			severity: "error",
			from: { path: "^src/" },
			to: {
				path: [
					"^(\\.\\./)+(core|render|admin|ui|ai|http|next|cli|storage-s3)/",
					"node_modules/@monti-cms/(core|render|admin|ui|ai|http|next|cli|storage-s3)/",
				],
			},
		},
		{
			name: "headless-is-base-ui",
			comment: "Headless primitives come from Base UI only: no Radix, no shadcn.",
			severity: "error",
			from: {},
			to: { path: "node_modules/(@radix-ui|radix-ui|shadcn)" },
		},
		{
			name: "runtime-imports-no-story-or-test-kit",
			comment: "The components never import the story kit (src/stories/) or the test kit (src/test/).",
			severity: "error",
			from: { path: "^src/", pathNot: "(\\.stories\\.tsx|\\.test\\.tsx?)$|^src/(stories|test)/" },
			to: { path: "^src/(stories|test)/" },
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
		doNotFollow: { path: "node_modules" },
	},
};
