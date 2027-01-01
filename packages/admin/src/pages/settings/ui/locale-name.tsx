import { Badge, Icon } from "@monti-cms/ui";
import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { withOccurrenceKeys } from "../../../shared/lib/occurrence-keys.ts";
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

/** `글 › 머리 › 영상` 같은 경로를 화살표 아이콘과 여백으로 나누어 보인다. 앞 경로는 흐리게, 끝 대상은 본 글자로 세운다. */
export function TargetPath({ label }: { label: string }) {
	const parts = withOccurrenceKeys(label.split(" › "));
	if (parts.length <= 1) return label;
	return (
		<span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1">
			{parts.map(({ key, line }, index) => (
				<Fragment key={key}>
					{index > 0 ? (
						<>
							<span className="sr-only"> › </span>
							<Icon icon={ChevronRight} size="sm" soft />
						</>
					) : null}
					<span className={`wrap-anywhere min-w-0 ${index < parts.length - 1 ? "font-normal text-ink-soft" : ""}`}>
						{line}
					</span>
				</Fragment>
			))}
		</span>
	);
}
