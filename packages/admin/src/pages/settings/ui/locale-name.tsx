import { Icon } from "@monti-cms/ui";
import { ChevronRight } from "lucide-react";
import { withOccurrenceKeys } from "../../../shared/lib/occurrence-keys.ts";
import { usePref } from "../../../shared/settings/prefs.ts";
import { localeDisplayName } from "../model/language-options.ts";

/** 설정의 언어 하나: 이름 뒤에 흐린 고정폭 코드를 상자 없이 잇는다(`영어 en`). 이름을 모르는 코드는 코드만 보인다. */
export function LocaleName({ code }: { code: string }) {
	const [uiLocale] = usePref("language");
	const name = localeDisplayName(code, uiLocale);
	const codeText = <span className="shrink-0 font-mono text-ink-soft text-type-caption">{code}</span>;
	if (name === null) return codeText;
	return (
		<span className="inline-flex min-w-0 max-w-full items-baseline gap-2">
			<span className="min-w-0 truncate">{name}</span> {codeText}
		</span>
	);
}

/** 경로 조각(`["글", "머리", "영상"]`)을 화살표 아이콘과 여백으로 나누어 보인다. 앞 경로는 흐리게, 끝 대상은 본 글자로 세운다. */
export function TargetPath({ path }: { path: readonly string[] }) {
	if (path.length <= 1) return path[0] ?? "";
	const [first, ...rest] = withOccurrenceKeys(path);
	return (
		<span className="inline-flex min-w-0 max-w-full flex-wrap items-start gap-x-1">
			<span className="wrap-anywhere min-w-0 font-normal text-ink-soft">{first?.line}</span>
			{rest.map(({ key, line }, index) => (
				<span key={key} className="inline-flex min-w-0 max-w-full items-start gap-x-1">
					{" "}
					<span className="inline-flex h-5 flex-none items-center">
						<Icon icon={ChevronRight} size="sm" soft />
					</span>
					<span className={`wrap-anywhere min-w-0 ${index < rest.length - 1 ? "font-normal text-ink-soft" : ""}`}>
						{line}
					</span>
				</span>
			))}
		</span>
	);
}
