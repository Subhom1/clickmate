# Explore improvement plan

Work through one small, independently reviewable pull request per day. Treat this as a production application: a change is complete only when its user-facing behavior, failure paths, tests, and review evidence are ready. Record the PR link and result beside each item. Stop the daily schedule when every item is complete or explicitly removed from scope.

## Why these changes

The current Explore screen has a plain title, fixed carousel sizing, and no empty state for a successful response with no activities (`app/screens/Explore.jsx`, `app/components/CarouselComp.js`). Home already has a stronger heading, consistent spacing, and reusable date and time controls (`app/screens/Home.jsx`, `app/components/SearchSchedulePicker.jsx`). Explore Search currently sends only the category keyword and its search listener can receive updates from the shared socket (`app/screens/ExploreSearch.jsx`, `app/network/socket.js`). Home can remain mounted under another tab while a search is pending. These facts motivate the order below: first make discovery clearer, then make the search lifecycle safe, then add optional filters.

## Small PR sequence

| # | Microtask | Why it is needed | Done when | Status / PR |
| --- | --- | --- | --- | --- |
| 1 | Show a useful empty state when Explore loads no activities. | A successful empty API response currently leaves a blank page below the title. | Empty, loading, error, and retry each have a focused screen test. | [PR #22](https://github.com/Subhom1/clickmate/pull/22); iPhone 18 Pro review passed with the full tab navigation. |
| 2 | Align the Explore heading and page spacing with Home. | Home uses a clear heading, helper line, and 22 px page gutter; Explore uses different spacing and offers no explanation of the page. | The heading and helper text render on small and large widths without clipping. | [PR #23](https://github.com/Subhom1/clickmate/pull/23); reviewed on iPhone 18 Pro and at a 320 px web viewport. |
| 3 | Make activity cards responsive. | Carousel height and width are calculated from a fixed window width, and card heights differ by platform. | Cards resize with the viewport and remain fully tappable; carousel tests cover selection. | [PR #24](https://github.com/Subhom1/clickmate/pull/24); 12 focused and 188 full tests passed, web export and CI passed, reviewed on iPhone 18 Pro and at 320 px and 430 px web widths with all five tabs available. |
| 4 | Give every category a readable title and count. | Only hikes and movies have titles; a new API category currently gets an empty heading. | Known labels stay intact, unknown categories have readable labels, and counts match visible activities. | [PR #25](https://github.com/Subhom1/clickmate/pull/25); 19 focused and 191 full tests passed, web export and CI passed. Reviewed real data on iPhone 18 Pro and a new category at 320 px and 430 px web widths. Android emulator unavailable. |
| 5 | Clarify the selected activity on Explore Search. | The search screen uses a large top gap and gives little context about what was selected. | The selected card, title, and search purpose fit on a narrow phone and match Explore's visual language. | Pending |
| 6 | Make no-match, retry, and connection states explicit. | A missing match and a connection problem need different next actions. | Each state has clear copy and a tested retry or back action. | Pending |
| 7 | Cancel an Explore search on every exit path. | The shared socket can keep a request alive when the screen is removed by back navigation. | Back button, native back, and unmount send at most one cancellation; late results are ignored. | Pending |
| 8 | Freeze Home search inputs during an active request. | Editing the note or schedule while its earlier values are in flight makes the visible form disagree with the submitted request. | Note, idea chips, date, and time are disabled until result, error, or cancel; tests cover re-enabling. | Pending |
| 9 | Prevent overlapping Home and Explore searches. | Both flows share one authenticated socket, so two requests can compete for the same `search_update`. | Tabs and activity selection cannot start a second request; owner is released on every terminal path. | Pending |
| 10 | Add an optional date to Explore Search. | Home already sends a date, but selecting an activity cannot express when the plan should happen. | The existing picker is reused; selected date reaches `submit_keyword` and retry. | Pending |
| 11 | Add an optional time to Explore Search. | A date alone may still produce an unusable plan; Home already has a time picker. | The existing picker is reused; time reaches the request and retry independently of date. | Pending |
| 12 | Confirm the location search contract. | There is no location field or payload in this frontend, and a control without server support would promise filtering that does not happen. | Document whether location means activity venue, user area, or distance, and verify backend acceptance and privacy behavior before adding UI. | Pending |
| 13 | Add manual location entry if the contract supports it. | A typed area is useful without requesting device location permission. | The field validates, is optional, appears in the submitted request, and has frontend tests. If the backend lacks support, keep this blocked and raise the backend change separately. | Pending |
| 14 | Keep selected filters visible through search and retry. | People need to know which date, time, and location a pending request uses, especially after retry. | The search summary and retried payload match the chosen values. | Pending |
| 15 | Align the Friends tab header, cards, and empty state. | The Friends screen uses a gray card and heading treatment that differs from Home and the planned Explore design. | Header, list rows, message action, and empty state use the shared palette and spacing without changing navigation. | Pending |
| 16 | Check the complete discovery flow at phone sizes. | Individual screens can pass tests while a tab bar, card, or action clips on a short screen. | Explore → Search → Result and Home → Result are checked at narrow and regular widths; any defect becomes its own small PR. | Pending |

The location tasks are deliberately after the existing date and time path. They depend on backend behavior that is not present in this frontend repository. Do not silently add location filtering that the server ignores. Define what location means, what is stored or transmitted, and how the user controls it before implementation. Device location needs an explicit product decision and permission flow.

## Production acceptance gates

- **Contract:** Verify the backend request and response behavior before exposing a new filter. Document optional fields, validation, compatibility, and what happens when the backend cannot satisfy the request.
- **State and failure handling:** Check duplicate taps, cancellation, navigation away, disconnects, stale socket events, retries, and sign-out. A pending search must have one clear owner and must release it on every terminal path.
- **Tests:** Add focused frontend tests for behavior and failure paths. Run the full frontend suite. For socket or navigation changes, add or update an integration test that checks the handoff between screens.
- **UI and accessibility:** Inspect changed screens on short and regular phone viewports, including iOS and Android when available. Check readable text, touch targets, screen reader labels, loading and empty states, and that actions remain reachable above the tab bar and keyboard.
- **Privacy and trust:** Collect only the location detail needed for matching, explain it in the UI, and never imply that date, time, or location is applied if the backend ignores it.
- **Merge:** Review the complete diff and required CI results. Do not merge when a required check, backend contract, or relevant visual review is missing. Leave the PR open with the blocker and the next action recorded. Keep each PR small enough to revert independently.

## Daily merge rule

For each item: branch from current `main`, change only that item, add meaningful frontend tests, run focused tests and `npm run test:all -- --silent`, complete the production acceptance gates, and open a PR. Merge only when the evidence is complete and required checks pass. Update this document with the result and PR link. Start the next item on the next scheduled run.
