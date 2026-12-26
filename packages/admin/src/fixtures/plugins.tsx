// 스토리가 함께 쓰는 화면 확장 플러그인: 배포 · SEO · MDX · 글쓰기 진단. 화면 코드는 이 파일을 가져오지 않는다.

import { Field, Input } from "@monti-cms/ui";
import { FileCode2, Rocket, Search } from "lucide-react";
import { type AdminPlugin, type AdminPluginPopupProps, defineAdminPlugin } from "../entities/plugin/plugin.ts";

/** 메모 입력칸과 지금 맥락(화면 · 컬렉션 · 언어)을 보이는 배포 팝업. */
function DeployPopup({ context }: AdminPluginPopupProps) {
	return (
		<div className="flex flex-col gap-3">
			<Field label="메모">
				<Input name="memo" />
			</Field>
			<p className="m-0">화면: {context.screen}</p>
			<p className="m-0">컬렉션: {context.collection ?? "-"}</p>
			<p className="m-0">언어: {context.locale ?? "-"}</p>
		</div>
	);
}

/** 지금 초안의 제목을 보이는 SEO 팝업. */
function SeoPopup({ context }: AdminPluginPopupProps) {
	return <p className="m-0">제목: {String(context.draft?.fields.title ?? "-")}</p>;
}

function PlainPopup({ context }: AdminPluginPopupProps) {
	return <p className="m-0">화면: {context.screen}</p>;
}

export const deployPlugin = defineAdminPlugin({
	name: "deploy",
	statusBar: [{ id: "main", icon: Rocket, label: "배포", useBadge: () => 2, Popup: DeployPopup }],
});

export const seoPlugin = defineAdminPlugin({
	name: "seo",
	statusBar: [{ id: "main", icon: Search, label: "SEO", useBadge: () => 0, Popup: SeoPopup }],
});

export const mdxPlugin = defineAdminPlugin({
	name: "mdx",
	statusBar: [
		{ id: "main", icon: FileCode2, label: "MDX", when: (context) => context.screen === "editor", Popup: PlainPopup },
	],
});

/** `글 설정`의 `summary` 필드를 가리키는 글쓰기 진단 하나를 내는 플러그인. */
export const summaryCheckPlugin: AdminPlugin = defineAdminPlugin({
	name: "style",
	diagnoseEntry: () => [
		{ id: "summary", label: "요약이 비어 있어요", tone: "neutral", target: { kind: "field", id: "summary" } },
	],
});
