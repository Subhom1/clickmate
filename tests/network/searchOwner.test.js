import { claimSearch, getSearchOwner, releaseSearch } from "../../app/network/searchOwner";

test("one user can have only one search owner at a time", () => {
  const home = {};
  const explore = {};
  expect(claimSearch("owner-test-user", home)).toBe(true);
  expect(claimSearch("owner-test-user", home)).toBe(true);
  expect(claimSearch("owner-test-user", explore)).toBe(false);
  expect(getSearchOwner("owner-test-user")).toBe(home);

  releaseSearch("owner-test-user", explore);
  expect(getSearchOwner("owner-test-user")).toBe(home);
  releaseSearch("owner-test-user", home);
  expect(claimSearch("owner-test-user", explore)).toBe(true);
  releaseSearch("owner-test-user", explore);
});

test("search ownership is scoped to the authenticated user", () => {
  const first = {};
  const second = {};
  expect(claimSearch("owner-test-user-1", first)).toBe(true);
  expect(claimSearch("owner-test-user-2", second)).toBe(true);
  expect(claimSearch(null, {})).toBe(false);
  releaseSearch("owner-test-user-1", first);
  releaseSearch("owner-test-user-2", second);
});
