// Import rules of @monti-cms/ai (docs/refactor/ai.md, section 6).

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
			name: "db-imports-no-other-layer",
			comment: "db/ (layer 0) imports nothing from other internal layers.",
			severity: "error",
			from: { path: "^src/db/" },
			to: { path: "^src/(providers|tools|run|http|client)/" },
		},
		{
			name: "providers-imports-only-db",
			comment: "providers/ (layer 1a) imports only db/.",
			severity: "error",
			from: { path: "^src/providers/" },
			to: { path: "^src/(tools|run|http|client)/" },
		},
		{
			name: "tools-imports-only-db",
			comment: "tools/ (layer 1b) imports only db/.",
			severity: "error",
			from: { path: "^src/tools/" },
			to: { path: "^src/(providers|run|http|client)/" },
		},
		{
			name: "run-imports-no-http-or-client",
			comment: "run/ (layer 2) knows nothing about HTTP or browser client layers.",
			severity: "error",
			from: { path: "^src/run/" },
			to: { path: "^src/(http|client)(/|\\.ts$)" },
		},
		{
			name: "http-imports-no-internal-engine-or-client",
			comment: "http/ and src/http.ts never import db/, providers/, tools/, client/, or runtime run/.",
			severity: "error",
			from: { path: "^src/http(/|\\.ts$)", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(db|providers|tools|client)(/|\\.ts$)" },
		},
		{
			name: "http-imports-run-types-only",
			comment: "http/ and src/http.ts only use run/ via type-only imports.",
			severity: "error",
			from: { path: "^src/http(/|\\.ts$)", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/run/", preCompilationOnly: false },
		},
		{
			name: "client-imports-runtime-only-within-client",
			comment:
				"client/ and src/client.ts only import client/ at runtime (no other src/ layers or external packages) so browser bundles stay clean.",
			severity: "error",
			from: { path: "^src/client(/|\\.ts$)", pathNot: "\\.test\\.ts$" },
			to: { pathNot: "^src/client/", preCompilationOnly: false },
		},
		{
			name: "client-imports-no-db-providers-tools-http",
			comment: "client/ and src/client.ts never import db/, providers/, tools/, or http/ even by type.",
			severity: "error",
			from: { path: "^src/client(/|\\.ts$)", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(db|providers|tools|http)(/|\\.ts$)" },
		},
		{
			name: "nobody-imports-root-index",
			comment: "Nothing inside src/ imports src/index.ts except index.test.ts.",
			severity: "error",
			from: { path: "^src/(?!index\\.test\\.ts$)" },
			to: { path: "^src/index\\.ts$" },
		},
		{
			name: "nobody-imports-http-entry",
			comment: "Nothing inside src/ imports src/http.ts except test files.",
			severity: "error",
			from: { path: "^src/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/http\\.ts$" },
		},
		{
			name: "nobody-imports-client-entry",
			comment: "Nothing inside src/ imports src/client.ts except test files.",
			severity: "error",
			from: { path: "^src/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/client\\.ts$" },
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
		tsPreCompilationDeps: "specify",
	},
};
