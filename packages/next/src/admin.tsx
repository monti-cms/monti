import "@monti-cms/admin/styles.css";
import { screenModeScript } from "@monti-cms/admin/screen-mode";
import { AdminApp } from "./admin-app";

/**
 * The admin as a page of the site (`app/admin/page.tsx`, doc 16). It brings the admin's own stylesheet, which touches nothing outside the admin,
 * and tells search engines to stay out.
 */
export function AdminPage() {
	return (
		<>
			<meta name="robots" content="noindex, nofollow" />
			{/* The mode before the first paint: the stored one, or the system's (the admin keeps it in the browser, which a server cannot read). */}
			{/* biome-ignore lint/security/noDangerouslySetInnerHtml: the admin's own script text, with no input in it */}
			<script dangerouslySetInnerHTML={{ __html: screenModeScript() }} />
			<AdminApp />
		</>
	);
}
