# Interaction audit

The interactive surface is implemented in `app/page.tsx`. The file already had
`"use client"`, so the failure was not caused by Server Component rendering or
missing client hydration. Most controls were rendered without handlers, state,
routing, menus, or dialogs.

| File | Component | Broken interaction | Root cause before fix |
| --- | --- | --- | --- |
| `app/page.tsx` | `Home` | Sidebar Files, Activity, and Settings | Buttons had no `onClick`; no dialog state existed |
| `app/page.tsx` | `Home` | Workspace selector | Styled container had no dropdown state or actions |
| `app/page.tsx` | `Home` | Mobile menu | Button had no handler and sidebar had no mobile-open state |
| `app/page.tsx` | `Home` | Primary navigation and search results | View state changed, but Next.js routing and URL history were missing |
| `app/page.tsx` | `Home` | Notifications | One boolean conflated unread state and panel visibility; no menu actions existed |
| `app/page.tsx` | `Home` | Help, profile settings, sign out | Buttons had no handlers or dialog state |
| `app/page.tsx` | `Dashboard` | Export, statistic cards, chart period, card actions, project rows | Most controls had no handlers; reusable `CardTitle` discarded action intent |
| `app/page.tsx` | `Clients` | Search, filters, export, add, row actions | Missing controlled state, form dialogs, action menus, and mutable client state |
| `app/page.tsx` | `Projects` | List view, new project, column add, card menus | Missing layout state, form dialog, contextual menus, and mutation handlers |
| `app/page.tsx` | `Projects` | Kanban arrows | Handlers existed, but boundaries were not disabled and no user feedback was shown |
| `app/page.tsx` | `Tasks` | Filter, add, sort, row actions | Missing filter/sort state, task form dialog, and contextual menus |
| `app/page.tsx` | `Tasks` | Completion checkbox | Handler worked, but had no accessible label or feedback |
| `app/page.tsx` | `Team` | Invite member and profile cards | Buttons had no handlers, forms, or profile dialogs |
| `app/globals.css` | Interaction overlays | Dropdowns, dialogs, menus, mobile drawer, feedback | Required UI states had no corresponding presentation layer |

## Follow-up implementation

The previously deferred interactions have since been replaced with API-backed
CRUD, local/R2 file storage, persistent notes, team management, and functional
workspace controls.
