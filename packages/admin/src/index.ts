// 공개 출구: 사이트가 페이지에 놓는 관리자 앱 한 벌과 화면 확장 플러그인의 모양. 스타일은 `@monti-cms/admin/styles.css`다.
export { MontiAdmin, type MontiAdminProps } from "./app/monti-admin.tsx";
export {
	type AdminDiagnoseContext,
	type AdminDiagnostic,
	type AdminPlugin,
	type AdminPluginContext,
	type AdminPluginPopupProps,
	type AdminStatusBarItem,
	defineAdminPlugin,
} from "./entities/plugin/plugin.ts";
