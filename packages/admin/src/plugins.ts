import type { AdminPlugin } from "./entities/plugin/plugin.ts";

/** `<AdminPage>`가 관리자에 붙이는 화면 플러그인. `withMonti`를 쓰지 않는 사이트에서는 비어 있다. */
const adminPlugins: AdminPlugin[] = [];
export default adminPlugins;
