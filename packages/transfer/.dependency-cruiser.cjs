// Import rules of @monti-cms/transfer (docs/refactor/transfer.md, section 6).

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
			to: { path: "^src/(schema\\.ts|store/|format/|plugin/|files/)" },
		},
		{
			name: "schema-imports-only-types",
			comment: "schema.ts (layer 1a) imports only types.ts.",
			severity: "error",
			from: { path: "^src/schema\\.ts$" },
			to: { path: "^src/(store/|format/|plugin/|files/)" },
		},
		{
			name: "store-imports-only-types",
			comment: "store/ (layer 1b) imports only types.ts.",
			severity: "error",
			from: { path: "^src/store/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(schema\\.ts|format/|plugin/|files/)" },
		},
		{
			name: "format-imports-no-plugin-or-files",
			comment: "format/ (layer 2a) imports only types.ts, schema.ts, and store/.",
			severity: "error",
			from: { path: "^src/format/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(plugin/|files/)" },
		},
		{
			name: "plugin-imports-only-types-and-schema",
			comment: "plugin/ (layer 2b) knows no store/, format/, or files/.",
			severity: "error",
			from: { path: "^src/plugin/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(store/|format/|files/)" },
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
