"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { BriefcaseBusiness, CheckCircle2, Clock3, Download, Eye, FileArchive, FileImage, FileText, Filter, FolderKanban, HardDrive, Image, Pencil, RefreshCw, Search, Share2, Trash2, Upload, UploadCloud } from "lucide-react";
import { optimizeUpload } from "@/lib/optimize-upload";
import { apiFetch, apiJson } from "@/lib/api-client";

type FileRecord = { id: number; clientId: number | null; projectId?: number | null; taskId?: number | null; uploadedBy: number | null; assignedTo?: number | null; name: string; mimeType: string; sizeBytes: number; versionLabel?: string; approvalStatus?: string; category?: string; description?: string | null; visibility?: string; tags?: string[]; r2Key: string; createdAt: string };
type Named = { id: number; name?: string; company?: string; title?: string; role?: string };
type Analytics = { totalBytes: number; usedBytes: number; remainingBytes: number; recentUploads: FileRecord[]; awaitingApproval: FileRecord[]; mostActiveProjects: { label: string; bytes: number }[]; recentDownloads: unknown[] };
type Details = { versions: { id: number; versionLabel: string; createdAt: string }[]; approvals: { id: number; status: string; createdAt: string }[]; comments: { id: number; content: string; createdAt: string }[]; shares: { id: number; expiresAt?: string; revokedAt?: string; createdAt: string }[] };
type CleanupSummary = { retentionDays: number; activityLogs: number; deletedMessages: number; expiredShares: number; totalRecords: number };

export default function MediaCenter({ files, setFiles, clients, projects = [], tasks = [], team, currentUser, setToast, fixedClientId }: {
  files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; clients: Named[]; projects?: Named[]; tasks?: Named[]; team: Named[]; currentUser?: Named; setToast: (message: string) => void; fixedClientId?: number;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [compareOpen, setCompareOpen] = useState(false);
  const [selected, setSelected] = useState<FileRecord | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [cleanup, setCleanup] = useState<CleanupSummary | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const canApprove = !currentUser || ["ADMIN", "PROJECT_MANAGER"].includes(currentUser.role ?? "");
  const isAdmin = currentUser?.role === "ADMIN";
  const categories = ["Design", "Video", "Photography", "Marketing", "Social Media", "Document", "Contract", "Invoice", "Presentation", "Development", "Other"];
  const statuses = ["Draft", "Review", "Approved", "Published", "Archived"];
  const formatSize = (bytes: number) => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  const refresh = async () => {
    const [assets, statistics] = await Promise.all([
      apiJson<FileRecord[]>("/api/files", { cache: "no-store" }),
      apiJson<Analytics>("/api/files?analytics=1", { cache: "no-store" }),
    ]);
    setFiles(assets);
    setAnalytics(statistics);
  };
  useEffect(() => { void apiJson<Analytics>("/api/files?analytics=1", { cache: "no-store" }).then(setAnalytics).catch(error => setToast(error instanceof Error ? error.message : "Unable to load Media Center.")); }, []);
  useEffect(() => { if (isAdmin) void apiJson<CleanupSummary>("/api/storage/cleanup", { cache: "no-store" }).then(setCleanup).catch(() => undefined); }, [isAdmin]);
  const runCleanup = async () => {
    if (!cleanup || !window.confirm(`Permanently purge ${cleanup.totalRecords} expired records and unreferenced files?`)) return;
    setCleaning(true);
    try {
      const response = await apiFetch("/api/storage/cleanup", { method: "POST" });
      const result = await response.json().catch(() => ({})) as { error?: string; removed?: Record<string, number> };
      if (!response.ok) throw new Error(result.error ?? "Cleanup failed.");
      await refresh();
      const review = await apiFetch("/api/storage/cleanup", { cache: "no-store" });
      if (review.ok) setCleanup(await review.json());
      window.dispatchEvent(new Event("amana:files-changed"));
      setToast(`Cleanup complete: ${Object.values(result.removed ?? {}).reduce((sum, value) => sum + value, 0)} items removed`);
    } catch (error) { setToast(error instanceof Error ? error.message : "Cleanup failed."); }
    finally { setCleaning(false); }
  };
  const openDetails = async (file: FileRecord) => {
    setSelected(file);
    const response = await apiFetch(`/api/files?detailsId=${file.id}`, { cache: "no-store" });
    if (response.ok) setDetails(await response.json());
  };
  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const selectedFile = data.get("file");
    if (selectedFile instanceof File) {
      if (selectedFile.size > 5 * 1024 ** 2) { setToast("Uploads are limited to 5 MB."); return; }
      data.set("file", await optimizeUpload(selectedFile));
    }
    if (fixedClientId) data.set("clientId", String(fixedClientId));
    setUploading(true);
    try {
      const response = await apiFetch("/api/files", { method: "POST", body: data });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Upload failed.");
      await refresh();
      window.dispatchEvent(new Event("amana:files-changed"));
      form.reset();
      setToast("File uploaded and indexed");
    } catch (error) { setToast(error instanceof Error ? error.message : "Upload failed."); }
    finally { setUploading(false); }
  };
  const mutate = async (file: FileRecord, body: Record<string, unknown>, message: string) => {
    const response = await apiFetch(`/api/files?id=${file.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({})) as { error?: string; url?: string };
    if (!response.ok) return setToast(result.error ?? "Action failed.");
    if (result.url) {
      await navigator.clipboard.writeText(result.url);
      setToast("Secure share link copied");
    } else setToast(message);
    await refresh();
    if (selected?.id === file.id) await openDetails({ ...file, ...result });
  };
  const removeFile = async (file: FileRecord) => {
    const response = await apiFetch(`/api/files?id=${file.id}`, { method: "DELETE" });
    const result = await response.json().catch(() => ({})) as { error?: string };
    if (!response.ok) return setToast(result.error ?? "Delete failed.");
    if (selected?.id === file.id) { setSelected(null); setDetails(null); }
    await refresh();
    window.dispatchEvent(new Event("amana:files-changed"));
    setToast("Asset deleted");
  };
  const filtered = files.filter(file => (!query || `${file.name} ${file.description ?? ""} ${(file.tags ?? []).join(" ")}`.toLowerCase().includes(query.toLowerCase())) && (!status || file.approvalStatus === status) && (!category || file.category === category) && (!clientFilter || file.clientId === Number(clientFilter)) && (!projectFilter || file.projectId === Number(projectFilter)) && (!assigneeFilter || file.assignedTo === Number(assigneeFilter)) && (!tagFilter || (file.tags ?? []).some(tag => tag.includes(tagFilter.toLowerCase()))) && (!dateFrom || +new Date(file.createdAt) >= +new Date(dateFrom)) && (!dateTo || +new Date(file.createdAt) <= +new Date(`${dateTo}T23:59:59.999`)));

  return <div className="file-manager premium-dam">
    {!fixedClientId && <div className="dam-header"><div><span>DIGITAL ASSET MANAGEMENT</span><h2>Media Center</h2><p>Manage, organize and share your company assets.</p></div><div className="dam-header-actions"><button className="primary" onClick={() => fileInput.current?.click()}><Upload />Upload Asset</button>{analytics && <span className="storage-badge"><HardDrive />{Math.round(analytics.usedBytes / Math.max(analytics.totalBytes, 1) * 100)}% used</span>}<button className="icon-button" onClick={() => void refresh()} aria-label="Refresh assets"><RefreshCw /></button></div></div>}
    {!fixedClientId && analytics && <div className="media-widgets">
      <span className="blue"><i><HardDrive /></i><small>Storage Used</small><b>{formatSize(analytics.usedBytes)}</b><progress max={analytics.totalBytes} value={analytics.usedBytes} /><small>{formatSize(analytics.remainingBytes)} remaining</small></span>
      <span className="purple"><i><Clock3 /></i><small>Awaiting Approval</small><b>{analytics.awaitingApproval.length}</b><progress max={Math.max(files.length, 1)} value={analytics.awaitingApproval.length} /><small>Needs team review</small></span>
      <span className="green"><i><UploadCloud /></i><small>Recent Uploads</small><b>{analytics.recentUploads.length}</b><progress max="5" value={analytics.recentUploads.length} /><small>Latest workspace assets</small></span>
      <span className="orange"><i><FolderKanban /></i><small>Active Projects</small><b>{analytics.mostActiveProjects.length}</b><progress max="5" value={analytics.mostActiveProjects.length} /><small>With linked media</small></span>
      <span className="cyan"><i><Download /></i><small>Recent Downloads</small><b>{analytics.recentDownloads.length}</b><progress max="5" value={analytics.recentDownloads.length} /><small>Latest asset activity</small></span>
    </div>}
    {!fixedClientId && isAdmin && cleanup && <section className="storage-cleanup-card"><div><i><Trash2 /></i><span><b>Storage cleanup</b><small>{cleanup.totalRecords} expired records ready · {cleanup.retentionDays}-day retention policy</small></span></div><dl><div><dt>Activity logs</dt><dd>{cleanup.activityLogs}</dd></div><div><dt>Deleted messages</dt><dd>{cleanup.deletedMessages}</dd></div><div><dt>Expired shares</dt><dd>{cleanup.expiredShares}</dd></div></dl><button className="danger" type="button" disabled={cleaning || cleanup.totalRecords === 0} onClick={() => void runCleanup()}><Trash2 />{cleaning ? "Cleaning…" : "Empty expired data"}</button></section>}
    <form className="upload-form media-upload" onSubmit={upload}>
      <label className={`dam-dropzone ${dragActive ? "drag-active" : ""}`} onDragEnter={() => setDragActive(true)} onDragLeave={() => setDragActive(false)} onDragOver={event => event.preventDefault()} onDrop={() => setDragActive(false)}><input ref={fileInput} name="file" type="file" required /><span className="upload-orb"><UploadCloud /></span><b>Drag & Drop your files here</b><span>or <strong>Browse files</strong></span><small>PNG · JPG · SVG · PDF · ZIP · PSD · AI · MP4 · Max 5 MB</small>{uploading && <span className="upload-progress"><i /></span>}</label>
      <fieldset><legend><FileText />Asset Information</legend><div className="dam-fields"><label>Version<input name="versionLabel" placeholder="v1.0" /></label><label>Category<select name="category">{categories.map(item => <option key={item}>{item}</option>)}</select></label><label>Tags<input name="tags" placeholder="campaign, logo, final" /></label></div></fieldset>
      <fieldset><legend><BriefcaseBusiness />Relations</legend><div className="dam-fields">{!fixedClientId && <label>Client<select name="clientId" defaultValue=""><option value="">Unlinked</option>{clients.map(client => <option key={client.id} value={client.id}>{client.company ?? client.name}</option>)}</select></label>}<label>Project<select name="projectId" defaultValue=""><option value="">Unlinked</option>{projects.map(project => <option key={project.id} value={project.id}>{project.title ?? project.name}</option>)}</select></label><label>Task<select name="taskId" defaultValue=""><option value="">Unlinked</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title ?? task.name}</option>)}</select></label></div></fieldset>
      <fieldset><legend><CheckCircle2 />Management</legend><div className="dam-fields"><label>Assigned to<select name="assignedTo" defaultValue=""><option value="">Unassigned</option>{team.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label><label>Visibility<select name="visibility"><option>Internal Only</option><option>Client Visible</option>{canApprove && <option>Public Share</option>}</select></label><label>Status<select name="status">{statuses.slice(0, canApprove ? 4 : 2).map(item => <option key={item}>{item}</option>)}</select></label></div></fieldset>
      <fieldset className="dam-description"><legend><Pencil />Description</legend><label>Asset description<textarea name="description" placeholder="Purpose, deliverable, or review notes" /></label></fieldset>
      <button className="primary dam-upload-button" disabled={uploading}><Upload />{uploading ? "Uploading…" : "Upload Asset"}</button>
    </form>
    <div className="dam-library-head"><div><h3>Asset library</h3><span>{filtered.length} assets</span></div><div className="inner-search"><Search /><input aria-label="Search media" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search assets..." /></div></div>
    <div className="toolbar media-filters"><span className="filter-label"><Filter />Filters</span><select value={clientFilter} onChange={event => setClientFilter(event.target.value)}><option value="">All clients</option>{clients.map(item => <option value={item.id} key={item.id}>{item.company ?? item.name}</option>)}</select><select value={projectFilter} onChange={event => setProjectFilter(event.target.value)}><option value="">All projects</option>{projects.map(item => <option value={item.id} key={item.id}>{item.title ?? item.name}</option>)}</select><select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select><select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(item => <option key={item}>{item}</option>)}</select><select value={assigneeFilter} onChange={event => setAssigneeFilter(event.target.value)}><option value="">All assignees</option>{team.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select><input aria-label="Filter by tag" value={tagFilter} onChange={event => setTagFilter(event.target.value)} placeholder="Tag" /><input aria-label="From date" type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} /><input aria-label="To date" type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} /></div>
    <div className="media-layout"><div className="file-list asset-grid">{filtered.map(file => <article className={selected?.id === file.id ? "selected" : ""} key={file.id} onClick={() => void openDetails(file)}><div className="file-thumb">{file.mimeType.startsWith("image/") ? <img src={`/api/files?downloadId=${file.id}&preview=1`} alt="" /> : file.mimeType.startsWith("video/") ? <span><Image />VIDEO</span> : file.mimeType === "application/pdf" ? <span><FileText />PDF</span> : file.mimeType.includes("zip") ? <span><FileArchive />ZIP</span> : <span><FileImage />FILE</span>}<em>{file.mimeType.split("/").pop()?.toUpperCase()}</em></div><div className="asset-copy"><div><b>{file.name}</b><em className={`media-status ${(file.approvalStatus ?? "Draft").toLowerCase()}`}>{file.approvalStatus ?? "Draft"}</em></div><span>{file.category ?? "Other"} · {formatSize(file.sizeBytes)} · {file.versionLabel ?? "v1.0"}</span><span>{clients.find(item => item.id === file.clientId)?.company ?? "No client"} · {projects.find(item => item.id === file.projectId)?.title ?? "No project"}</span><div className="asset-meta"><i>{team.find(item => item.id === file.uploadedBy)?.name?.slice(0, 1) ?? "A"}</i><small>{new Date(file.createdAt).toLocaleDateString()}</small><div>{(file.tags ?? []).slice(0, 2).map(tag => <span key={tag}>#{tag}</span>)}</div></div></div><div className="asset-actions"><button onClick={event => { event.stopPropagation(); void openDetails(file); }} aria-label={`Preview ${file.name}`}><Eye /></button><a onClick={event => event.stopPropagation()} href={`/api/files?downloadId=${file.id}`} aria-label={`Download ${file.name}`}><Download /></a>{canApprove && <button onClick={event => { event.stopPropagation(); void mutate(file, { action: "share" }, "Share created"); }} aria-label={`Share ${file.name}`}><Share2 /></button>}<button onClick={event => { event.stopPropagation(); void openDetails(file); }} aria-label={`Edit ${file.name}`}><Pencil /></button><button className="danger" onClick={event => { event.stopPropagation(); void removeFile(file); }} aria-label={`Delete ${file.name}`}><Trash2 /></button></div></article>)}</div>
      {selected && <aside className="media-inspector">
        <div className="media-preview">{selected.mimeType.startsWith("image/") ? <img src={`/api/files?downloadId=${selected.id}&preview=1`} alt={selected.name} /> : selected.mimeType.startsWith("video/") ? <video controls src={`/api/files?downloadId=${selected.id}&preview=1`} /> : selected.mimeType === "application/pdf" ? <iframe title={selected.name} src={`/api/files?downloadId=${selected.id}&preview=1`} /> : <div><b>{selected.name}</b><span>{selected.mimeType}</span></div>}</div>
        <h3>{selected.name}</h3><p>{selected.description || "No description provided."}</p>
        <div className="profile-actions"><a className="secondary" href={`/api/files?downloadId=${selected.id}`}>Download</a>{canApprove && <button className="secondary" onClick={() => void mutate(selected, { action: "share" }, "Share created")}>Share</button>}</div>
        <label>Status<select value={selected.approvalStatus ?? "Draft"} onChange={event => void mutate(selected, { approvalStatus: event.target.value }, "Approval status updated")}>{statuses.map(item => <option key={item} disabled={!canApprove && ["Approved","Published","Archived"].includes(item)}>{item}</option>)}</select></label>
        <form className="comment-form" onSubmit={event => { event.preventDefault(); const form = event.currentTarget; const content = new FormData(form).get("content"); void mutate(selected, { action: "comment", content }, "Comment added").then(() => form.reset()); }}><input name="content" aria-label="Comment" placeholder="Add a review comment" required /><button className="secondary">Add</button></form>
        <h4>Version history</h4>{(details?.versions.length ?? 0) > 1 && <button className="secondary" onClick={() => setCompareOpen(value => !value)}>{compareOpen ? "Close comparison" : "Compare latest versions"}</button>}{compareOpen && details && <div className="version-compare">{details.versions.slice(0, 2).map(version => <span key={version.id}><b>{version.versionLabel}</b><small>{new Date(version.createdAt).toLocaleString()}</small></span>)}</div>}{details?.versions.map(version => <div className="version-row" key={version.id}><span><b>{version.versionLabel}</b>{new Date(version.createdAt).toLocaleDateString()}</span><button disabled={!canApprove} onClick={() => void mutate(selected, { action: "restore", versionId: version.id }, `${version.versionLabel} restored`)}>Restore</button></div>)}
        <form className="version-upload" onSubmit={event => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); data.set("fileId", String(selected.id)); void apiFetch("/api/files", { method: "POST", body: data }).then(async response => { if (!response.ok) throw new Error("Version upload failed."); await refresh(); await openDetails(selected); form.reset(); setToast("New version uploaded"); }).catch(error => setToast(error.message)); }}><input name="file" type="file" required /><input name="versionLabel" placeholder="v2.0" /><button className="secondary">New version</button></form>
        <h4>Approval history</h4>{details?.approvals.slice(0, 4).map(item => <div className="version-row" key={item.id}><span><b>{item.status}</b>{new Date(item.createdAt).toLocaleString()}</span></div>)}
        {canApprove && <><h4>Secure shares</h4>{details?.shares.filter(share => !share.revokedAt).map(share => <div className="version-row" key={share.id}><span><b>Public link</b>{share.expiresAt ? `Expires ${new Date(share.expiresAt).toLocaleDateString()}` : "No expiry"}</span><button onClick={() => void mutate(selected, { action: "revokeShare", shareId: share.id }, "Share revoked")}>Revoke</button></div>)}</>}
      </aside>}
    </div>
    {!filtered.length && <div className="empty dam-empty"><span><UploadCloud /></span><h3>No assets uploaded yet</h3><p>Upload your first file to start building your media library.</p><button className="primary" onClick={() => fileInput.current?.click()}><Upload />Upload Asset</button></div>}
  </div>;
}
