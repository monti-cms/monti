import { Badge } from "@monti-cms/ui";
import { usePref } from "../../../shared/settings/prefs.ts";
import { localeDisplayName } from "../model/language-options.ts";

/** 설정 변경 요약과 저장 확인 창에서 언어 이름 옆에 코드 칩(`en`)을 붙여 보인다. 이름을 모르는 코드는 칩만 세운다. */
export function LocaleName({ code }: { code: string }) {
	const [uiLocale] = usePref("language");
	const name = localeDisplayName(code, uiLocale);
	if (name === null) return <Badge mono>{code}</Badge>;
	return (
		<span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
			<span>{name}</span> <Badge mono>{code}</Badge>
		</span>
	);
}
