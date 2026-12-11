// fixture 어댑터의 출구: 개발 진입점 · 스토리 · 테스트가 시나리오를 여기서 고른다. 화면은 이것을 보지 않는다(`src/data`의 훅만 본다).
export { type FixtureCall, type FixtureOptions, fixtureCore } from "./core.ts";
export { FIXTURE_ADMIN, FIXTURE_NOW, SCENARIOS, type Scenario } from "./scenarios.ts";
