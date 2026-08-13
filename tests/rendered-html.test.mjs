import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("redirects unauthenticated dashboard requests", async () => {
  const response = await render();
  assert.equal(response.status, 307);
  assert.match(response.headers.get("location") ?? "", /\/login$/);
});

test("server-renders the Amana Digital login", async () => {
  const response = await render("/login");
  assert.equal(response.status, 200);
  const html = await response.text();
  const css = await readFile(new URL("../app/login/login.css", import.meta.url), "utf8");
  assert.match(html, /Amana Digital/);
  assert.match(html, /Welcome Back/);
  assert.match(html, /class="login-card-body"/);
  assert.match(html, /class="login-hero-inner"/);
  assert.match(css, /grid-template-columns:minmax\(390px,40fr\) minmax\(0,60fr\)/);
  assert.match(css, /grid-template-areas:"panel hero"/);
  assert.match(css, /justify-content:space-between/);
  assert.match(css, /\.login-panel\{[^}]*display:flex;align-items:center;justify-content:center/);
  assert.match(css, /\.login-card-body\{flex:1 1 auto;min-height:0;display:flex;flex-direction:column/);
  assert.match(css, /\.login-card footer\{flex:0 0 auto/);
  assert.match(css, /\.login-card footer\{[^}]*display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /\.login-meta-footer>span\{[^}]*white-space:normal;overflow-wrap:anywhere/);
  assert.match(css, /@media\(min-width:1101px\) and \(max-width:1360px\)/);
  assert.match(css, /overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain/);
  assert.match(css, /@media\(max-width:1100px\)\{\.login-premium\{grid-template-columns:1fr;grid-template-areas:"panel" "hero"/);
  assert.match(css, /overflow-x:hidden/);
  assert.match(css, /height:100vh;min-height:100vh;max-height:100vh/);
  assert.match(css, /html:has\(\.login-premium\),body:has\(\.login-premium\)\{height:100%;overflow:hidden\}/);
  assert.match(css, /@media\(min-width:1101px\) and \(max-height:679px\)/);
});

test("keeps browser assets same-origin and outside authentication redirects", async () => {
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  const proxy = await readFile(new URL("../proxy.ts", import.meta.url), "utf8");
  const vite = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.match(layout, /href="\/manifest\.webmanifest"/);
  assert.match(layout, /href="\/favicon\.svg"/);
  assert.doesNotMatch(layout, /med-amine211791\.chatgpt\.site/);
  assert.match(proxy, /manifest\.webmanifest/);
  assert.match(proxy, /firebase-messaging-sw\.js/);
  assert.match(vite, /cors: true/);
  assert.match(vite, /"localhost", "127\.0\.0\.1"/);
});

test("keeps the login route permanently in its premium dark theme", async () => {
  const page = await readFile(new URL("../app/login/page.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/login/login.css", import.meta.url), "utf8");
  assert.match(page, /className="login-page login-premium login-dark" data-theme="dark"/);
  assert.doesNotMatch(page, /amana-login-theme|toggleTheme|className="login-theme"|Use light mode|Use dark mode/);
  assert.doesNotMatch(page, /\bMoon\b|\bSun\b/);
  assert.match(css, /color-scheme:dark/);
  assert.match(css, /isolation:isolate/);
});

test("keeps page header copy in non-overlapping document flow", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.content \.page-head>div:first-child\{position:relative;min-width:0;display:flex/);
  assert.match(css, /:where\(span,h1,p\)\{position:static/);
  assert.match(css, />h1\{order:2;line-height:1\.15\}/);
  assert.match(css, />p\{order:3;line-height:1\.5\}/);
});

test("persists mobile sessions before redirecting to the dashboard", async () => {
  const loginPage = await readFile(new URL("../app/login/page.tsx", import.meta.url), "utf8");
  const loginApi = await readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8");
  const sessionApi = await readFile(new URL("../app/api/auth/session/route.ts", import.meta.url), "utf8");
  const auth = await readFile(new URL("../lib/auth.ts", import.meta.url), "utf8");
  assert.match(loginPage, /credentials: "include"/);
  assert.match(loginPage, /fetch\("\/api\/auth\/session"/);
  assert.match(loginPage, /window\.location\.replace\("\/"\)/);
  assert.doesNotMatch(loginPage, /router\.replace|router\.refresh|window\.location\.assign/);
  assert.match(auth, /x-forwarded-proto/);
  assert.match(auth, /SameSite=Lax; Max-Age=\$\{maxAge\}; Expires=/);
  assert.match(auth, /; Secure/);
  assert.match(loginApi, /sessionCookieHeader/);
  assert.match(sessionApi, /force-dynamic/);
  assert.match(sessionApi, /vary: "Cookie"/);
});

test("does not run the full database seed on normal login requests", async () => {
  const login = await readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8");
  assert.match(login, /select\(\{ id: users\.id \}\)\.from\(users\)\.limit\(1\)/);
  assert.match(login, /if \(!existingAccount\.length\) await ensureSeeded\(db\)/);
  assert.doesNotMatch(login, /const db = getDb\(\) as any;\s*await ensureSeeded\(db\);/);
});

test("ships no deferred implementation messages", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /\bTODO\b/);
});

test("switches CRM views without remounting shared data state", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(page, /window\.location\.assign\(nextHash\)/);
  assert.match(page, /addEventListener\("hashchange"/);
  assert.doesNotMatch(page, /window\.history\.pushState/);
  assert.doesNotMatch(page, /router\.push\(`\/\?view=/);
});

test("revalidates shared records and session-scoped RBAC", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const serverPage = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const auth = await readFile(new URL("../lib/auth.ts", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  const roles = await readFile(new URL("../lib/role-experience.ts", import.meta.url), "utf8");
  assert.match(page, /setInterval\(refreshSharedState, 30_000\)/);
  assert.match(page, /sessionIdentity\.current !== identity/);
  assert.match(page, /const currentRole = currentUser\.role in roleExperience \? currentUser\.role : "EMPLOYEE"/);
  assert.match(page, /experience\.modules\.includes\(item\.name\)/);
  assert.match(serverPage, /DashboardClient initialUser=\{user\}/);
  assert.match(page, /useState<TeamMember>\(initialUser\)/);
  assert.match(page, /Promise\.allSettled/);
  assert.match(auth, /resource === "tasks" && method === "PATCH"/);
  assert.match(auth, /resource === "projects" && method === "PATCH"/);
  assert.match(api, /isEmployeeRole\(ctx\.user\.role\) && ctx\.resource === "tasks" && target\.assignedTo !== ctx\.user\.id/);
  assert.match(api, /isEmployeeRole\(ctx\.user\.role\) && ctx\.resource === "projects" && target\.assignedTo !== ctx\.user\.id/);
  assert.match(auth, /canViewAllProjects[\s\S]*CONTENT_MANAGER[\s\S]*sahar/);
  assert.match(api, /involvedProjectIds[\s\S]*task\.assignedTo === user\.id[\s\S]*canViewAllProjects\(user\) \|\| row\.assignedTo === user\.id \|\| involvedProjectIds\.has\(row\.id\)/);
  assert.match(page, /authorizedProjects = projects\.filter\(project => privilegedViewer \|\| project\.ownerId === currentUser\.id \|\| involvedProjectIds\.has\(project\.id\)\)/);
  assert.match(roles, /EMPLOYEE:[\s\S]*"Projects", "Tasks", "Chat", "Calendar"/);
  assert.match(page, /<ProjectProgressForm project=\{project\}/);
  assert.match(page, /project\.ownerId === currentUser\.id/);
  assert.match(page, /canEdit=\{canManage\}/);
});

test("soft-deletes staff and safely reactivates invited accounts", async () => {
  const crmApi = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  assert.match(crmApi, /existingAccount\.disabled/);
  assert.match(crmApi, /passwordHash: await hash\(invitedPassword, 12\)/);
  assert.match(crmApi, /action: "member_reinvited"/);
  assert.match(crmApi, /set\(\{ disabled: true, lastLogin: null, lastActivity: null \}\)/);
  assert.match(crmApi, /delete\(schema\.sessions\).*existingAccount\.id/);
});

test("tracks workspace storage and keeps the universal sidebar footer", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const storageApi = await readFile(new URL("../app/api/storage/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  assert.match(schema, /sizeBytes: integer\("size_bytes"\)/);
  assert.match(storageApi, /sum\(\$\{files\.sizeBytes\}\)/);
  assert.match(page, /window\.dispatchEvent\(new Event\("amana:files-changed"\)\)/);
  assert.match(page, /storage\.usedGb/);
  assert.match(page, /className=\{`sidebar-user \$\{profileOpen \? "open" : ""\}`\}/);
  assert.match(page, /See your profile details[\s\S]*Manage your account[\s\S]*Log out from your account/);
});

test("counts CRM records and logs in live storage and supports activity cleanup", async () => {
  const storage = await readFile(new URL("../lib/storage-quota.ts", import.meta.url), "utf8");
  const storageApi = await readFile(new URL("../app/api/storage/route.ts", import.meta.url), "utf8");
  const crmApi = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(storage, /schema\.activityLogs/);
  assert.match(storage, /serializedBytes/);
  assert.match(storage, /crmBytes/);
  assert.match(storageApi, /remainingBytes/);
  assert.match(storageApi, /logs: logBytes/);
  assert.match(crmApi, /resource === "activity" && \(request\.method !== "DELETE" \|\| user\.role !== "ADMIN"\)/);
  assert.match(crmApi, /searchParams\.get\("all"\) === "true"/);
  assert.match(crmApi, /delete\(schema\.activityLogs\)\.where\(eq\(schema\.activityLogs\.workspaceId/);
  assert.match(page, /Clear all activities/);
  assert.match(page, /window\.confirm\(`Delete all/);
  assert.match(page, /button\[aria-label="Activity options"\]/);
  assert.match(page, /activity-row-menu/);
  assert.match(page, /onActivitiesChange\(\[\]\)/);
  assert.match(page, /remainingBytes/);
});

test("exports genuine styled Excel workbooks across CRM modules", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const exporter = await readFile(new URL("../lib/export-workbook.ts", import.meta.url), "utf8");
  const packageJson = await readFile(new URL("../package.json", import.meta.url), "utf8");
  assert.match(packageJson, /"exceljs"/);
  assert.match(exporter, /new ExcelJS\.Workbook/);
  assert.match(exporter, /workbook\.xlsx\.writeBuffer/);
  assert.match(exporter, /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/);
  assert.match(exporter, /fgColor: \{ argb: "FF0B3B91" \}/);
  assert.match(exporter, /rowNumber % 2 === 0/);
  assert.match(exporter, /showGridLines: true/);
  assert.match(exporter, /state: "frozen", ySplit: 1/);
  assert.match(exporter, /worksheet\.autoFilter/);
  assert.match(page, /amana-clients\.xlsx/);
  assert.match(page, /amana-projects\.xlsx/);
  assert.match(page, /amana-team-tasks\.xlsx/);
  assert.match(page, /\["Client", "Company", "Phone", "Email", "Service", "Status"\]/);
});

test("creates pipeline projects without crashing the board", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(page, /function normalizeCreatedProject/);
  assert.match(page, /client: created\.client \|\| clients\.find/);
  assert.match(page, /owner: created\.owner \|\| team\.find/);
  assert.match(page, /await onSubmit\(/);
  assert.match(page, /setError\(caught instanceof Error/);
  assert.match(page, /const \[budgetDraft, setBudgetDraft\] = useState/);
  assert.match(page, /inputMode="decimal" dir="ltr"/);
  assert.match(page, /parseMoneyDraft\(budgetDraft\)/);
  assert.match(page, /submitting \? "Saving project…"/);
});

test("creates tasks without crashing or leaving the modal pending", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(page, /function normalizeCreatedTask/);
  assert.match(page, /normalizeCreatedTask\(created, task, team\)/);
  assert.match(page, /due: created\.due \?\? created\.deadline/);
  assert.match(page, /setSubmitError\(caught instanceof Error/);
  assert.match(page, /submitting \? "Saving task/);
});

test("uses persisted agency data for every dashboard total", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const service = await readFile(new URL("../lib/services/agency-service.ts", import.meta.url), "utf8");
  assert.doesNotMatch(page, /initialProjects|initialClients|initialTasks|<b>16<\/b>|<b>48<\/b>|12\.5%/);
  assert.match(page, /projects\.filter\(project => project\.status === "In Progress"\)/);
  assert.match(service, /row\.status === "In Progress"/);
  assert.match(service, /row\.status === "Completed"/);
  assert.match(service, /row\.status === "Paid"/);
  assert.match(service, /assignedHours \/ Math\.max\(capacityHours/);
});

test("keeps dashboard analytics and actions interactive", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(page, /const \[chartPeriod, setChartPeriod\] = useState/);
  assert.match(page, /className="premium-chart-points"/);
  assert.match(page, /onClick=\{\(\) => navigate\("Calendar"\)\}/);
  assert.match(page, /onClick=\{\(\) => navigate\("Projects"\)\}/);
  assert.match(styles, /\.premium-chart-points>button:hover/);
});

test("animates dashboard counters and project trend accessibly", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(page, /function AnimatedCounter/);
  assert.match(page, /requestAnimationFrame\(update\)/);
  assert.match(page, /prefers-reduced-motion: reduce/);
  assert.match(page, /className="premium-chart-area"/);
  assert.match(page, /className="premium-chart-line" pathLength="1"/);
  assert.match(styles, /@keyframes premiumChartDraw/);
  assert.match(styles, /@keyframes premiumChartArea/);
  assert.match(styles, /@keyframes premiumChartPoint/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(styles, /\.premium-kpi strong \.premium-counter\{[^}]*font-size:31px;[^}]*font-weight:800;[^}]*line-height:1/);
});

test("enforces dependency, recurrence, calendar, and audit workflows", async () => {
  const service = await readFile(new URL("../lib/services/agency-service.ts", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  assert.match(service, /assertTaskDependencies/);
  assert.match(service, /assertProjectDependencies/);
  assert.match(api, /Recurring Task Created/);
  assert.match(api, /task_completed/);
  assert.match(schema, /eventType: text\("event_type"/);
  assert.match(schema, /"Lost"/);
});

test("personalizes role workspaces and persists task progress", async () => {
  const roles = await readFile(new URL("../lib/role-experience.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(roles, /CONTENT_MANAGER:[\s\S]*Content production/);
  assert.match(roles, /modules: \["Dashboard", "Projects", "Tasks", "Chat", "Calendar"\]/);
  assert.match(schema, /progress: integer\("progress"\)\.notNull\(\)\.default\(0\)/);
  assert.match(api, /Task Progress Updated/);
  assert.match(dashboard, /"List" \| "Kanban" \| "Calendar"/);
  assert.match(dashboard, /className="workspace-focus"/);
});

test("keeps dark mode readable and workspace menus collision-free", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(page, /new Set\(workspacesResult\.value\.map/);
  assert.match(page, /filter\(workspace => workspace !== activeWorkspace\)/);
  assert.match(page, /role="menu" aria-label="Switch workspace"/);
  assert.match(css, /\.workspace-wrap\{z-index:70;isolation:isolate;overflow:visible\}/);
  assert.match(css, /\.sidebar-dropdown\{top:calc\(100% \+ 8px\)[\s\S]*z-index:1000/);
  assert.match(css, /\.app\.dark\{color-scheme:dark/);
  assert.match(css, /--text-secondary:#d6deed/);
  assert.match(css, /\.app\.dark \.module-stat strong\{color:#f8fafc\}/);
  assert.match(css, /\.app\.dark \.pipeline-stat strong\{color:#f8fafc\}/);
  assert.match(css, /\.app\.dark \.module-stat span\{color:var\(--text-secondary\)\}/);
  assert.match(css, /\.app\.dark \.pipeline-stat span\{color:var\(--text-secondary\)\}/);
  assert.match(css, /\.app :where\(small,[\s\S]*font-size:11px/);
});

test("keeps modal inputs focused while parent data refreshes", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(page, /const onCloseRef = useRef\(onClose\)/);
  assert.match(page, /onCloseRef\.current = onClose/);
  assert.match(page, /onCloseRef\.current\(\)/);
  assert.match(page, /document\.addEventListener\("keydown", closeOnEscape\)[\s\S]*\}, \[\]\);/);
});

test("paginates large activity histories with a current-page window", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(page, /const currentPage = Math\.min\(Math\.max\(page, 1\), pages\)/);
  assert.match(page, /const pageNumbers = useMemo/);
  assert.match(page, /\[1, currentPage - 1, currentPage, currentPage \+ 1, pages\]/);
  assert.match(page, /aria-current=\{currentPage === number \? "page" : undefined\}/);
  assert.match(page, /setPage\(currentPage \+ 1\)/);
});

test("provides database-backed team management analytics", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  const auth = await readFile(new URL("../lib/auth.ts", import.meta.url), "utf8");
  assert.match(page, /Team Management/);
  assert.match(page, /Average Workload/);
  assert.match(page, /Assign task/);
  assert.match(page, /Assign project/);
  assert.match(page, /performanceScore/);
  assert.match(api, /presenceStatus/);
  assert.match(api, /averageCompletionDays/);
  assert.match(api, /assignedHours \/ Math\.max\(capacityHours/);
  assert.match(auth, /lastActivity: new Date\(\)/);
});

test("keeps staff cards aligned, divided, and responsive", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(page, /className="card team-card staff-member-card"/);
  assert.match(page, /aria-label=\{`\$\{member\.name\} work metrics`\}/);
  assert.match(page, /aria-label=\{`\$\{member\.name\} productivity \$\{productivity\}%`\}/);
  assert.match(css, /staff-member-card\{position:relative;display:flex/);
  assert.match(css, /staff-identity\{width:100%;min-height:58px;display:grid/);
  assert.match(css, /team-metrics\{width:100%;display:grid/);
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /staff-card-progress::-webkit-progress-value/);
  assert.match(css, /profile-actions\{width:100%;display:grid/);
});

test("returns the complete staff roster without filtering management roles", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/crm/route.ts", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(api, /user\.role === "CLIENT" \? row\.id === user\.id : normalizeRole\(row\.role\) !== "CLIENT"/);
  assert.match(api, /ADMINISTRATOR: "ADMIN"/);
  assert.match(api, /CLIENT_MANAGER: "PROJECT_MANAGER"/);
  assert.match(api, /role: normalizeRole\(row\.role\)/);
  assert.match(api, /private, no-store, no-cache/);
  assert.doesNotMatch(api, /visibleUsers = rows\.filter\([\s\S]{0,180}\["ADMIN", "PROJECT_MANAGER"\]\.includes\(user\.role\)/);
  assert.match(page, /normalizeTeamRole\(member\.role\)/);
  assert.match(page, /new Map\(members\.map\(member => \[member\.id/);
  assert.match(page, /member\.presenceStatus \?\? "Offline"/);
  assert.doesNotMatch(page, /members\.filter\(member => \["EMPLOYEE", "INTERN"\]\.includes\(member\.role\)\)/);
  assert.match(css, /\.staff-management-page \.staff-member-card\{[\s\S]*?overflow:visible/);
  assert.match(css, /\.staff-management-page \.staff-member-card \.staff-presence-badge\{[\s\S]*?min-width:max-content;[\s\S]*?overflow:visible/);
});

test("unifies scheduled events with task and project deadlines", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const calendar = await readFile(new URL("../lib/services/calendar-service.ts", import.meta.url), "utf8");
  const automation = await readFile(new URL("../lib/services/agency-service.ts", import.meta.url), "utf8");
  assert.match(page, /"Month" \| "Week" \| "List"/);
  assert.match(page, /All Events/);
  assert.match(page, /Team Events/);
  assert.match(page, /attendeeIds/);
  assert.match(calendar, /source: "task"/);
  assert.match(calendar, /source: "project"/);
  assert.match(calendar, /notifyCalendarRecipients/);
  assert.match(calendar, /this\.user\.role !== "CLIENT" \|\| event\.clientId === this\.user\.clientId/);
  assert.match(calendar, /readOnly: !canViewAll/);
  assert.match(automation, /Calendar Reminder/);
});

test("dispatches role-aware Twilio SMS notifications for calendar changes", async () => {
  const [calendarSource, smsSource, envExample] = await Promise.all([
    readFile(new URL("../lib/services/calendar-service.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/services/sms-service.ts", import.meta.url), "utf8"),
    readFile(new URL("../.env.example", import.meta.url), "utf8"),
  ]);
  assert.match(calendarSource, /const \[smsDelivery, emailDelivery\] = await Promise\.all/);
  assert.match(calendarSource, /this\.notifySms\("created", created, attendeeIds\)/);
  assert.match(calendarSource, /this\.notifySms\("updated", updated, attendeeIds\)/);
  assert.match(calendarSource, /this\.notifySms\("cancelled", existing, attendeeIds\)/);
  assert.match(calendarSource, /return \{ \.\.\.created, attendeeIds, smsDelivery, emailDelivery, whatsappDelivery, notificationsCreated:/);
  assert.match(smsSource, /\["ADMIN", "PROJECT_MANAGER"\]/);
  assert.match(smsSource, /project\?\.assignedTo/);
  assert.match(smsSource, /client\?\.phone/);
  assert.match(smsSource, /api\.twilio\.com/);
  assert.match(smsSource, /import\("cloudflare:workers"\)/);
  assert.match(smsSource, /international\.startsWith\("212"\)/);
  assert.match(envExample, /TWILIO_ACCOUNT_SID=/);
  assert.match(envExample, /TWILIO_AUTH_TOKEN=/);
  assert.match(envExample, /TWILIO_PHONE_NUMBER=/);
});

test("dispatches role-aware Resend email notifications for calendar changes", async () => {
  const [calendarSource, emailSource, envExample] = await Promise.all([
    readFile(new URL("../lib/services/calendar-service.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/services/email-service.ts", import.meta.url), "utf8"),
    readFile(new URL("../.env.example", import.meta.url), "utf8"),
  ]);
  assert.match(calendarSource, /this\.notifyEmail\("created", created, attendeeIds\)/);
  assert.match(calendarSource, /this\.notifyEmail\("updated", updated, attendeeIds\)/);
  assert.match(calendarSource, /this\.notifyEmail\("cancelled", existing, attendeeIds\)/);
  assert.match(emailSource, /https:\/\/api\.resend\.com\/emails/);
  assert.match(emailSource, /authorization: `Bearer \$\{config\.apiKey\}`/);
  assert.match(emailSource, /"user-agent": "Amana-Digital-CRM\/1\.0"/);
  assert.match(emailSource, /"idempotency-key"/);
  assert.match(emailSource, /\["ADMIN", "PROJECT_MANAGER"\]/);
  assert.match(emailSource, /project\?\.assignedTo/);
  assert.match(emailSource, /client\?\.email/);
  assert.match(emailSource, /import\("cloudflare:workers"\)/);
  assert.match(envExample, /RESEND_API_KEY=/);
  assert.match(envExample, /RESEND_FROM_EMAIL=/);
});

test("queues idempotent WhatsApp event notifications with retries and opt-outs", async () => {
  const service = await readFile(new URL("../lib/services/whatsapp-service.ts", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const settingsApi = await readFile(new URL("../app/api/whatsapp/settings/route.ts", import.meta.url), "utf8");
  const profile = await readFile(new URL("../app/profile/notification-preferences.tsx", import.meta.url), "utf8");
  assert.match(service, /onConflictDoNothing\(\{ target: schema\.whatsappJobs\.idempotencyKey \}\)/);
  assert.match(service, /member\.disabled \|\| member\.role === "CLIENT" \|\| !member\.notifyWhatsApp/);
  assert.match(service, /MAX_ATTEMPTS = 5/);
  assert.match(service, /status: retry \? "retry" : "failed"/);
  assert.match(service, /providerMessageId, sentAt: new Date\(\)/);
  assert.match(service, /recipientUserIds/);
  assert.match(service, /event\.recipientUserIds \? new Set\(event\.recipientUserIds\) : null/);
  assert.match(service, /\[whatsapp\] provider response/);
  assert.match(service, /missingConfiguration/);
  assert.match(service, /pendingConfiguration/);
  assert.match(service, /Meta WhatsApp error/);
  assert.match(service, /sendMockTest/);
  assert.match(service, /mock-\$\{crypto\.randomUUID\(\)\}/);
  assert.match(service, /No message was sent to Meta or WhatsApp/);
  assert.match(schema, /whatsapp_jobs_queue_idx/);
  assert.match(settingsApi, /user\.role !== "ADMIN"/);
  assert.match(settingsApi, /sendMockTest\(user\.workspaceId, user\.id, user\.name\)/);
  assert.match(dashboard, /disabled=\{!isAdmin \|\| whatsapp\.loading\}/);
  assert.doesNotMatch(dashboard, /disabled=\{!isAdmin \|\| whatsapp\.loading \|\| !whatsapp\.configured\}/);
  assert.match(dashboard, /delivery will begin when Meta credentials are added/);
  assert.match(dashboard, /Send mock notification/);
  assert.match(dashboard, /View message preview/);
  assert.match(profile, /WhatsApp event notifications/);
});

test("provides a database-backed digital asset workflow and accessible dark theme", async () => {
  const media = await readFile(new URL("../app/media-center.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/files/route.ts", import.meta.url), "utf8");
  const shareApi = await readFile(new URL("../app/api/file-share/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(media, /Version history/);
  assert.match(media, /Compare latest versions/);
  assert.match(media, /All assignees/);
  assert.match(media, /Secure shares/);
  assert.match(api, /file_version_created/);
  assert.match(api, /file_approval_changed/);
  assert.match(api, /file_downloaded/);
  assert.match(shareApi, /tokenHash/);
  assert.match(schema, /fileVersions/);
  assert.match(schema, /fileApprovals/);
  assert.match(schema, /fileComments/);
  assert.match(schema, /fileShares/);
  assert.match(css, /--text-primary:#F8FAFC/);
  assert.match(css, /--text-secondary:#CBD5E1/);
  assert.match(css, /--text-muted:#94A3B8/);
  assert.match(css, /--card-bg:#111827/);
  assert.match(css, /--surface-bg:#0F172A/);
  assert.match(css, /--border-color:#1F2937/);
});

test("keeps profile avatars out of the Media Center asset workflow", async () => {
  const profile = await readFile(new URL("../app/profile/profile-client.tsx", import.meta.url), "utf8");
  const avatarsApi = await readFile(new URL("../app/api/avatars/route.ts", import.meta.url), "utf8");
  const filesApi = await readFile(new URL("../app/api/files/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../drizzle/0010_same_drax.sql", import.meta.url), "utf8");
  assert.match(profile, /fetch\("\/api\/avatars"/);
  assert.match(avatarsApi, /`avatars\/\$\{user\.id\}\//);
  assert.match(avatarsApi, /assetType: "avatar"/);
  assert.match(filesApi, /row\.assetType === "asset"/);
  assert.match(filesApi, /existing\.assetType !== "asset"/);
  assert.match(schema, /assetType: text\("asset_type"/);
  assert.match(migration, /UPDATE `files`[\s\S]*`avatar_url`/);
});

test("provides a persisted single-channel team chat with polling and pagination", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/messages/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  assert.match(schema, /export const messages = sqliteTable\("messages"/);
  assert.match(schema, /senderId: integer\("sender_id"\)/);
  assert.match(api, /const PAGE_SIZE = 50/);
  assert.match(api, /orderBy\(desc\(messages\.id\)\)/);
  assert.match(api, /content\.length > 2000/);
  assert.match(api, /role !== "CLIENT"/);
  assert.match(api, /one agency-wide channel/);
  assert.doesNotMatch(api, /eq\(messages\.workspaceId, user\.workspaceId\)/);
  assert.match(api, /private, no-store, no-cache/);
  assert.match(page, /label: "Team Chat"/);
  assert.match(page, /setInterval\(\(\) => void loadLatest\(false\), 4_000\)/);
  assert.match(page, /params\.set\("_", String\(Date\.now\(\)\)\)/);
  assert.match(page, /event\.key === "Enter" && !event\.shiftKey/);
  assert.match(page, /Load earlier messages/);
  assert.match(css, /\.content:has\(\.chat-workspace\)\{[\s\S]*height:calc\(100dvh - 76px\)/);
  assert.match(css, /grid-template-rows:70px minmax\(0,1fr\) auto!important/);
  assert.match(css, /\.chat-workspace>\.chat-card>\.chat-messages\{[\s\S]*overflow-y:auto!important/);
  assert.match(css, /\.chat-workspace>\.chat-card>\.chat-composer\{[\s\S]*position:relative!important/);
});

test("expands and collapses the complete Team Chat member directory", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(page, /const \[showAllMembers, setShowAllMembers\] = useState\(false\)/);
  assert.match(page, /slice\(0, showAllMembers \? undefined : 6\)/);
  assert.match(page, /aria-expanded=\{showAllMembers\}/);
  assert.match(page, /setShowAllMembers\(value => !value\)/);
  assert.match(page, /Show fewer members/);
});

test("supports delete-for-everyone and isolated chat attachments", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/messages/route.ts", import.meta.url), "utf8");
  const deleteApi = await readFile(new URL("../app/messages/[id]/route.ts", import.meta.url), "utf8");
  const attachmentsApi = await readFile(new URL("../app/messages/attachments/route.ts", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../drizzle/0012_sad_lifeguard.sql", import.meta.url), "utf8");
  assert.match(schema, /deletedAt: integer\("deleted_at"/);
  assert.match(schema, /attachmentType: text\("attachment_type"/);
  assert.match(migration, /ALTER TABLE `messages` ADD `deleted_at`/);
  assert.match(deleteApi, /message\.senderId !== user\.id/);
  assert.match(deleteApi, /content: ""/);
  assert.match(api, /Deleted content and attachment metadata never leave the server/);
  assert.match(attachmentsApi, /MAX_FILE_SIZE = 25 \* 1024 \*\* 2/);
  assert.match(attachmentsApi, /`chat-attachments\/\$\{user\.id\}\//);
  assert.match(page, /This message was deleted/);
  assert.match(page, /new MediaRecorder/);
  assert.match(page, /new XMLHttpRequest/);
  assert.match(page, /Merge every poll/);
  assert.match(page, /capture="environment"/);
  assert.match(page, /Choose image/);
  assert.match(page, /Take photo/);
  assert.match(page, /imageInputRef/);
  assert.match(page, /cameraInputRef/);
  assert.match(page, /message\.attachmentType === "image"/);
  assert.match(page, /navigator\.mediaDevices\.getUserMedia/);
  assert.match(page, /facingMode: \{ ideal: "environment" \}/);
  assert.match(page, /canvas\.getContext\("2d"\)\?\.drawImage/);
  assert.match(page, /canvas\.toBlob/);
  assert.match(page, /Capture photo/);
  assert.match(css, /grid-template-columns:38px 38px minmax\(0,1fr\) 42px/);
  assert.match(css, /\.chat-camera-backdrop/);
});

test("keeps the shared chat focused and provides Instagram-style emoji reactions", async () => {
  const page = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.doesNotMatch(page, /Start audio call|Start video call|Create Channel/);
  assert.doesNotMatch(page, /className="chat-channels"/);
  assert.match(page, /className="chat-emoji-reactions"/);
  assert.match(page, /aria-label="Quick reactions"/);
  assert.match(styles, /\.chat-emoji-reactions button:hover/);
});
