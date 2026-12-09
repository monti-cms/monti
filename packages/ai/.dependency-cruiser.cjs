// Import rules of @monti-cms/ai (docs/refactor/ai.md, section 7).

module.exports = {
	forbidden: [
		{
			name: "no-test-helpers-in-production",
			comment: "Production code never imports test helpers under src/__test__/.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.ts$|/__test__/)" },
			to: { path: "^src/__test__/" },
		},
		{
			name: "db-imports-no-other-layer",
			comment: "db/ (layer 0) imports nothing from other internal layers.",
			severity: "error",
			from: { path: "^src/db/" },
			to: { path: "^src/(providers|tools|proposals|run|http)/" },
		},
		{
			name: "providers-imports-only-db",
			comment: "providers/ (layer 1) imports only db/.",
			severity: "error",
			from: { path: "^src/providers/" },
			to: { path: "^src/(tools|proposals|run|http)/" },
		},
		{
			name: "tools-imports-only-db",
			comment: "tools/ (layer 1) imports only db/.",
			severity: "error",
			from: { path: "^src/tools/" },
			to: { path: "^src/(providers|proposals|run|http)/" },
		},
		{
			name: "proposals-imports-only-db-and-tools",
			comment: "proposals/ (layer 2) imports only db/ and tools/.",
			severity: "error",
			from: { path: "^src/proposals/" },
			to: { path: "^src/(providers|run|http)/" },
		},
		{
			name: "run-imports-no-http",
			comment: "run/ (layer 3) imports nothing from http/.",
			severity: "error",
			from: { path: "^src/run/" },
			to: { path: "^src/http/" },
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
		doNotFollow: { path: "node_modules" },
	},
};
