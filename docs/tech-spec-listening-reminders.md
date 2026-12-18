# Tech spec: Listening reminders through goosebumps.fm

**Status:** local implementation, disabled by default.
**Product scope confirmed:** scheduled reminders first. Undated saves are deferred.
**Inspected:** 2026-12-18.
**Delivery:** push and deployment remain held. The activation gates in section 10
apply before any shared database, client registration or permission changes.

## 1. Outcome

Someone browsing Guidefari's public music library can choose **Remind me**, pick
a date and time, and schedule a reminder to their own goosebumps.fm account.
Someone without an account can finish onboarding without losing the selected
music or schedule. Returning users can see, reschedule and cancel their own
reminders from a dedicated **Upcoming** view.

The listening room owns discovery and interaction. GBFM owns accounts, reminder
records, schedule changes, queue recovery and email delivery. There is no second
notification scheduler and no dependency on either personal computer.

### Confirmed constraints

- Public music browsing remains anonymous. Connecting GBFM is optional until a
  visitor wants to schedule or view their own reminders.
- Every visitor acts as themselves, never as the library owner. The collector's
  Spotify grant is not visitor authentication or reminder authority.
- Guidefari's library is public except explicit removals. Visitors' reminders,
  notes and account information are private. Upcoming is not a public schedule.
- Preserve the current Recent / Artists / Albums / Tracks / Playlists navigation,
  artwork, system-following appearance and playlist behavior. Add Upcoming, not
  another dashboard containing all entity types.
- Use direct copy: “Remind me”, “Upcoming”, “Scheduled”, “Reschedule”, “Cancel”.
  No new hero slogans, stats strip, theme picker or disclaimer wall.
- Existing Mac archives are not imported by this integration. Public history is
  currently the collected cloud subset, not the complete historic library.
- Use bounded requests and pagination. Do not copy the public library into GBFM
  or import records merely because someone schedules a reminder.

### Not in the first release

Undated saves, a new listening queue, recurring reminders, calendar integration,
public plans, social notifications, visitor Spotify connections, automatic
“listened” completion, historical imports and new mobile-app work.

## 2. Inspected implementation and actual gaps

Repository paths beginning `GBFM:` are relative to the sibling `gbfm` checkout.
Its inspected baseline is
[`8612d670`](https://github.com/guidefari/gbfm/tree/8612d670b5cd6fb0cac8ee68195d397442dbe64f)
on `prod`. The listening-room baseline is `f7e33a58` on `main`, plus the current,
uncommitted Claude UI pass. Reinspect before assigning implementation work.

| Existing behavior                                                                                                               | Evidence                                                                                                                 | Consequence                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner-only create, reschedule and cancel commands, durable retry receipts and revision guards                                   | `GBFM:apps/server/src/mcp/reminders/{contracts,service,command-toolkit}.ts`                                              | Reuse them, including their failure semantics.                                                                                                 |
| Reminder tools are exposed in the connected catalog                                                                             | Discovery returned `create_music_reminder`, `list_music_reminders`, `reschedule_music_reminder`, `cancel_music_reminder` | Tool discovery is not proof of a new client's scopes or live resource policy.                                                                  |
| Current reminder list is a bounded summary without URLs, artwork or notes; pagination is offset-based                           | `GBFM:apps/server/src/mcp/reminders/{reads,contracts}.ts`                                                                | Upcoming needs a richer, filtered owner projection. Do not fetch every page then filter in the browser.                                        |
| Existing session REST endpoints use Better Auth session resolution, not the scoped MCP contract                                 | `GBFM:packages/api/src/music-reminders.ts`; `apps/server/src/middleware/auth.impl.ts`                                    | Do not send an MCP resource token to those REST endpoints or build a broad proxy around them.                                                  |
| OAuth dynamic registration explicitly accepts public native clients only                                                        | `GBFM:apps/server/src/lib/editorial-oauth-policy-model.ts` and `editorial-oauth.ts`                                      | A first-party web client needs supported provisioning. Do not impersonate a native client or loosen arbitrary registration.                    |
| Password sign-in and email verification exist; passwordless is not enabled                                                      | `GBFM:apps/server/src/lib/auth.ts`                                                                                       | Email-first onboarding is new work, not an existing capability.                                                                                |
| Installed Better Auth 1.7.12 includes the email-OTP plugin; OAuth provider supports confidential client methods                 | Installed `better-auth/dist/plugins/email-otp/types.d.mts` and `@better-auth/oauth-provider/dist`                        | Use those mechanisms instead of inventing authentication tokens. Verify application wiring through real tests.                                 |
| Existing account creation links newsletter state and defaults email preferences on                                              | `GBFM:apps/server/src/lib/auth.ts`; `repositories/email-preferences.repository.ts`                                       | Reminder onboarding must not become implicit promotional consent or reactivate an unsubscribe.                                                 |
| Reminder delivery currently uses `MIX_RELEASE`; recipient lookup reads email/name, without an explicit verification check there | `GBFM:apps/server/src/services/reminder-processor.ts`                                                                    | Define eligibility and mail classification for the new integration instead of assuming existing notification preferences mean the right thing. |
| “Saved mixes” rejects Spotify albums and saves playlists only through a different import workflow                               | `GBFM:apps/server/src/services/listening-import.ts`                                                                      | Do not overload saved mixes. The confirmed scheduled-only scope avoids a new queue model.                                                      |
| Collected history stores track URI and album/artist display strings, not album or artist IDs                                    | [history-schema.ts](../packages/spotify-api/history-schema.ts)                                                           | A representative track used for artwork is not an album or artist identity.                                                                    |

### Proposed MCP capability addition

The concrete gap is an Upcoming page containing playable links, covers and
revision-safe controls without scanning all reminder history.

Add an owner-only `list_listening_reminders` read operation, described below,
under the existing `reminders:read` scope. It is a new projection, not a silent
expansion of the deliberately minimal `list_music_reminders` response. Reuse the
existing reminder service and D1. Implementation, live policy verification and
tool rediscovery remain distinct tasks. No direct database/API workaround is
needed to make a personal reminder during this design work.

## 3. Architecture and choices

```text
Music card or pasted supported music URL
  -> Remind me composer, chosen local time + timezone
  -> GBFM sign-in / email verification / connection consent, if needed
  -> return to the same draft; explicit final confirmation
  -> listening-room same-origin backend
  -> per-visitor OAuth grant -> GBFM MCP reminder command
  -> GBFM D1 + existing durable operation receipt
  -> existing GBFM queue / sweep / email pipeline

Upcoming
  -> listening-room same-origin backend
  -> GBFM owner-only reminder projection
  -> private cards with revision-safe reschedule / cancel
```

**Chosen proposal:** a small backend-for-frontend in the existing Spotify Worker,
using GBFM's existing OAuth issuer, MCP resource and reminder commands. MCP is
an integration transport here; visitors do not need an AI agent.

The browser gets only an opaque listening-room session cookie and parsed view
data. OAuth tokens, client credentials, refresh coordination and MCP mechanics
stay on the server. No generic “call any GBFM tool” endpoint is exposed.

Alternatives:

- A GBFM-hosted composer link is a useful fallback if connection fails, but
  cannot be the primary experience: scheduling and Upcoming must work here.
- Browser calls using third-party GBFM cookies create cross-site cookie/CORS
  dependencies. Reject as the primary boundary.
- A new REST OAuth resource duplicates the existing scoped reminder transport.
  Revisit only if the installed MCP client/runtime cannot support this Worker.
- A second scheduler or mirrored reminder database in the listening room is
  rejected. Local request receipts are not a second source of reminder truth.

## 4. Music identity and composer

These sketches specify JSON contracts, not unchecked TypeScript assertions.
Implement boundary parsers with each repository's installed Effect Schema
version. No runtime imports across the two repositories.

```ts
type MusicTarget =
  | {
      readonly kind: "track" | "album" | "artist" | "playlist";
      readonly source: "spotify";
      readonly providerId: string;
      readonly url: string;
      readonly title: string;
      readonly artistName: string;
      readonly artworkUrl: string | null;
    }
  | {
      readonly kind: "audio" | "track" | "album" | "artist" | "playlist";
      readonly source: "gbfm";
      readonly entityId: string;
      readonly url: string;
      readonly title: string;
      readonly artistName: string;
      readonly artworkUrl: string | null;
    };

type ReminderDraft = {
  readonly draftId: string;
  readonly target: MusicTarget;
  readonly localDateTime: string;
  readonly timeZone: string;
  readonly reminderDate: string;
  readonly notes: string | null;
  readonly expiresAt: number;
};
```

Provider IDs and URLs must agree. Spotify targets use validated canonical
entity URLs; GBFM targets use native IDs and authoritative public links.
The actor, recipient, source client and publication state are never draft fields.
Unknown command fields are rejected.

- Tracks and known playlists already have stable source URLs.
- Album and artist rows must resolve a real ID before enabling one-click
  scheduling. Never turn a sample track into an “album” link, split credit
  strings on commas to invent artists, or silently select a fuzzy name match.
- Add a bounded metadata resolver that reuses existing source/canonical identity
  modules where available. Cache public metadata only, independently of notes
  and schedules. A title search is not proof of source identity.
- If identity cannot be established, let the visitor provide/confirm a supported
  source URL. Explain the missing link inline. This is a release gate for claiming
  album/artist scheduling works, not permission for a whole-library import.
- Initially support canonical Spotify links and verified native GBFM links.
  Other sources require an explicit supported parser, not arbitrary server fetch.
- Metadata resolution has an explicit request budget: one target per composer,
  at most two provider fetches, no redirect chasing, five-second overall deadline,
  response-size and image-host limits. Failures never block browsing.

Use the selected date, time and IANA timezone to produce a calendar-valid UTC
instant ending in `Z`. Detect nonexistent/ambiguous DST times and ask for a
choice. Do not use the entity browser's fixed-month offset as reminder timezone
logic. Revalidate that the time is still future at final confirmation; never
silently move a missed time to tomorrow.

Keep an unsubmitted guest draft in tab-scoped session storage, not a share URL,
with a 24-hour maximum lifetime and a clear-discard action. Parse it again after
auth. This is best-effort draft preservation, not a durable scheduled reminder.

## 5. GBFM connection and onboarding

### First-party client

Provision one explicitly registered confidential web client per environment:
authorization code + S256 PKCE + `client_secret_basic`, using the installed
provider's administrative mechanism. Keep the existing public native dynamic
registration policy unchanged. PKCE is required even with client authentication.

That administrative mechanism is not currently enabled: GBFM sets both
`clientPrivileges` and `resourcePrivileges` to deny. G1 owns a new, narrowly
authorized `provisionListeningRoomClient` operation and Bun administration script
using the installed provider's managed-client API, not direct OAuth-table edits.
Require a live, non-impersonating GBFM administrator session. Provider privilege
callbacks may authorize only managed creation of the reviewed environment preset,
reading/rotating its known client IDs, and linking the one existing MCP resource.
A server-side pre-handler rejects managed-create metadata outside that preset;
an administrator privilege check alone is not a metadata restriction. Other
client/resource administration remains denied. Preserve explicit consent.

Freeze the preset at P0: `application_type=web`,
`token_endpoint_auth_method=client_secret_basic`, `require_pkce=true`,
`grant_types=[authorization_code, refresh_token]`, `response_types=[code]`,
the exact callback, the exact three scopes below, the existing resource, no
client-credentials grant/scopes and no inherited editorial defaults. A lost
provisioning acknowledgement requires inspecting the existing managed client,
not blindly creating a replacement. Secrets must be captured only by secure
administration, not printed as an ordinary CLI result.

- Resource: the configured, existing GBFM `/mcp` resource, never a guessed URL.
- Scope set: `reminders:read reminders:write offline_access`. No editorial,
  publishing, saved-listening or catalog-import permissions.
- Primary production callback proposal:
  `https://music.guidefari.com/api/auth/gbfm/callback`.
- The Spotify alias must canonicalize connection initiation onto the primary
  origin; do not share host-only session cookies across aliases.
- Local/preview clients use separately registered exact redirect URIs and
  separate grants. Do not accept wildcard callbacks or arbitrary `returnTo`.
- The local HTTP preview is not evidence that Secure cookies and OAuth work in
  production. A trusted HTTPS preview callback is needed for end-to-end auth QA.
- Client secrets go through existing secure administration/Worker secrets,
  never source code, chat, browser bundles, query strings or test snapshots.

Preserve the existing GBFM connection architecture. New scopes on an existing
grant require consent; token refresh cannot enlarge a grant. Do not delete,
replace or revoke working clients/connections as a setup shortcut.

**Disconnection semantics:** local disconnect ends this app session. Remote GBFM
revocation ends that connection's read/write authority. Neither silently cancels
previously accepted GBFM reminders; those remain GBFM-owned and can still send.
Normal token expiry also does not cancel a schedule. Cancelling a reminder is a
separate explicit command. Explain this beside disconnect, not in a site-wide
disclaimer. Therefore dispatch does not need a persisted OAuth grant reference;
`source_client_id` identifies delivery policy, not continuing grant authority.

### Email-first flow, proposed

Add GBFM-hosted email OTP sign-in using Better Auth's installed plugin and GBFM's
existing email rendering/delivery service. Existing password sign-in remains.
This is additive onboarding, not a global authentication rewrite.

1. Visitor fills the reminder draft here.
2. Connect opens GBFM's trusted sign-in/continuation flow.
3. Enter email, then verification code; new users receive an ordinary GBFM account.
4. Show the requested app permissions and account identity on GBFM's consent page.
5. Return to the listening room and show the preserved reminder for confirmation.
6. Only **Schedule reminder** makes the authenticated mutation.

Use expiring, single-use, hashed OTP records with persistent rate/attempt limits,
uniform account-existence responses and bounded resend behavior. Keep codes out
of logs. Do not create a parallel OTP table if the plugin's existing verification
storage is sufficient. Use a non-public default display name and defer optional
profile setup; do not auto-publish email-derived profile data.

Maintain the signed OAuth continuation through sign-in and consent. An expired
continuation restarts authentication while retaining the local draft. A declined
connection returns without scheduling. A chosen time that elapsed during sign-up
requires a new choice.

Reminder-only onboarding must not opt someone into newsletters/promotional mail.
Preserve existing accounts' preferences, suppressions and previous unsubscribe
state. Keep account/verification mail separate from reminder mail and marketing.

### Trusted signup context and safe initialization

G1 must carry a short-lived, server-verified onboarding context from the validated
signed OAuth continuation, bound to the exact first-party client, browser and OTP
attempt/email. A raw `client_id`, query parameter, browser field or unsigned
“reminder signup” header is not authority. Expired or mismatched context restarts
this flow; it must not fall through to ordinary signup with marketing defaults.

Add a private `user.signup_origin` field with the existing-signup default and
`listening_reminder` as the new flow's value. Set it from trusted server context
in the account-create path, in the same user insert. Configure the auth field as
server-only/non-input; it is not a public profile field. Existing users keep
their origin and preferences when logging in through this app.

For a new `listening_reminder` account, skip automatic active-newsletter linking
and initialize promotional/mix-release preferences disabled. Do not alter an
existing newsletter record or reset an unsubscribe. The preference factory must
derive safe defaults from persisted signup origin even if initialization failed
after account creation. Do not depend solely on a best-effort after-create hook.
Do not issue the listening-room grant until initialization is complete. Recovery
retries initialization for the same user, not another account; a failure cannot
leave a marketing-enabled account or an apparently ready reminder connection.

I1 owns the shared email-preference factory edit; G1 supplies its origin/default
contract and tests. Any temporary onboarding context uses expiring provider
verification storage where suitable, with explicit purpose/binding validation.

## 6. Reminder contracts, eligibility and email ownership

### Keep existing commands

Translate a validated target to existing `create_music_reminder` fields:
`requestId`, `musicTitle`, `artistName`, `musicUrl`, optional `albumCoverUrl`,
UTC `reminderDate`, optional `notes`.

Reuse `reschedule_music_reminder` and `cancel_music_reminder`, passing the exact
`commandRevision` the visitor saw as `expectedRevision`. Do not reread and
silently retry stale intent. Existing durable operation receipts remain the
authoritative idempotency mechanism.

The GBFM transport derives owner and recipient from the per-visitor grant.
No request may select an owner/email, claim to be the public library owner,
publish a plan or trigger a newsletter subscription.

### Proposed owner-only read

```ts
type ListListeningRemindersInput = {
  readonly view: "upcoming" | "sent" | "cancelled";
  readonly limit?: number;
  readonly cursor?: string;
};

type ListeningReminder = {
  readonly id: string;
  readonly title: string;
  readonly artistName: string;
  readonly musicUrl: string;
  readonly artworkUrl: string | null;
  readonly reminderDate: string;
  readonly commandRevision: number;
  readonly delivery:
    | { readonly state: "scheduled" | "sending" | "sent" | "failed" | "cancelled" }
    | {
        readonly state: "paused";
        readonly reason:
          | "verify_email"
          | "notifications_disabled"
          | "recipient_suppressed"
          | "account_unavailable";
      };
  readonly canReschedule: boolean;
  readonly canCancel: boolean;
};

type ListeningReminderPage = {
  readonly deliveryEligibility: "allowed" | "verify_email" | "notifications_disabled";
  readonly reminders: ReadonlyArray<ListeningReminder>;
  readonly nextCursor: string | null;
};
```

No recipient address, account ID, notes, delivery logs, queue IDs or provider
receipts are included. A future notes editor needs a separately reviewed owner
detail contract; it is not part of this release.

Require `reminders:read` independently of write permission. Resolve the live
account and scope before each query; filter owner and view in SQL before paging.
Default 20, maximum 50. Use keyset order `(reminder_date, id)` with the cursor
bound to view and connection; page changes are live, not a snapshot promise.
An upcoming page includes unsent, non-cancelled reminders, including overdue
failures. Do not silently hide a failed reminder because its scheduled time passed.

Return current eligibility even on an empty page. Read rows use the same
predicate as reschedule/cancel availability; a GBFM delivery fence can make an
action unavailable between render and submit. Return a conflict, not fake recall.

### Dispatch eligibility, proposed narrow change

New listening-room reminders require a verified current GBFM email and eligible
account at creation and dispatch. Add nullable `source_client_id` to
`music_reminder`, populated from trusted command authority on create and preserved
on later edits. It is not an accepted input or public output.

Apply the new client-specific verification/suppression policy only to explicitly
identified listening-room clients. Null/other origins retain current behavior
unless a separate change is approved. Account email changes must not result in
delivery to a newly unverified address; revalidate eligibility at the dispatch
fence, before provider handoff.

Use a distinct `MUSIC_REMINDER` delivery category for the new integration.
An explicit reminder is not a mix-release newsletter and must not require
promotional opt-in. It must still respect account-wide unsubscribe, provider
suppression and cancellation. Do not reclassify it as transactional merely to
bypass suppression. OTP/account verification mail remains transactional.

For a new scheduling commit, ineligible recipients get an actionable typed refusal, not
a silently unsendable reminder. Eligibility can also change later: expose a
safe reason in the private view and keep the existing GBFM recovery/dispatch
state machine authoritative. Do not claim “sent” when delivery was suppressed.

Add nullable `delivery_hold` to `music_reminder`, limited to the four paused
reasons above. It applies to the new integration's policy only and is never a
caller-controlled field. Implement these transitions through the existing
claim/fence lifecycle:

| Situation                                                                         | Persisted result / read projection                                                                                                                     | Retry and action rules                                                                                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| New create has no verified/eligible recipient                                     | No new reminder; typed refusal                                                                                                                         | Visitor fixes eligibility and confirms again. This does not override a prior successful receipt.                                                   |
| Existing integration reminder loses eligibility before the provider handoff fence | Guardedly release only the owned pre-handoff claim; `dispatch_state=open`, `status=pending`, `is_sent=false`, `delivery_hold=<reason>`; read as paused | Due scans exclude held rows, so there is no email retry loop. Authenticated cancellation remains possible.                                         |
| Eligibility returns for a held row                                                | Keep its hold and original date until the visitor acts; read remains paused, with reschedule enabled when eligible                                     | No automatic overdue email burst. Explicit reschedule chooses a future instant and atomically clears the hold using the observed command revision. |
| Known, definitive provider suppression with proof of non-acceptance               | The owned attempt may enter the same held disposition using the existing definitive-rejection path                                                     | Never treat a timeout or lost acknowledgement as proof of non-acceptance.                                                                          |
| Handoff is fenced/accepted and provider outcome is uncertain                      | Preserve existing GBFM uncertainty/recovery state; do not unlock as paused                                                                             | No new send, reschedule or claimed recall based on guessing. Existing processor recovery owns the result.                                          |
| Reminder is sent or cancelled                                                     | Preserve terminal state; no hold or inferred listening completion                                                                                      | No automatic reopening. Another reminder requires a new explicit command.                                                                          |

Hold writes guard the exact attempt/claim and do not masquerade as visitor edits.
Use existing claim-generation protections; only an actual reminder command
advances `commandRevision`. G2 must prove that introducing a hold cannot overwrite
a concurrent cancel/reschedule. Fresh reschedules require eligibility; cancel
does not require a verified email, only current authorization and a cancellable
record. Held rows are visible in Upcoming even after their original time passed.

Success means **durably scheduled**, not delivered or listened. Existing email
delivery is at-least-once around provider acceptance and terminal persistence;
do not promise exactly-once inbox delivery. This work adds no listening-completion
inference.

## 7. Listening-room backend and durable request handling

The local implementation uses Effect 4.2.0 in the music app and 4.1.6 on
the GBFM server. `apps/spotify/shared/listener.ts` defines browser request and
success schemas. `shared/reminders.ts` defines the target, draft, page and error
schemas. Decode commands with `onExcessProperty: "error"`. Responses are direct
JSON objects. Use `X-CSRF-Token` with the session cookie for POST requests.
The start request binds the tab's draft UUID (null when opening Upcoming) and
an allowlisted hash route. The Worker resolves the URL again on first create.
Only an explicit confirmation sends a command.

Same-origin routes:

| Route                                         | Contract                                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/listener/session`                   | Connection state, CSRF material and no tokens/private reminder rows.                                                            |
| `POST /api/auth/gbfm/start`                   | Bound draft ID/digest and an allowlisted local return route; returns navigation target.                                         |
| `GET /api/auth/gbfm/callback`                 | Consume one bound authorization attempt; exchange code; validate resource/scopes; create/rotate local session. Never schedules. |
| `POST /api/auth/gbfm/disconnect`              | Clear this local session and private view state; describe remote revocation separately.                                         |
| `POST /api/listener/music-target`             | Resolve one supported public music target under the fixed metadata budget.                                                      |
| `GET /api/listener/reminders`                 | One bounded owner page through the new GBFM read.                                                                               |
| `POST /api/listener/reminders`                | Strict parsed create input, stable request ID and explicit confirmation.                                                        |
| `POST /api/listener/reminders/:id/reschedule` | Observed reminder revision and selected UTC instant.                                                                            |
| `POST /api/listener/reminders/:id/cancel`     | Observed reminder revision; no hidden rescheduling.                                                                             |
| `GET /api/listener/requests/:requestId`       | This session's acknowledged/uncertain operation outcome only.                                                                   |

All private responses use `Cache-Control: no-store`. Never edge-cache Upcoming
or serve it from the public playlist/history cache. Mutations require authenticated
session, same-origin checks, CSRF protection, strict body limits and excess-field
rejection. Metadata requests are rate-limited too, including guest requests.
The MCP adapter has a fixed operation allowlist; the browser cannot select tool
names, transport URLs, scopes, owners or credentials.

Model expected failures explicitly:

```ts
type ReminderFailure =
  | { readonly kind: "connect_required" }
  | { readonly kind: "permission_required" }
  | { readonly kind: "verify_email" }
  | { readonly kind: "notifications_disabled" }
  | { readonly kind: "invalid_target" }
  | { readonly kind: "invalid_time" }
  | { readonly kind: "not_found" }
  | { readonly kind: "stale_revision" }
  | { readonly kind: "delivery_started" }
  | { readonly kind: "expired_request" }
  | { readonly kind: "rate_limited"; readonly retryAfterSeconds: number }
  | { readonly kind: "unavailable" }
  | { readonly kind: "outcome_unknown"; readonly requestId: string };
```

Map protocol failures to this closed projection. Do not forward arbitrary MCP,
provider, SQL or OAuth error bodies to visitors.

### Persistence proposal

Add a private Alchemy-owned `LISTENER_STATE` D1 binding to the existing Worker.
Keep multi-user credentials and request state separate from public-history
queries and the existing singleton Spotify `CURRENT` grant. Proposed tables:

- `listener_sessions`: hashed opaque cookie identity, encrypted GBFM token grant,
  granted scopes/resource, expiry, connection generation and refresh ownership.
- `listener_auth_attempts`: hashed state and browser binding, encrypted PKCE
  verifier, allowlisted return route, draft ID/digest and ten-minute expiry.
- `listener_reminder_requests`: session/connection-bound request ID, immutable
  normalized payload/digest, operation, outcome/receipt and expiry.

Use a host-only `__Host-` Secure, HttpOnly, SameSite=Lax cookie. Store token
encryption keys as Worker secrets with a key identifier for controlled rotation.
No tokens in browser storage. Expiry is enforced on reads, not dependent on
cleanup. Reuse the existing Worker cron for bounded expired-state cleanup; it
does not become a reminder scheduler. Proposed request-record retention is seven
days; expire sessions at the earlier of configured local lifetime and valid grant.

The implementation agent owns precise D1 constraints, indexes, migrations and
tests for these tables. Their creation and secret provisioning need separate
approval before application to any shared/live environment.

### Retry and refresh invariants

1. Generate and retain a UUID request ID before submission. Same intent retains
   the same ID and normalized payload; a deliberate new reminder gets a new ID.
   Distinguish a new intent from an authenticated replay before applying
   future-time or current-delivery-eligibility validation.
   For an identical acknowledged command, disclose the original receipt under
   current owner/client/resource/scope authorization, even if the selected time
   is now past or notification eligibility changed. Those checks gate only a
   new commit. Reuse the stored normalized outbound payload; do not rerun target
   resolution or change metadata/time when recovering an uncertain result.
2. Persist the private request before calling GBFM. A local receipt is not success.
3. GBFM's atomic reminder/operation-store commit is the schedule acknowledgement.
4. If that succeeds but the local receipt write fails, mark/recover uncertainty.
   Retry the same remote request identity only within its valid replay window.
5. GBFM currently replays identical commands for 24 hours. Expired keys never
   become fresh commands. After expiry, require reconciliation/user review;
   never automatically mint another ID and risk a duplicate email.
6. A timeout/cancellation stops waiting, not a remote commit. Propagate cancellation
   where supported and preserve an uncertain outcome when the write may have run.
7. One refresh owner per local connection; concurrent requests cannot consume
   the same rotating refresh token. Use guarded D1 ownership, not in-memory locks.
   GBFM currently sets refresh-token reuse interval to zero. An uncertain refresh
   cannot be blindly replayed: request reconnection without deleting/revoking
   unrelated grants or scheduling again.
   Persist a refresh-attempt identity before its network call. Token writes must
   compare both connection generation and refresh owner/attempt. Disconnect,
   reconnect and account switch increment/invalidate the generation, so a late
   response cannot resurrect or overwrite a newer connection. Once a refresh
   may have reached GBFM, expiry/loss of its ownership claim is not permission
   for a new owner to reuse the same token; mark that generation reconnect-required.
8. Switching GBFM accounts clears private rendered data and invalidates outstanding
   confirmations. Never submit an old account's pending draft automatically.

## 8. Storage/query and runtime budgets

- A public page or card render performs no GBFM auth/reminder queries.
- One Upcoming request makes one GBFM read operation. Its owning service has a
  constant query budget: live account/eligibility checks and one `limit + 1`
  page, never one lookup per reminder. Record the actual statement count once
  implemented; transport authorization queries count separately.
- Proposed GBFM index: `(user_id, reminder_date, id)` on `music_reminder`;
  inspect query plans with upcoming/status predicates on representative local
  D1 data. A row limit alone does not bound scanning over old sent reminders.
  If the initial predicate needs a further partial/composite index, justify it
  from measured plans before freezing the migration.
- The listening-room private request path has bounded session/request queries
  plus one remote command. No database transaction spans network I/O.
- New private endpoints must stay within Worker subrequest/deadline budgets,
  independent of the public artwork lookup path. Do not fetch art per reminder:
  use stored, validated artwork URLs and lazy-loading/fallbacks.
- Existing GBFM queue/sweep owns recovery and sends email when the listening-room
  browser and both personal computers are offline.

## 9. File ownership and proposed work packages

One integrator owns cross-cutting edits. Each agent delivers a vertical slice
with its own real-seam tests, not implementation without evidence.
Paths below are proposed unless identified in section 2.

| Package                                      | Owner and files                                                                                                                                                                                  | Delivered behavior / acceptance                                                                                                                                                                       | Dependencies                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| P0: freeze wire contracts                    | Integrator; this spec; new `apps/spotify/shared/listener.ts` and `shared/reminders.ts`; matching GBFM contracts                                                                                  | Agree DTOs, errors, auth continuation, URL identity rules and JSON contract fixtures. Declare installed Effect versions; do not share runtime imports between repositories.                           | Review scope/security gates first.                                             |
| G1: GBFM web connection and onboarding       | GBFM auth agent; `lib/auth.ts`, `editorial-oauth*.ts`, WWW `domain/auth` and `features/connect`, scoped new onboarding components, `packages/email` OTP builder/template                         | A new and existing user can authorize the exact web client, with verified email, preserved continuation and no marketing opt-in. Existing password/native-client flows still work.                    | P0; approved additive auth/email policy.                                       |
| G2: GBFM reminder projection and eligibility | GBFM reminder agent; `mcp/reminders/*`, `services/music-reminder.service.ts`, `reminder-processor.ts`, `db/music-reminder.schema.ts`, email category/policy integration                          | Owner-filtered Upcoming with links/covers and revision-safe actions; trusted source client and dispatch eligibility; existing scheduler/receipt behavior preserved.                                   | P0; G1 supplies exact client identity/policy contract.                         |
| M1: listening-room server bridge             | Music backend agent; new `worker/listener/{session,oauth,grant-store,gbfm-client,reminders,request-store}.ts` and local tests/migration proposals                                                | Scoped, per-visitor connection; no tokens in browser; safe retries, refresh concurrency and private paginated reads.                                                                                  | P0; can build against a contract test server before G1/G2 are available.       |
| M2: target resolution                        | Music identity agent; new `worker/music-target.ts` and source parser/adapter tests                                                                                                               | Track/playlist scheduling works from known IDs; real album/artist identity is resolved or explicitly requested, never fabricated. Provider reads bounded; removals honored for local library targets. | P0; reuse current read-only metadata seams, not new visitor Spotify grants.    |
| M3: composer and Upcoming                    | Music UI agent; new `src/reminders/*`, focused state/command fragments, UI tests                                                                                                                 | Draft-first scheduling, email-auth return, final confirmation, private Upcoming, retry/conflict/loading/empty states, accessible phone/desktop layout.                                                | P0 fixtures allow parallel work; real end-to-end acceptance needs G1/G2/M1/M2. |
| I1: integration and verification             | Integrator only; Worker `index.ts`, App/Room/Navigation/route composition, `infra/spotify.run.ts`, GBFM central toolkit/layer composition, migration replay manifests, environment configuration | Compose once, verify both accounts/real protocol, inspect plans and preserve existing public functions. Only integrator changes shared composition or selects migration numbers.                      | All slices; production approval remains separate.                              |

GBFM database changes use its existing flat `apps/server/drizzle-d1/*.sql`
chain and `src/test/migrate-d1.ts` replay manifest. No Drizzle journal generation,
`drizzle push` or production migration execution. Do not copy the listening-room
Drizzle migration layout into GBFM.

Avoid file conflicts: G1 does not edit reminder processing; G2 does not edit
auth plugin composition; M1 does not edit UI state/navigation; M3 does not edit
Worker dispatch; leaf agents supply wiring requirements to I1. Shared wire
contracts change through P0, not independent incompatible schema revisions.

Read-only contract fixtures are permitted for parallel development. They do not
prove OAuth, D1 behavior, deployment or email delivery. Use new-file boundaries
in the shared checkouts by default; branches/worktrees require agreement. Do not
touch unrelated walkthrough/research changes or publish either repository.

## 10. Vertical verification and release gates

For each slice: observe a failing behavior through the intended seam, implement
the smallest passing path, then refactor. Do not write a whole mock-only suite
before implementation.

### Required behavior evidence

1. **Existing user, one reminder:** public track -> chosen future time ->
   scoped connection -> final confirmation -> durable GBFM reminder ->
   Upcoming -> actual test recipient via GBFM's existing dispatch.
2. **New user:** the same path preserves the target, notes, timezone and selected
   time through email OTP/account creation/consent. No newsletter/promotional
   opt-in, no duplicate accounts for an existing verified email.
3. **Recipient safety:** unverified email, changed email, banned account and
   global/provider suppression cannot cause a new integration send. Prove the
   hold/recovery transition table. Revoked connections cannot perform new
   authenticated operations or obtain receipts, but prior accepted GBFM schedules
   continue unless explicitly cancelled. Test local disconnect, remote revocation
   and ordinary token expiry separately. Preserve legacy reminders outside the
   explicitly approved policy change.
4. **Isolation:** two visitors schedule the same public album independently;
   reads, cursors, request receipts, reschedules and cancellations cannot cross
   owners. A forged owner/email/tool name never reaches the command service.
5. **Retry/recovery:** duplicate clicks and concurrent retries create one logical
   reminder. Inject remote success/local receipt failure, replay after the due
   instant/eligibility change, expired replay windows, expired refresh ownership,
   a late refresh after disconnect/reconnect and account-switch attempts. No
   silent fresh-ID retries, stale token writes or rotating-token takeover.
6. **Revision/fence safety:** stale reschedule/cancel produces a conflict.
   Delivery already started cannot claim successful recall. Refresh UI only
   after preserving the visitor's intended change for review.
7. **Time:** date validation, past time after onboarding, IANA zones and both
   DST gap/fold cases; confirmation and email refer to the same instant.
8. **Identity/removals:** album scheduling never links to a sample track;
   ambiguous artists require selection; unsupported URLs and SSRF inputs are
   rejected. Hidden library entities do not reappear through target lookup.
9. **Pagination:** empty, below/at/above limits, tied dates, overdue failures,
   cancelled/sent separation, owner-first predicates, query budget and actual
   D1 query plans.
10. **Compatibility and UX:** public browsing still works when GBFM is down;
    playlist tags/visibility/filtering, playback and collector behavior survive;
    system theme, keyboard use, mobile layout and private-state clearing work.

Use migrated throwaway Miniflare D1, real Effect service/layer seams, the actual
OAuth + MCP boundary and a controlled email transport/test recipient. No module
mocks or spies as proof of persistence/protocol behavior. No real-user email
fixture or production fault injection.

Validation commands to retain:

From `here_hugo`:

```sh
bun x tsc --project apps/spotify/tsconfig.json --noEmit
bun x tsc --project apps/spotify/worker/tsconfig.json --noEmit
bun x tsc --project packages/spotify-api/tsconfig.json --noEmit
bun --bun x vitest run packages/spotify-api apps/spotify/worker apps/spotify/shared apps/spotify/src --maxWorkers=2
bun run --cwd apps/spotify build
```

From `gbfm`:

```sh
bun precommit
bun run --cwd apps/server test
```

### Configuration and rollback

`LISTENER_MODE` controls the music stack. The default `off` leaves the existing
resources alone on first deployment. `storage` adds the protected `ListenerState`
D1 database and its migration directory while keeping the UI disabled. After
provisioning, use `storage` to disable reminders while retaining the database.
Returning to `off` would remove a protected resource from the plan.

`enabled` requires `GBFM_CLIENT_ID` matching GBFM's `LISTENING_ROOM_CLIENT_ID`,
`GBFM_OAUTH_ISSUER`, `GBFM_MCP_RESOURCE` and two Worker secrets:
`GBFM_CLIENT_SECRET` and `LISTENER_ENCRYPTION_KEYS`. The keyring has an `active`
key ID and a `keys` map from ID to unpadded base64url-encoded 32-byte AES keys.
Retain old keys while unexpired records depend on them. Preview environments
also need `LISTENER_ORIGIN` and the matching GBFM `LISTENING_ROOM_CALLBACK`.
Only the boolean `VITE_LISTENING_REMINDERS` goes to the browser build.

The existing cron removes bounded batches of expired private state hourly.
Disabling the music app does not cancel schedules already accepted by GBFM.

### Explicit gates before live activation

- Approve the proposed web-client provisioning, OTP onboarding and narrow
  reminder email/verification policy. These change GBFM auth/delivery surfaces.
- Review exact D1 schemas, indexes, replay evidence and Alchemy resource plan.
  Approving this spec is not permission to apply schemas or alter live data.
- Provision secrets through secure tooling and register exact environment
  callbacks. No broad trust-origin or native-client policy relaxation.
- Independently verify deployment, persisted resource policy, requested/granted
  scopes, consent, tool discovery and an end-to-end capability. Existing tool
  presence alone does not close those gates.
- Preserve the existing issuer, MCP resource and working accounts/connections.
  Code-only tool changes need rediscovery; fresh consent is required only for
  permissions the new connection has not granted.
- Push/deploy hold must be explicitly lifted. Current local preview and design
  inspection are not release evidence.

## 11. Decisions, risks and evidence status

**Confirmed:** scheduled-only first release; reminders can be created from this
app by the owner and other visitors; GBFM continues handling notifications;
dedicated navigation and public browsing; per-visitor plans stay private.

**Implemented locally, pending release approval:** MCP-backed web BFF; confidential first-party
client; additive email OTP onboarding; the new owner-only read projection;
client-scoped email verification/suppression policy; separate private
`LISTENER_STATE` storage; exact budgets and retention above.

**Deferred:** undated saves. If added later, design a suitable GBFM-owned model;
do not silently turn album/playlist intentions into saved mixes or date-free
reminders.

**Residual risks:** remote email acceptance cannot be recalled; refresh-token
rotation can require reconnect after an uncertain result; exact album/artist
identities are not guaranteed by current historical display strings; private
reminders must never inherit the public library's caching/visibility defaults.

**Local evidence (2026-12-18):** a temporary cross-repository Vitest harness
connected the music Worker to GBFM's test HTTP handler with separate disposable
Miniflare databases. It exercised managed client creation, authorization,
consent, token exchange and refresh, two-account isolation, duplicate create,
Upcoming, reschedule, stale revision, cancellation, draft-ID return and local
disconnect. These checks used test identities and a recording mail transport.
Browser checks used an isolated build with fixture data for Upcoming. Live
delivery, production policy and real browser OAuth remain release checks.
