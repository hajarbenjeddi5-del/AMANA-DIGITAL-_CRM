"use client";

import { ChangeEvent, FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { optimizeUpload } from "@/lib/optimize-upload";

type EditableProfile = { name: string; username: string; email: string; phone: string; avatarUrl: string };

export function AvatarUploader({ initialUrl, name }: { initialUrl: string; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setMessage("");
    try {
      const body = new FormData(); body.set("file", await optimizeUpload(file));
      const response = await fetch("/api/avatars", { method: "POST", body });
      const rawBody = await response.text();
      let result: { avatarUrl?: string; error?: string } = {};
      if (rawBody.trim()) {
        try {
          result = JSON.parse(rawBody) as { avatarUrl?: string; error?: string };
        } catch {
          throw new Error(response.ok
            ? "The avatar service returned an invalid response."
            : `Avatar upload failed (${response.status}).`);
        }
      }
      if (!response.ok || !result.avatarUrl) {
        throw new Error(result.error ?? `Avatar upload failed (${response.status}).`);
      }
      setUrl(result.avatarUrl);
      setMessage("Profile photo updated.");
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Avatar upload failed."); }
    finally { setBusy(false); event.target.value = ""; }
  }
  const initials = name.split(" ").map(part => part[0]).join("").slice(0, 2);
  return <div className="profile-photo-control">
    <div className="profile-avatar-ring">{url ? <img className="profile-avatar" src={url} alt={`${name}'s profile`} /> : <div className="team-avatar">{initials}</div>}<button type="button" onClick={() => input.current?.click()} aria-label="Change profile photo">▣</button></div>
    <div><button className="profile-photo-button" type="button" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : "↥ Change photo"}</button><small>JPG, PNG or GIF. Max 5MB</small>{message && <em role="status">{message}</em>}</div>
    <input ref={input} className="profile-photo-input" type="file" accept="image/jpeg,image/png,image/gif" onChange={upload} />
  </div>;
}

export function ProfileEditor({ initial }: { initial: EditableProfile }) {
  const [profile, setProfile] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          username: form.get("username"),
          phone: form.get("phone"),
          avatarUrl: profile.avatarUrl,
        }),
      });
      const updated = await response.json() as EditableProfile & { error?: string };
      if (!response.ok) throw new Error(updated.error ?? "Unable to save profile.");
      setProfile({ name: updated.name, username: updated.username, email: updated.email ?? profile.email, phone: updated.phone ?? "", avatarUrl: updated.avatarUrl ?? "" });
      setMessage("Profile updated successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save profile.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="profile-password profile-editor profile-form-card" onSubmit={submit}>
    <div className="profile-section-heading"><span>Personal information</span><h2>Profile details</h2><p>Update your photo and personal details.</p></div>
    <div className="profile-fields">
      <label>Full name<input name="name" defaultValue={profile.name} required /></label>
      <label>Username<input name="username" defaultValue={profile.username} required /></label>
      <label className="profile-field-wide">Email<input value={profile.email} type="email" disabled aria-describedby="profile-email-note" /><small id="profile-email-note">Contact an administrator to change your sign-in email.</small></label>
      <label className="profile-field-wide">Phone<input name="phone" defaultValue={profile.phone} /></label>
    </div>
    <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

export function PasswordForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    if (form.get("newPassword") !== form.get("confirmPassword")) { setMessage("New passwords do not match."); setBusy(false); return; }
    const response = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        currentPassword: form.get("currentPassword"),
        newPassword: form.get("newPassword"),
      }),
    });
    const result = await response.json() as { error?: string };
    setMessage(response.ok ? "Password updated successfully." : result.error ?? "Unable to update password.");
    if (response.ok) event.currentTarget.reset();
    setBusy(false);
  }

  return <form className="profile-password profile-form-card" onSubmit={submit}>
    <div className="profile-section-heading"><span>Security</span><h2>Change password</h2><p>Choose a strong password to protect your account.</p></div>
    <label>Current password<input name="currentPassword" type="password" placeholder="Enter current password" required /></label>
    <label>New password<input name="newPassword" type="password" placeholder="Minimum 10 characters" minLength={10} required /></label>
    <label>Confirm new password<input name="confirmPassword" type="password" placeholder="Confirm new password" minLength={10} required /></label>
    <button className="primary" disabled={busy}>{busy ? "Saving…" : "Update password"}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}
