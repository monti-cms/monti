import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// 인박스 화면만 얹은 데모 관리자(`pnpm --filter @monti-cms/inbox dev`). 서버 없이 메모리에서 돈다.
export default defineConfig({
	root: import.meta.dirname,
	// 관리자 데모와 같은 미디어 그림을 쓴다.
	publicDir: "../../admin/public",
	plugins: [tailwindcss()],
	server: { port: 5176 },
});
