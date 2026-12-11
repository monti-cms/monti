"use client";

import { MontiAdmin } from "@monti-cms/admin";

/**
 * The admin in the browser. It is drawn only there: its screens read the address, the window and what the browser keeps, which a server has none
 * of. Until the data layer is wired to this site's API (the admin's README, "Wiring real core"), it shows the admin's fixture data.
 */
export function AdminApp() {
	return <MontiAdmin />;
}
