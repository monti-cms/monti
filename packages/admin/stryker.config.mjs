// @ts-check
import { createStrykerConfig } from "../../stryker.base.mjs";

// React와 DOM을 쓰지 않고 Node `unit` 테스트로 지키는 로직만 본다. 훅과 화면의 빈 분기는 `pnpm test:coverage`로 찾는다.
// `shared/api/memory/**`는 데모용 가짜 서버라 뺀다. 그 규칙의 원본은 core에 있고 core의 Stryker가 본다.
export default createStrykerConfig("admin", {
	mutate: [
		"src/**/model/**/*.ts",
		"src/shared/lib/**/*.ts",
		"src/shared/i18n/format.ts",
		"src/pages/editor/ui/editor-session*.ts",
		"src/entities/media/api/upload.ts",
		"!src/shared/lib/use-*.ts",
		"!src/**/*.test.ts",
		"!src/**/types.ts",
	],
	vitest: { configFile: "vitest.unit.config.ts" },
});
