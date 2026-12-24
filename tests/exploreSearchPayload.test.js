import { buildExploreSearchPayload } from "../app/utils/exploreSearchPayload";

test("date and time are independently optional", () => {
  expect(buildExploreSearchPayload("me-1", "hikes", null, null)).toEqual({ userId: "me-1", query: "hikes" });
  expect(buildExploreSearchPayload("me-1", "hikes", "2026-07-18", null)).toEqual({ userId: "me-1", query: "hikes", date: "2026-07-18" });
  expect(buildExploreSearchPayload("me-1", "hikes", null, "09:30")).toEqual({ userId: "me-1", query: "hikes", time: "09:30" });
});

test("a complete schedule includes the device zone and the selected date's offset", () => {
  expect(buildExploreSearchPayload("me-1", "hikes", "2026-01-18", "09:30", "America/New_York")).toEqual({
    userId: "me-1", query: "hikes", date: "2026-01-18", time: "09:30",
    timeZone: "America/New_York", utcOffsetMinutes: -300,
  });
  expect(buildExploreSearchPayload("me-1", "hikes", "2026-07-18", "09:30", "America/New_York").utcOffsetMinutes).toBe(-240);
  expect(buildExploreSearchPayload("me-1", "hikes", "2026-07-18", "09:30", "Asia/Kathmandu").utcOffsetMinutes).toBe(345);
});

test("a complete schedule fails safely when the zone or local fields cannot be verified", () => {
  expect(() => buildExploreSearchPayload("me-1", "hikes", "2026-07-18", "09:30", null)).toThrow("time zone is unavailable");
  expect(() => buildExploreSearchPayload("me-1", "hikes", "2026-02-30", "09:30", "Europe/Dublin")).toThrow("valid date and time");
});

test("skipped and repeated local clock times require a different choice", () => {
  expect(() => buildExploreSearchPayload("me-1", "hikes", "2026-03-08", "02:30", "America/New_York")).toThrow("does not exist");
  expect(() => buildExploreSearchPayload("me-1", "hikes", "2026-11-01", "01:30", "America/New_York")).toThrow("occurs twice");
});
