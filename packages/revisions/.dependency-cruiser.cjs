// Import rules of @monti-cms/revisions (docs/refactor/revisions.md, section 6).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "no-test-helpers-in-production",
			comment: "Production code never imports test helpers under src/__test__/.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.ts$|/__test__/)" },
			to: { path: "^src/__test__/" },
		},
		{
			name: "types-imports-no-other-layer",
			comment: "types.ts (layer 0) imports nothing from internal layers.",
			severity: "error",
			from: { path: "^src/types\\.ts$" },
			to: { path: "^src/(db/|events/|operations/|plugin\\.ts)" },
		},
		{
			name: "db-imports-only-types",
			comment: "db/ (layer 1) imports only types.ts.",
			severity: "error",
			from: { path: "^src/db/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(events/|operations/|plugin\\.ts)" },
		},
		{
			name: "events-imports-only-types-and-db",
			comment: "events/ (layer 2) knows no operations/ or plugin.ts.",
			severity: "error",
			from: { path: "^src/events/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(operations/|plugin\\.ts)" },
		},
		{
			name: "operations-imports-only-types-and-db",
			comment: "operations/ (layer 3) knows no events/ or plugin.ts.",
			severity: "error",
			from: { path: "^src/operations/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(events/|plugin\\.ts)" },
		},
		{
			name: "nobody-imports-root-index",
			comment: "Nothing inside src/ imports src/index.ts except index.test.ts.",
			severity: "error",
			from: { path: "^src/(?!index\\.test\\.ts$)" },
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
	},
};
