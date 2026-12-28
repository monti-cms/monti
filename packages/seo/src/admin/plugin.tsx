import { type AdminPlugin, defineAdminPlugin } from "@monti-cms/admin";
import { Search } from "lucide-react";
import { followsOf, INVALID_LIMITS, limitsOf } from "../constants.ts";
import type { SeoPresetOptions } from "../types.ts";
import { canPreview, diagnoseSeo } from "./model/diagnose.ts";
import { SeoPreview } from "./ui/seo-preview.tsx";

/**
 * SEO 화면 플러그인을 만든다: 편집기 상태 줄의 `SEO` 미리보기 팝업과 `확인할 일` 진단. `seoFields`에 `limits`나 `follows`를
 * 줬으면 여기에도 같은 값을 준다. 권장 길이가 1 이상의 정수가 아니면 `code`가 `"BAD_REQUEST"`인 오류를 던진다.
 */
export function createSeoAdminPlugin(options: SeoPresetOptions = {}): AdminPlugin {
	const limits = limitsOf(options);
	// 코어의 `MontiError`는 서버 코드라 브라우저로 가져오지 않고 같은 `code`만 단다.
	if (limits === null) throw Object.assign(new Error(INVALID_LIMITS), { code: "BAD_REQUEST" });
	const follows = followsOf(options);
	return defineAdminPlugin({
		name: "seo",
		statusBar: [
			{
				id: "preview",
				label: "SEO",
				icon: Search,
				when: canPreview,
				Popup: ({ context, api }) => <SeoPreview fields={context.draft?.fields ?? {}} follows={follows} api={api} />,
			},
		],
		diagnoseEntry: (context) => diagnoseSeo(context, { limits, follows }),
	});
}

/** 기본 권장 길이와 폴백 필드를 쓰는 플러그인. */
export default createSeoAdminPlugin();
