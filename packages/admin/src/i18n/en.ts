import type { Messages } from "./ko.ts";
import { enScreens } from "./screens.ts";

export const en: Messages = {
	ui: {},
	nav: {
		menu: "Admin menu",
		content: "Content",
		manage: "Manage",
		media: "Media",
		trash: "Trash",
		tools: "Tools",
		settings: "Settings",
		resize: "Resize sidebar",
	},
	pages: { media: "Media", trash: "Trash", settings: "Settings", keys: "API keys", entry: "Entry" },
	placeholder: "This screen is not drawn yet.",
	screens: enScreens,
	signIn: {
		email: "Email",
		password: "Password",
		show: "Show password",
		hide: "Hide password",
		submit: "Sign in",
		pending: "Signing in…",
		credentials: "The email or password is wrong.",
		locked: "Try again in a minute.",
		other: "Could not sign in. Try again.",
	},
	errors: {
		BAD_REQUEST: "The values sent do not fit.",
		UNAUTHORIZED: "Sign in first.",
		FORBIDDEN: "You may not do this.",
		NOT_FOUND: "Not found.",
		CONFLICT: "Someone else saved first.",
		unknown: "Could not reach the server. Try again.",
	},
};
