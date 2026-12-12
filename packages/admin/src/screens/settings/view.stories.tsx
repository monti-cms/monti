import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import { localeName } from "../../app/demo.tsx";
import { countChanges } from "../../app/settings-route.tsx";
import { StoryScreen, storyLauncher } from "../../app/story-kit.tsx";
import { fixturesOf } from "../../fixtures/scenarios.ts";
import { type AdminPrefs, type SettingsTab, SettingsView, type SiteSettings } from "./view.tsx";

const fixtures = fixturesOf("default");
const named = (code: string) => ({ code, name: localeName(code, code) });
const SAVED: SiteSettings = { name: fixtures.siteName, ...fixtures.siteRules };

/** 설정 하나: 탭 · 사이트 값 · 언어 · 개인 설정을 스스로 쥔다. 저장은 부른 것만 남긴다. */
function SettingsStory({
	startTab,
	aiName,
	dirty,
	onlySource,
	onSave,
}: {
	startTab: SettingsTab;
	aiName: boolean;
	dirty: boolean;
	/** 기본 언어 하나뿐인 사이트(번역 언어 없음). */
	onlySource: boolean;
	onSave: () => void;
}) {
	const [tab, setTab] = useState<SettingsTab>(startTab);
	const [site, setSite] = useState<SiteSettings>(dirty || aiName ? { ...SAVED, name: "Monti 기술 블로그" } : SAVED);
	const savedLocales = onlySource ? fixtures.schema.locales.slice(0, 1) : fixtures.schema.locales;
	const [locales, setLocales] = useState<readonly string[]>(savedLocales);
	const [prefs, setPrefs] = useState<AdminPrefs>({
		language: "ko",
		screenMode: "system",
		pageSize: 50,
		showPet: false,
	});
	return (
		<StoryScreen>
			<SettingsView
				tab={tab}
				onTabChange={setTab}
				site={site}
				siteAi={{ name: aiName }}
				onSiteChange={setSite}
				locales={locales.map(named)}
				addable={["fr", "es", "vi"].filter((code) => !locales.includes(code)).map(named)}
				onAddLocale={(code) => setLocales([...locales, code])}
				onRemoveLocale={(code) => setLocales(locales.filter((other) => other !== code))}
				collections={fixtures.schema.collections}
				dirty={countChanges({ site: SAVED, locales: savedLocales }, { site, locales })}
				onRevert={() => {
					setSite(SAVED);
					setLocales(savedLocales);
				}}
				onSave={onSave}
				prefs={prefs}
				onPrefsChange={setPrefs}
				headerEnd={storyLauncher}
			/>
		</StoryScreen>
	);
}

/** 설정: 사이트 · 언어 · 컬렉션 · 관리자 탭, 저장하지 않은 변경 수와 되돌리기 · 저장. */
const meta = {
	title: "Screens/Settings",
	component: SettingsStory,
	args: { startTab: "site", aiName: false, dirty: false, onlySource: false, onSave: fn() },
	argTypes: { startTab: { control: "inline-radio", options: ["site", "languages", "collections", "admin"] } },
} satisfies Meta<typeof SettingsStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "사이트" };
export const AiEdited: Story = { name: "AI가 고친 이름", args: { aiName: true } };

export const Dirty: Story = {
	name: "저장하지 않은 변경",
	args: { dirty: true },
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByText("변경 사항 1")).toBeInTheDocument();
		await userEvent.click(canvas.getByRole("button", { name: "저장하고 적용" }));
		await expect(args.onSave).toHaveBeenCalledOnce();
	},
};

export const Languages: Story = {
	name: "언어",
	args: { startTab: "languages" },
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: `${localeName("de", "de")} 빼기` }));
		await expect(canvas.getByText("변경 사항 1")).toBeInTheDocument();
	},
};

export const NoTranslations: Story = {
	name: "번역 언어 없음",
	args: { startTab: "languages", onlySource: true },
	play: async ({ canvas }) => {
		await expect(canvas.getByText("번역 언어가 없습니다.")).toBeInTheDocument();
	},
};

export const Collections: Story = { name: "컬렉션", args: { startTab: "collections" } };

export const Admin: Story = {
	name: "관리자",
	args: { startTab: "admin" },
	play: async ({ canvas, userEvent }) => {
		const pet = canvas.getByRole("switch", { name: "Monti 펫 표시" });
		await userEvent.click(pet);
		await expect(pet).toHaveAttribute("aria-checked", "true");
	},
};
