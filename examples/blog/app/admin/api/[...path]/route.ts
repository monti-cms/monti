import { adminRoute } from "@monti-cms/admin/next";
import { monti } from "@/lib/monti";

// 관리자 API와 초안 미리보기 켜고 끄기(`/admin/api/preview`). TLS를 앞단 프록시가 맡으면 요청 주소로는 https인지 알 수 없어
// `SITE_URL`로 정한다.
export const { GET, POST, PATCH, DELETE } = adminRoute(monti, {
	basePath: "/admin/api",
	cookie: { secure: process.env.SITE_URL?.startsWith("https:") || undefined },
});
