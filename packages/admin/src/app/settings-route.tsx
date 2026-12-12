import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useMessages } from "../i18n/i18n.tsx";
import { type AdminPrefs, type SettingsTab, SettingsView, type SiteSettings } from "../screens/settings/view.tsx";
import { usePref } from "../settings/prefs.ts";
import { AiLauncher } from "./ai-dock.tsx";
import { localeName, useFixtures, useToast, useUpdateFixtures } from "./demo.tsx";
import { settingsTab } from "./search.ts";

// 설정의 데모 컨테이너: 탭은 주소(`#/settings/:tab`)에, 사이트 · 언어의 고친 것은 저장 전까지 이 화면에 모아 두고
// `저장하고 적용`에서 앱 한 벌의 데모 데이터에 덧입힌다(사이드바의 사이트 이름도 바뀐다). 관리자 탭은 개인 설정을 곧바로 바꾼다.

/** 사이트 · 언어 탭에서 저장 전까지 고치는 값. */
export interface SettingsDraft {
	site: SiteSettings;
	locales: readonly string[];
}

/** `+ 언어 더하기`에서 고를 수 있는 콘텐츠 언어. */
const LOCALE_CHOICES = ["ko", "en", "ja", "zh-Hans", "zh-Hant", "de", "fr", "es", "vi"];

/** 저장한 값과 고친 값의 차이 수: 바뀐 사이트 칸마다 하나, 더하거나 뺀 언어마다 하나. */
export function countChanges(saved: SettingsDraft, draft: SettingsDraft): number {
	const site = (["name", "voice", "localeInUrl"] as const).filter((key) => saved.site[key] !== draft.site[key]).length;
	const added = draft.locales.filter((code) => !saved.locales.includes(code)).length;
	const removed = saved.locales.filter((code) => !draft.locales.includes(code)).length;
	return site + added + removed;
}

export function SettingsRoute() {
	const fixtures = useFixtures();
	const update = useUpdateFixtures();
	const messages = useMessages();
	const navigate = useNavigate();
	const { tab } = useParams({ from: "/frame/settings/$tab" });
	const [toast, notify] = useToast();
	const saved: SettingsDraft = {
		site: { name: fixtures.siteName, ...fixtures.siteRules },
		locales: fixtures.schema.locales,
	};
	const [draft, setDraft] = useState<SettingsDraft>(saved);
	const [language, setLanguage] = usePref("language");
	const [screenMode, setScreenMode] = usePref("screenMode");
	const [listView, setListView] = usePref("listView");
	const [showPet, setShowPet] = usePref("showPet");
	const prefs: AdminPrefs = { language, screenMode, pageSize: listView.pageSize, showPet };
	const named = (code: string) => ({ code, name: localeName(code, code) });

	return (
		<SettingsView
			tab={settingsTab(tab) ?? "site"}
			onTabChange={(next: SettingsTab) => navigate({ to: "/settings/$tab", params: { tab: next } })}
			site={draft.site}
			onSiteChange={(site) => setDraft({ ...draft, site })}
			locales={draft.locales.map(named)}
			addable={LOCALE_CHOICES.filter((code) => !draft.locales.includes(code)).map(named)}
			onAddLocale={(code) => setDraft({ ...draft, locales: [...draft.locales, code] })}
			onRemoveLocale={(code) => setDraft({ ...draft, locales: draft.locales.filter((other) => other !== code) })}
			collections={fixtures.schema.collections}
			dirty={countChanges(saved, draft)}
			onRevert={() => setDraft(saved)}
			onSave={() => {
				const { name, ...rules } = draft.site;
				update((prev) => ({
					...prev,
					siteName: name,
					siteRules: rules,
					schema: { ...prev.schema, locales: [...draft.locales] },
				}));
				notify(messages.settings.saved);
			}}
			prefs={prefs}
			onPrefsChange={(next) => {
				if (next.language !== language) setLanguage(next.language);
				if (next.screenMode !== screenMode) setScreenMode(next.screenMode);
				if (next.pageSize !== listView.pageSize) setListView({ ...listView, pageSize: next.pageSize });
				if (next.showPet !== showPet) setShowPet(next.showPet);
			}}
			toast={toast}
			headerEnd={<AiLauncher />}
		/>
	);
}
