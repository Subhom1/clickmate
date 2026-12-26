# Local Explore: product and backend contract

## Product decision

Keep **date and time independently optional**. A date without a time means any time on that day; a time without a date means a preferred local time on any day; neither means the person is flexible. Do not silently make either field required just because a place was selected. A separate recurring availability control (for example, weekends) is needed for someone who is generally free on weekends; a single date cannot represent that intent.

A **city or area selection is required to show local attractions**, but precise device location is optional and is not needed for the first release. Let the person choose a city manually. Never infer or transmit their current coordinates without an explicit location permission flow. A selected attraction is a place to explore, not proof that the person is already there.

The Explore page should first help a person discover a place, then let them choose when to go and whether to find company. The search summary must display the selected attraction, city, and any schedule before submission and through retry. If a date or time is supplied, the match must be compatible with it; the UI must explain that an unrestricted candidate means they have not set a conflicting schedule.

## Verified current behavior

| Area | Current contract | Consequence |
| --- | --- | --- |
| Catalog | Backend `GET /explore` returns all MongoDB `Explore` documents. Each has a category and `{ text, imgUrl }` items. Admins upload each image manually. | There is no city, external attraction feed, stable place ID, source attribution, pagination, or freshness policy. |
| Search | Authenticated Socket.IO `submit_keyword` accepts `userId`, `query`, optional `date` (`YYYY-MM-DD`), optional `time` (`HH:mm`), and optional zone details when both are supplied. | Date and time do **not** require a new basic backend field. Explore Search currently sends only the category keyword; the selected card is visual context, not a match constraint. |
| Schedule match | Missing fields are unrestricted. Two legacy dates must agree; two legacy times may differ by up to 60 minutes. Zoned date and time can be matched across time zones using an IANA zone and UTC offset. | The client must label time-only as a recurring time preference and send zone details for a complete date and time. Mixed old and zoned clients have compatibility limits; verify rollout before claiming reliable cross-zone matching. |
| Local match | The search record has no city or attraction ID, and the backend does not filter candidates by either. | Showing local cards alone would still allow a match for a different place or city. This requires backend work before the UI promises local partner matching. |

Sources audited in the sibling backend checkout: `routes/contentRoutes.js`, `models/ExploreSchema.js`, `sockets/registerSocketHandlers.js`, `services/searchService.js`, `models/UserSearchSchema.js`, and `docs/search-contract.md`. The backend checkout was on `feat/search-deterministic-ties` with an existing modified roadmap when inspected; this document makes no backend edits.

[Backend PR #44](https://github.com/Subhom1/clickmate-backend/pull/44) now defines the [local city and attraction contract](https://github.com/Subhom1/clickmate-backend/blob/main/docs/local-explore-contract.md). Backend `main` rejects unknown socket search fields explicitly. City and attraction matching is still inactive, and older deployed instances may still ignore those fields until the full rollout is complete.

## Proposed API and data contract (requires backend implementation)

1. Define a canonical `cityId` and attraction ID owned by ClickMate. Store provider ID separately so changing providers does not change saved plans. Attractions need title, short description, category, city ID, coordinates for place display, image URL, source, attribution, source update time, and availability/status. Avoid storing a user's precise location in the attraction record.
2. Select a licensed places and images source after checking geographic coverage, update limits, attribution, caching rights, image redistribution rights, moderation, and cost. Ingest server-side, normalize and deduplicate, cache, monitor failures, and retain an admin curation path. Do not scrape arbitrary websites or hotlink images without rights.
3. Add the versioned, paginated `GET /explore/v2/cities` and `GET /explore/v2/attractions?cityId=...&cursor=...` catalog responses. Include stable IDs, display-safe image URLs, source attribution, and a next cursor. Return explicit empty and unavailable states. Keep the existing `/explore` response until clients migrate.
4. Extend `submit_keyword` with `searchScope: "city"` plus `cityId`, or `searchScope: "attraction"` plus `cityId` and `attractionId`. Validate that the attraction belongs to the city and category, and store the selection on the active search. Match by **same attraction** when both people choose one; city-wide mode can pair with a specific attraction in the same city and must show that proposed place to both people. Reject unsupported fields explicitly and return typed errors for invalid or unavailable places. Preserve legacy keyword-only searches during rollout.
5. Add a recurring availability model (day-of-week and local time window, with IANA zone) for the weekend use case. Keep it separate from one-off date and time. Define overlap rules, DST handling, expiry, edit/cancel behavior, and migration before adding the control. Do not store a broad permanent schedule just to perform a short-lived search.
6. Add stable search and match IDs to socket events before relying on rapid retries, cancellation, or cross-screen search ownership. Current backend documentation says IDs are not yet sent to clients and stale work across instances remains possible. Verify idempotent retry, late event rejection, and cross-instance cleanup in integration tests.

## Release order and gates

First complete the existing cancellation and cross-tab ownership tasks. Then add optional date and time to Explore Search using the existing socket fields and picker, with a visible summary and a test for each omitted/supplied combination. For a complete date and time, send zone information only after the backend rollout supports it; otherwise label the limitation clearly and avoid claiming cross-zone accuracy.

Ship local attraction discovery behind a server-supported catalog contract: provider selection and rights review, canonical data, ingestion, paginated endpoint, then city selection and attraction cards. Enable attraction-specific matching only after the backend validates and applies `cityId` and `attractionId`. A feature flag or capability response should keep older backend instances from silently accepting fields they ignore.

Production acceptance requires catalog source provenance, image rights, moderation and takedown, cache freshness and failure behavior, request limits, pagination, accessibility, privacy review, API and socket contract tests, mixed-version deployment tests, and phone-size visual checks. Track provider cost and coverage before choosing one.
