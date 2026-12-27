import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// 이력 화면만 얹은 데모 관리자(`pnpm --filter @monti-cms/revisions dev`). 서버 없이 메모리에서 돈다.
export default defineConfig({
	root: import.meta.dirname,
	plugins: [tailwindcss()],
	server: { port: 5175 },
});
