// Import rules of `@monti-cms/ui`.

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "src-is-pure",
			comment:
				"The design system draws only: no data, core, renderer or admin code (admin -> ui, never the other way round).",
			severity: "error",
			from: { path: "^src/" },
			to: {
				path: [
					"^(\\.\\./)+(core|render|admin|ai|http|next|cli|storage-s3)/",
					"node_modules/@monti-cms/(core|render|admin|ai|http|next|cli|storage-s3)/",
				],
			},
		},
		{
			name: "ui-components-no-upward-imports",
			comment:
				"Atomic components (src/components/ui/) stay at the bottom: never import primitives, patterns or barrels.",
			severity: "error",
			from: { path: "^src/components/ui/", pathNot: "\\.(stories|test)\\.tsx?$" },
			to: { path: "^src/(primitives|patterns)/|^src/(foundation|index)\\.ts$" },
		},
		{
			name: "primitives-no-patterns",
			comment: "Primitives (src/primitives/) sit below patterns: never import patterns or barrels.",
			severity: "error",
			from: { path: "^src/primitives/", pathNot: "\\.(stories|test)\\.tsx?$" },
			to: { path: "^src/patterns/|^src/(foundation|index)\\.ts$" },
		},
		{
			name: "patterns-no-root-barrel",
			comment: "Patterns (src/patterns/) import from src/foundation.ts or siblings, never src/index.ts.",
			severity: "error",
			from: { path: "^src/patterns/", pathNot: "\\.(stories|test)\\.tsx?$" },
			to: { path: "^src/index\\.ts$" },
		},
		{
			name: "headless-is-base-ui",
			comment: "Headless primitives come from Base UI only: no Radix.",
			severity: "error",
			from: {},
			to: { path: "node_modules/(@radix-ui|radix-ui)" },
		},
		{
			name: "runtime-imports-no-story-or-test-kit",
			comment: "The components never import the story kit (src/stories/) or tests.",
			severity: "error",
			from: { path: "^src/", pathNot: "(\\.stories\\.tsx|\\.test\\.tsx?)$|^src/(stories|test)/" },
			to: { path: "^src/(stories|test)/|\\.test\\.tsx?$" },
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
	},
};
