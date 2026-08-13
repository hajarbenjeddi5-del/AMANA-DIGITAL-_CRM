import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import DashboardClient from "./dashboard-client";
import { getUserFromToken, SESSION_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const store = await cookies();
  const user = await getUserFromToken(store.get(SESSION_COOKIE)?.value);
  if (!user) redirect("/login");
  // Hydrate the client shell with the server-verified identity so RBAC
  // navigation is correct on the very first render and after hard refreshes.
  return <DashboardClient initialUser={user} />;
}
