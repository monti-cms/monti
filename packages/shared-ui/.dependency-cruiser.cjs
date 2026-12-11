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
