import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// 데모 관리자 앱(index.html → src/main.tsx). 데이터는 주소의 `?scenario=`로 고른 fixture다.
export default defineConfig({
	plugins: [tailwindcss()],
	server: { port: 5174 },
});
