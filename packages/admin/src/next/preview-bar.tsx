import { PreviewBanner } from "@monti-cms/ui/preview-bar";
import { draftMode } from "next/headers";
import { assertApiPath } from "./local-path.ts";

export interface PreviewBarProps {
	/** `adminRoute`가 놓인 경로(기본 `"/api"`). */
	apiPath?: string;
	/** 막대의 두 글. 사이트의 언어에 맞춰 바꾼다. */
	labels?: { preview: string; exit: string };
}

const LABELS = { preview: "초안 미리보기", exit: "미리보기 끝내기" };

/** 사이트의 레이아웃에 놓는 서버 컴포넌트. 초안 모드가 켜져 있을 때만 검색을 막고, 미리보기를 끝내는 막대를 그린다. */
export async function PreviewBar({ apiPath = "/api", labels = LABELS }: PreviewBarProps = {}) {
	if (!(await draftMode()).isEnabled) return null;
	return (
		<>
			<meta name="robots" content="noindex, nofollow" />
			<PreviewBanner
				label={labels.preview}
				exitLabel={labels.exit}
				exitHref={`${assertApiPath(apiPath)}/preview/exit`}
			/>
		</>
	);
}
