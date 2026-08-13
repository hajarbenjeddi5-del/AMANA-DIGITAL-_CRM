# Amana Digital Studio ERD

```mermaid
erDiagram
  WORKSPACES ||--o{ USERS : contains
  WORKSPACES ||--o{ CLIENTS : owns
  CLIENTS ||--o{ PROJECTS : commissions
  USERS ||--o{ PROJECTS : leads
  PROJECTS ||--o{ TASKS : contains
  TASKS ||--o{ TASKS : subtasks
  PROJECTS ||--o{ MILESTONES : tracks
  PROJECTS ||--o{ PROJECT_DEPENDENCIES : blocked_by
  TASKS ||--o{ TASK_DEPENDENCIES : blocked_by
  CLIENTS ||--o{ CLIENT_NOTES : has
  CLIENTS ||--o{ MEETINGS : attends
  PROJECTS ||--o{ MEETINGS : discusses
  CLIENTS ||--o{ INVOICES : billed
  PROJECTS ||--o{ INVOICES : funds
  INVOICES ||--o{ PAYMENTS : receives
  LEADS ||--o{ PROPOSALS : receives
  LEADS o|--o| CLIENTS : converts_to
  CLIENTS ||--o{ FILES : owns
  PROJECTS ||--o{ FILES : uses
  TASKS ||--o{ FILES : attaches
  FILES o|--o| FILES : versions
  USERS ||--o{ ACTIVITY_LOGS : performs
  CLIENTS ||--o{ ACTIVITY_LOGS : timeline
  PROJECTS ||--o{ ACTIVITY_LOGS : timeline
  USERS ||--o{ NOTIFICATIONS : receives
```
