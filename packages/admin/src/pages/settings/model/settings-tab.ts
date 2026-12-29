export type BuiltinSettingsTab = "site" | "languages" | "collections" | "admin";

/** 설정 화면에서 지금 열린 탭. */
export type SettingsActiveTab =
	| { kind: "builtin"; tab: BuiltinSettingsTab }
	| { kind: "plugin"; plugin: string; tab: string };
