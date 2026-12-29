// Import rules of `@monti-cms/blocks` (docs/refactor/blocks.md, section 3).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "core-is-types-only",
			comment:
				"blocks.md 1절: @monti-cms/core는 타입 전용 peerDependency다. 프로덕션 src는 그 실행 코드를 가져오지 않는다.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.ts$|/__test__/)" },
			to: { path: "(^|/)node_modules/@monti-cms/core/", dependencyTypesNot: ["type-only"] },
		},
		{
			name: "no-test-helpers-in-production",
			comment: "Production code never imports test helpers under src/__test__/.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.ts$|/__test__/)" },
			to: { path: "^src/__test__/" },
		},
		{
			name: "nobody-imports-root-index",
			comment: "Nothing inside src/ imports src/index.ts except test files.",
			severity: "error",
			from: { path: "^src/(?!.*\\.test\\.ts$)" },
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
