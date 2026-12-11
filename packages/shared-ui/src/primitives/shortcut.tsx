import { useSyncExternalStore } from "react";

/** 단축키의 키 하나: `mod`(Mac ⌘, 다른 곳 Ctrl), `shift`, `alt`, 그 밖의 키 이름(`"S"`, `"Delete"`, `"Enter"`). */
export type ShortcutKey = "mod" | "shift" | "alt" | (string & {});
export type ShortcutKeys = readonly ShortcutKey[];

const MAC: Readonly<Record<string, string>> = {
	mod: "⌘",
	shift: "⇧",
	alt: "⌥",
	ArrowUp: "↑",
	ArrowDown: "↓",
	ArrowLeft: "←",
	ArrowRight: "→",
	Backspace: "⌫",
	Delete: "⌫",
	Enter: "↵",
	Escape: "⎋",
};
const OTHER: Readonly<Record<string, string>> = {
	mod: "Ctrl",
	shift: "Shift",
	alt: "Alt",
	ArrowUp: "↑",
	ArrowDown: "↓",
	ArrowLeft: "←",
	ArrowRight: "→",
	Escape: "Esc",
};
const MAC_ORDER = ["alt", "shift", "mod"];
const OTHER_ORDER = ["mod", "alt", "shift"];

/** 키들을 시스템의 표기로 쓴다: Mac은 "⇧⌘D"(⌥⇧⌘ 순서, 구분자 없음), 다른 곳은 "Ctrl+Shift+D". */
export function formatShortcut(keys: ShortcutKeys, mac: boolean): string {
	const names = mac ? MAC : OTHER;
	const order = mac ? MAC_ORDER : OTHER_ORDER;
	const modifiers = order.filter((modifier) => keys.includes(modifier));
	const rest = keys.filter((key) => !order.includes(key));
	const written = [...modifiers, ...rest].map((key) => names[key] ?? (key.length === 1 ? key.toUpperCase() : key));
	return written.join(mac ? "" : "+");
}

const isApple = () => {
	const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
	return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || "");
};
const noSubscribe = () => () => {};

/** 지금 시스템에 맞춘 단축키 글. 서버에서 그릴 때는 Mac이 아닌 표기다. */
export function useShortcut(keys: ShortcutKeys): string {
	const mac = useSyncExternalStore(noSubscribe, isApple, () => false);
	return formatShortcut(keys, mac);
}

/** 단축키 표시(`kbd`). 메뉴 행 끝과 툴팁에서만 쓴다: 버튼 라벨에는 단축키를 적지 않는다. */
export function Shortcut({ keys }: { keys: ShortcutKeys }) {
	return <kbd className="mt-kbd">{useShortcut(keys)}</kbd>;
}
