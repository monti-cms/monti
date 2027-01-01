// Import rules of @monti-cms/inbox (docs/refactor/inbox.md, section 6).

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
			name: "types-imports-no-other-layer",
			comment: "types.ts (layer 0) imports nothing from internal layers.",
			severity: "error",
			from: { path: "^src/types\\.ts$" },
			to: { path: "^src/(db/|link/|events/|operations/|plugin\\.ts|admin/)" },
		},
		{
			name: "db-imports-only-types",
			comment: "db/ (layer 1) imports only types.ts.",
			severity: "error",
			from: { path: "^src/db/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(link/|events/|operations/|plugin\\.ts|admin/)" },
		},
		{
			name: "link-imports-only-types",
			comment: "link/ (layer 1b) imports only types.ts.",
			severity: "error",
			from: { path: "^src/link/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(db/|events/|operations/|plugin\\.ts|admin/)" },
		},
		{
			name: "events-imports-only-types-and-db",
			comment: "events/ (layer 2) knows no link/, operations/, plugin.ts or admin/.",
			severity: "error",
			from: { path: "^src/events/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(link/|operations/|plugin\\.ts|admin/)" },
		},
		{
			name: "operations-imports-only-lower-layers",
			comment: "operations/ (layer 3) knows no events/, plugin.ts or admin/.",
			severity: "error",
			from: { path: "^src/operations/", pathNot: "\\.test\\.ts$" },
			to: { path: "^src/(events/|plugin\\.ts|admin/)" },
		},
		{
			name: "server-never-imports-admin",
			comment: "Server layers never import the browser admin subpath.",
			severity: "error",
			from: { path: "^src/(?!admin/)" },
			to: { path: "^src/admin/" },
		},
		{
			name: "admin-never-imports-server-runtime",
			comment:
				"Admin UI subpath never imports server runtime code; only type-only imports from src/types.ts are allowed.",
			severity: "error",
			from: { path: "^src/admin/" },
			to: { path: "^src/(db/|link/|events/|operations/|plugin\\.ts|index\\.ts)" },
		},
		{
			name: "admin-types-is-type-only",
			comment: "Admin UI imports src/types.ts and @monti-cms/core only as types.",
			severity: "error",
			from: { path: "^src/admin/" },
			to: {
				path: ["^src/types\\.ts$", "node_modules/@monti-cms/core/", "^(\\.\\./)+core/"],
				dependencyTypesNot: ["type-only"],
			},
		},
		{
			name: "admin-no-server-or-headless-packages",
			comment: "Admin UI never imports htmlparser2, kysely, pg, next, or raw headless UI libraries.",
			severity: "error",
			from: { path: "^src/admin/" },
			to: { path: "node_modules/(htmlparser2|kysely|pg|next|@base-ui|@shadcn|@radix-ui)" },
		},
		{
			name: "admin-model-is-pure",
			comment: "src/admin/model/ is pure TS: no React, UI packages, messages, or view components.",
			severity: "error",
			from: { path: "^src/admin/model/", pathNot: "\\.test\\.ts$" },
			to: {
				path: [
					"\\.tsx$",
					"^src/admin/(ui/|plugin\\.tsx|index\\.ts)",
					"node_modules/(react|react-dom|@monti-cms/ui|@monti-cms/admin|@tanstack|lucide-react)/",
				],
			},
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
