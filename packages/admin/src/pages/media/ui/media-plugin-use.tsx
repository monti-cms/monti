import { Puzzle } from "lucide-react";
import { usePluginApi } from "../../../entities/plugin/api/plugin-api.ts";
import { isPluginDestination } from "../../../entities/plugin/model/api-guard.ts";
import type { AdminPluginMediaUse } from "../../../entities/plugin/plugin.ts";
import { PluginErrorBoundary } from "../../../entities/plugin/ui/plugin-error-boundary.tsx";
import { type Language, useLanguage } from "../../../shared/i18n/i18n.tsx";
import { MediaUseRow, MediaUseSkeleton } from "./media-use-row.tsx";

/** 항목을 찾지 못했을 때의 이름. 이름을 만드는 함수가 실패하면 출처 종류를 적는다. */
function fallbackLabelOf({ kind, fallbackLabel }: AdminPluginMediaUse, language: Language): string {
	if (typeof fallbackLabel === "string") return fallbackLabel;
	try {
		return fallbackLabel(language);
	} catch {
		return kind;
	}
}

function ResolvedUse({ use, sourceId, fallback }: { use: AdminPluginMediaUse; sourceId: string; fallback: string }) {
	const api = usePluginApi();
	const found = use.useResolve(sourceId, api);
	const icon = use.icon ?? Puzzle;
	if (found === undefined) return <MediaUseSkeleton />;
	if (found === null) return <MediaUseRow icon={icon} title={fallback} />;
	const { label, to } = found;
	const title = label.trim() || fallback;
	const link =
		to !== undefined && isPluginDestination(to) ? { href: api.href(to), onOpen: () => api.navigate(to) } : undefined;
	return <MediaUseRow icon={icon} title={title} link={link} />;
}

/** `쓰는 곳`의 플러그인 출처 한 줄. 등록하지 않은 종류는 종류 이름을, 플러그인 코드가 실패하면 대신 쓰는 이름을 보인다. */
export function MediaPluginUse({
	kind,
	sourceId,
	use,
}: {
	kind: string;
	sourceId: string;
	use: AdminPluginMediaUse | undefined;
}) {
	const language = useLanguage();
	if (use === undefined) return <MediaUseRow icon={Puzzle} title={kind} />;
	const fallback = fallbackLabelOf(use, language);
	return (
		<PluginErrorBoundary
			key={`${use.kind}:${sourceId}`}
			fallback={<MediaUseRow icon={use.icon ?? Puzzle} title={fallback} />}
		>
			<ResolvedUse use={use} sourceId={sourceId} fallback={fallback} />
		</PluginErrorBoundary>
	);
}
