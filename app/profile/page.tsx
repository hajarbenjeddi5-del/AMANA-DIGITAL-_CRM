import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getUserFromToken, SESSION_COOKIE } from "@/lib/auth";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ArrowLeft, Building2, Clock3, LogOut, Phone, ShieldCheck } from "lucide-react";
import { AvatarUploader, PasswordForm, ProfileEditor } from "./profile-client";
import { NotificationPreferences } from "./notification-preferences";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const store = await cookies();
  const user = await getUserFromToken(store.get(SESSION_COOKIE)?.value);
  if (!user) redirect("/login");
  const db = getDb() as any;
  const [profile] = await db.select().from(users).where(eq(users.id, user.id));

  return <main className="profile-page">
    <section className="profile-shell">
      <div className="profile-page-heading"><h1>Account Settings</h1><p>Manage your profile information and account security</p></div>
      <header className="profile-hero">
        <AvatarUploader initialUrl={profile.avatarUrl || ""} name={profile.name} />
        <div className="profile-identity">
          <h1>{user.name}</h1>
          <span className="profile-role"><ShieldCheck aria-hidden="true" />{user.role.replaceAll("_", " ")}</span>
          <p>@{profile.username || user.name.toLowerCase()} <i>·</i> {user.email}</p>
        </div>
      </header>

      <div className="profile-facts">
        <article><i><Phone aria-hidden="true" /></i><span>Phone<b>{profile.phone || "Not provided"}</b></span></article>
        <article><i><Building2 aria-hidden="true" /></i><span>Department<b>{profile.department || "Not provided"}</b></span></article>
        <article><i><Clock3 aria-hidden="true" /></i><span>Last login<b>{profile.lastLogin ? new Date(profile.lastLogin).toLocaleString() : "First session"}</b></span></article>
      </div>

      {profile.mustChangePassword && <div className="profile-first-login-notice" role="status"><ShieldCheck aria-hidden="true" /><div><b>Set your permanent password</b><span>You signed in with a temporary password. Change it now before continuing to use this account.</span></div></div>}
      <div className="profile-form-grid">
        <ProfileEditor initial={{ name: profile.name, username: profile.username || "", email: profile.email, phone: profile.phone || "", avatarUrl: profile.avatarUrl || "" }} />
        <div id="change-password"><PasswordForm /></div>
      </div>
      <NotificationPreferences initial={{ notifyCalendar: profile.notifyCalendar, notifyClient: profile.notifyClient, notifyTask: profile.notifyTask, notifyProject: profile.notifyProject, notifyBrowser: profile.notifyBrowser, notifyMobilePush: profile.notifyMobilePush, notifyWhatsApp: profile.notifyWhatsApp }} />

      <footer className="profile-footer-actions">
        <a className="profile-back" href="/#/dashboard"><ArrowLeft aria-hidden="true" />Back to Overview</a>
        <a className="profile-signout" href="/logout"><LogOut aria-hidden="true" />Sign out</a>
      </footer>
    </section>
  </main>;
}
