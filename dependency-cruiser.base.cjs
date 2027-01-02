// 모든 패키지의 dependency-cruiser 공통 설정. 작업 공간 패키지는 `exports`로만 풀리므로 그 필드를 읽고, 링크는 따라가지 않아 경로가 `node_modules/@monti-cms/<이름>/…`로 남는다.
module.exports = {
	forbidden: [
		{
			name: "test-db-only-in-tests",
			comment: "테스트 DB 도우미는 테스트·스토리·테스트 지원 코드에서만 가져올 수 있다.",
			severity: "error",
			from: {
				path: "^src/",
				pathNot: "(?:\\.test\\.[cm]?[jt]sx?$|\\.stories\\.[jt]sx?$|/__test__/)",
			},
			to: { path: "(?:^|/)node_modules/@monti-cms/test-db(?:/|$)" },
		},
		{
			name: "no-unresolvable-imports",
			comment: "풀지 못한 import는 어느 규칙에도 걸리지 않는다. 그래서 그 자체를 오류로 본다.",
			severity: "error",
			from: {},
			to: { couldNotResolve: true },
		},
	],
	options: {
		preserveSymlinks: true,
		doNotFollow: { path: "node_modules" },
		enhancedResolveOptions: {
			exportsFields: ["exports"],
			conditionNames: ["import", "require", "node", "default", "types"],
		},
	},
};
