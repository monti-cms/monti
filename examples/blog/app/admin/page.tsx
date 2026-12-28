import { AdminPage } from "@monti-cms/admin/next";
import { Admin } from "./admin";

// 관리자. 이 폴더의 이름이 주소다: `/admin`.
export default function Page() {
	return (
		<AdminPage>
			<Admin />
		</AdminPage>
	);
}
