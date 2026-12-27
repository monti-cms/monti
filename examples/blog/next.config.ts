import type { NextConfig } from "next";

const config: NextConfig = {
	// Monti의 패키지는 TypeScript 소스 그대로라 Next.js가 함께 변환한다.
	transpilePackages: [
		"@monti-cms/admin",
		"@monti-cms/core",
		"@monti-cms/http",
		"@monti-cms/render",
		"@monti-cms/revisions",
		"@monti-cms/transfer",
		"@monti-cms/ui",
	],
	// 개발 서버를 `localhost` 대신 이 주소로 열어도 관리자가 뜬다.
	allowedDevOrigins: ["127.0.0.1"],
};

export default config;
