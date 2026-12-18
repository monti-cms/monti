// Import rules of `@monti-cms/render` (docs/refactor/render.md, section 5).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "core-is-types-only",
			comment: "render.md 2절: @monti-cms/core는 타입 전용 peerDependency다. src는 그 실행 코드를 가져오지 않는다.",
			severity: "error",
			from: { path: "^src/", pathNot: "\\.test\\.tsx?$" },
			to: { path: "(^|/)node_modules/@monti-cms/core/", dependencyTypesNot: ["type-only"] },
		},
		{
			name: "types-imports-nothing-internal",
			comment: "types.ts imports nothing inside src/.",
			severity: "error",
			from: { path: "^src/types\\.ts$" },
			to: { path: "^src/" },
		},
		{
			name: "safe-url-imports-no-upper-layer",
			comment: "safe-url.ts (layer 0) imports nothing from heading, footnotes, inlines, blocks, monti-doc, or index.",
			severity: "error",
			from: { path: "^src/safe-url\\.ts$" },
			to: { path: "^src/(?:heading|footnotes|inlines|blocks|monti-doc|index)\\.tsx?$" },
		},
		{
			name: "heading-imports-no-upper-layer",
			comment: "heading.ts (layer 0) imports nothing from footnotes, inlines, blocks, monti-doc, or index.",
			severity: "error",
			from: { path: "^src/heading\\.ts$" },
			to: { path: "^src/(?:footnotes|inlines|blocks|monti-doc|index)\\.tsx?$" },
		},
		{
			name: "footnotes-imports-no-upper-layer",
			comment: "footnotes.ts (layer 0) imports nothing from inlines, blocks, monti-doc, or index.",
			severity: "error",
			from: { path: "^src/footnotes\\.ts$" },
			to: { path: "^src/(?:inlines|blocks|monti-doc|index)\\.tsx?$" },
		},
		{
			name: "inlines-imports-no-upper-layer",
			comment: "inlines.tsx (layer 1) imports nothing from blocks, monti-doc, or index.",
			severity: "error",
			from: { path: "^src/inlines\\.tsx$" },
			to: { path: "^src/(?:blocks|monti-doc|index)\\.tsx?$" },
		},
		{
			name: "blocks-imports-no-upper-layer",
			comment: "blocks.tsx (layer 2) imports nothing from monti-doc or index.",
			severity: "error",
			from: { path: "^src/blocks\\.tsx$" },
			to: { path: "^src/(?:monti-doc|index)\\.tsx?$" },
		},
		{
			name: "nobody-imports-root-index",
			comment: "Nothing inside src/ imports src/index.ts except test files.",
			severity: "error",
			from: { path: "^src/(?!.*\\.test\\.tsx?$)" },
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
