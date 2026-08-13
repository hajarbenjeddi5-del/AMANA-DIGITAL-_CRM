# Project delete fix — v19

Project deletion now cleans up foreign-key references before removing a project.

Preserved records are detached from the deleted project:
- tasks
- files
- activity logs
- invoices
- meetings

Project-owned records are removed:
- project comments
- milestones
- project dependencies (both directions)

This prevents D1 foreign-key constraint failures while preserving useful historical records.
