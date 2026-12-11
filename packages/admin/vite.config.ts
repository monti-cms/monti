import { defineConfig } from "vite";

// 개발용 관리자 앱(index.html → src/main.tsx). 데이터는 VITE_MONTI_DATA(fixture | http)로 고른다.
export default defineConfig({
	server: { port: 5174 },
});
