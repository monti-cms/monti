import { AdminPage } from "@monti-cms/admin/next";
import { Admin } from "../admin";

// 관리자. `/admin`과 그 아래의 모든 화면 주소(`/admin/media` 등)를 받는다. 옆의 `api/`는 더 구체적인 길이라 여기로 오지 않는다.
export default function Page() {
	return (
		<AdminPage>
			<Admin />
		</AdminPage>
	);
}
