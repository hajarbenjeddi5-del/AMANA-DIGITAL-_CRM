# Amana Digital Studio — Business Logic Audit

## Executive findings

| Problem | Business impact | Implemented solution |
|---|---|---|
| Dashboard KPIs were independently calculated and “active” meant anything not completed | Conflicting management reports | `AgencyService.dashboard()` is the single KPI source; Active Projects is exactly `In Progress`; revenue is paid invoices only |
| Client status was a three-value delivery status | No measurable sales funnel | Seven-stage CRM pipeline, lead source, conversion date, last interaction, dedicated leads and proposals |
| Projects stored manually entered progress only | Progress and risk became stale | Task-driven progress, milestone completion, health, remaining days and budget usage |
| Tasks had no project, hierarchy, dependency, recurrence or capacity | Weak delivery planning and overload risk | Project links, subtasks, task dependencies, recurrence metadata, estimates and hard weekly capacity validation |
| Finance consisted of an invoice amount and free-form status | Revenue could be double counted | Numbered invoices, strict statuses, payment ledger and automatic paid status |
| Media had only client links | No asset lifecycle or traceability | Project/task links, versions and Draft → Review → Approved → Published workflow |
| Authorization relied partly on visible navigation and broad role checks | Cross-role and cross-workspace access risk | Explicit permission matrix, API checks, workspace-scoped repository and authenticated route middleware |
| Audit trail omitted authentication and relational context | Incident and client-history investigations were incomplete | Login/logout/failed-login logs plus user/client/project/date filter fields |
| Deadline alerts were manual | Late work could go unnoticed | Idempotent task-due, overdue-task and project-health automation |

## Operational rules

- Currency amounts are stored as integer centimes. Display code divides by 100.
- Revenue is recognized from `Paid` invoices only. Project budgets are planning values and are not added to revenue.
- Project progress is the percentage of project tasks with status `Done`.
- A project is completed automatically when it has milestones and every milestone is completed.
- Project health is `Delayed` after its deadline, `At Risk` within three days when progress is below 80%, otherwise `On Track`.
- Capacity is enforced against each staff member's weekly capacity before task assignment.
- Every write is workspace-scoped and critical changes are appended to the activity log.
- Dashboard totals, project distribution, active-project rows, client growth,
  workload, activity and calendar previews are all derived from persisted
  workspace records. The client bundle contains no fallback agency records or
  fixed chart totals.
- Total Projects counts every visible project. Active Projects is exactly
  `In Progress`; Completed Projects is exactly `Completed`; Delayed Projects
  is any non-completed project whose ISO deadline is before today.
- Workload is remaining assigned estimated hours divided by weekly capacity.
  Below 60% is Underloaded, 60–100% is Normal, and above 100% is Overloaded.
- Monthly revenue is paid invoice value recognized in the current month.
  Outstanding is Sent plus Overdue invoice value; Overdue Amount is Overdue
  invoice value only.
- Staff presence is derived from authenticated activity: five minutes is
  Online, thirty minutes is Away, otherwise Offline; capacity overflow is Busy.
- Staff workload uses remaining open-task estimates divided by weekly capacity.
  Performance combines task completion (60%), on-time completion (25%) and
  project delivery (15%). Project Managers can assign work and view the team;
  only Admins can edit membership and roles.
- Calendar reads from one unified service. Meetings, calls, follow-ups and team
  events are persisted calendar records; task and project deadlines are
  projected directly from their authoritative records. Attendee invitations
  and due reminders create durable notifications, and month, week, list and
  dashboard views consume the same event stream.

## API surfaces

- Existing UI CRUD: `/api/crm`
- Agency modules: `/api/business?resource=leads|proposals|invoices|payments|meetings|milestones`
- Deadline and health automation: `POST /api/automation`
- Media binary and metadata lifecycle: `/api/files`

All endpoints authenticate independently; middleware is only the first browser-route guard.
