import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// AI 화면만 얹은 데모 관리자(`pnpm --filter @monti-cms/ai dev`). 서버와 AI 공급자 없이 메모리에서 돈다.
export default defineConfig({
	root: import.meta.dirname,
	plugins: [tailwindcss()],
	server: { port: 5176 },
});
