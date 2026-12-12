import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// 라이브러리로 묶는다. 짝 패키지(react, base-ui, @shadcn/react, lucide, cva, cn, lottie-web)는 묶지 않는다.
export default defineConfig({
	plugins: [tailwindcss()],
	build: {
		lib: { entry: "src/index.ts", formats: ["es"], fileName: "index" },
		rollupOptions: {
			external: [
				/^react($|\/)/,
				/^react-dom($|\/)/,
				/^@base-ui\//,
				/^@shadcn\//,
				/^@monti-cms\//,
				/^lucide-react$/,
				/^class-variance-authority$/,
				/^cn($|\/)/,
				/^lottie-web$/,
			],
		},
		sourcemap: true,
	},
});
