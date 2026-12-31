// Import rules of `@monti-cms/blocks` (docs/refactor/blocks.md, section 3).

module.exports = {
	extends: "../../dependency-cruiser.base.cjs",
	forbidden: [
		{
			name: "core-is-types-only",
			comment:
				"blocks.md 1절: @monti-cms/core는 타입 전용 peerDependency다. 프로덕션 src는 그 실행 코드를 가져오지 않는다.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.tsx?$|/__test__/)" },
			to: { path: "(^|/)node_modules/@monti-cms/core/", dependencyTypesNot: ["type-only"] },
		},
		{
			name: "admin-and-render-are-types-only",
			comment:
				"blocks.md 3절: 프로덕션 src/react는 @monti-cms/admin과 @monti-cms/render를 타입으로만 참조하고 런타임 의존성을 두지 않는다.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.tsx?$|/__test__/)" },
			to: {
				path: "(^|/)node_modules/@monti-cms/(?:admin|render)/",
				dependencyTypesNot: ["type-only"],
			},
		},
		{
			name: "root-never-imports-react-or-admin",
			comment: "blocks.md 1절: 루트 순수 데이터 계약은 src/react/와 src/admin/을 참조하지 않는다.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:^src/(?:react|admin)/|\\.test\\.tsx?$|/__test__/)" },
			to: { path: "^src/(?:react|admin)/" },
		},
		{
			name: "root-and-chart-never-import-code",
			comment: "blocks.md 1절: 루트 순수 데이터 계약과 ./chart는 Shiki가 있는 src/code/를 참조하지 않는다.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:^src/(?:code|react|admin)/|\\.test\\.tsx?$|/__test__/)" },
			to: { path: "^src/code/" },
		},
		{
			name: "react-never-imports-admin-or-ui",
			comment: "blocks.md 3절: 블로그 렌더러 src/react/는 src/admin/과 @monti-cms/ui에 의존하지 않는다.",
			severity: "error",
			from: { path: "^src/react/", pathNot: "(?:\\.test\\.tsx?$|/__test__/)" },
			to: { path: "(?:^src/admin/|(^|/)node_modules/@monti-cms/ui/)" },
		},
		{
			name: "no-test-helpers-in-production",
			comment: "Production code never imports test helpers under src/__test__/.",
			severity: "error",
			from: { path: "^src/", pathNot: "(?:\\.test\\.tsx?$|/__test__/)" },
			to: { path: "^src/__test__/" },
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
