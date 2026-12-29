import { type AdminPlugin, type AdminPluginEditorViewProps, defineAdminPlugin } from "@monti-cms/admin";
import { FileCode2 } from "lucide-react";
import type { MdxSyntax } from "../types.ts";
import { canViewMdx, diagnoseKept } from "./model/diagnose.ts";
import { MdxView } from "./ui/mdx-view.tsx";

interface MdxAdminPluginOptions {
	/** 커스텀 블록 · 마크 · 외부 파일을 보여 주는 문법(기본: `"jsx"`). */
	syntax?: MdxSyntax;
}

/** MDX 화면 플러그인을 만든다: 편집기의 `MDX로 보기` 화면과, 변환하지 못한 블록을 알리는 `확인할 일` 진단. */
export function createMdxAdminPlugin({ syntax = "jsx" }: MdxAdminPluginOptions = {}): AdminPlugin {
	const Component = (props: AdminPluginEditorViewProps) => <MdxView {...props} syntax={syntax} />;
	return defineAdminPlugin({
		name: "mdx",
		editorViews: [
			{
				id: "source",
				icon: FileCode2,
				label: "MDX",
				menuLabel: "MDX로 보기",
				placement: "topbar",
				when: canViewMdx,
				Component,
			},
		],
		diagnoseEntry: diagnoseKept,
	});
}

/** 기본 JSX 문법을 쓰는 플러그인. */
export default createMdxAdminPlugin();
