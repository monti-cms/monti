// 언어 코드 하나를 다루는 규칙: 검사 · 정규화 · 이름, 그리고 `언어 추가`에서 고르는 후보와 검색.

type LocaleValidationError = "empty" | "invalid" | "duplicate";

export type LocaleValidationResult = { ok: true; code: string } | { ok: false; reason: LocaleValidationError };

export interface LanguageOption {
	code: string;
	/** 관리자 화면 언어로 쓴 이름(`포르투갈어(브라질)`). */
	name: string;
}

/** 고를 수 있는 언어. 많이 쓰는 것이 앞이고, 지역 변형은 그 언어 바로 뒤에 선다. */
const LANGUAGES =
	`ko en en-US en-GB en-CA en-AU en-IN ja zh-Hans zh-Hans-CN zh-Hans-SG zh-Hant zh-Hant-TW zh-Hant-HK es es-ES es-MX es-AR es-US
	fr fr-FR fr-CA fr-BE fr-CH de de-DE de-AT de-CH pt pt-BR pt-PT it it-IT it-CH ru vi th id ms fil hi ar ar-SA ar-EG ar-AE
	nl nl-NL nl-BE sv nb nn da fi is pl cs sk hu ro bg uk be sr sr-Latn hr bs sl mk sq el tr he fa ur ps ku az az-Cyrl hy ka kk ky
	uz tg tk mn bn ta te kn ml mr gu pa or as ne si my km lo jv su lt lv et ca eu gl ga cy gd lb mt af sw am ha ig yo zu xh so rw mg
	eo la`.split(/\s+/);

const NAME_LOCALES = ["ko", "en"];

/** 기본 태그 `language[-Script][-Region]`. 확장(`-u-`) · 개인용(`-x-`) 서브태그는 받지 않는다. */
const BASIC_TAG = /^[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?$/i;

function hasControlChar(value: string): boolean {
	for (let i = 0; i < value.length; i += 1) {
		const code = value.charCodeAt(i);
		if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
	}
	return false;
}

/** 표준 표기로 고친 코드. 스키마 파일에 남은 비표준 코드(`ko_KR`)는 고칠 수 없으므로 `null`이다. */
function canonicalCode(code: string): string | null {
	try {
		return Intl.getCanonicalLocales(code)[0] ?? null;
	} catch {
		return null;
	}
}

/** 같은 언어인지 견줄 때 쓰는 이름. 대소문자와 옛 코드의 차이를 없앤다. */
export const sameCodeKey = (code: string): string => (canonicalCode(code) ?? code).toLowerCase();

/** 새 언어 코드를 검사하고 표준 표기로 고친다. 제어 문자는 앞뒤 공백을 정리하기 전에 거른다. */
export function validateNewLocale(raw: string, existing: readonly string[]): LocaleValidationResult {
	if (hasControlChar(raw)) return { ok: false, reason: "invalid" };
	const typed = raw.trim();
	if (typed.length === 0) return { ok: false, reason: "empty" };
	const code = BASIC_TAG.test(typed) ? canonicalCode(typed) : null;
	if (code === null) return { ok: false, reason: "invalid" };
	const isTaken = existing.some((item) => sameCodeKey(item) === code.toLowerCase());
	return isTaken ? { ok: false, reason: "duplicate" } : { ok: true, code };
}

/** 언어 코드의 이름(`ja` → `일본어`). 이름을 모르는 코드면 `null`. */
export function localeDisplayName(code: string, uiLocale: string): string | null {
	try {
		const display = new Intl.DisplayNames([uiLocale], { type: "language" });
		const name = display.of(code);
		return name && name.toLowerCase() !== code.toLowerCase() ? name : null;
	} catch {
		return null;
	}
}

/** 언어의 이름과 코드(`일본어 (ja)`). 이름을 모르는 코드면 코드만이다. */
export function localeLabel(code: string, uiLocale: string): string {
	const name = localeDisplayName(code, uiLocale);
	return name === null ? code : `${name} (${code})`;
}

/** 아직 없는 언어 가운데 한국어 · 영어 이름이나 코드가 `query`에 맞는 것. 빈 검색어면 모두다. */
export function filterLanguageOptions(query: string, existing: readonly string[], uiLocale: string): LanguageOption[] {
	const needle = query.trim().toLowerCase();
	const taken = new Set(existing.map(sameCodeKey));
	return LANGUAGES.filter((code) => {
		if (taken.has(code.toLowerCase())) return false;
		return [code, ...NAME_LOCALES.map((locale) => localeDisplayName(code, locale) ?? "")].some((text) =>
			text.toLowerCase().includes(needle),
		);
	}).map((code) => ({ code, name: localeDisplayName(code, uiLocale) ?? code }));
}
