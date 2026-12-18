// Import rules of @monti-cms/http (docs/refactor/http.md, section 7).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "protocol-imports-no-other-layer",
			comment: "protocol/ (layer 0) imports nothing from routing/, handler/, or client/.",
			severity: "error",
			from: { path: "^src/protocol/" },
			to: { path: "^src/(routing|handler|client)/" },
		},
		{
			name: "routing-imports-no-handler",
			comment: "routing/ (layer 1 server) imports nothing from handler/ or client/.",
			severity: "error",
			from: { path: "^src/routing/" },
			to: { path: "^src/(handler|client)/" },
		},
		{
			name: "handler-imports-no-client",
			comment: "handler/ (layer 2 server) imports nothing from client/.",
			severity: "error",
			from: { path: "^src/handler/" },
			to: { path: "^src/client/" },
		},
		{
			name: "protocol-imports-no-core-runtime",
			comment:
				"protocol/ only uses @monti-cms/core via type-only imports so client/ cannot inherit core runtime transitively.",
			severity: "error",
			from: { path: "^src/protocol/", pathNot: "\\.test\\.ts$" },
			to: { path: "(^|/)node_modules/@monti-cms/core/", preCompilationOnly: false },
		},
		{
			name: "client-imports-no-server-layers",
			comment: "client/ and src/client.ts import nothing from routing/, handler/, or src/index.ts.",
			severity: "error",
			from: { path: "^src/client(/|\\.ts$)", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(routing|handler)/|^src/index\\.ts$" },
		},
		{
			name: "client-imports-no-core-runtime",
			comment:
				"client/ and src/client.ts only use @monti-cms/core via type-only imports so browser bundles stay clean.",
			severity: "error",
			from: { path: "^src/client(/|\\.ts$)", pathNot: "\\.test\\.ts$" },
			to: { path: "(^|/)node_modules/@monti-cms/core/", preCompilationOnly: false },
		},
		{
			name: "nobody-imports-root-index",
			comment: "Nothing inside src/ imports src/index.ts except index.test.ts.",
			severity: "error",
			from: { path: "^src/(?!index\\.test\\.ts$)" },
			to: { path: "^src/index\\.ts$" },
		},
		{
			name: "nobody-imports-client-entry",
			comment: "Nothing inside src/ imports src/client.ts except client.test.ts.",
			severity: "error",
			from: { path: "^src/(?!client\\.test\\.ts$)" },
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
