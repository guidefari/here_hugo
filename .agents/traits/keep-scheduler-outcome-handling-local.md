---
name: keep-scheduler-outcome-handling-local
subject: Scheduled jobs and their outcome handling in TypeScript
requirement: Keep the scheduler focused on timing and dispatch. Handle related
  job outcomes together near the operation using exhaustive Effect matching or a
  typed lookup instead of a series of independent if statements. Simple guards
  are fine.
purpose: Make schedules easy to read and prevent missed or overlapping outcomes.
---
