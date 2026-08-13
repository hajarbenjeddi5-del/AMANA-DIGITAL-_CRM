"use client";

import { CSSProperties, FormEvent, PointerEvent as ReactPointerEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import EmojiPicker, { EmojiClickData, Theme } from "emoji-picker-react";
import MediaCenter from "./media-center";
import { exportStyledWorkbook, type WorkbookCell } from "@/lib/export-workbook";
import { roleExperience } from "@/lib/role-experience";
import { optimizeUpload } from "@/lib/optimize-upload";
import { apiFetch } from "@/lib/api-client";
import { registerPushNotifications } from "@/lib/firebase-client";
import { showForegroundNotification } from "@/lib/browser-notifications";
import { Activity, Bell, BriefcaseBusiness, CalendarDays, Camera, ChevronDown, CircleHelp, ClipboardCheck, Copy, Download, Eye, FileText, Files, FolderPlus, Forward, GripVertical, Image, LayoutDashboard, ListPlus, LogOut, Menu, MessageCircle, Mic, Moon, Paperclip, Pencil, Plus, Reply, Search, Send, Settings as SettingsIcon, Smile, Sun, Trash2, UserRound, UsersRound, X } from "lucide-react";

type View = "Dashboard" | "Clients" | "Projects" | "Tasks" | "Team" | "Chat" | "Calendar" | "Activity";
type DialogState = { title: string; body: ReactNode } | null;
type Project = { id: number; title: string; clientId?: number; client: string; ownerId?: number | null; owner: string; description?: string; due: string; progress: number; status: string; health?: string; budgetAmount?: number; spentAmount?: number; remainingDays?: number | null; budgetUsage?: number; color: string };
type Client = { id: number; name: string; company: string; phone: string; email: string; address?: string | null; service: string; status: string; leadSource?: string | null; conversionDate?: string | null; lastInteractionAt?: string | Date | null; avatar: string; tone: string };
type Task = { id: number; title: string; description?: string; assignedTo?: number | null; assignee: string; priority: string; due: string; done: boolean; status?: string; progress?: number; projectId?: number | null; parentTaskId?: number | null; recurrenceRule?: string | null; estimatedHours?: number };
type TeamMember = { id: number; name: string; username?: string | null; email: string; role: "ADMIN" | "SUPERVISOR" | "PROJECT_MANAGER" | "CONTENT_MANAGER" | "DESIGNER" | "INTERN" | "EMPLOYEE" | "CLIENT"; phone?: string | null; department?: string | null; avatarUrl?: string | null; lastLogin?: string | Date | null; lastActivity?: string | Date | null; joinedAt?: string | Date | null; disabled?: boolean; workspaceId?: number | null; presenceStatus?: "Online" | "Offline" | "Busy" | "Away"; assignedProjects?: number; assignedTasks?: number; assignedHours?: number; completedHours?: number; remainingHours?: number; weeklyCapacityHours?: number; workload?: number; loadStatus?: string; completedTasks?: number; delayedTasks?: number; projectsDelivered?: number; averageCompletionDays?: number; performanceScore?: number };
type FileRecord = { id: number; clientId: number | null; projectId?: number | null; taskId?: number | null; uploadedBy: number | null; assignedTo?: number | null; name: string; mimeType: string; sizeBytes: number; version?: number; versionLabel?: string; approvalStatus?: string; category?: string; description?: string | null; visibility?: string; tags?: string[]; versionCount?: number; r2Key: string; createdAt: string };
type FileAnalytics = { totalBytes: number; usedBytes: number; remainingBytes: number; recentUploads: FileRecord[]; awaitingApproval: FileRecord[]; mostActiveProjects: { label: string; bytes: number }[]; recentDownloads: ActivityRecord[] };
type FileDetails = { file: FileRecord; versions: { id: number; versionNumber: number; versionLabel: string; name: string; sizeBytes: number; createdAt: string }[]; tags: string[]; approvals: { id: number; status: string; comment?: string; createdAt: string }[]; comments: { id: number; content: string; authorId: number; createdAt: string }[]; shares: { id: number; expiresAt?: string; revokedAt?: string; createdAt: string }[] };
type NoteRecord = { id: number; clientId: number; authorId: number | null; type: string; content: string; createdAt: string };
type ActivityRecord = { id: number; userId: number | null; userName?: string; action: string; entityType: string; entityId: number | null; clientId?: number | null; projectId?: number | null; details?: string | null; createdAt: string | Date };
type CalendarEvent = { id: string; sourceId: number; source: "calendar" | "task" | "project"; type: "Meeting" | "Call" | "Follow-up" | "Team Event" | "Task" | "Project"; title: string; startsAt: string; endsAt: string; clientId: number | null; projectId: number | null; location?: string | null; notes?: string | null; reminderAt?: string | null; attendeeIds: number[]; readOnly: boolean };
type Metrics = { totalClients: number; totalProjects?: number; activeProjects: number; completedProjects?: number; delayedProjects?: number; totalTasks: number; pendingTasks: number; revenue: number; monthlyRevenue?: number; outstandingAmount?: number; overdueAmount?: number; completion: number; conversionRate?: number; upcomingDeadlines?: Project[]; tasksDueToday?: Task[]; teamWorkload?: { userId: number; name: string; assignedTasks: number; assignedHours: number; completedHours: number; remainingHours: number; capacityHours: number; utilization: number; loadStatus: string }[]; projectStatusCounts?: Record<string, number>; clientGrowth?: { month: string; count: number }[]; recentInvoices?: { id: number; invoiceNumber: string; amount: number; status: string; dueDate?: string }[]; overdueProjects?: Project[]; upcomingEvents?: CalendarEvent[]; recentActivity?: ActivityRecord[] };
type Workspace = { id: number; name: string };
type NotificationRecord = { id: number; title?: string; type: string; priority?: "low" | "medium" | "high"; eventId?: number | null; message: string; read: boolean; createdAt: string };
type StorageUsage = { usedBytes: number; remainingBytes?: number; limitBytes: number; usedGb: number; remainingGb?: number; limitGb: number; percentage: number; level?: "normal" | "warning" | "critical"; breakdown?: { assets: number; chat: number; crm?: number; logs?: number } };
type ChatMessagePreview = { id: number; senderName: string; content: string; attachmentType?: "image" | "file" | "audio" | null; attachmentName?: string | null; deletedAt?: string | Date | null };
type ChatReaction = { emoji: string; count: number; reactedByMe: boolean };
type ChatMessage = { id: number; senderId: number; recipientId?: number | null; messageKind?: "group" | "private"; senderName: string; senderAvatarUrl?: string | null; content: string; attachmentUrl?: string | null; attachmentType?: "image" | "file" | "audio" | null; attachmentName?: string | null; attachmentSize?: number | null; attachmentDuration?: number | null; replyToMessageId?: number | null; replyPreview?: ChatMessagePreview | null; forwardedFromMessageId?: number | null; forwardedFrom?: ChatMessagePreview | null; reactions?: ChatReaction[]; deletedAt?: string | Date | null; createdAt: string | Date };
type ChatPage = { messages: ChatMessage[]; nextCursor: number | null };
type ChatUpload = Pick<ChatMessage, "attachmentUrl" | "attachmentType" | "attachmentName" | "attachmentSize"> & { attachmentKey: string };

const nav: { name: View; label: string }[] = [
  { name: "Dashboard", label: "Overview" },
  { name: "Clients", label: "Client Management" },
  { name: "Projects", label: "Project Pipeline" },
  { name: "Tasks", label: "Team Tasks" },
  { name: "Team", label: "Staff" },
  { name: "Chat", label: "Team Chat" },
  { name: "Calendar", label: "Calendar" },
  { name: "Activity", label: "Log Activity" },
];

const viewSlugs: Record<View, string> = { Dashboard: "dashboard", Clients: "clients", Projects: "projects", Tasks: "tasks", Team: "team", Chat: "chat", Calendar: "calendar", Activity: "activity" };

function formatStorageBytes(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(0, bytes / 1024).toFixed(1)} KB`;
}

function NavIcon({ view }: { view: View }) {
  const icons: Record<View, ReactNode> = {
    Dashboard: <LayoutDashboard />, Clients: <UserRound />, Projects: <BriefcaseBusiness />,
    Tasks: <ClipboardCheck />, Team: <UsersRound />, Chat: <MessageCircle />, Calendar: <CalendarDays />, Activity: <Activity />,
  };
  return icons[view];
}

async function crmRequest<T>(resource: string, method = "GET", body?: unknown, id?: number): Promise<T> {
  const response = await fetch(`/api/crm?resource=${resource}${id ? `&id=${id}` : ""}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({ error: "Request failed." })) as { error?: string; message?: string };
    throw new Error(result.message ?? result.error ?? "Request failed.");
  }
  return response.status === 204 ? undefined as T : response.json();
}

function mergeCalendarEvents(previous: CalendarEvent[], fresh: CalendarEvent[]) {
  const merged = new Map<string, CalendarEvent>();
  for (const event of fresh) merged.set(event.id, event);
  // A just-created event can briefly be absent from a stale edge/cache read.
  // Preserve local calendar-source rows until the server begins returning them.
  for (const event of previous) {
    if (event.source === "calendar" && !merged.has(event.id)) merged.set(event.id, event);
  }
  return [...merged.values()].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
}

async function calendarRequest<T>(method = "GET", body?: unknown, id?: number): Promise<T> {
  const query = id ? `?id=${id}` : method === "GET" ? `?_=${Date.now()}` : "";
  const response = await fetch(`/api/calendar${query}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({ error: "Request failed." })) as { error?: string };
    throw new Error(result.error ?? "Request failed.");
  }
  const result = response.status === 204 ? undefined as T : await response.json() as T;
  if (method !== "GET" && typeof window !== "undefined") window.dispatchEvent(new Event("amana:notifications-refresh"));
  return result;
}

async function chatRequest<T>(method = "GET", body?: unknown, cursor?: number, peerId?: number | null): Promise<T> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", String(cursor));
  if (peerId) params.set("peerId", String(peerId));
  // A changing request URL plus server-side no-store headers prevents any
  // intermediary from serving another account a stale chat snapshot.
  if (method === "GET") params.set("_", String(Date.now()));
  const response = await apiFetch(`/api/messages${params.size ? `?${params}` : ""}`, {
    method,
    cache: method === "GET" ? "no-store" : undefined,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({ error: "Unable to reach Team Chat." })) as { error?: string };
    throw new Error(result.error ?? "Unable to reach Team Chat.");
  }
  return response.json();
}

function decorateClient(client: Omit<Client, "avatar" | "tone"> & Partial<Pick<Client, "avatar" | "tone">>): Client {
  return {
    ...client,
    avatar: client.avatar ?? client.name.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase(),
    tone: client.tone ?? "#e8f0ff",
  };
}

/** Convert either a raw Drizzle project row or an API-formatted project into
 * the stable view model expected by every pipeline card. */
function normalizeCreatedProject(created: Partial<Project> & { id: number; name?: string; assignedTo?: number | null; deadline?: string | null }, submitted: Omit<Project, "id">, clients: Client[], team: TeamMember[]): Project {
  const clientId = Number(created.clientId ?? submitted.clientId) || undefined;
  const ownerId = created.ownerId ?? created.assignedTo ?? submitted.ownerId ?? null;
  return {
    ...submitted,
    ...created,
    id: created.id,
    title: created.title ?? created.name ?? submitted.title,
    clientId,
    client: created.client || clients.find(client => client.id === clientId)?.company || submitted.client || "Unknown client",
    ownerId,
    owner: created.owner || team.find(member => member.id === ownerId)?.name || submitted.owner || "Unassigned",
    description: created.description ?? submitted.description ?? "",
    due: created.due ?? created.deadline ?? submitted.due ?? "",
    progress: Number(created.progress ?? submitted.progress ?? 0),
    status: created.status ?? submitted.status ?? "Not Started",
    color: created.color || submitted.color || "#4f7cff",
  };
}

/** Convert the raw Drizzle task returned by POST into the stable view model
 * consumed by the task table before appending it to React state. */
function normalizeCreatedTask(created: Partial<Task> & { id: number; deadline?: string | null }, submitted: Omit<Task, "id">, team: TeamMember[]): Task {
  const assignedTo = created.assignedTo ?? submitted.assignedTo ?? null;
  const status = created.status ?? submitted.status ?? (created.done || submitted.done ? "Done" : "To Do");
  return {
    ...submitted,
    ...created,
    id: created.id,
    title: created.title ?? submitted.title,
    description: created.description ?? submitted.description ?? "",
    assignedTo,
    assignee: created.assignee || team.find(member => member.id === assignedTo)?.name || submitted.assignee || "Unassigned",
    priority: created.priority ?? submitted.priority ?? "Medium",
    due: created.due ?? created.deadline ?? submitted.due ?? "",
    status,
    done: status === "Done",
    progress: status === "Done" ? 100 : Number(created.progress ?? submitted.progress ?? 0),
    estimatedHours: Number(created.estimatedHours ?? submitted.estimatedHours ?? 0),
  };
}

function normalizeTeamRole(value: string): TeamMember["role"] {
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  const aliases: Record<string, TeamMember["role"]> = {
    ADMINISTRATOR: "ADMIN",
    CLIENT_MANAGER: "PROJECT_MANAGER",
    PROJECTMANAGER: "PROJECT_MANAGER",
    TEAM_MEMBER: "EMPLOYEE",
  };
  const role = aliases[normalized] ?? normalized;
  return ["ADMIN", "SUPERVISOR", "PROJECT_MANAGER", "CONTENT_MANAGER", "DESIGNER", "INTERN", "EMPLOYEE", "CLIENT"].includes(role)
    ? role as TeamMember["role"]
    : "EMPLOYEE";
}

export default function DashboardClient({ initialUser }: { initialUser: TeamMember }) {
  const [view, setView] = useState<View>("Dashboard");
  const [dark, setDark] = useState(false);
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [clientList, setClientList] = useState<Client[]>([]);
  const [taskList, setTaskList] = useState<Task[]>([]);
  const [activityRecords, setActivityRecords] = useState<ActivityRecord[]>([]);
  const [meetings, setMeetings] = useState<CalendarEvent[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [toast, setToast] = useState("");
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [fileList, setFileList] = useState<FileRecord[]>([]);
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const [workspaceRecords, setWorkspaceRecords] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState("Amana Digital");
  // Keep the name-based switcher list available for compatibility with the
  // original collision regression check; destructive actions use stable IDs.
  const switchableWorkspaceNames = workspaces.filter(workspace => workspace !== activeWorkspace);
  const [currentUser, setCurrentUser] = useState<TeamMember>(initialUser);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [metrics, setMetrics] = useState<Metrics>({ totalClients: 0, activeProjects: 0, totalTasks: 0, pendingTasks: 0, revenue: 0, completion: 0 });
  const [storage, setStorage] = useState<StorageUsage>({ usedBytes: 0, limitBytes: 10 * 1024 ** 3, usedGb: 0, limitGb: 10, percentage: 0 });
  const sessionIdentity = useRef(`${initialUser.id}:${initialUser.role}:${initialUser.workspaceId ?? ""}`);
  const liveRefreshInFlight = useRef(false);
  const knownNotificationIds = useRef<Set<number> | null>(null);
  const currentRole = currentUser.role in roleExperience ? currentUser.role : "EMPLOYEE";
  const experience = roleExperience[currentRole];
  const canManage = ["ADMIN", "SUPERVISOR", "PROJECT_MANAGER"].includes(currentRole);
  const activityManagerEmails = ["admin@amanadigital.ma", "meryem@amanadigital.ma", "sahar@amanadigital.ma"];
  const activityManagerNames = ["meryem", "sahar"];
  const currentActivityEmail = String(currentUser.email ?? "").trim().toLowerCase();
  const currentActivityName = String(currentUser.name ?? "").trim().toLowerCase();
  const currentActivityUsername = String(currentUser.username ?? "").trim().toLowerCase();
  const canManageActivity =
    currentRole === "ADMIN" ||
    currentRole === "SUPERVISOR" ||
    activityManagerEmails.includes(currentActivityEmail) ||
    activityManagerNames.includes(currentActivityName) ||
    activityManagerNames.includes(currentActivityUsername);
  const canViewActivity = canManageActivity;
  const visibleNav = nav.filter(item => experience.modules.includes(item.name) || (item.name === "Activity" && canViewActivity));

  useEffect(() => {
    if (knownNotificationIds.current === null) {
      knownNotificationIds.current = new Set(notifications.map(item => item.id));
      return;
    }
    const newItems = notifications.filter(item => !item.read && !knownNotificationIds.current!.has(item.id));
    for (const item of newItems) showForegroundNotification(item.title || item.type || "Amana Digital CRM", item.message, `crm-notification-${item.id}`);
    knownNotificationIds.current = new Set(notifications.map(item => item.id));
  }, [notifications]);

  useEffect(() => {
    const refreshNotifications = () => {
      void crmRequest<NotificationRecord[]>("notifications").then(setNotifications).catch(() => undefined);
    };
    window.addEventListener("amana:notifications-refresh", refreshNotifications);
    return () => window.removeEventListener("amana:notifications-refresh", refreshNotifications);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refreshUnread = async () => {
      try {
        if (view === "Chat") {
          await fetch("/api/messages/unread", { method: "POST", credentials: "same-origin", cache: "no-store" });
          if (!cancelled) setChatUnreadCount(0);
          // Opening Team Chat also acknowledges message notifications without
          // touching task/calendar/project notifications.
          setNotifications(previous => previous.map(item => {
            const type = String(item.type ?? "").toLowerCase();
            return !item.read && (type.includes("message") || type.includes("chat")) ? { ...item, read: true } : item;
          }));
          void fetch("/api/notifications", {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ type: "message" }),
          }).catch(() => undefined);
          return;
        }
        const response = await fetch("/api/messages/unread", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json() as { unreadCount?: number };
        if (!cancelled) setChatUnreadCount(Math.max(0, Number(result.unreadCount ?? 0)));
      } catch {
        // Keep the last known unread count on transient network failures.
      }
    };
    void refreshUnread();
    const safeRefreshUnread = () => {
      if (document.visibilityState !== "visible") return;
      void refreshUnread();
    };
    const interval = window.setInterval(safeRefreshUnread, 15_000);
    const onFocus = () => void refreshUnread();
    window.addEventListener("focus", onFocus);
    return () => { cancelled = true; window.clearInterval(interval); window.removeEventListener("focus", onFocus); };
  }, [view, currentUser.id]);

  useEffect(() => {
    const syncViewFromUrl = () => {
      // Hash routes stay inside the mounted CRM shell instead of invoking
      // Next's server router, keeping the URL and rendered view synchronized.
      const hashView = window.location.hash.replace(/^#\/?/, "");
      const requested = hashView || new URLSearchParams(window.location.search).get("view");
      const safeExperience = roleExperience[currentUser.role] ?? roleExperience.EMPLOYEE;
      const allowed = nav.filter(item => safeExperience.modules.includes(item.name) || (item.name === "Activity" && canViewActivity));
      const match = allowed.find(item => viewSlugs[item.name] === requested);
      const fallback = allowed[0]?.name ?? "Tasks";
      setView(match?.name ?? fallback);
      if (!match && window.location.hash !== `#/${viewSlugs[fallback]}`) window.history.replaceState(null, "", `#/${viewSlugs[fallback]}`);
    };
    syncViewFromUrl();
    window.addEventListener("hashchange", syncViewFromUrl);
    window.addEventListener("popstate", syncViewFromUrl);
    return () => {
      window.removeEventListener("hashchange", syncViewFromUrl);
      window.removeEventListener("popstate", syncViewFromUrl);
    };
  }, [currentUser.role, currentUser.email, canViewActivity]);

  useEffect(() => {
    Promise.allSettled([
      canManage || initialUser.role === "CLIENT" ? crmRequest<Client[]>("clients") : Promise.resolve([]),
      crmRequest<Project[]>("projects"),
      crmRequest<Task[]>("tasks"),
      crmRequest<TeamMember[]>("users"),
      fetch("/api/files", { cache: "no-store" }).then(async response => {
        if (!response.ok) throw new Error("Unable to load files.");
        return response.json() as Promise<FileRecord[]>;
      }),
      fetch("/api/storage", { cache: "no-store" }).then(async response => {
        if (!response.ok) throw new Error("Unable to load storage usage.");
        return response.json() as Promise<StorageUsage>;
      }),
      crmRequest<{ id: number; name: string }[]>("workspaces"),
      crmRequest<Metrics>("dashboard"),
      crmRequest<NotificationRecord[]>("notifications"),
      canViewActivity ? crmRequest<ActivityRecord[]>("activity") : Promise.resolve([]),
      fetch("/api/calendar", { cache: "no-store" }).then(async response => {
        if (!response.ok) throw new Error("Unable to load calendar.");
        return response.json() as Promise<CalendarEvent[]>;
      }),
    ] as const).then(results => {
      const [clientsResult, projectsResult, tasksResult, teamResult, filesResult, storageResult, workspacesResult, metricsResult, notificationsResult, activityResult, meetingsResult] = results;
      if (clientsResult.status === "fulfilled") setClientList(clientsResult.value.map(decorateClient));
      if (projectsResult.status === "fulfilled") setProjects(projectsResult.value);
      if (tasksResult.status === "fulfilled") setTaskList(tasksResult.value);
      if (teamResult.status === "fulfilled") setTeam(teamResult.value);
      if (filesResult.status === "fulfilled") setFileList(filesResult.value);
      if (storageResult.status === "fulfilled") setStorage(storageResult.value);
      if (workspacesResult.status === "fulfilled") {
        setWorkspaceRecords(workspacesResult.value);
        setWorkspaces([...new Set(workspacesResult.value.map(workspace => workspace.name.trim()).filter(Boolean))]);
        setActiveWorkspace(workspacesResult.value.find(workspace => workspace.id === initialUser.workspaceId)?.name ?? workspacesResult.value[0]?.name ?? "Amana Digital");
      }
      if (metricsResult.status === "fulfilled") setMetrics(metricsResult.value);
      if (notificationsResult.status === "fulfilled") setNotifications(notificationsResult.value);
      if (activityResult.status === "fulfilled") setActivityRecords(activityResult.value);
      if (meetingsResult.status === "fulfilled") setMeetings(previous => mergeCalendarEvents(previous, meetingsResult.value));
      if (results.some(result => result.status === "rejected")) setToast("Some workspace data is reconnecting.");
    });
  }, [initialUser.workspaceId, initialUser.role, canManage]);

  useEffect(() => {
    const refreshSharedState = async () => {
      if (liveRefreshInFlight.current || document.visibilityState === "hidden") return;
      liveRefreshInFlight.current = true;
      try {
        const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" });
        if (sessionResponse.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!sessionResponse.ok) throw new Error("Unable to verify the active session.");
        const sessionUser = await sessionResponse.json() as TeamMember;
        if (!sessionUser?.id || !(sessionUser.role in roleExperience)) throw new Error("The session returned an invalid user role.");
        const identity = `${sessionUser.id}:${sessionUser.role}:${sessionUser.workspaceId ?? ""}`;

        // Cookies are shared between tabs. If another tab signs in as a
        // different user, discard every role-scoped state object immediately.
        if (sessionIdentity.current && sessionIdentity.current !== identity) {
          window.location.reload();
          return;
        }
        sessionIdentity.current = identity;
        setCurrentUser(sessionUser);

        const refreshResults = await Promise.allSettled([
          crmRequest<Project[]>("projects"),
          crmRequest<Task[]>("tasks"),
          crmRequest<Metrics>("dashboard"),
          crmRequest<NotificationRecord[]>("notifications"),
          fetch("/api/storage", { cache: "no-store" }).then(async response => {
            if (!response.ok) throw new Error("Unable to refresh storage usage.");
            return response.json() as Promise<StorageUsage>;
          }),
          crmRequest<TeamMember[]>("users"),
          calendarRequest<CalendarEvent[]>(),
          (sessionUser.role === "ADMIN" || ["admin@amanadigital.ma", "meryem@amanadigital.ma", "sahar@amanadigital.ma"].includes(String(sessionUser.email ?? "").trim().toLowerCase())) ? crmRequest<ActivityRecord[]>("activity") : Promise.resolve([]),
        ] as const);
        const [projectsResult, tasksResult, metricsResult, notificationsResult, storageResult, teamResult, calendarResult, activityResult] = refreshResults;
        if (projectsResult.status === "fulfilled") setProjects(projectsResult.value);
        if (tasksResult.status === "fulfilled") setTaskList(tasksResult.value);
        if (metricsResult.status === "fulfilled" && metricsResult.value) setMetrics(metricsResult.value);
        if (notificationsResult.status === "fulfilled") setNotifications(notificationsResult.value);
        if (storageResult.status === "fulfilled") setStorage(storageResult.value);
        if (teamResult.status === "fulfilled") setTeam(teamResult.value);
        if (calendarResult.status === "fulfilled") setMeetings(previous => mergeCalendarEvents(previous, calendarResult.value));
        if (activityResult.status === "fulfilled" && ["ADMIN", "PROJECT_MANAGER"].includes(sessionUser.role)) setActivityRecords(activityResult.value);
      } catch {
        // A transient refresh failure must not erase the last known-good state.
      } finally {
        liveRefreshInFlight.current = false;
      }
    };

    // Shared CRM records do not need chat-like polling. A 30-second cadence
    // avoids issuing roughly 120 requests per minute for every open dashboard.
    const interval = window.setInterval(refreshSharedState, 30_000);
    const onFocus = () => void refreshSharedState();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshSharedState();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("amana:files-changed", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("amana:files-changed", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Run idempotent deadline/health rules periodically for manager sessions.
  useEffect(() => {
    if (!["ADMIN", "PROJECT_MANAGER", "CONTENT_MANAGER"].includes(currentUser.role)) return;
    const automate = () => fetch("/api/automation", { method: "POST" }).catch(() => undefined);
    void automate();
    const timer = window.setInterval(automate, 60_000);
    return () => window.clearInterval(timer);
  }, [currentUser.role]);

  useEffect(() => {
    const selected = workspaceRecords.find(workspace => workspace.name === activeWorkspace);
    if (!selected || !currentUser || selected.id === currentUser.workspaceId) return;
    crmRequest("users", "PATCH", { ...currentUser, workspaceId: selected.id }, currentUser.id)
      .then(() => window.location.reload())
      .catch(error => setToast(error instanceof Error ? error.message : "Unable to switch workspace"));
  }, [activeWorkspace, currentUser, workspaceRecords]);

  const navigate = (next: View) => {
    setView(next);
    setMobileOpen(false);
    setProfileOpen(false);
    const nextHash = `#/${viewSlugs[next]}`;
    if (window.location.hash !== nextHash) window.location.assign(nextHash);
  };

  const confirmWorkspaceDelete = (workspace: Workspace) => {
    setWorkspaceOpen(false);
    setDialog({ title: "Delete workspace", body: <div className="workspace-delete-confirm"><i><Trash2 /></i><h3>Delete {workspace.name}?</h3><p>Are you sure you want to delete this workspace? Its business records will be moved safely to your active workspace. This action cannot be undone.</p><div><button className="secondary" onClick={() => setDialog(null)}>Cancel</button><button className="danger workspace-delete-action" onClick={async () => { try { await crmRequest("workspaces", "DELETE", undefined, workspace.id); setWorkspaceRecords(previous => previous.filter(item => item.id !== workspace.id)); setWorkspaces(previous => previous.filter(name => name !== workspace.name)); setDialog(null); setToast(`${workspace.name} deleted`); } catch (error) { setToast(error instanceof Error ? error.message : "Unable to delete workspace"); } }}>Delete workspace</button></div></div> });
  };

  const searchDestination = (type: string): View =>
    type === "Client" ? "Clients" : type === "Project" ? "Projects" : type === "Task" ? "Tasks" : "Team";

  const results = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return [];
    return [
      ...clientList.filter(c => `${c.name} ${c.company} ${c.phone}`.toLowerCase().includes(q)).map(c => ({ type: "Client", label: c.company, meta: c.name })),
      ...projects.filter(p => `${p.title} ${p.client}`.toLowerCase().includes(q)).map(p => ({ type: "Project", label: p.title, meta: p.client }))
      ,...taskList.filter(t => `${t.title} ${t.assignee}`.toLowerCase().includes(q)).map(t => ({ type: "Task", label: t.title, meta: t.assignee }))
      ,...team.filter(member => `${member.name} ${member.email}`.toLowerCase().includes(q)).map(member => ({ type: "User", label: member.name, meta: member.email }))
    ].slice(0, 6);
  }, [search, projects, clientList, taskList, team]);

  const moveProject = (id: number, direction: number) => {
    const order = ["Not Started", "In Progress", "Waiting For Client", "Review", "Completed"];
    const current = projects.find(project => project.id === id);
    if (!current) return;
    const index = Math.max(0, Math.min(order.length - 1, order.indexOf(current.status) + direction));
    const updated = { ...current, status: order[index], progress: index === 4 ? 100 : current.progress };
    setProjects(prev => prev.map(project => project.id === id ? updated : project));
    crmRequest("projects", "PATCH", updated, id).catch(error => setToast(error.message));
    setToast("Project status updated");
  };

  const setProjectStage = async (id: number, status: string) => {
    const current = projects.find(project => project.id === id);
    if (!current || current.status === status) return;
    const stageProgress: Record<string, number> = {
      "Not Started": 0,
      "In Progress": Math.max(25, current.progress),
      "Waiting For Client": Math.max(55, current.progress),
      "Review": Math.max(85, current.progress),
      "Completed": 100,
    };
    const updated = { ...current, status, progress: stageProgress[status] ?? current.progress };
    setProjects(previous => previous.map(project => project.id === id ? updated : project));
    try {
      await crmRequest("projects", "PATCH", { status: updated.status, progress: updated.progress }, id);
      setToast(`Project moved to ${status}`);
    } catch (error) {
      setProjects(previous => previous.map(project => project.id === id ? current : project));
      setToast(error instanceof Error ? error.message : "Unable to move project.");
    }
  };

  const exportExcel = async (filename: string, sheetName: string, headers: string[], rows: WorkbookCell[][]) => {
    try {
      await exportStyledWorkbook({ filename, sheetName, headers, rows });
      setToast(`${filename} downloaded`);
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : "Unable to create the Excel workbook.");
    }
  };

  return (
    <div className={dark ? "app dark" : "app"}>
      {mobileOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={mobileOpen ? "sidebar mobile-open" : "sidebar"}>
        <div className="brand"><div className="brand-mark">A</div><div><strong>Amana</strong><span>Digital</span></div></div>
        <div className="workspace-wrap">
          <button className="workspace" onClick={() => canManage && setWorkspaceOpen(v => !v)} aria-expanded={workspaceOpen} aria-disabled={!canManage}>
            <span className="workspace-icon">{activeWorkspace.slice(0, 2).toUpperCase()}</span><span className="workspace-copy"><b>{activeWorkspace}</b><small>Agency workspace</small></span><ChevronDown className="workspace-chevron" />
          </button>
          {canManage && workspaceOpen && <div className="sidebar-dropdown workspace-switcher-menu" role="menu" aria-label="Switch workspace">{workspaceRecords.filter(workspace => workspace.name !== activeWorkspace).map(workspace => <div className="workspace-switcher-row" key={workspace.id}><button role="menuitem" onClick={() => { setActiveWorkspace(workspace.name); setWorkspaceOpen(false); setToast(`${workspace.name} selected`); }}>{workspace.name}</button><button className="workspace-delete-icon" onClick={() => confirmWorkspaceDelete(workspace)} aria-label={`Delete ${workspace.name}`} title={`Delete ${workspace.name}`}><Trash2 /></button></div>)}<button role="menuitem" onClick={() => { setWorkspaceOpen(false); setDialog({ title: "Create workspace", body: <WorkspaceForm onSubmit={async name => { const created = await crmRequest<Workspace>("workspaces", "POST", { name }); const next = [...new Set([...workspaces, name])]; setWorkspaces(next); setWorkspaceRecords(previous => [...previous, created]); setActiveWorkspace(name); setDialog(null); setToast("Workspace created"); }} /> }); }}>＋ Create workspace</button></div>}
        </div>
        <nav>
          <p>WORKSPACE</p>
          {visibleNav.map(item => <button key={item.name} className={view === item.name ? "active" : ""} onClick={() => navigate(item.name)}><i><NavIcon view={item.name} /></i>{item.label}{item.name === "Tasks" && <em>{taskList.filter(t => !t.done).length}</em>}{item.name === "Chat" && view !== "Chat" && Math.max(chatUnreadCount, notifications.filter(notification => !notification.read && ["message", "chat"].some(kind => String(notification.type ?? "").toLowerCase().includes(kind))).length) > 0 && <em className="chat-unread-badge" aria-label={`${Math.max(chatUnreadCount, notifications.filter(notification => !notification.read && ["message", "chat"].some(kind => String(notification.type ?? "").toLowerCase().includes(kind))).length)} unread messages`}>{Math.max(chatUnreadCount, notifications.filter(notification => !notification.read && ["message", "chat"].some(kind => String(notification.type ?? "").toLowerCase().includes(kind))).length) > 99 ? "99+" : Math.max(chatUnreadCount, notifications.filter(notification => !notification.read && ["message", "chat"].some(kind => String(notification.type ?? "").toLowerCase().includes(kind))).length)}</em>}</button>)}
          <p>MANAGE</p>
          {currentUser && currentUser.role !== "CLIENT" && <button onClick={() => setDialog({ title: "Media Center", body: <MediaCenter files={fileList} setFiles={setFileList} clients={clientList} projects={projects} tasks={taskList} team={team} currentUser={currentUser} setToast={setToast} /> })}><i><Files /></i>Media Center</button>}
          {canManage && <button onClick={() => setDialog({ title: "Administration", body: <Settings dark={dark} setDark={setDark} isAdmin={currentUser.role === "ADMIN"} /> })}><i><SettingsIcon /></i>Administration</button>}
        </nav>
        <button type="button" className="storage storage-button" data-used-gb={storage.usedGb} title="Open storage overview" onClick={() => setDialog({
          title: "Storage overview",
          body: <div className="storage-overview-dialog">
            <div className="storage-overview-total"><span>Workspace usage</span><b>{formatStorageBytes(storage.usedBytes)} / {storage.limitGb} GB</b><small>{storage.percentage}% used · {formatStorageBytes(storage.remainingBytes ?? Math.max(storage.limitBytes - storage.usedBytes, 0))} remaining</small></div>
            <div className="storage-overview-grid">
              <span><b>{formatStorageBytes(storage.breakdown?.assets ?? 0)}</b><small>Media & files</small></span>
              <span><b>{formatStorageBytes(storage.breakdown?.chat ?? 0)}</b><small>Chat attachments</small></span>
              <span><b>{formatStorageBytes(storage.breakdown?.crm ?? 0)}</b><small>CRM data</small></span>
              <span><b>{formatStorageBytes(storage.breakdown?.logs ?? 0)}</b><small>Activity logs</small></span>
            </div>
            <p className="storage-overview-note">{storage.percentage > 90 ? "Storage is critical. Clean up old files or increase capacity." : storage.percentage >= 70 ? "Storage usage is getting high. Review large files soon." : "Storage is operating normally."}</p>
          </div>
        })}>
          <div><span>Storage</span><b className={storage.percentage > 90 ? "storage-percent-critical" : storage.percentage >= 70 ? "storage-percent-warning" : "storage-percent-normal"}>{storage.percentage}%</b></div>
          <div className="storage-progress-track" role="progressbar" aria-label={`${storage.percentage}% storage used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={storage.percentage}>
            <div className={storage.percentage > 90 ? "storage-progress-fill storage-progress-critical" : storage.percentage >= 70 ? "storage-progress-fill storage-progress-warning" : "storage-progress-fill storage-progress-normal"} style={{ width: `${Math.min(Math.max(storage.percentage, 0), 100)}%` }} />
          </div>
          <small><b>{formatStorageBytes(storage.usedBytes)}</b> of {storage.limitGb} GB used</small>
          <small>{formatStorageBytes(storage.remainingBytes ?? Math.max(storage.limitBytes - storage.usedBytes, 0))} remaining</small>
        </button>
        <button className={`sidebar-user ${profileOpen ? "open" : ""}`} onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen} aria-haspopup="menu"><span className="sidebar-user-avatar">{currentUser.avatarUrl ? <img className="avatar avatar-photo" src={currentUser.avatarUrl} alt="" /> : <span className="avatar avatar-photo">{currentUser.name.split(" ").map(part => part[0]).join("").slice(0,2)}</span>}<i aria-label="Online" /></span><span className="user-copy"><b>{currentUser.name}</b><small>{currentUser.department ? `${currentUser.department} · ` : ""}{currentUser.role.replaceAll("_", " ")}</small></span><ChevronDown className="sidebar-user-chevron" aria-hidden="true" /></button>
      </aside>

      <main>
        <header>
          <button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu /></button>
          <div className="global-search"><Search /><input aria-label="Global search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clients, projects, phone…" /><kbd>⌘ K</kbd>
            {search && <div className="search-results">{results.length ? results.map((r, i) => <button key={i} onClick={() => { navigate(searchDestination(r.type)); setSearch(""); }}><span>{r.type}</span><b>{r.label}</b><small>{r.meta}</small></button>) : <p>No matching records</p>}</div>}
          </div>
          <div className="header-actions">
            <button onClick={() => setDark(v => !v)} aria-label="Toggle theme">{dark ? <Sun /> : <Moon />}</button>
            <button className="notification" onClick={() => { setNotificationsOpen(v => !v); if (typeof Notification !== "undefined" && Notification.permission !== "denied") void registerPushNotifications().catch(() => undefined); }} aria-label="Notifications" aria-expanded={notificationsOpen}><Bell />{notifications.some(item => !item.read) && <i>{notifications.filter(item => !item.read).length}</i>}</button>
            <button className="help" onClick={() => setDialog({ title: "Help & support", body: <div className="detail-grid"><span>Email support<b>support@amanadigital.ma</b></span><span>Response time<b>Within one business day</b></span><a className="primary support-link" href="mailto:support@amanadigital.ma?subject=CRM support request">Contact support</a></div> })} aria-label="Help"><CircleHelp /></button>
            <button className="header-profile" onClick={() => setProfileOpen(v => !v)} aria-label="Open profile">{currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="" /> : <i>{currentUser.name.slice(0, 1)}</i>}<span><b>{currentUser.name}</b><small>{currentUser.role.replaceAll("_", " ")}</small></span><ChevronDown /></button>
          </div>
          {notificationsOpen && <div className="notification-menu"><header><div><h3>Notifications <em>{notifications.filter(item => !item.read).length}</em></h3><p>You have {notifications.filter(item => !item.read).length} new notifications</p></div><button onClick={async () => { await fetch("/api/notifications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ all: true }) }); setNotifications(previous => previous.map(item => ({ ...item, read: true }))); setToast("All notifications marked as read"); }}>✓ Mark all as read</button></header><div className="notification-list">{notifications.length ? notifications.slice(0, 8).map((item, index) => <div className={`notification-entry priority-${item.priority ?? "medium"}`} key={item.id}><button onClick={async () => { if (!item.read) { await fetch("/api/notifications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: item.id }) }); setNotifications(previous => previous.map(row => row.id === item.id ? { ...row, read: true } : row)); } if (item.type.toLowerCase().includes("message") || item.type.toLowerCase().includes("chat")) { setNotificationsOpen(false); navigate("Chat"); } else if (item.eventId) { setNotificationsOpen(false); navigate("Calendar"); } }}><i className={item.read ? "read" : ""} /><span className={`notification-type tone-${index % 4}`}>{notificationTypeIcon(item.type)}</span><span><strong>{item.title || item.type}</strong><small>{item.message}</small></span><time>{relativeMessageTime(item.createdAt)}</time><b>›</b></button><button className="notification-delete" aria-label="Delete notification" onClick={async () => { const previous = notifications; setNotifications(rows => rows.filter(row => row.id !== item.id)); const response = await fetch(`/api/notifications?id=${item.id}`, { method: "DELETE" }); if (!response.ok) setNotifications(previous); }}><X /></button></div>) : <p>No notifications yet.</p>}</div><button className="notification-footer" onClick={() => { setNotificationsOpen(false); if (canManage) navigate("Activity"); }}><Bell /><span>View all notifications</span><b>→</b></button></div>}
        </header>

        <section className="content">
          {view === "Dashboard" && <DashboardPremium metrics={metrics} projects={projects} tasks={taskList} currentUser={currentUser} navigate={navigate} />}
          {view === "Clients" && <Clients clients={clientList} setClients={setClientList} team={team} files={fileList} setFiles={setFileList} exportClients={() => void exportExcel("amana-clients.xlsx", "Clients", ["Client", "Company", "Phone", "Email", "Service", "Status"], clientList.map(c => [c.name, c.company, c.phone, c.email, c.service, c.status]))} setDialog={setDialog} setToast={setToast} />}
          {view === "Projects" && <ProjectsReference projects={projects} setProjects={setProjects} clients={clientList} team={team} tasks={taskList} files={fileList} setFiles={setFileList} moveProject={moveProject} setProjectStage={setProjectStage} canManage={canManage} currentUser={currentUser} setDialog={setDialog} setToast={setToast} />}
          {view === "Tasks" && <Tasks taskList={taskList} setTaskList={setTaskList} team={team} projects={projects} canManage={canManage} currentUser={currentUser} setDialog={setDialog} setToast={setToast} />}
          {view === "Team" && <TeamReference members={team} setMembers={setTeam} clients={clientList} projects={projects} setProjects={setProjects} tasks={taskList} setTasks={setTaskList} currentUser={currentUser} setDialog={setDialog} setToast={setToast} />}
          {view === "Chat" && <TeamChat currentUser={currentUser} team={team} />}
          {view === "Calendar" && <CalendarReference meetings={meetings} setMeetings={setMeetings} clients={clientList} projects={projects} team={team} canEdit={canManage} setToast={setToast} />}
          {view === "Activity" && canViewActivity && <ActivityList activities={activityRecords} team={team} clients={clientList} projects={projects} isAdmin={canManageActivity} onActivitiesChange={setActivityRecords} onStorageChange={setStorage} />}
        </section>
      </main>

      {profileOpen && <div className="profile-menu sidebar-profile-menu" role="menu" aria-label="User account"><button className="profile-menu-item active" role="menuitem" onClick={() => { window.location.href = "/profile"; }}><i><UserRound /></i><span><b>View profile</b><small>See your profile details</small></span></button><button className="profile-menu-item" role="menuitem" onClick={() => { window.location.href = "/profile#settings"; }}><i><SettingsIcon /></i><span><b>Profile settings</b><small>Manage your account</small></span></button><hr/><button className="profile-menu-item sign-out" role="menuitem" onClick={() => { window.location.href = "/logout"; }}><i><LogOut /></i><span><b>Sign out</b><small>Log out from your account</small></span></button></div>}
      {dialog && <Modal title={dialog.title} onClose={() => setDialog(null)}>{dialog.body}</Modal>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function PageHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <div className="page-head"><div><span>{eyebrow}</span><h1>{title}</h1></div>{children}</div>;
}

function ModuleStats({ items }: { items: Array<{ label: string; value: string | number; detail: string; tone?: string }> }) {
  return <div className="module-stats">{items.map((item, index) => <article className={`module-stat ${item.tone ?? "blue"}`} key={item.label}><i>{index + 1}</i><div><span>{item.label}</span><strong>{item.value}</strong><small>{item.detail}</small></div></article>)}</div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLElement>(null);
  // Parent data refreshes (polling, notifications, shared records) create a new
  // inline onClose callback. Keep the latest callback in a ref so those renders
  // do not rerun the focus effect and steal focus from the active form field.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && onCloseRef.current();
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}><section ref={dialogRef} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => e.stopPropagation()}><header><h2>{title}</h2><button onClick={onClose} aria-label="Close dialog"><X aria-hidden="true" /></button></header><div className="modal-body">{children}</div></section></div>;
}

function ActivityList({ activities, team = [], clients = [], projects = [], isAdmin = false, onActivitiesChange, onStorageChange }: { activities: ActivityRecord[]; team?: TeamMember[]; clients?: Client[]; projects?: Project[]; isAdmin?: boolean; onActivitiesChange?: React.Dispatch<React.SetStateAction<ActivityRecord[]>>; onStorageChange?: (storage: StorageUsage) => void }) {
  const [userId, setUserId] = useState("");
  const [query, setQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [inspecting, setInspecting] = useState<ActivityRecord | null>(null);
  const [clearing, setClearing] = useState(false);
  const [activityError, setActivityError] = useState("");
  const pageSize = 7;
  const teamById = useMemo(() => new Map(team.map(member => [member.id, member])), [team]);
  // Audit histories can grow quickly. Memoizing the indexed filter/sort keeps
  // typing and page changes responsive while only the current slice is rendered.
  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return activities.filter(item => {
      const member = item.userId ? teamById.get(item.userId) : undefined;
      const text = `${member?.name ?? item.userName ?? "System"} ${item.action} ${item.entityType} ${item.details ?? ""}`.toLowerCase();
      const created = +new Date(item.createdAt);
      return (!userId || item.userId === Number(userId)) && (!normalizedQuery || text.includes(normalizedQuery)) && (!dateFrom || created >= +new Date(`${dateFrom}T00:00:00`)) && (!dateTo || created <= +new Date(`${dateTo}T23:59:59`));
    }).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [activities, dateFrom, dateTo, query, teamById, userId]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(Math.max(page, 1), pages);
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageNumbers = useMemo(() => {
    if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
    return [...new Set([1, currentPage - 1, currentPage, currentPage + 1, pages])].filter(number => number >= 1 && number <= pages).sort((a, b) => a - b);
  }, [currentPage, pages]);
  const actionMeta = (action: string) => {
    const normalized = action.toLowerCase();
    if (normalized.includes("delete") || normalized.includes("failed")) return ["DELETE", "delete"];
    if (normalized.includes("upload") || normalized.includes("file")) return ["UPLOAD", "upload"];
    if (normalized.includes("comment") || normalized.includes("note")) return ["COMMENT", "comment"];
    if (normalized.includes("login") || normalized.includes("logout")) return ["LOGIN", "login"];
    if (normalized.includes("create") || normalized.includes("add") || normalized.includes("assign")) return ["CREATE", "create"];
    return ["UPDATE", "update"];
  };
  const detailsFor = (item: ActivityRecord) => {
    try { const parsed = JSON.parse(item.details || "{}") as Record<string, unknown>; return String(parsed.message ?? parsed.name ?? `${item.entityType} #${item.entityId ?? "—"} ${item.action.replaceAll("_", " ")}`); }
    catch { return item.details || `${item.entityType} #${item.entityId ?? "—"} ${item.action.replaceAll("_", " ")}`; }
  };
  const ipFor = (item: ActivityRecord) => {
    try { const parsed = JSON.parse(item.details || "{}") as { ipAddress?: string | null }; return parsed.ipAddress || "Not recorded"; }
    catch { return "Not recorded"; }
  };
  useEffect(() => {
    const handleActivityMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest(".activity-row-menu")) return;
      const button = target.closest<HTMLButtonElement>('button[aria-label="Activity options"]');
      if (!button) { setOpenMenuId(null); return; }
      const row = button.closest("tr");
      const rowIndex = row?.parentElement ? Array.from(row.parentElement.children).indexOf(row) : -1;
      const item = rows[rowIndex];
      if (!item) return;
      const rect = button.getBoundingClientRect();
      setMenuPosition({ top: rect.bottom + 6, left: Math.max(12, rect.right - 165) });
      setOpenMenuId(current => current === item.id ? null : item.id);
    };
    document.addEventListener("click", handleActivityMenu);
    return () => document.removeEventListener("click", handleActivityMenu);
  }, [rows]);
  const refreshStorage = async () => {
    if (!onStorageChange) return;
    const response = await fetch("/api/storage", { cache: "no-store" });
    if (response.ok) onStorageChange(await response.json() as StorageUsage);
  };
  const deleteActivity = async (id: number) => {
    if (!isAdmin || !onActivitiesChange || !window.confirm("Delete this activity record?")) return;
    setActivityError("");
    try {
      const response = await fetch(`/api/crm?resource=activity&id=${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({})) as { error?: string }).error || "Unable to delete activity.");
      onActivitiesChange(previous => previous.filter(item => item.id !== id));
      setOpenMenuId(null);
      setInspecting(current => current?.id === id ? null : current);
      void refreshStorage();
    } catch (error) { setActivityError(error instanceof Error ? error.message : "Unable to delete activity."); }
  };
  const clearAllActivities = async () => {
    if (!isAdmin || !onActivitiesChange || clearing || !window.confirm(`Delete all ${activities.length} activity records? This cannot be undone.`)) return;
    setClearing(true);
    setActivityError("");
    try {
      const response = await fetch("/api/crm?resource=activity&all=true", { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({})) as { error?: string }).error || "Unable to clear activities.");
      onActivitiesChange([]);
      setPage(1);
      setOpenMenuId(null);
      setInspecting(null);
      await refreshStorage();
    } catch (error) {
      setActivityError(error instanceof Error ? error.message : "Unable to clear activities.");
    } finally { setClearing(false); }
  };
  return <div className="activity-page">
    <PageHead title="Log Activity" eyebrow="Track all system activities and user actions">{isAdmin && <button className="activity-clear-all" disabled={clearing || !activities.length} onClick={() => void clearAllActivities()}><Trash2 />{clearing ? "Clearing…" : "Clear all activities"}</button>}</PageHead>
    <div className="activity-filters"><div className="inner-search"><Search /><input aria-label="Search activities" placeholder="Search activities…" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></div><label><CalendarDays /><input aria-label="Activity start date" type="date" value={dateFrom} onChange={event => { setDateFrom(event.target.value); setPage(1); }} /><span>–</span><input aria-label="Activity end date" type="date" value={dateTo} onChange={event => { setDateTo(event.target.value); setPage(1); }} /></label><select aria-label="Filter activity by user" value={userId} onChange={event => { setUserId(event.target.value); setPage(1); }}><option value="">All Users</option>{team.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select><button onClick={() => { setQuery(""); setDateFrom(""); setDateTo(""); setUserId(""); setPage(1); }}>⌁ Filters</button>{isAdmin && <button className="activity-clear-all activity-clear-filter" disabled={clearing || !activities.length} onClick={() => void clearAllActivities()}><Trash2 />{clearing ? "Clearing…" : "Clear all"}</button>}</div>
    {activityError && <p className="form-error" role="alert">{activityError}</p>}
    {inspecting && <section className="activity-inspector" aria-live="polite"><div><b>{inspecting.action.replaceAll("_", " ")}</b><small>{new Date(inspecting.createdAt).toLocaleString()}</small></div><p>{detailsFor(inspecting)}</p><button aria-label="Close activity details" onClick={() => setInspecting(null)}><X /></button></section>}
    {openMenuId && (() => { const item = activities.find(activity => activity.id === openMenuId); return item ? <div className="activity-row-menu" role="menu" style={{ top: menuPosition.top, left: menuPosition.left }}><button role="menuitem" onClick={() => { setInspecting(item); setOpenMenuId(null); }}><Eye />View details</button>{isAdmin && <button className="danger" role="menuitem" onClick={() => void deleteActivity(item.id)}><Trash2 />Delete activity</button>}</div> : null; })()}
    <section className="activity-table-shell"><div className="activity-table-scroll"><table><thead><tr><th>TIME</th><th>USER</th><th>ACTION</th><th>DETAILS</th><th>IP ADDRESS</th></tr></thead><tbody key={currentPage}>{rows.map(item => { const member = item.userId ? teamById.get(item.userId) : undefined; const [label, tone] = actionMeta(item.action); return <tr key={item.id}><td><span className="activity-time">◷ {new Date(item.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span></td><td><div className="activity-user">{member?.avatarUrl ? <img src={member.avatarUrl} alt="" /> : <i>{(member?.name ?? item.userName ?? "S").slice(0,1)}</i>}<span><b>{member?.name ?? item.userName ?? "System"}</b><small>{member?.role.replaceAll("_", " ") ?? "System"}</small></span></div></td><td><div className="activity-action"><em className={tone}>{label}</em><span>{item.action.replaceAll("_", " ")}</span></div></td><td>{detailsFor(item)}</td><td><span className="activity-ip">{ipFor(item)}</span><button type="button" aria-label="Activity options" onClick={event => { const rect = event.currentTarget.getBoundingClientRect(); setMenuPosition({ top: rect.bottom + 6, left: Math.max(8, rect.right - 170) }); setOpenMenuId(current => current === item.id ? null : item.id); }}>•••</button></td></tr>; })}</tbody></table>{!rows.length && <div className="empty">No activity matches these filters.</div>}</div><footer><span>Showing {filtered.length ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} activities</span><div><button type="button" aria-label="Previous activity page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>‹</button>{pageNumbers.map((number, index) => <span className="activity-page-control" key={number}>{index > 0 && number - pageNumbers[index - 1] > 1 && <span aria-hidden="true">…</span>}<button type="button" className={currentPage === number ? "active" : ""} aria-current={currentPage === number ? "page" : undefined} onClick={() => setPage(number)}>{number}</button></span>)}<button type="button" aria-label="Next activity page" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>›</button></div></footer></section>
  </div>;
}

function Settings({ dark, setDark, isAdmin }: { dark: boolean; setDark: (value: boolean) => void; isAdmin: boolean }) {
  const [emails, setEmails] = useState(() => localStorage.getItem("amana-email-notifications") !== "false");
  const [whatsapp, setWhatsapp] = useState({ enabled: false, configured: false, pendingConfiguration: false, loading: true, error: "", lastDeliveryError: "" });
  const [whatsappTest, setWhatsappTest] = useState({ running: false, message: "", preview: "" });
  useEffect(() => { fetch("/api/whatsapp/settings", { cache: "no-store" }).then(async response => { if (!response.ok) throw new Error("Unable to load WhatsApp settings"); return response.json() as Promise<{ enabled: boolean; configured: boolean; pendingConfiguration?: boolean; deliveries?: { lastError?: string | null }[] }>; }).then(result => setWhatsapp({ enabled: Boolean(result.enabled), configured: Boolean(result.configured), pendingConfiguration: Boolean(result.pendingConfiguration), loading: false, error: "", lastDeliveryError: result.deliveries?.find(item => item.lastError)?.lastError ?? "" })).catch(error => setWhatsapp(previous => ({ ...previous, loading: false, error: error instanceof Error ? error.message : "Unable to load WhatsApp settings" }))); }, []);
  const updateWhatsApp = async (enabled: boolean) => {
    const previous = whatsapp;
    setWhatsapp({ ...whatsapp, enabled, error: "" });
    try {
      const response = await fetch("/api/whatsapp/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled }) });
      const result = await response.json().catch(() => ({})) as { enabled?: boolean; configured?: boolean; pendingConfiguration?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error || "Unable to update WhatsApp settings");
      setWhatsapp(previous => ({ ...previous, enabled: Boolean(result.enabled), configured: Boolean(result.configured), pendingConfiguration: Boolean(result.pendingConfiguration), loading: false, error: "" }));
    } catch (error) { setWhatsapp({ ...previous, error: error instanceof Error ? error.message : "Unable to update WhatsApp settings" }); }
  };
  const whatsappHelp = whatsapp.configured
    ? "Send queued event alerts to assigned active team members"
    : whatsapp.enabled
      ? "Enabled — delivery will begin when Meta credentials are added"
      : "Enable now and add Meta credentials before sending";
  const runWhatsAppTest = async () => {
    setWhatsappTest({ running: true, message: "", preview: "" });
    try {
      const response = await fetch("/api/whatsapp/settings", { method: "POST" });
      const result = await response.json().catch(() => ({})) as { mock?: boolean; preview?: string; providerMessageId?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "Unable to run WhatsApp test.");
      setWhatsappTest({ running: false, message: `Mock delivered successfully (${result.providerMessageId ?? "test"})`, preview: result.preview ?? "" });
    } catch (error) { setWhatsappTest({ running: false, message: error instanceof Error ? error.message : "Unable to run WhatsApp test.", preview: "" }); }
  };
  return <div className="settings-list"><label><span><b>Dark mode</b><small>Use the darker workspace appearance</small></span><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /></label><label><span><b>Email notifications</b><small>Receive operational updates by email</small></span><input type="checkbox" checked={emails} onChange={e => { setEmails(e.target.checked); localStorage.setItem("amana-email-notifications", String(e.target.checked)); }} /></label><label><span><b>WhatsApp notifications</b><small>{whatsappHelp}</small></span><input type="checkbox" checked={whatsapp.enabled} disabled={!isAdmin || whatsapp.loading} onChange={e => void updateWhatsApp(e.target.checked)} /></label>{whatsapp.pendingConfiguration && <div className="whatsapp-test-panel"><div><b>Safe test mode</b><small>Test formatting and delivery logs without sending anything to Meta or WhatsApp.</small></div><button type="button" disabled={whatsappTest.running} onClick={() => void runWhatsAppTest()}>{whatsappTest.running ? "Running test…" : "Send mock notification"}</button>{whatsappTest.message && <p role="status">{whatsappTest.message}</p>}{whatsappTest.preview && <details><summary>View message preview</summary><pre>{whatsappTest.preview}</pre></details>}</div>}{whatsapp.lastDeliveryError && <p className="form-error" role="alert">Latest WhatsApp error: {whatsapp.lastDeliveryError}</p>}{whatsapp.error && <p className="form-error" role="alert">{whatsapp.error}</p>}</div>;
}

function relativeMessageTime(value: string | Date) {
  const seconds = Math.round((+new Date(value) - Date.now()) / 1000);
  const ranges: [number, Intl.RelativeTimeFormatUnit][] = [[60, "second"], [60, "minute"], [24, "hour"], [7, "day"], [4.345, "week"], [12, "month"]];
  let amount = seconds;
  let unit: Intl.RelativeTimeFormatUnit = "second";
  for (const [size, nextUnit] of ranges) {
    unit = nextUnit;
    if (Math.abs(amount) < size) break;
    amount /= size;
  }
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(amount), unit);
}

function notificationTypeIcon(type: string) {
  const normalized = type.toLowerCase();
  if (normalized.includes("client")) return <UserRound />;
  if (normalized.includes("task")) return <ClipboardCheck />;
  if (normalized.includes("project")) return <BriefcaseBusiness />;
  if (normalized.includes("file") || normalized.includes("upload")) return <Files />;
  if (normalized.includes("message") || normalized.includes("chat")) return <MessageCircle />;
  if (normalized.includes("calendar") || normalized.includes("deadline")) return <CalendarDays />;
  return <Bell />;
}

function formatChatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function ChatAudioPlayer({ message, own }: { message: ChatMessage; own: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(message.attachmentDuration ?? 0);
  const [speed, setSpeed] = useState(1);
  const progress = duration ? Math.min(100, elapsed / duration * 100) : 0;
  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) await audio.play(); else audio.pause();
  };
  const changeSpeed = () => {
    const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };
  return <div className={`chat-audio-player${own ? " own" : ""}`}>
    <audio ref={audioRef} preload="metadata" src={message.attachmentUrl ?? undefined} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)} onLoadedMetadata={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : duration)} />
    <button type="button" className="chat-audio-play" onClick={() => void toggle()} aria-label={playing ? "Pause voice message" : "Play voice message"}>{playing ? "Ⅱ" : "▶"}</button>
    <div className="chat-waveform" style={{ "--audio-progress": `${progress}%` } as CSSProperties}>{Array.from({ length: 28 }, (_, index) => <i key={index} style={{ height: `${8 + ((index * 7) % 20)}px` }} />)}</div>
    <time>{Math.floor((duration || elapsed) / 60)}:{String(Math.round((duration || elapsed) % 60)).padStart(2, "0")}</time>
    <button type="button" className="chat-audio-speed" onClick={changeSpeed}>{speed}x</button>
    <a href={message.attachmentUrl ?? "#"} download={message.attachmentName ?? "voice-message.webm"} aria-label="Download voice message"><Download /></a>
  </div>;
}

function SafeUserAvatar({ src, name, className = "" }: { src?: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase() || "?";
  if (!src || failed) {
    return <span className={`${className} safe-user-avatar-fallback`.trim()} aria-label={`${name} profile`}>{initials}</span>;
  }
  return <img className={className} src={src} alt="" onError={() => setFailed(true)} />;
}

function ChatMemberAvatar({ src, name, className = "" }: { src?: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase() || "?";
  if (!src || failed) return <i className={`chat-avatar-fallback ${className}`.trim()} aria-label={`${name} profile`}>{initials}</i>;
  return <img className={className} src={src} alt="" onError={() => setFailed(true)} />;
}

function TeamChat({ currentUser, team }: { currentUser: TeamMember; team: TeamMember[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [smartMenuPosition, setSmartMenuPosition] = useState<{
    top: number;
    left: number;
    placement: "above" | "below";
  } | null>(null);
  const [reactionMenuId, setReactionMenuId] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [actionNotice, setActionNotice] = useState("");
  const [error, setError] = useState("");
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryFilter, setDirectoryFilter] = useState<"All" | "Unread" | "Mentions">("All");
  const [activePeer, setActivePeer] = useState<TeamMember | null>(() => {
    if (typeof window === "undefined") return null;
    const requested = Number(new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("dm")) || 0;
    return requested ? team.find(member => member.id === requested) ?? null : null;
  });
  const hiddenStorageKey = `amana-chat-hidden:${currentUser.id}`;
  const [hiddenMessageIds, setHiddenMessageIds] = useState<number[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(`amana-chat-hidden:${currentUser.id}`) || "[]");
      return Array.isArray(saved) ? saved.filter((id): id is number => typeof id === "number") : [];
    } catch {
      return [];
    }
  });
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [mobileDirectoryOpen, setMobileDirectoryOpen] = useState(false);
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [emojiPickerPosition, setEmojiPickerPosition] = useState({ left: 12, top: 12 });
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunks = useRef<Blob[]>([]);
  const recordingTimer = useRef<number | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const latestId = useRef(0);
  const shouldScroll = useRef(true);

  const mergeMessages = (current: ChatMessage[], incoming: ChatMessage[]) => {
    const merged = new Map(current.map(message => [message.id, message]));
    for (const message of incoming) merged.set(message.id, message);
    return [...merged.values()].sort((a, b) => a.id - b.id);
  };

  const showActionNotice = (message: string) => {
    setActionNotice(message);
    window.setTimeout(() => setActionNotice(current => current === message ? "" : current), 1800);
  };

  const previewFor = (message: ChatMessage): ChatMessagePreview => ({
    id: message.id,
    senderName: message.senderName || "Team member",
    content: message.content || "",
    attachmentType: message.attachmentType ?? null,
    attachmentName: message.attachmentName ?? null,
    deletedAt: message.deletedAt ?? null,
  });

  useEffect(() => {
    let active = true;
    const loadLatest = async (initial = false) => {
      try {
        const page = await chatRequest<ChatPage>("GET", undefined, undefined, activePeer?.id);
        if (!active) return;
        const incoming = [...page.messages].reverse();
        const newest = page.messages[0]?.id ?? 0;
        if (initial) {
          setMessages(incoming);
          setNextCursor(page.nextCursor);
          shouldScroll.current = true;
        } else {
          // Merge every poll, even when the newest ID is unchanged. Soft
          // deletions mutate an existing row and therefore do not create a new
          // ID, but must still propagate to every connected user.
          if (newest > latestId.current) shouldScroll.current = true;
          setMessages(current => mergeMessages(current, incoming));
        }
        latestId.current = Math.max(latestId.current, newest);
        setError("");
      } catch (caught) {
        if (initial && active) setError(caught instanceof Error ? caught.message : "Unable to load Team Chat.");
      } finally {
        if (initial && active) setLoading(false);
      }
    };
    void loadLatest(true);
    const pollLatest = () => {
      if (document.visibilityState !== "visible") return;
      void loadLatest(false);
    };
    const interval = window.setInterval(pollLatest, 8_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadLatest(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activePeer?.id]);

  useEffect(() => {
    setMessages([]);
    setNextCursor(null);
    latestId.current = 0;
    setLoading(true);
    setReplyingTo(null);
    setForwardingMessage(null);
    setOpenMenuId(null);
    setReactionMenuId(null);
    shouldScroll.current = true;
  }, [activePeer?.id]);

  useEffect(() => {
    if (!shouldScroll.current || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
    shouldScroll.current = false;
  }, [messages]);

  useEffect(() => () => {
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
    if (recordingTimer.current) window.clearInterval(recordingTimer.current);
    recorderRef.current?.stream.getTracks().forEach(track => track.stop());
  }, [attachmentPreview]);

  useEffect(() => {
    if (!cameraStream || !cameraVideoRef.current) return;
    cameraVideoRef.current.srcObject = cameraStream;
    void cameraVideoRef.current.play().catch(() => setError("Unable to start the camera preview."));
    return () => cameraStream.getTracks().forEach(track => track.stop());
  }, [cameraStream, cameraOpen]);

  useEffect(() => {
    if (!emojiPickerOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!emojiPickerRef.current?.contains(target) && !emojiButtonRef.current?.contains(target)) setEmojiPickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEmojiPickerOpen(false);
        messageInputRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [emojiPickerOpen]);

  const toggleEmojiPicker = () => {
    const button = emojiButtonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const width = Math.min(350, window.innerWidth - 24);
    const height = Math.min(396, window.innerHeight - 24);
    setEmojiPickerPosition({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      top: Math.max(12, rect.top - height - 10),
    });
    setEmojiPickerOpen(open => !open);
    setMediaMenuOpen(false);
  };

  const insertEmoji = (emoji: string) => {
    const input = messageInputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? start;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
    setDraft(next);
    requestAnimationFrame(() => {
      input?.focus();
      const cursor = start + emoji.length;
      input?.setSelectionRange(cursor, cursor);
    });
  };

  const chooseAttachment = (file: File | null) => {
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
    setAttachment(file);
    setAttachmentPreview(file && (file.type.startsWith("image/") || file.type.startsWith("audio/")) ? URL.createObjectURL(file) : "");
    setUploadProgress(0);
    if (file && file.size > 5 * 1024 ** 2) {
      setError("Chat attachments are limited to 5 MB.");
      setAttachment(null);
      setAttachmentPreview("");
    } else {
      setError("");
    }
  };

  const closeCamera = () => {
    cameraStream?.getTracks().forEach(track => track.stop());
    setCameraStream(null);
    setCameraOpen(false);
  };

  const startCamera = async () => {
    setMediaMenuOpen(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      setError("");
      setCameraOpen(true);
      setCameraStream(stream);
    } catch {
      setError("Camera access was denied. You can still choose an image from your device.");
      cameraInputRef.current?.click();
    }
  };

  const captureCameraPhoto = () => {
    const video = cameraVideoRef.current;
    if (!video?.videoWidth || !video.videoHeight) {
      setError("The camera is still starting. Please try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        setError("Unable to capture this photo.");
        return;
      }
      chooseAttachment(new File([blob], `chat-photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
      closeCamera();
    }, "image/jpeg", .9);
  };

  const uploadAttachment = async (file: File) => {
    const optimized = await optimizeUpload(file);
    return new Promise<ChatUpload>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/messages/attachments");
    request.withCredentials = true;
    request.upload.onprogress = event => {
      if (event.lengthComputable) setUploadProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Attachment upload failed."));
    request.onload = () => {
      const result = JSON.parse(request.responseText || "{}") as ChatUpload & { error?: string };
      if (request.status < 200 || request.status >= 300) reject(new Error(result.error ?? "Attachment upload failed."));
      else resolve(result);
    };
    const form = new FormData();
    form.set("file", optimized);
    request.send(form);
    });
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported by this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64_000 });
      recordingChunks.current = [];
      recorder.ondataavailable = event => {
        if (event.data.size) recordingChunks.current.push(event.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const extension = mimeType.includes("ogg") ? "ogg" : "webm";
        chooseAttachment(new File(recordingChunks.current, `voice-message-${Date.now()}.${extension}`, { type: mimeType }));
        stream.getTracks().forEach(track => track.stop());
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordingSeconds(0);
      setRecording(true);
      recordingTimer.current = window.setInterval(() => setRecordingSeconds(value => value + 1), 1_000);
    } catch {
      setError("Microphone access was denied. Allow microphone access to record a voice message.");
    }
  };

  const stopRecording = (discard = false) => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    if (discard) recorder.ondataavailable = null;
    recorder.stop();
    recorder.stream.getTracks().forEach(track => track.stop());
    if (recordingTimer.current) window.clearInterval(recordingTimer.current);
    recordingTimer.current = null;
    recorderRef.current = null;
    setRecording(false);
    if (discard) {
      recordingChunks.current = [];
      setRecordingSeconds(0);
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await chatRequest<ChatPage>("GET", undefined, nextCursor, activePeer?.id);
      const incoming = [...page.messages].reverse();
      const list = listRef.current;
      const previousHeight = list?.scrollHeight ?? 0;
      setMessages(current => mergeMessages(incoming, current));
      setNextCursor(page.nextCursor);
      requestAnimationFrame(() => {
        if (list) list.scrollTop += list.scrollHeight - previousHeight;
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load older messages.");
    } finally {
      setLoadingMore(false);
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const content = draft.trim();
    if (!content && !attachment) return;
    setSending(true);
    try {
      const uploaded = attachment ? await uploadAttachment(attachment) : null;
      const created = await chatRequest<ChatMessage>("POST", {
        content,
        recipientId: activePeer?.id ?? null,
        replyToMessageId: replyingTo?.id ?? null,
        ...uploaded,
        attachmentDuration: uploaded?.attachmentType === "audio" ? recordingSeconds : null,
      });
      if (replyingTo) created.replyPreview = previewFor(replyingTo);
      shouldScroll.current = true;
      latestId.current = Math.max(latestId.current, created.id);
      setMessages(current => mergeMessages(current, [created]));
      setDraft("");
      setReplyingTo(null);
      chooseAttachment(null);
      setRecordingSeconds(0);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send message.");
    } finally {
      setSending(false);
    }
  };

  const replyToMessage = (message: ChatMessage) => {
    if (message.deletedAt) return;
    setReplyingTo(message);
    setOpenMenuId(null);
    setReactionMenuId(null);
    requestAnimationFrame(() => messageInputRef.current?.focus());
  };

  const copyMessage = async (message: ChatMessage) => {
    setOpenMenuId(null);
    if (!message.content?.trim()) {
      showActionNotice("This message has no text to copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(message.content);
    } catch {
      const area = document.createElement("textarea");
      area.value = message.content;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    showActionNotice("Message copied");
  };

  const toggleReaction = async (message: ChatMessage, emoji: string) => {
    try {
      const response = await apiFetch(`/api/messages/${message.id}/reactions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      const result = await response.json().catch(() => ({})) as { reactions?: ChatReaction[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to react to this message.");
      setMessages(current => current.map(item => item.id === message.id ? { ...item, reactions: result.reactions ?? [] } : item));
      setReactionMenuId(null);
      setOpenMenuId(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to react to this message.");
    }
  };

  const beginForward = (message: ChatMessage) => {
    if (message.deletedAt) return;
    setForwardingMessage(message);
    setOpenMenuId(null);
    setReactionMenuId(null);
  };

  const forwardMessageTo = async (recipientId: number | null) => {
    if (!forwardingMessage) return;
    try {
      const created = await chatRequest<ChatMessage>("POST", {
        forwardMessageId: forwardingMessage.id,
        recipientId,
      });
      created.forwardedFrom = previewFor(forwardingMessage);
      const targetIsCurrent = recipientId === (activePeer?.id ?? null);
      if (targetIsCurrent) {
        shouldScroll.current = true;
        setMessages(current => mergeMessages(current, [created]));
      }
      const target = recipientId ? team.find(member => member.id === recipientId)?.name ?? "team member" : "Amana Digital Team";
      setForwardingMessage(null);
      showActionNotice(`Forwarded to ${target}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to forward this message.");
    }
  };

  const deleteMessage = async (message: ChatMessage) => {
    setOpenMenuId(null);
    if (!window.confirm("Delete this message? This can't be undone.")) return;
    try {
      const response = await apiFetch(`/api/messages/${message.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({})) as ChatMessage & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to delete the message.");
      setMessages(current => current.map(item => item.id === message.id ? {
        ...item,
        ...result,
        content: "",
        attachmentUrl: null,
        attachmentType: null,
        attachmentName: null,
        attachmentSize: null,
        attachmentDuration: null,
      } : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete the message.");
    }
  };

  const mentionTag = (currentUser.username || currentUser.email?.split("@")[0] || currentUser.name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");

  const explicitlyMentionsCurrentUser = (content: string) => {
    if (!content || !mentionTag) return false;
    const escaped = mentionTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|\\s)@${escaped}(?=\\s|$|[.,!?;:])`, "i").test(content);
  };

  const visibleMessages = useMemo(
    () => messages
      .filter(message => !hiddenMessageIds.includes(message.id))
      .filter(message => directoryFilter !== "Mentions" || explicitlyMentionsCurrentUser(message.content ?? "")),
    [messages, hiddenMessageIds, directoryFilter, mentionTag]
  );

  const hideMessageForMe = (messageId: number) => {
    setOpenMenuId(null);
    setHiddenMessageIds(current => {
      const next = current.includes(messageId) ? current : [...current, messageId];
      window.localStorage.setItem(hiddenStorageKey, JSON.stringify(next));
      return next;
    });
  };

  const openGroupConversation = () => {
    setActivePeer(null);
    setDirectoryFilter("All");
    setMobileDirectoryOpen(false);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/chat`);
  };

  const openPrivateConversation = (member: TeamMember) => {
    if (member.id === currentUser.id || member.role === "CLIENT") return;
    setActivePeer(member);
    setDirectoryFilter("All");
    setMobileDirectoryOpen(false);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/chat?dm=${member.id}`);
  };

  const clearChat = async () => {
    if (currentUser.role !== "ADMIN") return;
    if (!window.confirm("Clear the entire Team Chat history for everyone? This cannot be undone.")) return;
    try {
      const response = await apiFetch("/api/messages/clear", { method: "DELETE" });
      const raw = await response.text();
      const result = raw.trim() ? JSON.parse(raw) as { error?: string } : {};
      if (!response.ok) throw new Error(result.error ?? "Unable to clear Team Chat.");
      setMessages([]);
      setNextCursor(null);
      setHiddenMessageIds([]);
      window.localStorage.removeItem(hiddenStorageKey);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to clear Team Chat.");
    }
  };

  const clearPrivateChatForMe = async () => {
    if (!activePeer) return;
    if (!window.confirm(`Clear your conversation with ${activePeer.name} for you only? ${activePeer.name} will still keep the messages.`)) return;
    try {
      const response = await apiFetch("/api/messages/clear-for-me", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ peerId: activePeer.id }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to clear this conversation for you.");
      setMessages([]);
      setNextCursor(null);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to clear this conversation for you.");
    }
  };


  const openSmartMessageMenu = (messageId: number, rect: DOMRect) => {
    if (openMenuId === messageId) {
      setOpenMenuId(null);
      setSmartMenuPosition(null);
      return;
    }
    const vv = window.visualViewport;
    const viewportTop = vv?.offsetTop ?? 0;
    const viewportLeft = vv?.offsetLeft ?? 0;
    const viewportHeight = vv?.height ?? window.innerHeight;
    const viewportWidth = vv?.width ?? window.innerWidth;
    const edge = 12;
    const gap = 8;
    const menuWidth = Math.min(216, viewportWidth - edge * 2);
    const menuHeight = 210;
    const visibleBottom = viewportTop + viewportHeight;
    const visibleRight = viewportLeft + viewportWidth;
    const spaceBelow = visibleBottom - rect.bottom;
    const spaceAbove = rect.top - viewportTop;
    const placement = spaceBelow < menuHeight + gap && spaceAbove > spaceBelow ? "above" : "below";

    let top = placement === "above"
      ? rect.top - menuHeight - gap
      : rect.bottom + gap;
    let left = rect.right - menuWidth;

    left = Math.max(viewportLeft + edge, Math.min(left, visibleRight - menuWidth - edge));
    top = Math.max(viewportTop + edge, Math.min(top, visibleBottom - menuHeight - edge));

    setOpenMenuId(messageId);
    setReactionMenuId(null);
    setSmartMenuPosition({ top, left, placement, width: menuWidth });
  };

  useEffect(() => {
    if (!openMenuId) return;

    const closeMenu = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-chat-actions]")) return;
      setOpenMenuId(null);
      setReactionMenuId(null);
      setSmartMenuPosition(null);
    };

    document.addEventListener("pointerdown", closeMenu);
    return () => document.removeEventListener("pointerdown", closeMenu);
  }, [openMenuId]);

  useEffect(() => {
    const viewport = window.visualViewport;
    let frame = 0;

    const updateVisualViewport = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const shell = document.querySelector<HTMLElement>(".chat-workspace-v43");
        const viewportHeight = Math.round(viewport?.height ?? window.innerHeight);
        const viewportTop = Math.round(viewport?.offsetTop ?? 0);
        const shellTop = shell?.getBoundingClientRect().top ?? 0;
        const topInsideVisibleViewport = Math.max(0, shellTop - viewportTop);
        const availableHeight = Math.max(260, viewportHeight - topInsideVisibleViewport);

        document.documentElement.style.setProperty("--chat-v43-height", `${availableHeight}px`);

        // Floating coordinates are no longer valid once iOS resizes the visual viewport.
        setOpenMenuId(current => current === null ? current : null);
        setReactionMenuId(current => current === null ? current : null);
        setSmartMenuPosition(current => current === null ? current : null);
      });
    };

    updateVisualViewport();
    viewport?.addEventListener("resize", updateVisualViewport, { passive: true });
    window.addEventListener("orientationchange", updateVisualViewport, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", updateVisualViewport);
      window.removeEventListener("orientationchange", updateVisualViewport);
      document.documentElement.style.removeProperty("--chat-v43-height");
    };
  }, []);

  return <>
    <PageHead eyebrow="Communicate and collaborate with your team in real-time." title="Team Chat" />
    <div className="chat-mobile-conversation-bar">
      <button
        type="button"
        className="chat-mobile-conversation-button"
        onClick={() => setMobileDirectoryOpen(true)}
        aria-expanded={mobileDirectoryOpen}
        aria-controls="team-chat-directory"
      >
        <UsersRound />
        <span>Conversations</span>
      </button>
      <div className="chat-mobile-active-conversation">
        {activePeer ? <ChatMemberAvatar src={activePeer.avatarUrl} name={activePeer.name} /> : <i><MessageCircle /></i>}
        <span><b>{activePeer?.name ?? "Amana Digital Team"}</b><small>{activePeer ? "Private message" : "Group chat"}</small></span>
      </div>
    </div>
    {mobileDirectoryOpen && <button type="button" className="chat-directory-backdrop" aria-label="Close conversations" onClick={() => setMobileDirectoryOpen(false)} />}
    <div className="chat-workspace chat-workspace-v43">
      <aside id="team-chat-directory" className={`chat-directory${mobileDirectoryOpen ? " mobile-open" : ""}`}>
        <div className="chat-directory-mobile-header"><div><MessageCircle /><span><b>Conversations</b><small>Team & private messages</small></span></div><button type="button" onClick={() => setMobileDirectoryOpen(false)} aria-label="Close conversations"><X /></button></div>
        <div className="chat-directory-search"><Search /><input value={directoryQuery} onChange={event => setDirectoryQuery(event.target.value)} placeholder="Search conversations…" aria-label="Search team members" /></div>
        <div className="chat-directory-tabs">{(["All", "Unread", "Mentions"] as const).map(item => <button className={directoryFilter === item ? "active" : ""} key={item} onClick={() => setDirectoryFilter(item)}>{item}</button>)}</div>
        <nav aria-label="Team chat channel">
          <button className={!activePeer ? "active" : ""} type="button" onClick={openGroupConversation}><span className="chat-channel-icon"><MessageCircle /></span><span><b>Amana Digital Team</b><small>{!activePeer && messages.at(-1) ? `${messages.at(-1)?.senderName ?? "Team"}: ${messages.at(-1)?.deletedAt ? "Message deleted" : messages.at(-1)?.content || "Attachment"}` : "Public group channel"}</small></span></button>
        </nav>
        <div className="chat-members">
          <span>MEMBERS · {team.filter(member => member.role !== "CLIENT").length}</span>
          {team.filter(member => member.role !== "CLIENT" && member.id !== currentUser.id && `${member.name} ${member.role}`.toLowerCase().includes(directoryQuery.trim().toLowerCase())).slice(0, showAllMembers ? undefined : 6).map(member => <button type="button" className={`chat-member-row${activePeer?.id === member.id ? " active" : ""}`} key={member.id} onClick={() => openPrivateConversation(member)}><ChatMemberAvatar src={member.avatarUrl} name={member.name} /><span><b>{member.name}</b><small>{member.role.replaceAll("_", " ")}</small></span><em className={(member.presenceStatus ?? "Offline").toLowerCase()} /></button>)}
          <button className="chat-view-members" type="button" aria-expanded={showAllMembers} onClick={() => { setDirectoryQuery(""); setDirectoryFilter("All"); setShowAllMembers(value => !value); }}>{showAllMembers ? "Show fewer members" : "View all members"}</button>
        </div>
      </aside>
      <section className="chat-card chat-card-v46">
      <header className="chat-header"><div>{activePeer ? <ChatMemberAvatar src={activePeer.avatarUrl} name={activePeer.name} className="chat-header-avatar" /> : <span className="chat-channel-icon"><MessageCircle /></span>}<div><div className="chat-title-row"><h2>{activePeer?.name ?? "Amana Digital Team"}</h2><span className="chat-build-badge">v49</span></div><p>{activePeer ? `Private conversation · ${activePeer.role.replaceAll("_", " ")}` : "One shared agency channel"}</p></div></div><div className="chat-header-actions">
        <span className="chat-live"><i />{activePeer ? "Direct message" : "Shared channel"}</span>
        {activePeer && <button type="button" className="chat-clear-action" onClick={() => void clearPrivateChatForMe()} title="Hide this private conversation from your account only"><Trash2 /><span>Clear Chat</span></button>}
        {!activePeer && currentUser.role === "ADMIN" && <button type="button" className="chat-clear-action" onClick={() => void clearChat()}><Trash2 /><span>Clear Chat</span></button>}
      </div></header>
      {actionNotice && <div className="chat-action-toast" role="status">{actionNotice}</div>}
      <div className="chat-messages" ref={listRef} aria-live="polite">
        {nextCursor && <button className="chat-load-more" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? "Loading…" : "Load earlier messages"}</button>}
        {loading && <div className="chat-empty">Loading the conversation…</div>}
        {!loading && !visibleMessages.length && <div className="chat-empty"><MessageCircle /><h3>Start the conversation</h3><p>{activePeer ? `Messages here are private between you and ${activePeer.name}.` : "Messages sent here are visible to every Amana Digital team member."}</p></div>}
        {visibleMessages.map((message, index) => {
          const own = message.senderId === currentUser.id;
          const grouped = index > 0 && visibleMessages[index - 1].senderId === message.senderId;
          const initials = (message.senderName || "Team member").split(" ").map(part => part[0]).join("").slice(0, 2);
          return <article
            className={`chat-message${own ? " own" : ""}${grouped ? " grouped" : ""}${message.deletedAt ? " deleted" : ""}`}
            key={message.id}
            data-message-id={message.id}
            onPointerDown={() => {
              if (message.deletedAt) return;
              longPressTimer.current = window.setTimeout(() => setOpenMenuId(message.id), 550);
            }}
            onPointerUp={() => {
              if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
            }}
            onPointerLeave={() => {
              if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
            }}
          >
            <div className="chat-message-body">
              {!grouped && <header><b>{own ? "You" : message.senderName}</b><time dateTime={new Date(message.createdAt).toISOString()}>{relativeMessageTime(message.createdAt)}</time></header>}
              <div
                className="chat-bubble"
                onClick={(event) => {
                  if (message.deletedAt) return;
                  const target = event.target as HTMLElement;
                  if (target.closest("button,a,input,textarea,audio")) return;
                  if (window.matchMedia("(hover: none), (pointer: coarse)").matches) {
                    event.stopPropagation();
                    openSmartMessageMenu(message.id, event.currentTarget.getBoundingClientRect());
                  }
                }}
              >
                {message.deletedAt ? <p className="chat-deleted-copy">This message was deleted</p> : <>
                  {message.forwardedFrom && <div className="chat-forwarded-label"><Forward /><span>Forwarded</span></div>}
                  {message.replyPreview && !hiddenMessageIds.includes(message.replyPreview.id) && <button type="button" className="chat-reply-quote" onClick={() => document.querySelector(`[data-message-id="${message.replyPreview?.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })}><span>{message.replyPreview.deletedAt ? "Original message unavailable" : message.replyPreview.senderName}</span><p>{message.replyPreview.deletedAt ? "This message was deleted" : message.replyPreview.content || message.replyPreview.attachmentName || "Attachment"}</p></button>}
                  {message.content && <p>{message.content}</p>}
                  {message.attachmentUrl && message.attachmentType === "image" && <a className="chat-image" href={message.attachmentUrl} target="_blank" rel="noreferrer"><img src={message.attachmentUrl} alt={message.attachmentName ?? "Chat attachment"} /></a>}
                  {message.attachmentUrl && message.attachmentType === "audio" && <ChatAudioPlayer message={message} own={own} />}
                  {message.attachmentUrl && message.attachmentType === "file" && <a className="chat-file" href={message.attachmentUrl} download={message.attachmentName ?? undefined}><FileText /><span><b>{message.attachmentName}</b><small>{formatChatSize(message.attachmentSize ?? 0)}</small></span><Download /></a>}
                </>}
                {!message.deletedAt && <div data-chat-actions className={`chat-message-menu${openMenuId === message.id ? " open" : ""}`} onPointerDown={event => event.stopPropagation()}>
                  <button
                    type="button"
                    className="chat-message-action-trigger"
                    aria-label="Message actions"
                    aria-expanded={openMenuId === message.id}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      openSmartMessageMenu(message.id, event.currentTarget.getBoundingClientRect());
                    }}
                  >
                    <ChevronDown />
                  </button>
                  {openMenuId === message.id && smartMenuPosition && typeof document !== "undefined" && createPortal(
                    <div
                      data-chat-actions
                      className={`chat-floating-menu-v43${own ? " own" : ""}`}
                      data-placement={smartMenuPosition.placement}
                      style={{
                        "--chat-menu-top": `${smartMenuPosition.top}px`,
                        "--chat-menu-left": `${smartMenuPosition.left}px`,
                      } as React.CSSProperties}
                      role="menu"
                      onClick={event => event.stopPropagation()}
                    >
                      <button type="button" onClick={() => { replyToMessage(message); setOpenMenuId(null); }}><Reply />Reply</button>
                      <button type="button" onClick={() => { void copyMessage(message); setOpenMenuId(null); }}><Copy />Copy</button>
                      <button type="button" onClick={() => setReactionMenuId(value => value === message.id ? null : message.id)}><Smile />React</button>
                      {reactionMenuId === message.id && (
                        <div className="chat-reaction-picker-inline" aria-label="Choose a reaction">
                          {["👍", "❤️", "😂", "🎉", "👀", "🙏"].map(emoji => (
                            <button
                              type="button"
                              key={emoji}
                              onClick={() => {
                                void toggleReaction(message, emoji);
                                setReactionMenuId(null);
                                setOpenMenuId(null);
                              }}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                      <button type="button" onClick={() => { beginForward(message); setOpenMenuId(null); }}><Forward />Forward</button>
                      <div className="chat-message-menu-separator" />
                      <button type="button" className="danger" onClick={() => { hideMessageForMe(message.id); setOpenMenuId(null); }}><Trash2 />Delete for me</button>
                      {message.senderId === currentUser.id && (
                        <button type="button" className="danger" onClick={() => { void deleteMessage(message); setOpenMenuId(null); }}><Trash2 />Delete for everyone</button>
                      )}
                    </div>,
                    document.body
                  )}
                </div>}
              </div>
              {!!message.reactions?.length && <div className={`chat-reaction-summary${own ? " own" : ""}`}>{message.reactions.map(reaction => <button type="button" className={reaction.reactedByMe ? "active" : ""} key={reaction.emoji} onClick={() => void toggleReaction(message, reaction.emoji)}><span>{reaction.emoji}</span><b>{reaction.count}</b></button>)}</div>}
            </div>
          </article>;
        })}
      </div>
      <form className="chat-composer" onSubmit={sendMessage}>
        {replyingTo && <div className="chat-composer-reply"><Reply /><span><b>Replying to {replyingTo.senderId === currentUser.id ? "yourself" : replyingTo.senderName}</b><small>{replyingTo.content || replyingTo.attachmentName || "Attachment"}</small></span><button type="button" onClick={() => setReplyingTo(null)} aria-label="Cancel reply"><X /></button></div>}
        {attachment && <div className="chat-attachment-preview">
          {attachment.type.startsWith("image/") && attachmentPreview ? <img src={attachmentPreview} alt="" /> : attachment.type.startsWith("audio/") && attachmentPreview ? <audio controls src={attachmentPreview} /> : <FileText />}
          <span><b>{attachment.name}</b><small>{formatChatSize(attachment.size)}</small></span>
          <button type="button" onClick={() => chooseAttachment(null)} aria-label="Remove attachment"><X /></button>
          {sending && uploadProgress > 0 && <progress value={uploadProgress} max="100" />}
        </div>}
        {recording && <div className="chat-recording"><i /><b>Recording {Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, "0")}</b><button type="button" onClick={() => stopRecording(true)}>Cancel</button><button type="button" onClick={() => stopRecording(false)}>Stop</button></div>}
        <div className="chat-input-row">
          <input ref={fileInputRef} hidden type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.svg,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.webm,.ogg,.mp3,.m4a,.wav,image/*,audio/*" onChange={event => chooseAttachment(event.target.files?.[0] ?? null)} />
          <button type="button" className="chat-tool" onClick={() => fileInputRef.current?.click()} disabled={sending || recording} aria-label="Add content"><Plus /></button>
          <button ref={emojiButtonRef} type="button" className={`chat-tool${emojiPickerOpen ? " active" : ""}`} onClick={toggleEmojiPicker} disabled={sending || recording} aria-label="Choose an emoji" aria-expanded={emojiPickerOpen} aria-haspopup="dialog"><Smile /></button>
          <button type="button" className="chat-tool" onClick={() => fileInputRef.current?.click()} disabled={sending || recording} aria-label="Attach a file"><Paperclip /></button>
          <div className="chat-media-picker">
            <input ref={imageInputRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => {
              chooseAttachment(event.currentTarget.files?.[0] ?? null);
              event.currentTarget.value = "";
              setMediaMenuOpen(false);
            }} />
            <input ref={cameraInputRef} hidden type="file" accept="image/*" capture="environment" onChange={event => {
              chooseAttachment(event.currentTarget.files?.[0] ?? null);
              event.currentTarget.value = "";
              setMediaMenuOpen(false);
            }} />
            <button type="button" className="chat-tool" onClick={() => setMediaMenuOpen(open => !open)} disabled={sending || recording} aria-label="Add a photo" aria-expanded={mediaMenuOpen}><Camera /></button>
            {mediaMenuOpen && <div className="chat-media-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => imageInputRef.current?.click()}><Image />Choose image</button>
              <button type="button" role="menuitem" onClick={() => void startCamera()}><Camera />Take photo</button>
            </div>}
          </div>
          <textarea ref={messageInputRef} style={{ fontSize: 16 }} value={draft} onChange={event => setDraft(event.target.value)} name="content" maxLength={2000} rows={1} aria-label={activePeer ? `Message ${activePeer.name}` : "Message the team"} placeholder={activePeer ? `Message ${activePeer.name}…` : "Message the team…"} onKeyDown={event => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
          }} />
          {!draft.trim() && !attachment ? <button type="button" className="chat-tool microphone" onClick={() => recording ? stopRecording(false) : void startRecording()} disabled={sending} aria-label={recording ? "Stop recording" : "Record a voice message"}><Mic /></button> : <button className="primary" disabled={sending || recording} aria-label="Send message"><Send />{sending ? `${uploadProgress ? `Uploading ${uploadProgress}%` : "Sending…"} ` : "Send"}</button>}
        </div>
        <small>Enter to send · Shift + Enter for a new line</small>
        {error && <p role="alert">{error}</p>}
      </form>
      </section>
    </div>
    {cameraOpen && <div className="chat-camera-backdrop" role="dialog" aria-modal="true" aria-labelledby="chat-camera-title">
      <section className="chat-camera-dialog">
        <header><div><Camera /><h2 id="chat-camera-title">Take a photo</h2></div><button type="button" onClick={closeCamera} aria-label="Close camera"><X /></button></header>
        <video ref={cameraVideoRef} autoPlay playsInline muted />
        <footer><button type="button" className="secondary" onClick={closeCamera}>Cancel</button><button type="button" className="primary" onClick={captureCameraPhoto}><Camera />Capture photo</button></footer>
      </section>
    </div>}
    {forwardingMessage && typeof document !== "undefined" && createPortal(<div className="chat-forward-backdrop" role="presentation" onClick={() => setForwardingMessage(null)}><div className="chat-forward-modal" role="dialog" aria-modal="true" aria-labelledby="forward-title" onClick={event => event.stopPropagation()}><header><div><Forward /><span><b id="forward-title">Forward message</b><small>Choose a conversation</small></span></div><button type="button" onClick={() => setForwardingMessage(null)} aria-label="Close"><X /></button></header><div className="chat-forward-preview"><small>{forwardingMessage.senderName}</small><p>{forwardingMessage.content || forwardingMessage.attachmentName || "Attachment"}</p></div><div className="chat-forward-targets"><button type="button" onClick={() => void forwardMessageTo(null)}><span className="chat-channel-icon"><MessageCircle /></span><span><b>Amana Digital Team</b><small>Group conversation</small></span><Forward /></button>{team.filter(member => member.role !== "CLIENT" && member.id !== currentUser.id).map(member => <button type="button" key={member.id} onClick={() => void forwardMessageTo(member.id)}><ChatMemberAvatar src={member.avatarUrl} name={member.name} /><span><b>{member.name}</b><small>{member.role.replaceAll("_", " ")}</small></span><Forward /></button>)}</div></div></div>, document.body)}
    {emojiPickerOpen && typeof document !== "undefined" && createPortal(<div ref={emojiPickerRef} className="chat-emoji-picker" role="dialog" aria-label="Emoji picker" style={{ left: emojiPickerPosition.left, top: emojiPickerPosition.top }}>
      <div className="chat-emoji-reactions" aria-label="Quick reactions">{["❤️", "😂", "😮", "😢", "😍", "🔥", "👏", "👍"].map(emoji => <button type="button" key={emoji} onClick={() => insertEmoji(emoji)} aria-label={`Add ${emoji}`}>{emoji}</button>)}</div>
      <EmojiPicker onEmojiClick={(emojiData: EmojiClickData) => insertEmoji(emojiData.emoji)} theme={document.querySelector(".app.dark") ? Theme.DARK : Theme.LIGHT} lazyLoadEmojis searchPlaceHolder="Search emojis" previewConfig={{ showPreview: false }} width="100%" height="100%" />
    </div>, document.body)}
  </>;
}

function DashboardReference({ metrics, projects, tasks, currentUser, navigate }: { metrics: Metrics; projects: Project[]; tasks: Task[]; currentUser: TeamMember | null; navigate: (view: View) => void }) {
  const managementView = ["ADMIN", "PROJECT_MANAGER"].includes(currentUser?.role ?? "");
  const experience = roleExperience[currentUser?.role ?? "EMPLOYEE"];
  const statusEntries = Object.entries(metrics.projectStatusCounts ?? {});
  const projectTotal = metrics.totalProjects ?? projects.length;
  const palette = ["#4383f5", "#61c977", "#ffae45", "#cbd3e0", "#8b6be8"];
  const statusDegrees = statusEntries.reduce<{ start: number; end: number; color: string }[]>((segments, [, count], index) => {
    const start = segments.at(-1)?.end ?? 0;
    const end = start + (projectTotal ? Number(count) / projectTotal * 360 : 0);
    return [...segments, { start, end, color: palette[index % palette.length] }];
  }, []);
  const donutBackground = statusDegrees.length ? `conic-gradient(${statusDegrees.map(segment => `${segment.color} ${segment.start}deg ${segment.end}deg`).join(",")})` : "#eef1f6";
  const statuses = ["To Do", "In Progress", "Review", "Done"];
  const taskCounts = statuses.map(status => tasks.filter(task => task.done ? status === "Done" : (task.status || "To Do") === status).length);
  const maxTasks = Math.max(1, ...taskCounts);
  const recentProjects = [...projects].sort((a, b) => b.id - a.id).slice(0, 5);
  const today = new Date().toISOString().slice(0, 10);
  const nextDeadline = [...projects].filter(project => project.due && project.due >= today && project.status !== "Completed").sort((a, b) => a.due.localeCompare(b.due))[0];
  const focusCards = experience.focus === "agency"
    ? [["Agency workload", `${metrics.teamWorkload?.length ?? 0} members`, "Team"], ["Open delivery", `${metrics.pendingTasks} tasks`, "Tasks"], ["Next deadline", nextDeadline?.due || "No deadline", "Projects"]]
    : experience.focus === "client"
      ? [["Client portfolio", `${metrics.totalClients} active records`, managementView ? "Clients" : "Projects"], ["Follow-ups", `${metrics.upcomingEvents?.length ?? 0} scheduled`, "Calendar"], ["Delivery deadlines", `${metrics.upcomingDeadlines?.length ?? 0} upcoming`, "Projects"]]
      : experience.focus === "content"
        ? [["Content assignments", `${metrics.pendingTasks} open tasks`, "Tasks"], ["Publishing schedule", `${metrics.upcomingEvents?.length ?? 0} upcoming`, "Calendar"], ["Active productions", `${metrics.activeProjects} projects`, "Projects"]]
        : [["Today's work", `${metrics.tasksDueToday?.length ?? 0} tasks due`, "Tasks"], ["Assigned projects", `${metrics.totalProjects ?? 0} projects`, "Projects"], ["Next deadline", nextDeadline?.due || "No deadline", "Calendar"]];
  return <>
    <div className="overview-heading"><div><h1>Welcome, {currentUser?.name ?? "team"}</h1><p>{experience.label} · Here&apos;s what needs your attention today.</p></div><button><CalendarDays /> {new Date().toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</button></div>
    <div className="workspace-focus" aria-label="Your workspace focus">{focusCards.map(([label, value, target]) => <button key={label} onClick={() => navigate(target as View)}><span>{label}</span><strong>{value}</strong><small>Open {String(target).toLowerCase()} →</small></button>)}</div>
    <div className="overview-kpis">
      {[
        [managementView ? "Total Clients" : "Assigned Clients", metrics.totalClients, managementView ? "All client records" : "Linked to your projects", managementView ? "clients" : "active", <UsersRound key="clients" />],
        ["Projects in Progress", metrics.activeProjects, "Status: In Progress", "active", <FolderPlus key="active" />],
        ["Completed Projects", metrics.completedProjects ?? 0, "Delivered successfully", "completed", <ClipboardCheck key="completed" />],
        ["Pending Tasks", metrics.pendingTasks, "Requires attention", "pending", <Activity key="pending" />],
      ].map(([label,value,meta,tone,icon]) => <button className={`overview-kpi ${tone}`} key={String(label)} onClick={()=>navigate(tone==="clients"?"Clients":tone==="pending"?"Tasks":"Projects")}><i>{icon}</i><div><span>{label}</span><strong>{value}</strong><small>{meta}</small></div></button>)}
    </div>
    <div className="overview-grid">
      <section className="overview-card project-overview-card"><header><div><h3>Projects Overview</h3><p>Distribution across delivery stages</p></div><button onClick={()=>navigate("Projects")}>View all</button></header><div className="overview-project-chart"><div className="overview-donut" style={{background:donutBackground}}><div><b>{projectTotal}</b><span>Total Projects</span></div></div><div className="overview-legend">{statusEntries.map(([status,count],index)=><p key={status}><i style={{background:palette[index%palette.length]}}/><span>{status}</span><b>{count} <em>({projectTotal?Math.round(Number(count)/projectTotal*100):0}%)</em></b></p>)}</div></div></section>
      <section className="overview-card recent-projects"><header><div><h3>Recent Projects</h3><p>Latest delivery activity</p></div><button onClick={()=>navigate("Projects")}>View all</button></header><div>{recentProjects.map(project=><button key={project.id} onClick={()=>navigate("Projects")}><i style={{background:project.color}}/><span><b>{project.title}</b><small>{project.client}</small></span><em className={project.status.toLowerCase().replaceAll(" ","-")}>{project.status}</em><small>Due: {project.due}</small><span className="mini-avatar">{project.owner.split(" ").map(part=>part[0]).join("").slice(0,2)}</span></button>)}</div></section>
      <section className="overview-card tasks-overview"><header><div><h3>Tasks Overview</h3><p>Work distribution by status</p></div><button onClick={()=>navigate("Tasks")}>View all tasks</button></header><div className="overview-bars">{statuses.map((status,index)=><article key={status}><b>{taskCounts[index]}</b><div><span style={{height:`${Math.max(8,taskCounts[index]/maxTasks*100)}%`}} className={`tone-${index}`}/></div><small>{status}</small></article>)}</div></section>
      <section className="overview-card recent-conversations"><header><div><h3>Recent Activity</h3><p>Latest workspace updates</p></div><button onClick={()=>navigate("Chat")}>Team chat</button></header><div>{metrics.recentActivity?.slice(0,5).map((item,index)=><article key={item.id}><span className={`tone-${index%4}`}>{(item.userName || "A").slice(0,1)}</span><div><b>{item.userName || "Team member"}</b><p>{item.action.replaceAll("_"," ")} · {item.entityType}</p></div><small>{new Date(item.createdAt).toLocaleDateString()}</small></article>)}</div></section>
    </div>
  </>;
}

function AnimatedCounter({ value }: { value: number }) {
  const target = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const [display, setDisplay] = useState(0);
  const previous = useRef(0);

  useEffect(() => {
    const startValue = previous.current;
    previous.current = target;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = window.requestAnimationFrame(() => setDisplay(target));
      return () => window.cancelAnimationFrame(frame);
    }
    const duration = 1_050;
    const startedAt = performance.now();
    let frame = 0;
    const update = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      setDisplay(Math.round(startValue + (target - startValue) * eased));
      if (progress < 1) frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  return <span className="premium-counter" aria-label={String(target)}>{display.toLocaleString()}</span>;
}

function DashboardPremium({ metrics, projects, tasks, currentUser, navigate }: { metrics: Metrics; projects: Project[]; tasks: Task[]; currentUser: TeamMember | null; navigate: (view: View) => void }) {
  const safeProjects = Array.isArray(projects) ? projects : [];
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const metricDeadlines = Array.isArray(metrics?.upcomingDeadlines) ? metrics.upcomingDeadlines : [];
  const metricTasks = Array.isArray(metrics?.tasksDueToday) ? metrics.tasksDueToday : [];
  const metricEvents = Array.isArray(metrics?.upcomingEvents) ? metrics.upcomingEvents : [];
  const [chartPeriod, setChartPeriod] = useState<"This Month" | "Last 6 months">("Last 6 months");
  const now = new Date();
  const dateLabel = now.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "long", year: "numeric" });
  const statuses = ["Completed", "In Progress", "Not Started", "Review", "Waiting For Client"];
  const statusColors = ["#20d69b", "#3184ff", "#8796b0", "#8b5cf6", "#f59e42"];
  const statusCounts = statuses.map(status => Number(metrics.projectStatusCounts?.[status] ?? projects.filter(project => project.status === status).length));
  const projectActivity = (metrics.recentActivity ?? []).filter(item => item.entityType === "projects");
  const months = Array.from({ length: 6 }, (_, offset) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + offset, 1);
    const count = projectActivity.filter(item => { const created = new Date(item.createdAt); return created.getFullYear() === date.getFullYear() && created.getMonth() === date.getMonth(); }).length;
    return { label: date.toLocaleDateString("en", { month: "short" }), count };
  });
  const cumulative = months.map((item, index) => months.slice(0, index + 1).reduce((sum, month) => sum + month.count, 0) || Math.max(0, projects.length - (months.length - index - 1)));
  const trendStart = chartPeriod === "This Month" ? months.length - 1 : 0;
  const trendData = months.slice(trendStart).map((month, index) => ({ ...month, value: cumulative[trendStart + index] }));
  const chartMax = Math.max(1, ...trendData.map(item => item.value));
  const chartPointData = trendData.map((item, index) => ({ ...item, x: trendData.length === 1 ? 50 : index / (trendData.length - 1) * 100, y: 96 - item.value / chartMax * 76 }));
  const chartPoints = chartPointData.map(point => `${point.x},${point.y}`).join(" ");
  const activeProjects = safeProjects.filter(project => project?.status !== "Completed").slice(0, 4);
  const todayTasks = (metricTasks.length ? metricTasks : safeTasks.filter(task => task && !task.done)).slice(0, 4);
  const deadlines = (metricDeadlines.length ? metricDeadlines : safeProjects.filter(project => project?.due && project.status !== "Completed")).slice(0, 4);
  const events = metricEvents.slice(0, 3);
  const eventDays = new Set(events.map(event => new Date(event.startsAt).getDate()));
  const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const dueInDays = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) ? Math.max(0, Math.ceil((+new Date(`${date}T23:59:59`) - +now) / 86_400_000)) : null;
  return <div className="premium-overview">
    <header className="premium-overview-head"><div><h1>Welcome back, <span>{currentUser?.name ?? "Team"}</span> 👋</h1><p>Here&apos;s what needs your attention today. Let&apos;s make it productive!</p></div><button onClick={() => navigate("Calendar")}><CalendarDays />{dateLabel}</button></header>
    <section className="premium-overview-kpis">
      {[
        { label: "Active Clients", value: metrics.totalClients, meta: `↑ ${metrics.conversionRate ?? 0}% conversion`, tone: "clients", icon: <UsersRound /> },
        { label: "Projects in Progress", value: metrics.activeProjects, meta: "Live delivery", tone: "projects", icon: <FolderPlus /> },
        { label: "Pending Tasks", value: metrics.pendingTasks, meta: "Requires attention", tone: "tasks", icon: <ClipboardCheck /> },
        { label: "Completed Projects", value: metrics.completedProjects ?? 0, meta: "Delivered successfully", tone: "completed", icon: <Activity /> },
      ].map(item => <button key={item.label} className={`premium-kpi ${item.tone}`} data-chart-tooltip={`${item.label}: ${item.value} — ${item.meta}`} aria-label={`${item.label}: ${item.value}. ${item.meta}`} onClick={() => navigate(item.tone === "clients" ? "Clients" : item.tone === "tasks" ? "Tasks" : "Projects")}><div><strong><AnimatedCounter value={item.value} /></strong><span>{item.label}</span><small>{item.meta}</small></div><i>{item.icon}</i></button>)}
    </section>
    <section className="premium-overview-grid top">
      <article className="premium-panel project-trend"><header><h2>Projects Overview</h2><select aria-label="Project chart period" value={chartPeriod} onChange={event => setChartPeriod(event.target.value as "This Month" | "Last 6 months")}><option>This Month</option><option>Last 6 months</option></select></header><div className="premium-line-chart"><svg key={chartPeriod} viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Monthly project trend"><defs><linearGradient id="premium-project-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5046ef" stopOpacity=".58"/><stop offset="1" stopColor="#19d3c4" stopOpacity=".03"/></linearGradient></defs><polygon className="premium-chart-area" points={`0,100 ${chartPoints} 100,100`} fill="url(#premium-project-area)"/><polyline className="premium-chart-line" pathLength="1" points={chartPoints} fill="none" stroke="#40bff4" strokeWidth="1.2" vectorEffect="non-scaling-stroke"/></svg><div key={`points-${chartPeriod}`} className="premium-chart-points">{chartPointData.map((point, index) => <button key={point.label} style={{ left: `${point.x}%`, top: `${point.y}%`, "--point-delay": `${420 + index * 115}ms` } as CSSProperties} data-chart-tooltip={`${point.label}: ${point.value} total projects`} aria-label={`${point.label}: ${point.value} total projects`} onClick={() => navigate("Projects")} />)}</div><div className="premium-chart-months">{trendData.map(item => <span key={item.label}>{item.label}</span>)}</div></div><div className="premium-status-row">{statuses.map((status, index) => <button type="button" key={status} data-chart-tooltip={`${status}: ${statusCounts[index]} projects (${projects.length ? Math.round(statusCounts[index] / projects.length * 100) : 0}%)`} style={{ "--status-color": statusColors[index] } as CSSProperties} onClick={() => navigate("Projects")}><span>{status}</span><strong>{statusCounts[index]}</strong><small>{projects.length ? Math.round(statusCounts[index] / projects.length * 100) : 0}%</small></button>)}</div></article>
      <article className="premium-panel premium-pipeline"><header><h2>Project Pipeline</h2><button onClick={() => navigate("Projects")}>View all →</button></header><div>{activeProjects.map(project => { const client = project.client ?? "Unknown client"; return <button key={project.id} data-chart-tooltip={`${project.title ?? "Untitled project"}: ${project.progress ?? 0}% complete — ${project.status ?? "Not Started"}`} onClick={() => navigate("Projects")}><i style={{ background: project.color ?? "#4f7cff" }}>{client.slice(0, 1)}</i><span><b>{project.title ?? "Untitled project"}</b><small>{client}</small><progress value={project.progress ?? 0} max="100" /></span><em>{project.status ?? "Not Started"}</em><strong>{project.progress ?? 0}%</strong></button>; })}{!activeProjects.length && <p className="empty">No active projects.</p>}</div></article>
    </section>
    <section className="premium-overview-grid middle">
      <article className="premium-panel premium-tasks"><header><h2>Today&apos;s Tasks</h2><button onClick={() => navigate("Tasks")}>＋ Add Task</button></header><div>{todayTasks.map(task => <button key={task.id} onClick={() => navigate("Tasks")}><i className={task.done ? "done" : ""}>{task.done ? "✓" : ""}</i><span><b>{task.title}</b><small>{projects.find(project => project.id === task.projectId)?.title ?? task.assignee}</small></span><em className={task.done ? "done" : task.priority.toLowerCase()}>{task.done ? "Done" : task.priority}</em><time>{task.due || "Today"}</time></button>)}</div><footer><button onClick={() => navigate("Tasks")}>See all tasks →</button></footer></article>
      <article className="premium-panel premium-deadlines"><header><h2>Upcoming Deadlines</h2><button onClick={() => navigate("Calendar")}>View calendar →</button></header><div>{deadlines.map(project => { const raw = project as Project & { name?: string; deadline?: string | null }; const due = typeof raw.due === "string" ? raw.due : typeof raw.deadline === "string" ? raw.deadline : ""; const title = raw.title ?? raw.name ?? "Untitled project"; const client = raw.client ?? "Unknown client"; const date = /^\d{4}-\d{2}-\d{2}$/.test(due) ? new Date(`${due}T12:00:00`) : null; const days = dueInDays(due); return <button key={raw.id} onClick={() => navigate("Projects")}><i><small>{date?.toLocaleDateString("en", { month: "short" }) ?? "DUE"}</small><b>{date?.getDate() ?? (due ? due.slice(0, 3) : "—")}</b></i><span><b>{title}</b><small>{client}</small></span><em>{days == null ? (due || "No date") : days === 0 ? "Today" : `In ${days} days`}</em></button>; })}</div></article>
    </section>
    <section className="premium-overview-grid bottom">
      <article className="premium-panel premium-activity"><header><h2>Recent Activity</h2><span><i/>Live</span></header><div>{(metrics.recentActivity ?? []).slice(0, 5).map((item, index) => <article key={item.id}><i className={`tone-${index % 4}`}><Activity /></i><span><b>{item.userName ?? "Team member"}</b> {item.action.replaceAll("_", " ")} <small>{item.entityType}</small><time>{relativeMessageTime(item.createdAt)}</time></span></article>)}</div></article>
      <article className="premium-panel premium-agenda"><header><h2>{now.toLocaleDateString("en", { month: "long", year: "numeric" })}</h2><button onClick={() => navigate("Calendar")}>Today</button></header><div className="premium-mini-calendar"><div>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day => <b key={day}>{day.slice(0, 2)}</b>)}</div><div>{Array.from({ length: firstDay }, (_, index) => <span key={`empty-${index}`} />)}{Array.from({ length: monthDays }, (_, index) => { const day = index + 1; return <button className={`${day === now.getDate() ? "today" : ""}${eventDays.has(day) ? " event" : ""}`} key={day} onClick={() => navigate("Calendar")}>{day}</button>; })}</div></div><div className="premium-agenda-list">{events.map(event => <button key={event.id} onClick={() => navigate("Calendar")}><time>{new Date(event.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time><i/><span><b>{event.title}</b><small>{event.location || event.type}</small></span><em>Online</em></button>)}{!events.length && <p className="empty">No upcoming events.</p>}</div></article>
    </section>
  </div>;
}

function Dashboard({ metrics, projects, currentUser, navigate, exportReport, setDialog }: { metrics: Metrics; projects: Project[]; currentUser: TeamMember | null; navigate: (view: View) => void; exportReport: () => void; setDialog: (dialog: DialogState) => void }) {
  return <><PageHead eyebrow="VISIBILITY. TRUST. GROWTH." title={`Welcome back, ${currentUser?.name ?? "team"}`}><button className="secondary" onClick={exportReport}>⇩ Export report</button>{["ADMIN","PROJECT_MANAGER"].includes(currentUser?.role ?? "") && <button className="primary" onClick={() => navigate("Clients")}>＋ Add client</button>}</PageHead>
    <div className="stats dashboard-stats">
      {[["Total Projects",String(metrics.totalProjects ?? 0),"All project statuses","◇","blue","Projects"],["Active Projects",String(metrics.activeProjects),"Status: In Progress","◇","violet","Projects"],["Completed",String(metrics.completedProjects ?? 0),"Status: Completed","✓","green","Projects"],["Delayed",String(metrics.delayedProjects ?? 0),"Past deadline","!","orange","Projects"],["Pending Tasks",String(metrics.pendingTasks),"Not completed","⌁","orange","Tasks"],["Revenue",`${(metrics.revenue/100).toLocaleString()} MAD`,"Paid invoices","✓","green","Projects"]].map(x => <button className="stat" key={x[0]} onClick={() => navigate(x[5] as View)}><div className={`stat-icon ${x[4]}`}>{x[3]}</div><span>{x[0]}<i>→</i></span><strong>{x[1]}</strong><small className={x[4] === "orange" ? "warn" : ""}>{x[2]}</small></button>)}
    </div>
    <div className="dashboard-grid">
      <div className="card activity"><CardTitle title="Upcoming deadlines" sub="Due in the next seven days" action="View projects →" onAction={() => navigate("Projects")} />{metrics.upcomingDeadlines?.length ? metrics.upcomingDeadlines.map(project => <div className="activity-row" key={project.id}><i className="blue">◇</i><div><p>{project.title}</p><b>{project.client ?? project.status}</b><small>{project.due}</small></div></div>) : <p>No upcoming deadlines</p>}</div>
      <div className="card activity"><CardTitle title="Tasks due today" sub="Open work requiring attention" action="View tasks →" onAction={() => navigate("Tasks")} />{metrics.tasksDueToday?.length ? metrics.tasksDueToday.map(task => <div className="activity-row" key={task.id}><i className="orange">✓</i><div><p>{task.title}</p><b>{task.assignee}</b><small>{task.priority}</small></div></div>) : <p>No tasks due today</p>}</div>
      <div className="card workload"><CardTitle title="Team workload" sub="Assigned hours versus capacity" action="Open →" onAction={() => navigate(currentUser?.role === "ADMIN" ? "Team" : "Tasks")} /><div className="legend">{metrics.teamWorkload?.slice(0, 6).map(item => <p key={item.userId} title={`${item.assignedTasks} tasks · ${item.completedHours}h completed · ${item.remainingHours}h remaining`}><span>{item.name} · {item.loadStatus}</span><progress value={Math.min(item.utilization, 100)} max="100" /><b>{item.utilization}%</b></p>)}</div></div>
      <div className="card activity"><CardTitle title="Overdue projects" sub="Past deadline and not completed" action="View projects →" onAction={() => navigate("Projects")} />{metrics.overdueProjects?.length ? metrics.overdueProjects.map(project => <div className="activity-row" key={project.id}><i className="orange">!</i><div><p>{project.title}</p><b>{project.status}</b><small>{project.due}</small></div></div>) : <p>No overdue projects</p>}</div>
      {["ADMIN", "PROJECT_MANAGER"].includes(currentUser?.role ?? "") && <div className="card activity"><CardTitle title="Recent invoices" sub="Latest billing activity" action="Details" onAction={() => setDialog({ title: "Recent invoices", body: <div className="modal-list">{metrics.recentInvoices?.map(invoice => <div className="activity-row" key={invoice.id}><i className="green">MAD</i><div><p>{invoice.invoiceNumber}</p><b>{(invoice.amount / 100).toLocaleString()} MAD</b><small>{invoice.status}</small></div></div>)}</div> })} />{metrics.recentInvoices?.slice(0, 4).map(invoice => <div className="activity-row" key={invoice.id}><i className="green">MAD</i><div><p>{invoice.invoiceNumber}</p><b>{(invoice.amount / 100).toLocaleString()} MAD</b><small>{invoice.status}</small></div></div>)}</div>}
      {["ADMIN", "PROJECT_MANAGER"].includes(currentUser?.role ?? "") && <div className="card workload"><CardTitle title="Financial summary" sub="Invoice-based totals" action="Details" onAction={() => setDialog({ title: "Financial summary", body: <div className="detail-grid"><span>Monthly revenue<b>{((metrics.monthlyRevenue ?? 0) / 100).toLocaleString()} MAD</b></span><span>Outstanding<b>{((metrics.outstandingAmount ?? 0) / 100).toLocaleString()} MAD</b></span><span>Overdue<b>{((metrics.overdueAmount ?? 0) / 100).toLocaleString()} MAD</b></span></div> })} /><div className="legend"><p><span>Monthly revenue</span><b>{((metrics.monthlyRevenue ?? 0) / 100).toLocaleString()} MAD</b></p><p><span>Outstanding</span><b>{((metrics.outstandingAmount ?? 0) / 100).toLocaleString()} MAD</b></p><p><span>Overdue</span><b>{((metrics.overdueAmount ?? 0) / 100).toLocaleString()} MAD</b></p></div></div>}
      <div className="card chart-card"><CardTitle title="Client growth" sub="New clients from the database" action={`${metrics.conversionRate ?? 0}% converted`} onAction={() => navigate("Clients")} /><div className="chart-value"><b>{metrics.clientGrowth?.reduce((sum, item) => sum + item.count, 0) ?? 0}</b><span>new clients in six months</span></div><div className="legend">{metrics.clientGrowth?.map(item => <p key={item.month}><span>{item.month}</span><progress value={item.count} max={Math.max(1, ...metrics.clientGrowth!.map(row => row.count))} /><b>{item.count}</b></p>)}</div></div>
      <div className="card workload"><CardTitle title="Project overview" sub="Distribution by status" action="View all →" onAction={() => navigate("Projects")} /><div className="donut"><div><b>{metrics.totalProjects ?? 0}</b><span>Projects</span></div></div><div className="legend">{Object.entries(metrics.projectStatusCounts ?? {}).map(([status, count]) => <p key={status}><i className="blue"/><span>{status}</span><b>{count}</b></p>)}</div></div>
      <div className="card activity"><CardTitle title="Recent activity" sub="Latest persisted actions" action="View all →" onAction={() => setDialog({ title: "Recent activity", body: <ActivityList activities={metrics.recentActivity ?? []} /> })} />{metrics.recentActivity?.slice(0,4).map(item => <div className="activity-row" key={item.id}><i className="blue">•</i><div><p>{item.userName} {item.action.replaceAll("_", " ")}</p><b>{item.entityType} #{item.entityId ?? "—"}</b><small>{new Date(item.createdAt).toLocaleString()}</small></div></div>)}</div>
      <div className="card activity"><CardTitle title="Upcoming calendar" sub="Meetings, calls, tasks and projects" action="Calendar →" onAction={() => navigate("Calendar")} />{metrics.upcomingEvents?.length ? metrics.upcomingEvents.map(event => <div className="activity-row" key={event.id}><i className="violet">□</i><div><p>{event.title}</p><b>{event.type}</b><small>{new Date(event.startsAt).toLocaleString()}</small></div></div>) : <p>No upcoming events</p>}</div>
      <div className="card projects-table"><CardTitle title="Active projects" sub="Status is In Progress" action="View all →" onAction={() => navigate("Projects")} /><table><thead><tr><th>PROJECT</th><th>ASSIGNEE</th><th>PROGRESS</th><th>DEADLINE</th></tr></thead><tbody>{projects.filter(project => project.status === "In Progress").slice(0,4).map(p=><tr key={p.id} onClick={() => navigate("Projects")} tabIndex={0}><td><i style={{background:p.color}}/><div><b>{p.title}</b><span>{p.client}</span></div></td><td><span className="mini-avatar">{p.owner.split(" ").map(x=>x[0]).join("").slice(0,2)}</span>{p.owner}</td><td><progress value={p.progress} max="100"/><span>{p.progress}%</span></td><td>{p.due}</td></tr>)}</tbody></table></div>
    </div></>;
}

function CardTitle({ title, sub, action, onAction }: { title: string; sub: string; action: string; onAction: () => void }) {
  return <div className="card-title"><div><h3>{title}</h3><span>{sub}</span></div><button onClick={onAction}>{action}</button></div>;
}

function ChartPeriodMenu({ selected, onSelect }: { selected: string; onSelect: (period: string) => void }) {
  return <div className="menu-list">{["Last 30 days", "Last 3 months", "Last 6 months", "Last year"].map(item => <button key={item} onClick={() => onSelect(item)}>{item}{selected === item ? " ✓" : ""}</button>)}</div>;
}

function Clients({ clients, setClients, team, files, setFiles, exportClients, setDialog, setToast }: { clients: Client[]; setClients: React.Dispatch<React.SetStateAction<Client[]>>; team: TeamMember[]; files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; exportClients: () => void; setDialog: (dialog: DialogState) => void; setToast: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [service, setService] = useState("All");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const filtered = clients.filter(c => (status === "All" || c.status === status) && (service === "All" || c.service === service) && `${c.name} ${c.company}`.toLowerCase().includes(query.toLowerCase()));

  const addClient = () => setDialog({ title: "Add client", body: <ClientForm onSubmit={async client => { const created = decorateClient(await crmRequest<Client>("clients", "POST", client)); setClients(prev => [...prev, created]); setDialog(null); setToast("Client added"); }} /> });
  const stages = ["Lead","Qualified","Proposal Sent","Negotiation","Won","Client","Inactive","Lost"];
  const clientMetrics = [
    { label: "Total Clients", value: clients.length, detail: "All client records", tone: "blue" },
    { label: "Active Clients", value: clients.filter(client => ["Active", "Won", "Client"].includes(client.status)).length, detail: "Won and active accounts", tone: "green" },
    { label: "Open Pipeline", value: clients.filter(client => ["Prospect", "Lead", "Qualified", "Proposal Sent", "Negotiation"].includes(client.status)).length, detail: "Leads in progress", tone: "orange" },
    { label: "Inactive Clients", value: clients.filter(client => ["Inactive", "Lost"].includes(client.status)).length, detail: "Inactive or lost", tone: "red" },
  ];
  return <><PageHead eyebrow="CLIENT RELATIONSHIPS" title="Clients"><button className="secondary" onClick={exportClients}>⇩ Export</button><button className="primary" onClick={addClient}>＋ Add client</button></PageHead>
    <ModuleStats items={clientMetrics} />
    <div className="toolbar"><div className="inner-search">⌕ <input placeholder="Search clients…" value={query} onChange={e => setQuery(e.target.value)} /></div><select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="All">All statuses</option>{stages.map(stage => <option key={stage}>{stage}</option>)}</select><select aria-label="Filter by service" value={service} onChange={e => setService(e.target.value)}><option value="All">All services</option>{[...new Set(clients.map(c => c.service))].map(item => <option key={item}>{item}</option>)}</select></div>
    <div className="card data-card clients-table"><table><thead><tr><th>CLIENT</th><th>CONTACT</th><th>SERVICE</th><th>STATUS</th><th>LAST ACTIVITY</th><th></th></tr></thead><tbody>{filtered.map(c => <tr key={c.id}><td><span className="client-avatar" style={{background:c.tone}}>{c.avatar}</span><div><b>{c.company}</b><span>{c.name}</span></div></td><td><div><b>{c.email}</b><span>{c.phone}</span></div></td><td>{c.service}</td><td><span className={`badge ${c.status.toLowerCase().replaceAll(" ", "-")}`}>{c.status}</span></td><td>{c.lastInteractionAt ? new Date(c.lastInteractionAt).toLocaleString() : "No interaction recorded"}</td><td className="action-cell"><button className="dots" onClick={() => setOpenMenu(openMenu === c.company ? null : c.company)} aria-label={`Actions for ${c.company}`}>•••</button>{openMenu === c.company && <div className="row-menu"><button onClick={() => { setOpenMenu(null); setDialog({ title: c.company, body: <ClientDetails client={c} team={team} files={files} setFiles={setFiles} setToast={setToast} /> }); }}>View profile</button><button onClick={() => { setOpenMenu(null); setDialog({ title: `Edit ${c.company}`, body: <ClientForm initial={c} onSubmit={async updated => { const saved = decorateClient(await crmRequest<Client>("clients", "PATCH", updated, c.id)); setClients(prev => prev.map(item => item.id === c.id ? saved : item)); setDialog(null); setToast("Client updated"); }} /> }); }}>Edit client</button><button className="danger" onClick={async () => { await crmRequest("clients", "DELETE", undefined, c.id); setClients(prev => prev.filter(item => item.id !== c.id)); setOpenMenu(null); setToast("Client deleted"); }}>Delete client</button></div>}</td></tr>)}</tbody></table>{!filtered.length && <div className="empty">No clients match these filters.</div>}</div>
  </>;
}

function ClientForm({ initial, onSubmit }: { initial?: Client; onSubmit: (client: Client) => void | Promise<void> }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const company = String(data.get("company"));
    const name = String(data.get("name"));
    onSubmit({ id: initial?.id ?? 0, name, company, phone: String(data.get("phone")), email: String(data.get("email")), address: String(data.get("address") ?? ""), service: String(data.get("service")), status: String(data.get("status")), leadSource: String(data.get("leadSource") ?? ""), avatar: name.split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase(), tone: initial?.tone ?? "#e8f0ff" });
  };
  return <form className="dialog-form" onSubmit={submit}><label>Client name<input name="name" defaultValue={initial?.name} required /></label><label>Company<input name="company" defaultValue={initial?.company} required /></label><label>Email<input name="email" type="email" defaultValue={initial?.email} required /></label><label>Phone<input name="phone" defaultValue={initial?.phone} required /></label><label>Address<input name="address" defaultValue={initial?.address ?? ""} /></label><label>Service<input name="service" defaultValue={initial?.service} required /></label><label>Lead source<input name="leadSource" defaultValue={initial?.leadSource ?? ""} /></label><label>Pipeline stage<select name="status" defaultValue={initial?.status ?? "Lead"}>{["Lead","Qualified","Proposal Sent","Negotiation","Won","Client","Inactive","Lost"].map(stage => <option key={stage}>{stage}</option>)}</select></label><button className="primary" type="submit">Save client</button></form>;
}

function ClientDetails({ client, team, files, setFiles, setToast }: { client: Client; team: TeamMember[]; files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; setToast: (message: string) => void }) {
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [timeline, setTimeline] = useState<ActivityRecord[]>([]);
  useEffect(() => {
    Promise.all([crmRequest<NoteRecord[]>(`notes&clientId=${client.id}`), crmRequest<ActivityRecord[]>(`activity&clientId=${client.id}`)])
      .then(([nextNotes, events]) => { setNotes(nextNotes); setTimeline(events); })
      .catch(error => setToast(error.message));
  }, [client.id, setToast]);
  const addNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const created = await crmRequest<NoteRecord>("notes", "POST", { clientId: client.id, authorId: team[0]?.id ?? null, type: data.get("type"), content: data.get("content") });
    setNotes(prev => [...prev, created]);
    event.currentTarget.reset();
    setToast("Note saved");
  };
  return <div>
    <div className="detail-grid"><span>Contact<b>{client.name}</b></span><span>Email<b>{client.email}</b></span><span>Phone<b>{client.phone}</b></span><span>Service<b>{client.service}</b></span><span>Status<b>{client.status}</b></span><span>Lead source<b>{client.leadSource || "—"}</b></span><span>Conversion date<b>{client.conversionDate || "—"}</b></span><span>Last interaction<b>{client.lastInteractionAt ? new Date(client.lastInteractionAt).toLocaleString() : "—"}</b></span><span>Address<b>{client.address || "—"}</b></span></div>
    <h3 className="section-label">Client timeline</h3><div className="notes-list">{timeline.map(event => <article key={event.id}><b>{event.action.replaceAll("_", " ")}</b><p>{event.entityType} · {new Date(event.createdAt).toLocaleString()}</p></article>)}{!timeline.length && <p>No timeline events recorded.</p>}</div>
    <h3 className="section-label">Notes & conversation history</h3><form className="note-form" onSubmit={addNote}><select name="type"><option>Internal Note</option><option>WhatsApp</option><option>Call Summary</option><option>Meeting Note</option></select><textarea name="content" placeholder="Write an update…" required /><button className="primary">Save note</button></form><div className="notes-list">{notes.map(note => <article key={note.id}><b>{note.type}</b><p>{note.content}</p><button onClick={async () => { await crmRequest("notes", "DELETE", undefined, note.id); setNotes(prev => prev.filter(item => item.id !== note.id)); }}>Delete</button></article>)}</div>
    <h3 className="section-label">Client files</h3><MediaCenter files={files.filter(file => file.clientId === client.id)} setFiles={setFiles} clients={[client]} team={team} setToast={setToast} fixedClientId={client.id} />
  </div>;
}

function ProjectsReference({ projects, setProjects, clients, team, tasks, files, setFiles, moveProject, setProjectStage, canManage, currentUser, setDialog, setToast }: { projects: Project[]; setProjects: React.Dispatch<React.SetStateAction<Project[]>>; clients: Client[]; team: TeamMember[]; tasks: Task[]; files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; moveProject: (id: number, direction: number) => void; setProjectStage: (id: number, status: string) => Promise<void>; canManage: boolean; currentUser: TeamMember; setDialog: (dialog: DialogState) => void; setToast: (message: string) => void }) {
  const columns = ["Not Started", "In Progress", "Waiting For Client", "Review", "Completed"];
  const [layout, setLayout] = useState<"board" | "list">("board");
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("All");
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const [draggingProjectId, setDraggingProjectId] = useState<number | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [touchDragPoint, setTouchDragPoint] = useState<{ x: number; y: number } | null>(null);
  const touchPointerId = useRef<number | null>(null);
  const pipelineScrollRef = useRef<HTMLDivElement | null>(null);
  const privilegedViewer = ["ADMIN", "PROJECT_MANAGER", "CONTENT_MANAGER"].includes(currentUser.role) || /(^|\s)sahar(\s|@|$)/i.test(`${currentUser.name} ${currentUser.username ?? ""} ${currentUser.email}`);
  const involvedProjectIds = new Set(tasks.filter(task => task.assignedTo === currentUser.id && task.projectId).map(task => task.projectId));
  // Defense in depth: the API already applies this rule before returning data;
  // keep the rendered pipeline scoped too when cached state changes between users.
  const authorizedProjects = projects.filter(project => privilegedViewer || project.ownerId === currentUser.id || involvedProjectIds.has(project.id));
  const visible = authorizedProjects.filter(project => {
    const matchesQuery = `${project.title} ${project.client} ${project.owner}`.toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && (owner === "All" || project.owner === owner);
  });
  const totalBudget = authorizedProjects.reduce((sum, project) => sum + (project.budgetAmount ?? 0), 0);
  const completed = authorizedProjects.filter(project => project.status === "Completed").length;
  const averageProgress = authorizedProjects.length ? Math.round(authorizedProjects.reduce((sum, project) => sum + project.progress, 0) / authorizedProjects.length) : 0;
  const exportProjects = async () => {
    const headers = ["Project", "Client", "Owner", "Status", "Progress (%)", "Deadline", ...(canManage ? ["Budget (MAD)", "Spent (MAD)"] : [])];
    const rows = visible.map(project => [
      project.title,
      project.client,
      project.owner,
      project.status,
      project.progress,
      project.due,
      ...(canManage ? [Number(project.budgetAmount ?? 0) / 100, Number(project.spentAmount ?? 0) / 100] : []),
    ]);
    try {
      await exportStyledWorkbook({ filename: "amana-projects.xlsx", sheetName: "Projects", headers, rows });
      setToast("amana-projects.xlsx downloaded");
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : "Unable to create the projects workbook.");
    }
  };
  const addProject = (defaultStatus = "Not Started") => setDialog({ title: "New project", body: <ProjectForm status={defaultStatus} clients={clients} team={team} onSubmit={async project => {
    const created = await crmRequest<Partial<Project> & { id: number; name?: string; assignedTo?: number | null; deadline?: string | null }>("projects", "POST", project);
    const normalized = normalizeCreatedProject(created, project, clients, team);
    setProjects(previous => [...previous, normalized]);
    setDialog(null);
    setToast("Project created");
  }} /> });
  const updateTouchDropTarget = (clientX: number, clientY: number) => {
    const target = document.elementFromPoint(clientX, clientY);
    const column = target?.closest<HTMLElement>(".pipeline-column");
    setDragOverColumn(column?.dataset.pipelineStatus ?? null);

    const scrollHost = pipelineScrollRef.current;
    if (!scrollHost) return;
    const rect = scrollHost.getBoundingClientRect();
    const edge = Math.min(72, rect.width * 0.18);
    if (clientX < rect.left + edge) scrollHost.scrollBy({ left: -24, behavior: "auto" });
    else if (clientX > rect.right - edge) scrollHost.scrollBy({ left: 24, behavior: "auto" });
  };

  const startTouchProjectDrag = (event: ReactPointerEvent<HTMLButtonElement>, project: Project, draggable: boolean) => {
    if (!draggable || event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();
    touchPointerId.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingProjectId(project.id);
    setDragOverColumn(project.status);
    setTouchDragPoint({ x: event.clientX, y: event.clientY });
  };

  const moveTouchProjectDrag = (event: ReactPointerEvent<HTMLButtonElement>, projectId: number) => {
    if (touchPointerId.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    setTouchDragPoint({ x: event.clientX, y: event.clientY });
    updateTouchDropTarget(event.clientX, event.clientY);
  };

  const finishTouchProjectDrag = (event: ReactPointerEvent<HTMLButtonElement>, project: Project) => {
    if (touchPointerId.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const column = target?.closest<HTMLElement>(".pipeline-column");
    const nextStatus = column?.dataset.pipelineStatus ?? dragOverColumn;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    touchPointerId.current = null;
    setDraggingProjectId(null);
    setDragOverColumn(null);
    setTouchDragPoint(null);
    if (nextStatus && nextStatus !== project.status) void setProjectStage(project.id, nextStatus);
  };

  const cancelTouchProjectDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (touchPointerId.current !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    touchPointerId.current = null;
    setDraggingProjectId(null);
    setDragOverColumn(null);
    setTouchDragPoint(null);
  };

  const projectAction = (project: Project) => <div className="menu-list">
    <button onClick={() => setDialog({ title: project.title, body: <ProjectDetails project={project} files={files} setFiles={setFiles} clients={clients} team={team} setToast={setToast} /> })}>View details</button>
    {canManage ? <button onClick={() => setDialog({ title: `Edit ${project.title}`, body: <ProjectForm initial={project} status={project.status} clients={clients} team={team} onSubmit={async changes => {
      await crmRequest("projects", "PATCH", changes, project.id);
      setProjects(previous => previous.map(item => item.id === project.id ? { ...item, ...changes } : item));
      setDialog(null);
      setToast("Project updated");
    }} /> })}>Edit project</button> : project.ownerId === currentUser.id ? <button onClick={() => setDialog({ title: `Update ${project.title}`, body: <ProjectProgressForm project={project} onSubmit={async changes => {
      await crmRequest("projects", "PATCH", changes, project.id);
      setProjects(previous => previous.map(item => item.id === project.id ? { ...item, ...changes } : item));
      setDialog(null);
      setToast("Progress update sent to management");
    }} /> })}>Update progress</button> : null}
    {canManage && <button className="danger" onClick={async () => {
      await crmRequest("projects", "DELETE", undefined, project.id);
      setProjects(previous => previous.filter(item => item.id !== project.id));
      setDialog(null);
      setToast("Project deleted");
    }}>Delete project</button>}
  </div>;

  return <>
    <PageHead eyebrow="Track projects, ownership and delivery across every stage." title="Project Pipeline">
      <button className="secondary" onClick={() => void exportProjects()}><Download /> Export</button>
      <button className="secondary" onClick={() => setLayout(value => value === "board" ? "list" : "board")}>{layout === "board" ? "≡ List view" : "▦ Board view"}</button>
      {canManage && <button className="primary" onClick={() => addProject()}>＋ New Project</button>}
    </PageHead>
    <div className="pipeline-stats">
      {[
        ["Total Projects", authorizedProjects.length, "Authorized delivery stages", "blue"],
        ...(canManage ? [["Total Budget", `${(totalBudget / 100).toLocaleString()} MAD`, "Approved budgets", "green"]] : []),
        ["Completed", completed, "Delivered projects", "green"],
        ["Completion Rate", `${authorizedProjects.length ? Math.round(completed / authorizedProjects.length * 100) : 0}%`, "Across visible projects", "orange"],
        ["Avg. Progress", `${averageProgress}%`, "Current delivery progress", "violet"],
      ].map(([label, value, detail, tone], index) => <article className={`pipeline-stat ${tone}`} key={label}><i>{[<BriefcaseBusiness key="projects"/>,<FolderPlus key="budget"/>,<ClipboardCheck key="completed"/>,<Activity key="rate"/>,<Activity key="progress"/>][index]}</i><div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>)}
    </div>
    <div className="pipeline-board-shell" ref={pipelineScrollRef}>
      <div className="pipeline-toolbar">
        <div className="inner-search"><Search /><input aria-label="Search projects" placeholder="Search projects…" value={query} onChange={event => setQuery(event.target.value)} /></div>
        <select aria-label="Filter by project owner" value={owner} onChange={event => setOwner(event.target.value)}><option value="All">All Clients</option>{[...new Set(authorizedProjects.map(project => project.owner))].map(item => <option key={item}>{item}</option>)}</select>
        <div className="pipeline-view-buttons"><button className={layout === "board" ? "active" : ""} onClick={() => setLayout("board")} aria-label="Board view">☷</button><button className={layout === "list" ? "active" : ""} onClick={() => setLayout("list")} aria-label="List view">☰</button></div>
        <span>{visible.length} project{visible.length === 1 ? "" : "s"}</span>
      </div>
      {layout === "list" ? <div className="data-card project-list"><table><thead><tr><th>PROJECT</th><th>CLIENT</th><th>OWNER</th><th>STATUS</th><th>PROGRESS</th><th></th></tr></thead><tbody>{visible.map(project => <tr key={project.id}><td><b>{project.title}</b></td><td>{project.client}</td><td>{project.owner}</td><td><span className={`badge ${project.status.toLowerCase().replaceAll(" ", "-")}`}>{project.status}</span></td><td><progress value={project.progress} max="100" /> {project.progress}%</td><td><button className="dots" onClick={() => setDialog({ title: "Project actions", body: projectAction(project) })}>•••</button></td></tr>)}</tbody></table></div>
      : <div className="pipeline-kanban">{columns.map((column, columnIndex) => {
        const columnProjects = visible.filter(project => project.status === column);
        const columnBudget = columnProjects.reduce((sum, project) => sum + (project.budgetAmount ?? 0), 0);
        return <section
          className={`pipeline-column tone-${columnIndex}${dragOverColumn === column ? " drag-over" : ""}`}
          data-pipeline-status={column}
          key={column}
          onDragOver={event => {
            if (!draggingProjectId) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setDragOverColumn(column);
          }}
          onDragLeave={event => {
            if (event.currentTarget === event.target || !event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOverColumn(null);
          }}
          onDrop={event => {
            event.preventDefault();
            const id = Number(event.dataTransfer.getData("text/project-id")) || draggingProjectId;
            setDragOverColumn(null);
            setDraggingProjectId(null);
            if (id) void setProjectStage(id, column);
          }}
        >
          <header><div><i /><b>{column}</b><em>{columnProjects.length}</em></div><small>{canManage ? `${(columnBudget / 100).toLocaleString()} MAD` : `${columnProjects.length ? Math.round(columnProjects.reduce((sum, item) => sum + item.progress, 0) / columnProjects.length) : 0}% avg.`}</small></header>
          <div>{columnProjects.map(project => {
            const draggable = canManage || project.ownerId === currentUser.id;
            return <article
              key={project.id}
              draggable={draggable}
              className={draggingProjectId === project.id ? "dragging" : ""}
              onDragStart={event => {
                if (!draggable) return;
                setDraggingProjectId(project.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/project-id", String(project.id));
              }}
              onDragEnd={() => {
                setDraggingProjectId(null);
                setDragOverColumn(null);
              }}
            >
            <div className="pipeline-card-top"><span style={{ background: project.color }}>{project.client.slice(0, 1).toUpperCase()}</span>{draggable && <button type="button" className="pipeline-touch-drag-handle" aria-label={`Drag ${project.title} to another stage`} title="Drag project" onPointerDown={event => startTouchProjectDrag(event, project, draggable)} onPointerMove={event => moveTouchProjectDrag(event, project.id)} onPointerUp={event => finishTouchProjectDrag(event, project)} onPointerCancel={cancelTouchProjectDrag}><GripVertical aria-hidden="true" /></button>}<button className="pipeline-card-menu-trigger" onClick={() => setOpenMenu(openMenu === project.id ? null : project.id)} aria-label={`Actions for ${project.title}`}>•••</button>{openMenu === project.id && <div className="project-menu">{projectAction(project)}</div>}</div>
            <h3>{project.title}</h3><p>{project.client}</p>
            <span className="pipeline-tag">{project.description?.split(" ").slice(0, 2).join(" ") || "Project"}</span>
            {project.status !== "Completed" && <><div className="progress-label"><span>Progress</span><b>{project.progress}%</b></div><progress value={project.progress} max="100" /></>}
            <footer>{team.find(member => member.id === project.ownerId)?.avatarUrl ? <img className="mini-avatar avatar-photo" src={team.find(member => member.id === project.ownerId)!.avatarUrl!} alt="" /> : <span className="mini-avatar">{project.owner.split(" ").map(part => part[0]).join("").slice(0, 2)}</span>}<span>{project.owner}</span>{canManage && <b>{((project.budgetAmount ?? 0) / 100).toLocaleString()} MAD</b>}</footer>
            {(canManage || project.ownerId === currentUser.id) && <div className="pipeline-move"><button disabled={columnIndex === 0} onClick={() => moveProject(project.id, -1)}>←</button><button disabled={columnIndex === columns.length - 1} onClick={() => moveProject(project.id, 1)}>→</button></div>}
          </article>;
          })}</div>
          {canManage && <button className="pipeline-add" onClick={() => addProject(column)}>＋ Add Project</button>}
        </section>;
      })}</div>}
      {touchDragPoint && draggingProjectId !== null && <div className="pipeline-touch-ghost" style={{ left: touchDragPoint.x, top: touchDragPoint.y }}>{projects.find(project => project.id === draggingProjectId)?.title ?? "Moving project"}</div>}
    </div>
  </>;
}

function Projects({ projects, setProjects, clients, team, files, setFiles, moveProject, setDialog, setToast }: { projects: Project[]; setProjects: React.Dispatch<React.SetStateAction<Project[]>>; clients: Client[]; team: TeamMember[]; files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; moveProject: (id: number, direction: number) => void; setDialog: (dialog: DialogState) => void; setToast: (message: string) => void }) {
  const columns = ["Not Started","In Progress","Waiting For Client","Review","Completed"];
  const [layout, setLayout] = useState<"board" | "list">("board");
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const addProject = (defaultStatus = "Not Started") => setDialog({ title: "New project", body: <ProjectForm status={defaultStatus} clients={clients} team={team} onSubmit={async project => { const created = await crmRequest<Partial<Project> & { id: number; name?: string; assignedTo?: number | null; deadline?: string | null }>("projects", "POST", project); setProjects(prev => [...prev, normalizeCreatedProject(created, project, clients, team)]); setDialog(null); setToast("Project created"); }} /> });
  const projectAction = (project: Project) => <div className="menu-list"><button onClick={() => setDialog({ title: project.title, body: <ProjectDetails project={project} files={files} setFiles={setFiles} clients={clients} team={team} setToast={setToast} /> })}>View details</button><button onClick={() => setDialog({ title: `Edit ${project.title}`, body: <ProjectForm initial={project} status={project.status} clients={clients} team={team} onSubmit={async changes => { await crmRequest("projects", "PATCH", changes, project.id); setProjects(prev => prev.map(item => item.id === project.id ? { ...item, ...changes } : item)); setDialog(null); setToast("Project updated"); }} /> })}>Edit project</button><button onClick={async () => { await crmRequest("projects", "DELETE", undefined, project.id); setProjects(prev => prev.filter(p => p.id !== project.id)); setDialog(null); setToast("Project deleted"); }} className="danger">Delete project</button></div>;
  return <><PageHead eyebrow="DELIVERY PIPELINE" title="Project board"><button className="secondary" onClick={() => setLayout(v => v === "board" ? "list" : "board")}>{layout === "board" ? "≡ List view" : "▦ Board view"}</button><button className="primary" onClick={() => addProject()}>＋ New project</button></PageHead>{layout === "list" ? <div className="card data-card project-list"><table><thead><tr><th>PROJECT</th><th>CLIENT</th><th>OWNER</th><th>STATUS</th><th>PROGRESS</th><th></th></tr></thead><tbody>{projects.map(p => <tr key={p.id}><td><b>{p.title}</b></td><td>{p.client}</td><td>{p.owner}</td><td>{p.status}</td><td>{p.progress}%</td><td><button className="dots" onClick={() => setDialog({ title: "Project actions", body: projectAction(p) })}>•••</button></td></tr>)}</tbody></table></div> : <div className="kanban">{columns.map(col=><div className="kanban-column" key={col}><header><span className={`status-dot ${col.replaceAll(" ","").toLowerCase()}`}/><b>{col}</b><em>{projects.filter(p=>p.status===col).length}</em><button onClick={() => addProject(col)} aria-label={`Add project to ${col}`}>＋</button></header>{projects.filter(p=>p.status===col).map(p=><article key={p.id}><div className="project-top"><span style={{background:p.color}}>{p.client.slice(0,2).toUpperCase()}</span><button onClick={() => setOpenMenu(openMenu === p.id ? null : p.id)} aria-label={`Actions for ${p.title}`}>•••</button>{openMenu === p.id && <div className="project-menu">{projectAction(p)}</div>}</div><h3>{p.title}</h3><p>{p.client}</p><div className="progress-label"><span>Progress</span><b>{p.progress}%</b></div><progress value={p.progress} max="100"/><footer><span className="mini-avatar">{p.owner.split(" ").map(x=>x[0]).join("").slice(0,2)}</span><span>◷ {p.due}</span></footer><div className="move"><button disabled={p.status === columns[0]} onClick={()=>moveProject(p.id,-1)}>←</button><span>Move</span><button disabled={p.status === columns[columns.length - 1]} onClick={()=>moveProject(p.id,1)}>→</button></div></article>)}</div>)}</div>}</>;
}

function ProjectForm({ initial, status, clients, team, onSubmit }: { initial?: Project; status: string; clients: Client[]; team: TeamMember[]; onSubmit: (project: Omit<Project, "id">) => void | Promise<void> }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  // Preserve the raw text during editing. Per-keystroke number coercion rewrites
  // the input value and can move the caret to the beginning in some browsers.
  const [budgetDraft, setBudgetDraft] = useState(() => String((initial?.budgetAmount ?? 0) / 100));
  const [spentDraft, setSpentDraft] = useState(() => String((initial?.spentAmount ?? 0) / 100));
  const updateMoneyDraft = (value: string, update: (next: string) => void) => {
    if (/^\d*(?:[.,]\d{0,2})?$/.test(value)) update(value);
  };
  const parseMoneyDraft = (value: string) => Math.round((Number(value.replace(",", ".")) || 0) * 100);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const data = new FormData(event.currentTarget);
    const clientId = Number(data.get("clientId"));
    const ownerId = Number(data.get("ownerId")) || null;
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ title: String(data.get("title")), clientId, client: clients.find(client => client.id === clientId)?.company ?? "Unknown client", ownerId, owner: team.find(member => member.id === ownerId)?.name ?? "Unassigned", description: String(data.get("description") ?? ""), due: String(data.get("due")), progress: Number(data.get("progress")), status: String(data.get("status") ?? status), budgetAmount: parseMoneyDraft(budgetDraft), spentAmount: parseMoneyDraft(spentDraft), color: initial?.color ?? "#4f7cff" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the project.");
      setSubmitting(false);
    }
  };
  return <form className="dialog-form" onSubmit={submit}><label>Project name<input name="title" defaultValue={initial?.title} required disabled={submitting} /></label><label>Client<select name="clientId" defaultValue={initial?.clientId} required disabled={submitting}><option value="" disabled>Select a client</option>{clients.map(client => <option value={client.id} key={client.id}>{client.company}</option>)}</select></label><label>Assigned employee<select name="ownerId" defaultValue={initial?.ownerId ?? ""} disabled={submitting}><option value="">Unassigned</option>{team.map(member => <option value={member.id} key={member.id}>{member.name}</option>)}</select></label><label>Deadline<input name="due" type="date" defaultValue={initial?.due} required disabled={submitting} /></label><label>Progress<input name="progress" type="number" min="0" max="100" defaultValue={initial?.progress ?? 0} disabled={submitting} /></label><label>Status<select name="status" defaultValue={status} disabled={submitting}>{["Not Started","In Progress","Waiting For Client","Review","Completed"].map(item => <option key={item}>{item}</option>)}</select></label><label>Budget (MAD)<input name="budgetAmount" type="text" inputMode="decimal" dir="ltr" autoComplete="off" value={budgetDraft} onChange={event => updateMoneyDraft(event.target.value, setBudgetDraft)} onFocus={event => { if (event.currentTarget.value === "0") event.currentTarget.select(); }} disabled={submitting} /></label><label>Spent (MAD)<input name="spentAmount" type="text" inputMode="decimal" dir="ltr" autoComplete="off" value={spentDraft} onChange={event => updateMoneyDraft(event.target.value, setSpentDraft)} onFocus={event => { if (event.currentTarget.value === "0") event.currentTarget.select(); }} disabled={submitting} /></label><label className="wide-label">Description<textarea name="description" defaultValue={initial?.description} disabled={submitting} /></label>{error && <p className="form-error wide-label" role="alert">{error}</p>}<button className="primary" type="submit" disabled={submitting}>{submitting ? "Saving project…" : "Save project"}</button></form>;
}

function ProjectProgressForm({ project, onSubmit }: { project: Project; onSubmit: (changes: Pick<Project, "status" | "progress">) => void | Promise<void> }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void onSubmit({
      status: String(data.get("status")),
      progress: Math.max(0, Math.min(100, Number(data.get("progress")))),
    });
  };
  return <form className="dialog-form" onSubmit={submit}>
    <label>Status<select name="status" defaultValue={project.status}>{["Not Started", "In Progress", "Waiting For Client", "Review", "Completed"].map(item => <option key={item}>{item}</option>)}</select></label>
    <label>Progress (%)<input name="progress" type="number" min="0" max="100" defaultValue={project.progress} required /></label>
    <p className="wide-label">This update changes delivery status only. Project details, assignment and budget remain controlled by management.</p>
    <button className="primary" type="submit">Save progress</button>
  </form>;
}

function ProjectDetails({ project, files, setFiles, clients, team, setToast }: { project: Project; files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; clients: Client[]; team: TeamMember[]; setToast: (message: string) => void }) {
  return <><div className="detail-grid"><span>Client<b>{project.client}</b></span><span>Assigned to<b>{project.owner}</b></span><span>Status<b>{project.status}</b></span><span>Progress<b>{project.progress}%</b></span><span>Deadline<b>{project.due}</b></span><p>{project.description || "No description has been added."}</p></div><h3 className="section-label">Project files</h3><MediaCenter files={files.filter(file => file.projectId === project.id)} setFiles={setFiles} clients={clients} projects={[project]} team={team} setToast={setToast} /></>;
}

function Tasks({ taskList, setTaskList, team, projects, canManage, currentUser, setDialog, setToast }: { taskList: Task[]; setTaskList: React.Dispatch<React.SetStateAction<Task[]>>; team: TeamMember[]; projects: Project[]; canManage: boolean; currentUser: TeamMember; setDialog: (dialog: DialogState) => void; setToast: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("All");
  const [assigneeFilter, setAssigneeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sortDue, setSortDue] = useState(false);
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const [layout, setLayout] = useState<"List" | "Kanban" | "Calendar">("List");
  const taskStatus = (task: Task) => task.done ? "Done" : (task.status || "To Do");
  const projectName = (task: Task) => projects.find(project => project.id === task.projectId)?.title || "Internal";
  const progress = (task: Task) => task.done ? 100 : Math.max(0, Math.min(100, task.progress ?? (taskStatus(task) === "Review" ? 85 : taskStatus(task) === "In Progress" ? 50 : 0)));
  const statuses = ["To Do", "In Progress", "Review", "Done"];
  const visible = [...taskList].filter(task => {
    const haystack = `${task.title} ${task.description ?? ""} ${task.assignee} ${projectName(task)}`.toLowerCase();
    return (!query.trim() || haystack.includes(query.trim().toLowerCase()))
      && (projectFilter === "All" || String(task.projectId ?? "Internal") === projectFilter)
      && (assigneeFilter === "All" || task.assignee === assigneeFilter)
      && (statusFilter === "All" || taskStatus(task) === statusFilter)
      && (priorityFilter === "All" || task.priority === priorityFilter);
  }).sort((a, b) => sortDue ? a.due.localeCompare(b.due) : a.id - b.id);
  const counts = statuses.map(status => taskList.filter(task => taskStatus(task) === status).length);
  const addTask = () => setDialog({
    title: canManage ? "Create team task" : "Add personal task",
    body: <TaskForm
      team={team}
      fixedAssignee={canManage ? undefined : currentUser}
      onSubmit={async task => {
        const submitted = canManage ? task : { ...task, assignedTo: currentUser.id, assignee: currentUser.name };
        const created = await crmRequest<Partial<Task> & { id: number; deadline?: string | null }>("tasks", "POST", submitted);
        setTaskList(previous => [...previous, normalizeCreatedTask(created, submitted, team)]);
        setDialog(null);
        setToast(canManage && submitted.assignedTo !== currentUser.id ? "Task assigned" : "Personal task added");
      }}
    />
  });
  const exportTasks = async () => {
    const rows = [["Task", "Project", "Assignee", "Status", "Priority", "Due date"], ...visible.map(task => [task.title, projectName(task), task.assignee, taskStatus(task), task.priority, task.due])];
    try {
      await exportStyledWorkbook({ filename: "amana-team-tasks.xlsx", sheetName: "Team Tasks", headers: rows[0], rows: rows.slice(1) });
      setToast("amana-team-tasks.xlsx downloaded");
    } catch (caught) {
      setToast(caught instanceof Error ? caught.message : "Unable to create the tasks workbook.");
    }
  };
  const taskActions = (task: Task) => <div className="row-menu">
    <button onClick={() => { setOpenMenu(null); setDialog({ title: task.title, body: <div className="detail-grid"><span>Assigned to<b>{task.assignee}</b></span><span>Project<b>{projectName(task)}</b></span><span>Priority<b>{task.priority}</b></span><span>Deadline<b>{task.due}</b></span><span>Status<b>{taskStatus(task)}</b></span><p>{task.description || "No description has been added."}</p></div> }); }}>View task</button>
    <button onClick={() => { const ownTask = task.assignedTo === currentUser.id; setOpenMenu(null); setDialog({ title: canManage || ownTask ? `Edit ${task.title}` : `Update ${task.title}`, body: canManage || ownTask ? <TaskForm initial={task} team={team} fixedAssignee={ownTask && !canManage ? currentUser : undefined} onSubmit={async updated => { await crmRequest("tasks", "PATCH", updated, task.id); setTaskList(prev => prev.map(item => item.id === task.id ? { ...item, ...updated } : item)); setDialog(null); setToast("Task updated"); }} /> : <TaskStatusForm task={task} onSubmit={async (status, taskProgress) => { await crmRequest("tasks", "PATCH", { status, progress: taskProgress, done: status === "Done" }, task.id); setTaskList(prev => prev.map(item => item.id === task.id ? { ...item, status, progress: taskProgress, done: status === "Done" } : item)); setDialog(null); setToast("Progress update sent to management"); }} />  }); }}>{canManage || task.assignedTo === currentUser.id ? "Edit task" : "Update status"}</button>
    {(canManage || task.assignedTo === currentUser.id) && <button className="danger" onClick={async () => { await crmRequest("tasks", "DELETE", undefined, task.id); setTaskList(prev => prev.filter(item => item.id !== task.id)); setOpenMenu(null); setToast("Task deleted"); }}>Delete task</button>}
  </div>;
  return <>
    <PageHead eyebrow="TEAM WORKSPACE" title="Team Tasks"><div className="task-view-switch" aria-label="Task view">{(["List", "Kanban", "Calendar"] as const).map((item,index) => <button className={layout === item ? "active" : ""} key={item} onClick={() => setLayout(item)}>{[<ListPlus key="list"/>,<LayoutDashboard key="board"/>,<CalendarDays key="calendar"/>][index]}{item}</button>)}</div><button className="secondary" onClick={() => void exportTasks()}><Download /> Export</button>{currentUser.role !== "CLIENT" && <button className="primary" onClick={addTask}>＋ New Task</button>}</PageHead>
    <div className="task-kpis">
      {[
        ["Total Tasks", taskList.length, "12% from last month", "total"],
        ["To Do", counts[0], `${taskList.length ? Math.round(counts[0] / taskList.length * 100) : 0}% of total`, "todo"],
        ["In Progress", counts[1], `${taskList.length ? Math.round(counts[1] / taskList.length * 100) : 0}% of total`, "progress"],
        ["In Review", counts[2], `${taskList.length ? Math.round(counts[2] / taskList.length * 100) : 0}% of total`, "review"],
        ["Completed", counts[3], `${taskList.length ? Math.round(counts[3] / taskList.length * 100) : 0}% of total`, "complete"],
      ].map(([label, value, meta, tone], index) => <article className={`task-kpi ${tone}`} key={String(label)}><span>{[<ClipboardCheck key="total"/>,<ListPlus key="todo"/>,<Activity key="progress"/>,<Eye key="review"/>,<ClipboardCheck key="complete"/>][index]}</span><div><small>{label}</small><strong>{value}</strong><em>{meta}</em></div></article>)}
    </div>
    {layout === "List" && <section className="task-table-shell">
      <div className="task-toolbar">
        <div className="inner-search"><Search /><input aria-label="Search tasks" placeholder="Search tasks by name, project, assignee…" value={query} onChange={event => setQuery(event.target.value)} /></div>
        <select aria-label="Filter by project" value={projectFilter} onChange={event => setProjectFilter(event.target.value)}><option value="All">All Projects</option><option value="Internal">Internal</option>{projects.map(project => <option value={project.id} key={project.id}>{project.title}</option>)}</select>
        <select aria-label="Filter by assignee" value={assigneeFilter} onChange={event => setAssigneeFilter(event.target.value)}><option>All</option>{[...new Set(taskList.map(task => task.assignee))].map(name => <option key={name}>{name}</option>)}</select>
        <select aria-label="Filter by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>All</option>{statuses.map(status => <option key={status}>{status}</option>)}</select>
        <select aria-label="Filter by priority" value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}><option>All</option><option>High</option><option>Medium</option><option>Low</option></select>
        <button className="secondary" onClick={() => { setQuery(""); setProjectFilter("All"); setAssigneeFilter("All"); setStatusFilter("All"); setPriorityFilter("All"); }}>☰ Filters</button>
      </div>
      <div className="task-table-scroll"><table className="task-table"><thead><tr><th><span className="table-check" /></th><th>TASK</th><th>PROJECT</th><th>ASSIGNEE</th><th>STATUS</th><th>PRIORITY</th><th><button onClick={() => setSortDue(value => !value)}>DUE DATE {sortDue ? "↑" : "↓"}</button></th><th>PROGRESS</th><th>ACTIONS</th></tr></thead><tbody>
        {visible.map(task => <tr className={task.done ? "done" : ""} key={task.id}>
          <td><button className="check" onClick={async () => { const updated = { ...task, done: !task.done, status: task.done ? "To Do" : "Done", progress: task.done ? 0 : 100 }; setTaskList(prev => prev.map(item => item.id === task.id ? updated : item)); await crmRequest("tasks", "PATCH", updated, task.id); setToast(task.done ? "Task reopened" : "Task completed"); }} aria-label={task.done ? "Mark task open" : "Mark task done"}>{task.done ? "✓" : ""}</button></td>
          <td><b>{task.title}</b><small>{task.description || "No description"}</small></td>
          <td><span className="task-project-icon">▣</span>{projectName(task)}</td>
          <td>{team.find(member => member.id === task.assignedTo)?.avatarUrl ? <img className="mini-avatar avatar-photo" src={team.find(member => member.id === task.assignedTo)!.avatarUrl!} alt="" /> : <span className="mini-avatar">{task.assignee.split(" ").map(part => part[0]).join("").slice(0, 2)}</span>}<span><b>{task.assignee}</b><small>{team.find(member => member.id === task.assignedTo)?.department || "Team member"}</small></span></td>
          <td><span className={`task-status ${taskStatus(task).toLowerCase().replaceAll(" ", "-")}`}>{taskStatus(task)}</span></td>
          <td><span className={`task-priority ${task.priority.toLowerCase()}`}>{task.priority}</span></td>
          <td><span className={task.due === "Today" ? "urgent" : ""}>{task.due}</span></td>
          <td><span className="task-progress"><b>{progress(task)}%</b><progress value={progress(task)} max="100" /></span></td>
          <td className="action-cell"><button className="dots" onClick={() => setOpenMenu(openMenu === task.id ? null : task.id)} aria-label={`Actions for ${task.title}`}>•••</button>{openMenu === task.id && taskActions(task)}</td>
        </tr>)}
      </tbody></table></div>
      <footer className="task-table-footer"><span>Showing {visible.length} of {taskList.length} tasks</span><div><button disabled>Previous</button><button className="active">1</button><button disabled>Next</button></div></footer>
    </section>}
    {layout === "Kanban" && <section className="task-kanban">{statuses.map(status => <div key={status}><header><span>{status}</span><b>{visible.filter(task => taskStatus(task) === status).length}</b></header>{visible.filter(task => taskStatus(task) === status).map(task => <article key={task.id}><div><b>{task.title}</b><small>{projectName(task)}</small></div><p>{task.description || "No description"}</p><footer><span className={`task-priority ${task.priority.toLowerCase()}`}>{task.priority}</span><span>{task.due}</span></footer><progress value={progress(task)} max="100" /><button onClick={() => { const ownTask = task.assignedTo === currentUser.id; setOpenMenu(null); setDialog({ title: canManage || ownTask ? `Edit ${task.title}` : `Update ${task.title}`, body: canManage || ownTask ? <TaskForm initial={task} team={team} fixedAssignee={ownTask && !canManage ? currentUser : undefined} onSubmit={async updated => { await crmRequest("tasks", "PATCH", updated, task.id); setTaskList(prev => prev.map(item => item.id === task.id ? { ...item, ...updated } : item)); setDialog(null); setToast("Task updated"); }} /> : <TaskStatusForm task={task} onSubmit={async (nextStatus, nextProgress) => { await crmRequest("tasks", "PATCH", { status: nextStatus, progress: nextProgress, done: nextStatus === "Done" }, task.id); setTaskList(prev => prev.map(item => item.id === task.id ? { ...item, status: nextStatus, progress: nextProgress, done: nextStatus === "Done" } : item)); setDialog(null); setToast("Progress update sent to management"); }} /> }); }}>Open task</button></article>)}</div>)}</section>}
    {layout === "Calendar" && <section className="task-calendar-view">{visible.filter(task => task.due).sort((a,b) => a.due.localeCompare(b.due)).map(task => <article key={task.id}><time dateTime={task.due}>{new Date(`${task.due}T12:00:00`).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</time><div><b>{task.title}</b><span>{projectName(task)} · {task.assignee}</span></div><em className={`task-status ${taskStatus(task).toLowerCase().replaceAll(" ", "-")}`}>{taskStatus(task)}</em><progress value={progress(task)} max="100" /></article>)}{!visible.some(task => task.due) && <div className="empty">No scheduled tasks.</div>}</section>}
  </>;
}

function TaskForm({ initial, team, fixedAssignee, onSubmit }: { initial?: Task; team: TeamMember[]; fixedAssignee?: TeamMember; onSubmit: (task: Omit<Task, "id">) => void | Promise<void> }) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const data = new FormData(event.currentTarget);
    const assignedTo = fixedAssignee?.id ?? (Number(data.get("assignedTo")) || null);
    const taskStatus = String(data.get("status") ?? "To Do");
    setSubmitting(true);
    setSubmitError("");
    try {
      await onSubmit({ title: String(data.get("title")), description: String(data.get("description") ?? ""), assignedTo, assignee: team.find(member => member.id === assignedTo)?.name ?? "Unassigned", priority: String(data.get("priority")), due: String(data.get("due")), status: taskStatus, progress: taskStatus === "Done" ? 100 : Number(data.get("progress") || 0), estimatedHours: Number(data.get("estimatedHours") || 0), recurrenceRule: String(data.get("recurrenceRule") || "") || null, done: taskStatus === "Done" });
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : "Unable to save this task.");
      setSubmitting(false);
    }
  };
  return <form className="dialog-form" onSubmit={submit}><label>Task title<input name="title" defaultValue={initial?.title} required disabled={submitting} /></label><label>Assigned to{fixedAssignee
      ? <div className="task-fixed-assignee"><span className="mini-avatar">{fixedAssignee.name.split(" ").map(part => part[0]).join("").slice(0,2)}</span><b>{fixedAssignee.name}</b><small>Personal task</small></div>
      : <select name="assignedTo" defaultValue={initial?.assignedTo ?? ""} disabled={submitting}><option value="">Select team member</option>{team.filter(member => member.role !== "CLIENT" && !member.disabled).map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select>}</label><label>Priority<select name="priority" defaultValue={initial?.priority} disabled={submitting}><option>Low</option><option>Medium</option><option>High</option></select></label><label>Status<select name="status" defaultValue={initial?.status ?? (initial?.done ? "Done" : "To Do")} disabled={submitting}>{["To Do","In Progress","Review","Done"].map(item => <option key={item}>{item}</option>)}</select></label><label>Progress %<input name="progress" type="number" min="0" max="100" defaultValue={initial?.progress ?? 0} disabled={submitting} /></label><label>Deadline<input name="due" type="date" defaultValue={initial?.due} required disabled={submitting} /></label><label>Estimated hours<input name="estimatedHours" type="number" min="0" step=".5" defaultValue={initial?.estimatedHours ?? 0} disabled={submitting} /></label><label>Recurrence<input name="recurrenceRule" placeholder="e.g. weekly" defaultValue={initial?.recurrenceRule ?? ""} disabled={submitting} /></label><label className="wide-label">Description<textarea name="description" defaultValue={initial?.description} disabled={submitting} /></label>{submitError && <p className="wide-label form-error" role="alert">{submitError}</p>}<button className="primary" type="submit" disabled={submitting}>{submitting ? "Saving task…" : "Save task"}</button></form>;
}

function TaskStatusForm({ task, onSubmit }: { task: Task; onSubmit: (status: string, progress: number) => void | Promise<void> }) {
  return <form className="dialog-form" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); const status = String(data.get("status") ?? "To Do"); void onSubmit(status, status === "Done" ? 100 : Math.max(0, Math.min(100, Number(data.get("progress") ?? 0)))); }}>
    <div className="wide-label"><p>{task.description || "Update your assigned work status so Admin and Meryem can review it."}</p></div>
    <label>Status<select name="status" defaultValue={task.status ?? (task.done ? "Done" : "To Do")}>{["To Do", "In Progress", "Review", "Done"].map(status => <option key={status}>{status}</option>)}</select></label>
    <label>Progress %<input name="progress" type="number" min="0" max="100" defaultValue={task.progress ?? 0} /></label>
    <button className="primary" type="submit">Send progress update</button>
  </form>;
}

function TeamReference({ members, setMembers, clients, projects, setProjects, tasks, setTasks, currentUser, setDialog, setToast }: { members: TeamMember[]; setMembers: React.Dispatch<React.SetStateAction<TeamMember[]>>; clients: Client[]; projects: Project[]; setProjects: React.Dispatch<React.SetStateAction<Project[]>>; tasks: Task[]; setTasks: React.Dispatch<React.SetStateAction<Task[]>>; currentUser: TeamMember; setDialog: (dialog: DialogState) => void; setToast: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All");
  const [status, setStatus] = useState("All");
  const [load, setLoad] = useState("All");
  const [layout, setLayout] = useState<"cards" | "table">("cards");
  const canAssign = ["ADMIN", "PROJECT_MANAGER"].includes(currentUser.role);
  const roleLabel = (value: TeamMember["role"]) => value.split("_").map(part => part[0] + part.slice(1).toLowerCase()).join(" ");
  const staff = [...new Map(members.map(member => [member.id, { ...member, role: normalizeTeamRole(member.role) }])).values()].filter(member => member.role !== "CLIENT");
  const visible = staff.filter(member =>
    (!query.trim() || `${member.name} ${member.email} ${member.department ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()))
    && (role === "All" || member.role === role)
    && (status === "All" || (member.presenceStatus ?? "Offline") === status)
    && (load === "All" || (member.loadStatus ?? "Underloaded") === load)
  );
  const averageWorkload = staff.length ? Math.round(staff.reduce((sum, member) => sum + (member.workload ?? 0), 0) / staff.length) : 0;
  const completedTasks = tasks.filter(task => task.done).length;
  const overdueTasks = tasks.filter(task => !task.done && /^\d{4}-\d{2}-\d{2}$/.test(task.due) && new Date(`${task.due}T23:59:59`) < new Date()).length;
  const highLoad = staff.filter(member => (member.workload ?? 0) >= 70).length;
  const mediumLoad = staff.filter(member => (member.workload ?? 0) >= 40 && (member.workload ?? 0) < 70).length;
  const lowLoad = staff.filter(member => (member.workload ?? 0) < 40).length;
  const invite = () => setDialog({ title: "Invite team member", body: <MemberForm onSubmit={async member => { const created = await crmRequest<TeamMember & { temporaryPassword?: string }>("users", "POST", member); setMembers(prev => [...prev, created]); setDialog({ title: "Temporary login credential", body: <div className="credential-card"><p>Copy this password now. It is shown only once and should be changed after the first login.</p><code>{created.temporaryPassword ?? "Generated securely"}</code><button className="primary" onClick={() => { if (created.temporaryPassword) void navigator.clipboard.writeText(created.temporaryPassword); setToast("Temporary password copied"); }}>Copy password</button></div> }); setToast("Team member created"); }} /> });
  const viewProfile = (member: TeamMember) => setDialog({ title: `${member.name} — ${roleLabel(member.role)}`, body: <div><div className="detail-grid"><span>Name<b>{member.name}</b></span><span>Email<b>{member.email}</b></span><span>Phone<b>{member.phone || "—"}</b></span><span>Department<b>{member.department || "—"}</b></span><span>Role<b>{roleLabel(member.role)}</b></span><span>Status<b>{member.presenceStatus ?? "Offline"}</b></span><span>Active projects<b>{member.assignedProjects ?? 0}</b></span><span>Active tasks<b>{member.assignedTasks ?? 0}</b></span><span>Capacity<b>{member.assignedHours ?? 0}h / {member.weeklyCapacityHours ?? 40}h</b></span><span>Performance<b>{member.performanceScore ?? 0}%</b></span><span>Last login<b>{member.lastLogin ? new Date(member.lastLogin).toLocaleString() : "—"}</b></span><span>Last activity<b>{member.lastActivity ? new Date(member.lastActivity).toLocaleString() : "—"}</b></span></div>{currentUser.role === "ADMIN" && <div className="profile-actions"><button className="secondary" onClick={() => setDialog({ title: `Edit ${member.name}`, body: <MemberForm initial={member} onSubmit={async changes => { const updated = await crmRequest<TeamMember>("users", "PATCH", changes, member.id); setMembers(prev => prev.map(item => item.id === member.id ? { ...item, ...updated } : item)); setDialog(null); setToast("Team member updated"); }} /> })}>Edit profile</button>{member.role !== "ADMIN" && <button className="secondary danger" onClick={async () => { await crmRequest("users", "DELETE", undefined, member.id); setMembers(prev => prev.filter(item => item.id !== member.id)); setDialog(null); setToast("Team member deleted"); }}>Delete member</button>}</div>}</div> });
  const assignTask = (member: TeamMember) => setDialog({ title: `Assign task to ${member.name}`, body: <TaskForm initial={{ id: 0, title: "", assignedTo: member.id, assignee: member.name, priority: "Medium", due: "", done: false, status: "To Do" }} team={staff} onSubmit={async task => { const submitted = { ...task, assignedTo: member.id, assignee: member.name }; const created = await crmRequest<Partial<Task> & { id: number; deadline?: string | null }>("tasks", "POST", submitted); setTasks(previous => [...previous, normalizeCreatedTask(created, submitted, staff)]); setDialog(null); setToast("Task assigned"); }} /> });
  const assignProject = (member: TeamMember) => setDialog({ title: `Assign project to ${member.name}`, body: <ProjectForm initial={{ id: 0, title: "", client: "", clientId: clients[0]?.id, ownerId: member.id, owner: member.name, due: "", progress: 0, status: "Not Started", color: "#4f7cff" }} status="Not Started" clients={clients} team={staff} onSubmit={async project => { const created = await crmRequest<any>("projects", "POST", { ...project, ownerId: member.id }); setProjects(previous => [...previous, { ...project, id: created.id, ownerId: member.id, owner: member.name }]); setDialog(null); setToast("Project assigned"); }} /> });
  const viewTasks = (member: TeamMember) => setDialog({ title: `${member.name}'s tasks`, body: <div className="member-task-list">{tasks.filter(task => task.assignedTo === member.id).map(task => <article key={task.id}><div><b>{task.title}</b><span>{task.priority} · {task.status ?? (task.done ? "Done" : "To Do")}</span></div><small>{task.due || "No deadline"}</small></article>)}{!tasks.some(task => task.assignedTo === member.id) && <p className="empty">No tasks assigned.</p>}</div> });
  const actions = (member: TeamMember) => <div className="profile-actions"><button title="View member" onClick={() => viewProfile(member)}><Eye />View</button><button title={canAssign ? "Assign task" : "View tasks"} onClick={() => canAssign ? assignTask(member) : viewTasks(member)}><ListPlus />Tasks</button><button title="Open profile" onClick={() => viewProfile(member)}><UserRound />Profile</button></div>;
  const resetFilters = () => { setQuery(""); setRole("All"); setStatus("All"); setLoad("All"); };
  return <div className="staff-management-page"><PageHead eyebrow="Dashboard  •  Staff" title="Staff Management"><button className="secondary staff-view-toggle" onClick={() => setLayout(value => value === "cards" ? "table" : "cards")}><Menu />{layout === "cards" ? "Table View" : "Card View"}</button>{currentUser.role === "ADMIN" && <button className="primary" onClick={invite}>＋ Invite Member</button>}</PageHead>
    <div className="staff-kpis">{[
      { label: "Total Staff", value: staff.length, meta: "Workspace team", tone: "members", icon: <UsersRound /> },
      { label: "Online Now", value: staff.filter(member => member.presenceStatus === "Online").length, meta: `${staff.length ? Math.round(staff.filter(member => member.presenceStatus === "Online").length / staff.length * 100) : 0}% of team`, tone: "online", icon: <Activity /> },
      { label: "Active Projects", value: projects.filter(project => project.status === "In Progress").length, meta: "Live delivery", tone: "projects", icon: <BriefcaseBusiness /> },
      { label: "Open Tasks", value: tasks.filter(task => !task.done).length, meta: "Requires action", tone: "tasks", icon: <ClipboardCheck /> },
      { label: "Avg. Workload", value: `${averageWorkload}%`, meta: "Team capacity", tone: "workload", icon: <Activity /> },
      { label: "Tasks Completed", value: completedTasks, meta: "All-time delivery", tone: "completed", icon: <ClipboardCheck /> },
      { label: "Overdue Tasks", value: overdueTasks, meta: "Requires attention", tone: "overdue", icon: <Bell /> },
      { label: "On Leave Today", value: staff.filter(member => member.presenceStatus === "Away").length, meta: "Members", tone: "leave", icon: <CalendarDays /> },
    ].map(({ label, value, meta, tone, icon }) => <article className={`staff-kpi ${tone}`} key={label}><i>{icon}</i><div><small>{label}</small><strong>{value}</strong><span>{meta}</span></div></article>)}</div>
    <div className="staff-toolbar"><div className="inner-search"><Search /><input aria-label="Search employee" placeholder="Search staff by name, role or email…" value={query} onChange={event => setQuery(event.target.value)} /></div><select aria-label="Filter by role" value={role} onChange={event => setRole(event.target.value)}><option value="All">All Roles</option>{["ADMIN","SUPERVISOR","PROJECT_MANAGER","CONTENT_MANAGER","DESIGNER","EMPLOYEE","INTERN"].map(item => <option key={item} value={item}>{roleLabel(item as TeamMember["role"])}</option>)}</select><select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="All">All Status</option>{["Online","Offline","Busy","Away"].map(item => <option key={item}>{item}</option>)}</select><button className="secondary" onClick={resetFilters}><Search />Filters</button></div>
    <section className="staff-workload"><div className="staff-workload-main"><header><div><h3>Team workload</h3><p>Capacity overview and balance</p></div><select aria-label="Filter workload" value={load} onChange={event => setLoad(event.target.value)}><option>All</option>{["Underloaded","Normal","High","Overloaded"].map(item => <option key={item}>{item}</option>)}</select></header><div className="staff-workload-list">{visible.map(member => <article key={member.id} tabIndex={0} data-chart-tooltip={`${member.name}: ${member.workload ?? 0}% workload, ${member.assignedTasks ?? 0} assigned tasks`}><SafeUserAvatar src={member.avatarUrl} name={member.name} className="staff-list-avatar" /><div><b>{member.name}</b><small>{roleLabel(member.role)}</small></div><progress value={Math.min(member.workload ?? 0,100)} max="100"/><strong>{member.workload ?? 0}%</strong><em className={(member.workload ?? 0)>=70?"high":(member.workload ?? 0)>=40?"medium":"low"}>{(member.workload ?? 0)>=70?"High":(member.workload ?? 0)>=40?"Medium":"Low"}</em></article>)}</div>{visible.some(member => (member.workload ?? 0) > 100) && <p className="warn">Capacity warning: {visible.filter(member => (member.workload ?? 0) > 100).map(member => member.name).join(", ")} exceeded available hours.</p>}</div><aside><h4>Workload distribution</h4><div className="staff-donut" tabIndex={0} data-chart-tooltip={`Average workload: ${averageWorkload}%. High: ${highLoad}, medium: ${mediumLoad}, low: ${lowLoad} members`} style={{background:`conic-gradient(#4a55e8 0 ${Math.min(averageWorkload,100)}%,#f6b55c ${Math.min(averageWorkload,100)}% ${Math.min(averageWorkload+18,100)}%,#ddf4e8 ${Math.min(averageWorkload+18,100)}% 100%)`}}><div><b>{averageWorkload}%</b><span>Average</span></div></div><ul><li><i className="high"/>High (70–100%) <b>{highLoad} members</b></li><li><i className="medium"/>Medium (40–69%) <b>{mediumLoad} members</b></li><li><i className="low"/>Low (0–39%) <b>{lowLoad} members</b></li></ul></aside></section>
    {layout === "cards" ? <div className="team-grid staff-team-grid">{visible.map((member, index) => { const productivity = Math.min(member.performanceScore ?? member.workload ?? 0, 100); return <article className="card team-card staff-member-card" key={member.id}><div className="team-card-head staff-identity"><span className="staff-avatar-slot"><SafeUserAvatar src={member.avatarUrl} name={member.name} className={`team-avatar avatar-photo t${index % 6}`} /><i className={`staff-presence-dot ${(member.presenceStatus ?? "Offline").toLowerCase()}`}/></span><div className="staff-identity-copy"><h3 title={member.name}>{member.name}</h3><p>{member.department || roleLabel(member.role)}</p></div><em className={`staff-presence-badge ${(member.presenceStatus ?? "Offline").toLowerCase()}`}>{member.presenceStatus ?? "Offline"}</em></div><div className="team-metrics" aria-label={`${member.name} work metrics`}><span><b>{member.assignedProjects ?? 0}</b><small>Projects</small></span><span><b>{member.completedTasks ?? 0}</b><small>Done</small></span><span><b>{member.assignedTasks ?? 0}</b><small>Progress</small></span></div><div className="staff-productivity"><span>Productivity: <b>{productivity}%</b></span></div><progress className="staff-card-progress" aria-label={`${member.name} productivity ${productivity}%`} value={productivity} max="100"/>{actions(member)}</article>; })}</div>
    : <div className="card data-card"><table><thead><tr><th>NAME</th><th>ROLE</th><th>PROJECTS</th><th>TASKS</th><th>WORKLOAD</th><th>PERFORMANCE</th><th>STATUS</th><th>LAST ACTIVITY</th><th></th></tr></thead><tbody>{visible.map(member => <tr key={member.id}><td><b>{member.name}</b><span>{member.email}</span></td><td>{roleLabel(member.role)}</td><td>{member.assignedProjects ?? 0}</td><td>{member.assignedTasks ?? 0}</td><td><progress value={Math.min(member.workload ?? 0, 100)} max="100" /> {member.workload ?? 0}%</td><td>{member.performanceScore ?? 0}%</td><td>{member.presenceStatus ?? "Offline"}</td><td>{member.lastActivity ? new Date(member.lastActivity).toLocaleString() : "—"}</td><td>{actions(member)}</td></tr>)}</tbody></table></div>}
  </div>;
}

function Team({ members, setMembers, clients, projects, setProjects, tasks, setTasks, currentUser, setDialog, setToast }: { members: TeamMember[]; setMembers: React.Dispatch<React.SetStateAction<TeamMember[]>>; clients: Client[]; projects: Project[]; setProjects: React.Dispatch<React.SetStateAction<Project[]>>; tasks: Task[]; setTasks: React.Dispatch<React.SetStateAction<Task[]>>; currentUser: TeamMember; setDialog: (dialog: DialogState) => void; setToast: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All");
  const [status, setStatus] = useState("All");
  const [load, setLoad] = useState("All");
  const [layout, setLayout] = useState<"cards" | "table">("cards");
  const canAssign = ["ADMIN", "PROJECT_MANAGER"].includes(currentUser.role);
  const roleLabel = (value: TeamMember["role"]) => value.split("_").map(part => part[0] + part.slice(1).toLowerCase()).join(" ");
  // The API returns the complete workspace roster for internal users. This
  // filter removes external client logins only; management roles stay visible.
  const staff = [...new Map(members.map(member => [member.id, {
    ...member,
    role: normalizeTeamRole(member.role),
  }])).values()].filter(member => member.role !== "CLIENT");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visible = staff.filter(member =>
    (!normalizedQuery || `${member.name} ${member.email} ${member.department ?? ""}`.toLocaleLowerCase().includes(normalizedQuery))
    && (role === "All" || normalizeTeamRole(member.role) === role)
    && (status === "All" || (member.presenceStatus ?? "Offline") === status)
    && (load === "All" || (member.loadStatus ?? "Underloaded") === load),
  );
  const averageWorkload = staff.length ? Math.round(staff.reduce((sum, member) => sum + (member.workload ?? 0), 0) / staff.length) : 0;
  const invite = () => setDialog({ title: "Invite team member", body: <MemberForm onSubmit={async member => { const created = await crmRequest<TeamMember & { temporaryPassword?: string }>("users", "POST", member); setMembers(prev => [...prev, created]); setDialog({ title: "Temporary login credential", body: <div className="credential-card"><p>Copy this password now. It is shown only once and should be changed after the first login.</p><code>{created.temporaryPassword ?? "Generated securely"}</code><button className="primary" onClick={() => { if (created.temporaryPassword) void navigator.clipboard.writeText(created.temporaryPassword); setToast("Temporary password copied"); }}>Copy password</button></div> }); setToast("Team member created"); }} /> });
  const viewProfile = (member: TeamMember) => setDialog({ title: `${member.name} — ${roleLabel(member.role)}`, body: <div><div className="detail-grid"><span>Name<b>{member.name}</b></span><span>Email<b>{member.email}</b></span><span>Phone<b>{member.phone || "—"}</b></span><span>Role<b>{roleLabel(member.role)}</b></span><span>Join date<b>{member.joinedAt ? new Date(member.joinedAt).toLocaleDateString() : "—"}</b></span><span>Status<b>{member.presenceStatus ?? "Offline"}</b></span><span>Active projects<b>{member.assignedProjects ?? 0}</b></span><span>Active tasks<b>{member.assignedTasks ?? 0}</b></span><span>Capacity<b>{member.assignedHours ?? 0}h / {member.weeklyCapacityHours ?? 40}h</b></span><span>Completed tasks<b>{member.completedTasks ?? 0}</b></span><span>Delayed tasks<b>{member.delayedTasks ?? 0}</b></span><span>Projects delivered<b>{member.projectsDelivered ?? 0}</b></span><span>Performance<b>{member.performanceScore ?? 0}%</b></span><span>Average completion<b>{member.averageCompletionDays ?? 0} days</b></span><span>Last login<b>{member.lastLogin ? new Date(member.lastLogin).toLocaleString() : "—"}</b></span><span>Last activity<b>{member.lastActivity ? new Date(member.lastActivity).toLocaleString() : "—"}</b></span></div>{currentUser.role === "ADMIN" && <div className="profile-actions"><button className="secondary" onClick={() => setDialog({ title: `Edit ${member.name}`, body: <MemberForm initial={member} onSubmit={async changes => { const updated = await crmRequest<TeamMember>("users", "PATCH", changes, member.id); setMembers(prev => prev.map(item => item.id === member.id ? { ...item, ...updated } : item)); setDialog(null); setToast("Team member updated"); }} /> })}>Edit profile</button>{member.role !== "ADMIN" && <button className="secondary danger" onClick={async () => { await crmRequest("users", "DELETE", undefined, member.id); setMembers(prev => prev.filter(item => item.id !== member.id)); setDialog(null); setToast("Team member deleted"); }}>Delete member</button>}</div>}</div> });
  const assignTask = (member: TeamMember) => setDialog({ title: `Assign task to ${member.name}`, body: <TaskForm initial={{ id: 0, title: "", assignedTo: member.id, assignee: member.name, priority: "Medium", due: "", done: false, status: "To Do" }} team={staff} onSubmit={async task => { const submitted = { ...task, assignedTo: member.id, assignee: member.name }; const created = await crmRequest<Partial<Task> & { id: number; deadline?: string | null }>("tasks", "POST", submitted); setTasks(previous => [...previous, normalizeCreatedTask(created, submitted, staff)]); setDialog(null); setToast("Task assigned"); }} /> });
  const assignProject = (member: TeamMember) => setDialog({ title: `Assign project to ${member.name}`, body: <ProjectForm initial={{ id: 0, title: "", client: "", clientId: clients[0]?.id, ownerId: member.id, owner: member.name, due: "", progress: 0, status: "Not Started", color: "#4f7cff" }} status="Not Started" clients={clients} team={staff} onSubmit={async project => { const created = await crmRequest<any>("projects", "POST", { ...project, ownerId: member.id }); setProjects(previous => [...previous, { ...project, id: created.id, ownerId: member.id, owner: member.name }]); setDialog(null); setToast("Project assigned"); }} /> });
  const actions = (member: TeamMember) => <div className="profile-actions"><button onClick={() => viewProfile(member)}><Eye />View</button>{canAssign && <><button onClick={() => assignTask(member)}><ListPlus />Assign task</button><button onClick={() => assignProject(member)}><FolderPlus />Assign project</button></>}</div>;
  return <><PageHead eyebrow="AGENCY" title="Team Management"><button className="secondary" onClick={() => setLayout(value => value === "cards" ? "table" : "cards")}>{layout === "cards" ? "Table view" : "Card view"}</button>{currentUser.role === "ADMIN" && <button className="primary" onClick={invite}>＋ Invite member</button>}</PageHead>
    <div className="stats staff-stats">{[["Total Team Members",staff.length],["Online Members",staff.filter(member => member.presenceStatus === "Online").length],["Active Projects",projects.filter(project => project.status === "In Progress").length],["Open Tasks",tasks.filter(task => !task.done).length],["Average Workload",`${averageWorkload}%`]].map(([label, value]) => <div className="stat" key={label}><span>{label}</span><strong>{value}</strong><small>Live database</small></div>)}</div>
    <div className="toolbar"><div className="inner-search">⌕ <input aria-label="Search employee" placeholder="Search employee…" value={query} onChange={event => setQuery(event.target.value)} /></div><select aria-label="Filter by role" value={role} onChange={event => setRole(event.target.value)}><option>All</option>{["ADMIN","SUPERVISOR","PROJECT_MANAGER","CONTENT_MANAGER","DESIGNER","EMPLOYEE","INTERN"].map(item => <option key={item} value={item}>{roleLabel(item as TeamMember["role"])}</option>)}</select><select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option>All</option>{["Online","Offline","Busy","Away"].map(item => <option key={item}>{item}</option>)}</select><select aria-label="Filter by workload" value={load} onChange={event => setLoad(event.target.value)}><option>All</option>{["Underloaded","Normal","High","Overloaded"].map(item => <option key={item}>{item}</option>)}</select></div>
    <div className="card workload"><CardTitle title="Team workload" sub="Assigned hours divided by capacity" action={`${averageWorkload}% average`} onAction={() => setLayout("table")} /><div className="legend">{visible.map(member => <p key={member.id}><span>{member.name} · {member.loadStatus}</span><progress value={Math.min(member.workload ?? 0, 100)} max="100" /><b>{member.workload ?? 0}%</b></p>)}</div>{visible.some(member => (member.workload ?? 0) > 100) && <p className="warn">Capacity warning: {visible.filter(member => (member.workload ?? 0) > 100).map(member => member.name).join(", ")} exceeded available hours.</p>}</div>
    {layout === "cards" ? <div className="team-grid">{visible.map((member, index) => <div className="card team-card" key={member.id}><div className="team-card-head"><span className={`team-avatar t${index % 6}`}>{member.name.split(" ").map(part => part[0]).join("").slice(0,2)}</span><i className={(member.presenceStatus ?? "Offline").toLowerCase()}/><div><h3>{member.name}</h3><p>{roleLabel(member.role)} · {member.presenceStatus ?? "Offline"}</p><a href={`mailto:${member.email}`}>{member.email}</a></div></div><div className="team-metrics"><span><b>{member.assignedProjects ?? 0}</b>Projects</span><span><b>{member.assignedTasks ?? 0}</b>Tasks</span><span><b>{member.lastActivity ? new Date(member.lastActivity).toLocaleDateString() : "—"}</b>Last activity</span></div><div className="team-progress"><label><span>Workload</span><b>{member.workload ?? 0}%</b></label><progress value={Math.min(member.workload ?? 0, 100)} max="100" /><label><span>Performance</span><b>{member.performanceScore ?? 0}%</b></label><progress className="performance" value={member.performanceScore ?? 0} max="100" /></div>{actions(member)}</div>)}</div>
    : <div className="card data-card"><table><thead><tr><th>NAME</th><th>ROLE</th><th>PROJECTS</th><th>TASKS</th><th>WORKLOAD</th><th>PERFORMANCE</th><th>STATUS</th><th>LAST ACTIVITY</th><th></th></tr></thead><tbody>{visible.map(member => <tr key={member.id}><td><b>{member.name}</b><span>{member.email}</span></td><td>{roleLabel(member.role)}</td><td>{member.assignedProjects ?? 0}</td><td>{member.assignedTasks ?? 0}</td><td><progress value={Math.min(member.workload ?? 0, 100)} max="100" /> {member.workload ?? 0}%</td><td>{member.performanceScore ?? 0}%</td><td>{member.presenceStatus ?? "Offline"}</td><td>{member.lastActivity ? new Date(member.lastActivity).toLocaleString() : "—"}</td><td>{actions(member)}</td></tr>)}</tbody></table></div>}
  </>;
}

function MemberForm({ initial, onSubmit }: { initial?: TeamMember; onSubmit: (member: Omit<TeamMember, "id"> & { id?: number; password?: string }) => void | Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    const data = new FormData(event.currentTarget);
    try {
      await onSubmit({ id: initial?.id, name: String(data.get("name")).trim(), email: String(data.get("email")).trim().toLowerCase(), role: String(data.get("role")) as TeamMember["role"], phone: String(data.get("phone") ?? "").trim(), department: String(data.get("department") ?? "").trim(), weeklyCapacityHours: Number(data.get("weeklyCapacityHours") ?? 40), password: undefined });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save this staff member.");
    } finally {
      setSaving(false);
    }
  };
  return <form className="dialog-form" onSubmit={submit}>{formError && <p className="form-error" role="alert">{formError}</p>}<label>Name<input name="name" defaultValue={initial?.name} disabled={saving} required /></label><label>Email<input name="email" type="email" autoCapitalize="none" spellCheck={false} defaultValue={initial?.email} disabled={saving} required /></label><label>Role<select name="role" defaultValue={initial?.role ?? "EMPLOYEE"} disabled={saving}><option value="EMPLOYEE">Employee</option><option value="SUPERVISOR">Supervisor</option><option value="PROJECT_MANAGER">Project Manager</option><option value="CONTENT_MANAGER">Content Manager</option><option value="DESIGNER">Designer</option><option value="INTERN">Intern</option><option value="CLIENT">Client</option><option value="ADMIN">Administrator</option></select></label><label>Phone<input name="phone" defaultValue={initial?.phone ?? ""} disabled={saving} /></label><label>Department<input name="department" defaultValue={initial?.department ?? ""} disabled={saving} /></label><label>Weekly capacity (hours)<input name="weeklyCapacityHours" type="number" min="1" max="168" defaultValue={initial?.weeklyCapacityHours ?? 40} disabled={saving} required /></label>{!initial && <p className="form-help">A secure temporary password will be generated automatically and shown once after the member is created.</p>}<button className="primary" disabled={saving}>{saving ? "Saving…" : "Save member"}</button></form>;
}

function WorkspaceForm({ onSubmit }: { onSubmit: (name: string) => void }) {
  return <form className="dialog-form" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); onSubmit(String(data.get("name"))); }}><label>Workspace name<input name="name" required /></label><button className="primary">Create workspace</button></form>;
}

function CalendarReference({ meetings, setMeetings, clients, projects, team, canEdit, setToast }: { meetings: CalendarEvent[]; setMeetings: React.Dispatch<React.SetStateAction<CalendarEvent[]>>; clients: Client[]; projects: Project[]; team: TeamMember[]; canEdit: boolean; setToast: (message: string) => void }) {
  const [filter, setFilter] = useState("All Events");
  const [layout, setLayout] = useState<"Month" | "Week" | "List">("Month");
  const [cursor, setCursor] = useState(() => new Date());
  const [showCreate, setShowCreate] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [renderedAt] = useState(() => Date.now());
  const filterMap: Record<string, CalendarEvent["type"] | undefined> = { Meetings: "Meeting", Calls: "Call", "Follow-ups": "Follow-up", Tasks: "Task", Projects: "Project", "Team Events": "Team Event" };
  const visible = meetings.filter(event => !filterMap[filter] || event.type === filterMap[filter]).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const upcoming = visible.filter(event => +new Date(event.startsAt) >= renderedAt);
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(1 - monthStart.getDay());
  const monthDays = Array.from({ length: 42 }, (_, index) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index));
  const startOfWeek = new Date(cursor);
  startOfWeek.setDate(cursor.getDate() - cursor.getDay());
  const weekDays = Array.from({ length: 7 }, (_, index) => new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + index));
  const weekLabels = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const eventsForDay = (day: Date) => visible.filter(event => new Date(event.startsAt).toDateString() === day.toDateString());
  const move = (direction: number) => setCursor(previous => {
    const next = new Date(previous);
    if (layout === "Month") next.setMonth(next.getMonth() + direction);
    else next.setDate(next.getDate() + direction * 7);
    return next;
  });
  const remove = async (event: CalendarEvent) => {
    if (event.readOnly || event.source !== "calendar") return;
    if (!window.confirm(`Delete "${event.title}"? This action cannot be undone.`)) return;
    try {
      await calendarRequest("DELETE", undefined, event.sourceId);
      setMeetings(previous => previous.filter(item => item.id !== event.id));
      if (editingEvent?.id === event.id) setEditingEvent(null);
      setToast("Calendar event deleted");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to delete event");
    }
  };

  const createEvent = async (values: Record<string, unknown>) => {
    try {
      type CreateCalendarResponse = {
        event: CalendarEvent;
        whatsappDelivery?: { queued?: number; skipped?: string; invalid?: number };
      };
      const created = await calendarRequest<CreateCalendarResponse>("POST", values);
      setMeetings(previous => [...previous.filter(item => item.id !== created.event.id), created.event]
        .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)));
      setCursor(new Date(created.event.startsAt));
      setShowCreate(false);
      setToast(created.whatsappDelivery?.queued
        ? `Calendar event created; ${created.whatsappDelivery.queued} WhatsApp notification${created.whatsappDelivery.queued === 1 ? "" : "s"} queued`
        : "Calendar event created");
      // Keep the just-created event in local state. The global refresh will
      // reconcile it later; an immediate stale GET must not erase it from the grid.
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to create event");
    }
  };

  const updateEvent = async (values: Record<string, unknown>) => {
    if (!editingEvent) return;
    try {
      type UpdateCalendarResponse = { event: CalendarEvent };
      const updated = await calendarRequest<UpdateCalendarResponse>("PATCH", values, editingEvent.sourceId);
      setMeetings(previous => [...previous.filter(item => item.id !== updated.event.id), updated.event]
        .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)));
      setCursor(new Date(updated.event.startsAt));
      setEditingEvent(null);
      setToast("Calendar event updated");
      // Keep the just-created event in local state. The global refresh will
      // reconcile it later; an immediate stale GET must not erase it from the grid.
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to update event");
    }
  };

  const todayLabel = new Date().toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "long", year: "numeric" });

  return <div className="calendar-premium">
    <PageHead eyebrow="View and manage your schedule, meetings and important events." title="Calendar"><div className="calendar-date-pill">▣ <span>{todayLabel}</span></div></PageHead>
    <div className="calendar-commandbar">
      <div className="calendar-navigation"><button className="secondary" onClick={() => setCursor(new Date())}>Today</button><button className="calendar-arrow" onClick={() => move(-1)} aria-label="Previous period">‹</button><button className="calendar-arrow" onClick={() => move(1)} aria-label="Next period">›</button><strong>{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</strong></div>
      <div className="calendar-view-switch">{(["Month", "Week", "List"] as const).map(item => <button className={layout === item ? "active" : ""} key={item} onClick={() => setLayout(item)}>{item === "List" ? "Agenda" : item}</button>)}</div>
      {canEdit && <button className="primary calendar-new-event" onClick={() => setShowCreate(value => !value)}>＋ {showCreate ? "Close form" : "New Event"} <span>⌄</span></button>}
    </div>
    {canEdit && showCreate && <div className="card data-card calendar-create"><MeetingForm clients={clients} projects={projects} team={team} onSubmit={createEvent} /></div>}
    {canEdit && editingEvent && <div className="card data-card calendar-create calendar-edit-card">
      <div className="calendar-edit-heading"><div><small>EDIT EVENT</small><h3>{editingEvent.title}</h3></div><button className="secondary" type="button" onClick={() => setEditingEvent(null)}>Cancel</button></div>
      <MeetingForm clients={clients} projects={projects} team={team} initial={editingEvent} submitLabel="Save changes" onSubmit={updateEvent} />
    </div>}
    <div className="calendar-filter-row"><select aria-label="Filter calendar by type" value={filter} onChange={event => setFilter(event.target.value)}>{["All Events", "Meetings", "Calls", "Follow-ups", "Tasks", "Projects", "Team Events"].map(item => <option key={item}>{item}</option>)}</select></div>

    <div className="calendar-shell">
      <div className="calendar-primary">
        {layout === "Month" && <div className="card calendar-month"><div className="calendar-weekdays">{weekLabels.map(label => <span key={label}>{label}</span>)}</div><div className="calendar-grid">{monthDays.map(day => {
          const dayEvents = eventsForDay(day);
          const isToday = day.toDateString() === new Date().toDateString();
          return <section className={`${day.getMonth() === cursor.getMonth() ? "calendar-day" : "calendar-day muted"}${isToday ? " today" : ""}`} key={day.toISOString()}><b>{day.getDate()}</b>{dayEvents.slice(0, 3).map(event => <span className={`calendar-event ${event.source} type-${event.type.toLowerCase().replaceAll(" ", "-")}`} key={event.id} title={`${event.title} · ${new Date(event.startsAt).toLocaleTimeString()}`}><small>{new Date(event.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>{event.title}</span>)}{dayEvents.length > 3 && <em>+{dayEvents.length - 3} more</em>}</section>;
        })}</div></div>}
        {layout === "Week" && <div className="card calendar-week">{weekDays.map(day => <section key={day.toISOString()}><h3>{day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</h3>{eventsForDay(day).map(event => <article key={event.id}><b>{new Date(event.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b><span>{event.title}</span><small>{event.type}</small></article>)}</section>)}</div>}
        {layout === "List" && <div className="card data-card calendar-agenda"><table><thead><tr><th>EVENT</th><th>TYPE</th><th>START</th><th>ATTENDEES</th><th>REMINDER</th><th>ACTIONS</th></tr></thead><tbody>{visible.map(event => <tr key={event.id}><td><b>{event.title}</b><span>{event.location || event.notes || ""}</span></td><td>{event.type}</td><td>{new Date(event.startsAt).toLocaleString()}</td><td>{event.attendeeIds.map(id => team.find(member => member.id === id)?.name).filter(Boolean).join(", ") || "—"}</td><td>{event.reminderAt ? new Date(event.reminderAt).toLocaleString() : "—"}</td><td>{canEdit && !event.readOnly && event.source === "calendar" ? <div className="calendar-row-actions"><button className="secondary" type="button" onClick={() => { setShowCreate(false); setEditingEvent(event); }} title="Edit event"><Pencil /> Edit</button><button className="danger" type="button" onClick={() => void remove(event)} title="Delete event"><Trash2 /> Delete</button></div> : <span className="calendar-readonly-label">{event.source === "calendar" ? "Read only" : "Managed from " + event.source}</span>}</td></tr>)}</tbody></table>{!visible.length && <div className="empty">No calendar events.</div>}</div>}
        <div className="calendar-legend"><span>Event Types</span>{[["Meeting", "violet"], ["Call", "green"], ["Follow-up", "orange"], ["Task", "blue"], ["Project", "red"], ["Team Event", "pink"]].map(([label, tone]) => <i key={label} className={tone}>{label}</i>)}</div>
      </div>
      <aside className="calendar-rail">
        <div className="card calendar-mini"><header><b>{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b><span><button onClick={() => move(-1)}>‹</button><button onClick={() => move(1)}>›</button></span></header><div className="calendar-mini-labels">{weekLabels.map(label => <small key={label}>{label.slice(0, 2)}</small>)}</div><div className="calendar-mini-days">{monthDays.slice(0, 35).map(day => <button className={`${day.getMonth() !== cursor.getMonth() ? "muted" : ""}${day.toDateString() === cursor.toDateString() ? " active" : ""}`} key={day.toISOString()} onClick={() => setCursor(day)}>{day.getDate()}{eventsForDay(day).length > 0 && <i />}</button>)}</div></div>
        <div className="calendar-upcoming-stack"><div className="card calendar-upcoming"><header><h3>Upcoming Events</h3><a href="/#/calendar" className="calendar-view-all">View all</a></header><div>{upcoming.slice(0, 5).map((event, index) => { const date = new Date(event.startsAt); return <article key={event.id}><time><b>{date.toLocaleDateString("fr-FR", { day: "2-digit" })}</b><small>{date.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}</small></time><i className={`tone-${index % 5}`} /><span><b>{event.title}</b><small>{event.location || event.type}</small></span><em>{date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</em></article>; })}{!upcoming.length && <p>No upcoming events.</p>}</div></div><div className="card calendar-empty"><div aria-hidden="true">▦</div><span><b>No more events</b><small>You&apos;re all caught up!</small>{canEdit && <button onClick={() => setShowCreate(true)}>＋ New Event</button>}</span></div></div>
      </aside>
    </div>
  </div>;
}

function Calendar({ meetings, setMeetings, clients, projects, team, canEdit, setToast }: { meetings: CalendarEvent[]; setMeetings: React.Dispatch<React.SetStateAction<CalendarEvent[]>>; clients: Client[]; projects: Project[]; team: TeamMember[]; canEdit: boolean; setToast: (message: string) => void }) {
  const [filter, setFilter] = useState("All Events");
  const [layout, setLayout] = useState<"Month" | "Week" | "List">("Month");
  const [cursor, setCursor] = useState(() => new Date());
  const [showCreate, setShowCreate] = useState(false);
  const [renderedAt] = useState(() => Date.now());
  const filterMap: Record<string, CalendarEvent["type"] | undefined> = { Meetings: "Meeting", Calls: "Call", "Follow-ups": "Follow-up", Tasks: "Task", Projects: "Project", "Team Events": "Team Event" };
  const visible = meetings.filter(event => !filterMap[filter] || event.type === filterMap[filter]).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
  const startOfWeek = new Date(cursor);
  startOfWeek.setDate(cursor.getDate() - cursor.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  const weekDays = Array.from({ length: 7 }, (_, index) => new Date(startOfWeek.getTime() + index * 86_400_000));
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(1 - monthStart.getDay());
  const monthDays = Array.from({ length: 42 }, (_, index) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index));
  const eventsForDay = (day: Date) => visible.filter(event => new Date(event.startsAt).toDateString() === day.toDateString());
  const move = (direction: number) => setCursor(previous => {
    const next = new Date(previous);
    if (layout === "Month") next.setMonth(next.getMonth() + direction);
    else next.setDate(next.getDate() + 7 * direction);
    return next;
  });
  const remove = async (event: CalendarEvent) => {
    if (event.readOnly) return;
    await calendarRequest("DELETE", undefined, event.sourceId);
    setMeetings(previous => previous.filter(item => item.id !== event.id));
    setToast("Calendar event deleted");
  };
  return <><PageHead eyebrow="SCHEDULE" title="Calendar">{canEdit && <button className="primary" onClick={() => setShowCreate(value => !value)}>＋ {showCreate ? "Close form" : "New event"}</button>}</PageHead>
    {canEdit && showCreate && (
      <div className="card data-card calendar-create">
        <MeetingForm
          clients={clients}
          projects={projects}
          team={team}
          onSubmit={async values => {
            type CreateCalendarResponse = {
              event: CalendarEvent;
              whatsappDelivery?: { queued?: number };
            };

            const created = await calendarRequest<CreateCalendarResponse>("POST", values);

            setMeetings(previous => {
              const withoutDuplicate = previous.filter(item => item.id !== created.event.id);
              return [...withoutDuplicate, created.event].sort(
                (a, b) => +new Date(a.startsAt) - +new Date(b.startsAt),
              );
            });

            setCursor(new Date(created.event.startsAt));
            setShowCreate(false);
            setToast(
              created.whatsappDelivery?.queued
                ? `Calendar event created; ${created.whatsappDelivery.queued} WhatsApp notifications queued`
                : "Calendar event created and attendees notified",
            );

            // Do not immediately replace local state with a possibly stale
            // calendar GET. The normal CRM refresh will reconcile server state.
          }}
        />
      </div>
    )}
    <div className="toolbar"><select aria-label="Filter calendar by type" value={filter} onChange={event => setFilter(event.target.value)}>{["All Events","Meetings","Calls","Follow-ups","Tasks","Projects","Team Events"].map(item => <option key={item}>{item}</option>)}</select><div className="profile-actions">{(["Month","Week","List"] as const).map(item => <button className={layout === item ? "primary" : "secondary"} key={item} onClick={() => setLayout(item)}>{item}</button>)}</div>{layout !== "List" && <div className="profile-actions"><button className="secondary" onClick={() => move(-1)}>←</button><button className="secondary" onClick={() => setCursor(new Date())}>Today</button><button className="secondary" onClick={() => move(1)}>→</button></div>}</div>
    {layout === "Month" && <div className="card calendar-grid">{monthDays.map(day => <section className={day.getMonth() === cursor.getMonth() ? "calendar-day" : "calendar-day muted"} key={day.toISOString()}><b>{day.getDate()}</b>{eventsForDay(day).slice(0, 4).map(event => <span className={`calendar-event ${event.source}`} key={event.id} title={`${event.title} · ${new Date(event.startsAt).toLocaleTimeString()}`}>{event.title}</span>)}</section>)}</div>}
    {layout === "Week" && <div className="card calendar-week">{weekDays.map(day => <section key={day.toISOString()}><h3>{day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</h3>{eventsForDay(day).map(event => <article key={event.id}><b>{new Date(event.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b><span>{event.title}</span><small>{event.type}</small></article>)}</section>)}</div>}
    {layout === "List" && <div className="card data-card"><table><thead><tr><th>EVENT</th><th>TYPE</th><th>START</th><th>ATTENDEES</th><th>REMINDER</th><th></th></tr></thead><tbody>{visible.map(event => <tr key={event.id}><td><b>{event.title}</b><span>{event.location || event.notes || ""}</span></td><td>{event.type}</td><td>{new Date(event.startsAt).toLocaleString()}</td><td>{event.attendeeIds.map(id => team.find(member => member.id === id)?.name).filter(Boolean).join(", ") || "—"}</td><td>{event.reminderAt ? new Date(event.reminderAt).toLocaleString() : "—"}</td><td>{canEdit && !event.readOnly && <button className="danger" onClick={() => void remove(event)}>Delete</button>}</td></tr>)}</tbody></table>{!visible.length && <div className="empty">No calendar events.</div>}</div>}
    <div className="card activity"><CardTitle title="Upcoming events" sub="Next scheduled items" action={`${visible.filter(event => +new Date(event.startsAt) >= renderedAt).length} upcoming`} onAction={() => setLayout("List")} />{visible.filter(event => +new Date(event.startsAt) >= renderedAt).slice(0, 5).map(event => <div className="activity-row" key={event.id}><i className="blue">□</i><div><p>{event.title}</p><b>{event.type}</b><small>{new Date(event.startsAt).toLocaleString()}</small></div></div>)}</div>
  </>;
}

function MeetingForm({
  clients,
  projects,
  team,
  onSubmit,
  initial,
  submitLabel = "Save event",
}: {
  clients: Client[];
  projects: Project[];
  team: TeamMember[];
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  initial?: CalendarEvent | null;
  submitLabel?: string;
}) {
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setSaving(true);
    try {
      const startsRaw = String(data.get("startsAt") ?? "");
      const endsRaw = String(data.get("endsAt") ?? "");
      const reminderRaw = String(data.get("reminderAt") ?? "");
      await onSubmit({
        title: String(data.get("title") ?? "").trim(),
        eventType: data.get("eventType"),
        // datetime-local values describe the browser's local wall clock. Convert
        // them to ISO before sending so a UTC Worker cannot shift the slot.
        startsAt: startsRaw ? new Date(startsRaw).toISOString() : "",
        endsAt: endsRaw ? new Date(endsRaw).toISOString() : "",
        reminderAt: reminderRaw ? new Date(reminderRaw).toISOString() : null,
        attendeeIds: data.getAll("attendeeIds").map(Number).filter(Number.isFinite),
        clientId: Number(data.get("clientId")) || null,
        projectId: Number(data.get("projectId")) || null,
        location: String(data.get("location") ?? "").trim(),
        notes: String(data.get("notes") ?? "").trim(),
      });
      form.reset();
    } finally {
      setSaving(false);
    }
  };

  const localInputValue = (value?: string | null) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  };

  return (
    <form className="dialog-form" onSubmit={submit}>
      <label>Title<input name="title" defaultValue={initial?.title ?? ""} required disabled={saving} /></label>
      <label>
        Type
        <select name="eventType" defaultValue={initial?.type ?? "Meeting"} disabled={saving}>
          {["Meeting", "Call", "Follow-up", "Team Event"].map(item => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>Starts<input name="startsAt" type="datetime-local" defaultValue={localInputValue(initial?.startsAt)} required disabled={saving} /></label>
      <label>Ends<input name="endsAt" type="datetime-local" defaultValue={localInputValue(initial?.endsAt)} required disabled={saving} /></label>
      <label>Reminder<input name="reminderAt" type="datetime-local" defaultValue={localInputValue(initial?.reminderAt)} disabled={saving} /></label>
      <label>
        Attendees
        <select name="attendeeIds" multiple defaultValue={initial?.attendeeIds.map(String) ?? []} size={Math.min(5, Math.max(team.length, 2))} disabled={saving}>
          {team.filter(member => member.role !== "CLIENT").map(member => (
            <option key={member.id} value={member.id}>{member.name}</option>
          ))}
        </select>
      </label>
      <label>
        Client
        <select name="clientId" defaultValue={initial?.clientId ? String(initial.clientId) : ""} disabled={saving}>
          <option value="">None</option>
          {clients.map(client => <option key={client.id} value={client.id}>{client.company}</option>)}
        </select>
      </label>
      <label>
        Project
        <select name="projectId" defaultValue={initial?.projectId ? String(initial.projectId) : ""} disabled={saving}>
          <option value="">None</option>
          {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
        </select>
      </label>
      <label>Location<input name="location" defaultValue={initial?.location ?? ""} disabled={saving} /></label>
      <label className="wide-label">Notes<textarea name="notes" defaultValue={initial?.notes ?? ""} disabled={saving} /></label>
      <button className="primary" type="submit" disabled={saving}>
        {saving ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

function FileManager({ files, setFiles, clients, team, setToast, fixedClientId }: { files: FileRecord[]; setFiles: React.Dispatch<React.SetStateAction<FileRecord[]>>; clients: Client[]; team: TeamMember[]; setToast: (message: string) => void; fixedClientId?: number }) {
  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (fixedClientId) data.set("clientId", String(fixedClientId));
    if (!data.get("uploadedBy") && team[0]) data.set("uploadedBy", String(team[0].id));
    const response = await fetch("/api/files", { method: "POST", body: data });
    if (!response.ok) throw new Error("Upload failed.");
    const created = await response.json() as FileRecord;
    setFiles(prev => [...prev, created]);
    window.dispatchEvent(new Event("amana:files-changed"));
    event.currentTarget.reset();
    setToast("File uploaded");
  };
  return <div className="file-manager"><form className="upload-form" onSubmit={upload}><input name="file" type="file" required />{!fixedClientId && <select name="clientId" defaultValue=""><option value="">General file</option>{clients.map(client => <option key={client.id} value={client.id}>{client.company}</option>)}</select>}<select name="uploadedBy" defaultValue={team[0]?.id}>{team.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select><button className="primary">Upload</button></form><div className="file-list">{files.map(file => <article key={file.id}><div><b>{file.name}</b><span>{file.mimeType} · {(file.sizeBytes / 1024 ** 2).toFixed(2)} MB</span></div><a href={`/api/files?downloadId=${file.id}`}>Download</a><button className="danger" onClick={async () => { const response = await fetch(`/api/files?id=${file.id}`, { method: "DELETE" }); if (!response.ok) throw new Error("Delete failed."); setFiles(prev => prev.filter(item => item.id !== file.id)); window.dispatchEvent(new Event("amana:files-changed")); setToast("File deleted"); }}>Delete</button></article>)}</div>{!files.length && <div className="empty">No files uploaded yet.</div>}</div>;
}
