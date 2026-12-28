import { withMonti } from "@monti-cms/admin/next/config";

// `monti.config.ts`에 등록한 플러그인의 관리자 화면과 스타일을 잇고, Monti의 패키지를 Next.js가 함께 변환하게 한다.
export default withMonti({
	// 개발 서버를 `localhost` 대신 이 주소로 열어도 관리자가 뜬다.
	allowedDevOrigins: ["127.0.0.1"],
});
