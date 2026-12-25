import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider, createStore, useAtomValue } from "jotai";
import { Text } from "react-native";
import io from "socket.io-client";
import ExploreSearch from "../../../app/screens/ExploreSearch";
import { userState } from "../../../app/state/atoms/UserState";
import { matchState } from "../../../app/state/atoms/MatchState";
import { createSocketMock } from "../../mocks/socket";
import { claimSearch, getSearchOwner, releaseSearch } from "../../../app/network/searchOwner";
import { buildExploreSearchPayload } from "../../../app/utils/exploreSearchPayload";
import { formatSearchDate } from "../../../app/components/SearchSchedulePicker";

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() };
let mockSocket;
jest.mock("@react-navigation/native", () => ({ useNavigation: () => mockNavigation }));
jest.mock("socket.io-client", () => jest.fn(() => mockSocket));
jest.mock("../../../FirebaseConfig", () => ({ Auth: { currentUser: { getIdToken: jest.fn().mockResolvedValue("test-token") } } }));
jest.mock("../../../constant", () => ({ API_BASE_URL: "http://localhost:5051" }));
jest.mock("@expo/vector-icons/MaterialIcons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return ({ name }) => React.createElement(Text, null, name);
});
jest.mock("@expo/vector-icons/Feather", () => "Icon");

function MatchProbe() {
  const match = useAtomValue(matchState);
  return <Text>{match?.user?.fullname ?? "no match"}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  mockSocket = createSocketMock();
  mockSocket.connected = true;
});

const route = {
  params: {
    platform: "ios",
    itemTitle: "hikes",
    item: { text: "Coastal walk", imgUrl: "/walk.jpg" },
  },
};

const renderSearch = async ({ user = { _id: "me-1" }, searchRoute = route, autoStart = true } = {}) => {
  const store = createStore();
  store.set(userState, user);
  const view = await render(
    <Provider store={store}>
      <ExploreSearch route={searchRoute} />
      <MatchProbe />
    </Provider>
  );
  if (autoStart && user?._id && searchRoute?.params?.itemTitle) {
    await fireEvent.press(screen.getByText("Find a match"));
  }
  return { ...view, store };
};

afterEach(() => jest.restoreAllMocks());

describe("ExploreSearch", () => {
  it("keeps the activity idea and exact availability visible through connection, result, and retry", async () => {
    mockSocket.connected = false;
    await renderSearch({ autoStart: false });
    expect(screen.getByText("Activity idea: Coastal walk")).toBeOnTheScreen();
    expect(screen.getByText("Availability: Any day · Any time")).toBeOnTheScreen();
    expect(screen.getByText("Matching uses the activity category.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Choose a date"));
    await fireEvent.press(screen.getByText("Apply date"));
    await fireEvent.press(screen.getByLabelText("Choose a time"));
    await fireEvent.press(screen.getByLabelText("9 o'clock"));
    await fireEvent.press(screen.getByLabelText("30 minutes"));
    await fireEvent.press(screen.getByLabelText("PM"));
    await fireEvent.press(screen.getByText("Apply time"));
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const selectedSummary = `Availability: ${formatSearchDate(date)} · 9:30 PM`;
    expect(screen.getByText(selectedSummary)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Find a match"));
    expect(screen.getByText("Connecting to search…")).toBeOnTheScreen();
    expect(screen.getByText(selectedSummary)).toBeOnTheScreen();
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(0);
    mockSocket.connected = true;
    await act(async () => mockSocket.serverEmit("connect"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", buildExploreSearchPayload("me-1", "hikes", date, "21:30"));
    expect(screen.getByText(selectedSummary)).toBeOnTheScreen();

    await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
    expect(screen.getByText(selectedSummary)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Choose a time"));
    await fireEvent.press(screen.getByLabelText("10 o'clock"));
    await fireEvent.press(screen.getByText("Apply time"));
    expect(screen.getByText(`Availability: ${formatSearchDate(date)} · 10:30 PM`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Try again"));
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")[1][1]).toEqual(
      buildExploreSearchPayload("me-1", "hikes", date, "22:30")
    );
    expect(screen.getByText("Activity idea: Coastal walk")).toBeOnTheScreen();
  });

  it("submits a time-only preference and lets the user change it for retry", async () => {
    await renderSearch({ autoStart: false });
    await fireEvent.press(screen.getByLabelText("Choose a time"));
    await fireEvent.press(screen.getByLabelText("9 o'clock"));
    await fireEvent.press(screen.getByLabelText("30 minutes"));
    await fireEvent.press(screen.getByLabelText("PM"));
    await fireEvent.press(screen.getByText("Apply time"));
    expect(screen.getByText("Time only means any day near that clock time.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Find a match"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", { userId: "me-1", query: "hikes", time: "21:30" });
    expect(screen.getByLabelText("Choose a time").props.accessibilityState).toEqual({ disabled: true });

    await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
    await fireEvent.press(screen.getByLabelText("Choose a time"));
    await fireEvent.press(screen.getByLabelText("10 o'clock"));
    await fireEvent.press(screen.getByText("Apply time"));
    await fireEvent.press(screen.getByText("Try again"));
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")[1][1]).toEqual({ userId: "me-1", query: "hikes", time: "22:30" });
  });

  it("sends both schedule fields with a verified device zone", async () => {
    await renderSearch({ autoStart: false });
    await fireEvent.press(screen.getByLabelText("Choose a date"));
    await fireEvent.press(screen.getByText("Apply date"));
    await fireEvent.press(screen.getByLabelText("Choose a time"));
    await fireEvent.press(screen.getByLabelText("9 o'clock"));
    await fireEvent.press(screen.getByLabelText("30 minutes"));
    await fireEvent.press(screen.getByLabelText("PM"));
    await fireEvent.press(screen.getByText("Apply time"));
    expect(screen.getByText("Your device time zone is used for this date and time.")).toBeOnTheScreen();

    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    await fireEvent.press(screen.getByText("Find a match"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", buildExploreSearchPayload("me-1", "hikes", date, "21:30"));
    expect(screen.getByLabelText("Choose a date").props.accessibilityState).toEqual({ disabled: true });
    expect(screen.getByLabelText("Choose a time").props.accessibilityState).toEqual({ disabled: true });
  });
  it("waits for the user to confirm an optional date before its first search", async () => {
    await renderSearch({ autoStart: false });
    expect(screen.getByText("Availability: Any day · Any time")).toBeOnTheScreen();
    expect(mockSocket.emit).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Choose a date"));
    await fireEvent.press(screen.getByText("Apply date"));
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    await fireEvent.press(screen.getByText("Find a match"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", { userId: "me-1", query: "hikes", date });
    expect(screen.getByLabelText("Choose a date").props.accessibilityState).toEqual({ disabled: true });
  });

  it("leaves the date selection screen without creating or cancelling a search", async () => {
    await renderSearch({ autoStart: false });
    await fireEvent.press(screen.getByRole("button", { name: "Back to Explore" }));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    expect(getSearchOwner("me-1")).toBeNull();
    expect(mockSocket.emit).not.toHaveBeenCalled();
  });

  it("omits the date when flexible and uses an edited date on retry", async () => {
    await renderSearch({ autoStart: false });
    await fireEvent.press(screen.getByText("Find a match"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", { userId: "me-1", query: "hikes" });
    await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
    expect(screen.getByLabelText("Choose a date").props.accessibilityState).toEqual({ disabled: false });
    await fireEvent.press(screen.getByLabelText("Choose a date"));
    await fireEvent.press(screen.getByText("Apply date"));
    await fireEvent.press(screen.getByText("Try again"));

    const submissions = mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword");
    expect(submissions).toHaveLength(2);
    expect(submissions[1][1].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("keeps the selected date through a delayed connection and can clear it for retry", async () => {
    mockSocket.connected = false;
    await renderSearch({ autoStart: false });
    await fireEvent.press(screen.getByLabelText("Choose a date"));
    await fireEvent.press(screen.getByText("Apply date"));
    await fireEvent.press(screen.getByText("Find a match"));
    expect(screen.getByText("Connecting to search…")).toBeOnTheScreen();
    expect(screen.getByLabelText("Choose a date").props.accessibilityState).toEqual({ disabled: true });
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(0);

    mockSocket.connected = true;
    await act(async () => mockSocket.serverEmit("connect"));
    const first = mockSocket.emit.mock.calls.find(([event]) => event === "submit_keyword")[1];
    expect(first.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
    await fireEvent.press(screen.getByLabelText("Choose a date"));
    await fireEvent.press(screen.getByText("Clear"));
    await fireEvent.press(screen.getByText("Try again"));

    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")[1][1]).toEqual({ userId: "me-1", query: "hikes" });
  });
  it("refuses a second search when Home owns the request", async () => {
    const home = {};
    claimSearch("me-1", home);
    try {
      await renderSearch();
      expect(screen.getByText("Another search is in progress.")).toBeOnTheScreen();
      expect(mockSocket.emit).not.toHaveBeenCalled();
      expect(getSearchOwner("me-1")).toBe(home);
      await fireEvent.press(screen.getByText("Back to Explore"));
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    } finally {
      releaseSearch("me-1", home);
    }
  });

  it("shows a readable heading for a newly supplied category", async () => {
    await renderSearch({ searchRoute: { ...route, params: { ...route.params, itemTitle: "live_music" } } });

    expect(screen.getByRole("header", { name: "Live music" })).toBeOnTheScreen();
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", { userId: "me-1", query: "live_music" });
  });

  it("submits a search when the socket connects", async () => {
    await renderSearch();
    await waitFor(() => expect(io).toHaveBeenCalledWith("http://localhost:5051", { reconnectionAttempts: 5, auth: expect.any(Function) }));

    await act(async () => mockSocket.serverEmit("connect"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", {
      userId: "me-1",
      query: "hikes",
    });
    expect(screen.getByRole("header", { name: "Hikes to do together" })).toBeOnTheScreen();
    expect(screen.getByText("Find someone to enjoy this activity with.")).toBeOnTheScreen();
    expect(screen.getByText("SELECTED ACTIVITY")).toBeOnTheScreen();
    expect(screen.getByText("Coastal walk")).toBeOnTheScreen();
    expect(screen.getByText("Looking for someone to join you.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Back to Explore" })).toBeOnTheScreen();
    expect(screen.getByTestId("selected-activity-image").props.source).toEqual({
      uri: "http://localhost:5051/walk.jpg",
    });
  });

  it("shows connection progress before the first socket connection", async () => {
    mockSocket.connected = false;
    await renderSearch();
    expect(screen.getByText("Connecting to search…")).toBeOnTheScreen();
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(0);
    mockSocket.connected = true;
    await act(async () => mockSocket.serverEmit("connect"));
    expect(screen.getByText("Looking for someone to join you.")).toBeOnTheScreen();
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(1);
  });

  it("stores a found match and opens the result screen", async () => {
    const { store } = await renderSearch();
    const match = { user: { _id: "friend-1", fullname: "Alex Friend" } };

    await act(async () => mockSocket.serverEmit("search_update", { matches: match }));

    expect(store.get(matchState)).toEqual(match);
    expect(screen.getByText("Alex Friend")).toBeOnTheScreen();
    expect(mockNavigation.navigate).toHaveBeenCalledWith("Result", { platform: "ios" });
  });

  it("allows retry after no match and cancels the search", async () => {
    await renderSearch();
    await act(async () => mockSocket.serverEmit("search_update", { matches: null }));

    expect(screen.getByText("No match for this activity yet.")).toBeOnTheScreen();
    expect(screen.getByText("Try again or choose another activity.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Choose another activity" })).toBeOnTheScreen();
    expect(screen.getByText("Coastal walk")).toBeOnTheScreen();
    expect(screen.queryByText("Looking for someone to join you.")).toBeNull();
    await fireEvent.press(screen.getByText("Try again"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", { userId: "me-1", query: "hikes" });

    await fireEvent.press(screen.getByText("Cancel"));
    expect(mockSocket.emit).toHaveBeenCalledWith("cancel_search", { userId: "me-1" });
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("returns to Explore through the labeled back control", async () => {
    const view = await renderSearch();

    await fireEvent.press(screen.getByRole("button", { name: "Back to Explore" }));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    await act(async () => mockSocket.serverEmit("search_update", { matches: { user: { _id: "late" } } }));
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
    await act(async () => view.unmount());
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(1);
  });

  it("cancels an active search when native back or another route unmounts it", async () => {
    const view = await renderSearch();
    await act(async () => view.unmount());
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toEqual([
      ["cancel_search", { userId: "me-1" }],
    ]);
    expect(mockSocket.off).toHaveBeenCalledWith("search_update", expect.any(Function));
  });

  it("cancels the active search when the user session is cleared", async () => {
    const { store } = await renderSearch();
    await act(async () => store.set(userState, null));
    expect(getSearchOwner("me-1")).toBeNull();
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toEqual([
      ["cancel_search", { userId: "me-1" }],
    ]);
    expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  });

  it("does not start a search if the user leaves before the socket connects", async () => {
    mockSocket.connected = false;
    const view = await renderSearch();
    await fireEvent.press(screen.getByRole("button", { name: "Back to Explore" }));
    mockSocket.connected = true;
    await act(async () => mockSocket.serverEmit("connect"));
    await act(async () => view.unmount());
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(0);
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(0);
  });

  it("does not cancel a completed no-match search on exit", async () => {
    const view = await renderSearch();
    await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
    expect(getSearchOwner("me-1")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Choose another activity" }));
    await act(async () => view.unmount());
    expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(0);
  });

  it("does not connect without a user id and releases the socket on unmount", async () => {
    const view = await renderSearch({ user: null });
    expect(io).not.toHaveBeenCalled();
    await act(async () => view.unmount());
    expect(mockSocket.disconnect).not.toHaveBeenCalled();

    const connectedView = await renderSearch();
    await waitFor(() => expect(io).toHaveBeenCalled());
    await act(async () => connectedView.unmount());
    expect(mockSocket.off).toHaveBeenCalledWith("search_update", expect.any(Function));
    expect(mockSocket.off).toHaveBeenCalledWith("error", expect.any(Function));
    expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  });
});


it("clears an earlier match when the server returns an invalid match", async () => {
  const { store } = await renderSearch();
  await act(async () => store.set(matchState, { user: { _id: "old", fullname: "Old match" } }));
  await act(async () => mockSocket.serverEmit("search_update", { matches: { user: { fullname: "Missing id" } } }));

  expect(store.get(matchState)).toBeNull();
  expect(screen.getByText("no match")).toBeOnTheScreen();
  expect(screen.getByText("No match for this activity yet.")).toBeOnTheScreen();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

it("shows connection recovery when retrying a disconnected socket", async () => {
  await renderSearch();
  await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
  mockSocket.connected = false;
  await fireEvent.press(screen.getByText("Try again"));

  expect(mockSocket.connect).toHaveBeenCalledTimes(1);
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(1);
  expect(screen.getByText("Connecting to search…")).toBeOnTheScreen();
});

it("releases a dropped search and retries only after the user asks", async () => {
  await renderSearch();
  expect(getSearchOwner("me-1")).not.toBeNull();
  mockSocket.connected = false;
  await act(async () => mockSocket.serverEmit("disconnect"));
  expect(getSearchOwner("me-1")).toBeNull();
  expect(screen.getByText("Can't connect to search.")).toBeOnTheScreen();
  expect(screen.getByText("Check your connection, then try again.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
  mockSocket.connected = true;
  await act(async () => mockSocket.serverEmit("connect"));
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(1);
  await fireEvent.press(screen.getByText("Try again"));
  expect(getSearchOwner("me-1")).not.toBeNull();
  expect(screen.getByText("Looking for someone to join you.")).toBeOnTheScreen();
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(2);
});

it("does not restart a completed no-match search after an unrelated socket reconnect", async () => {
  await renderSearch();
  await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
  mockSocket.connected = false;
  await act(async () => mockSocket.serverEmit("disconnect"));
  mockSocket.connected = true;
  await act(async () => mockSocket.serverEmit("connect"));
  expect(screen.getByText("No match for this activity yet.")).toBeOnTheScreen();
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(1);
});

it("ignores a second retry while the first retry is active", async () => {
  await renderSearch();
  await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
  const retry = screen.getByRole("button", { name: "Try again" });
  await fireEvent.press(retry);
  await fireEvent.press(retry);
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(2);
});

it("shows a connection failure and lets the user return to Explore", async () => {
  await renderSearch();
  mockSocket.connected = false;
  await act(async () => mockSocket.serverEmit("connect_error", new Error("server unavailable")));
  expect(screen.getByText("Can't connect to search.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Choose another activity" }));
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(0);
});

it("shows a recoverable search error without exposing server error text", async () => {
  await renderSearch();
  await act(async () => mockSocket.serverEmit("error", { message: "private server detail" }));
  expect(screen.getByText("Search couldn't be completed.")).toBeOnTheScreen();
  expect(screen.queryByText("private server detail")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByText("Looking for someone to join you.")).toBeOnTheScreen();
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(2);
});

it("returns from a disconnected search without sending cancellation", async () => {
  await renderSearch();
  mockSocket.connected = false;
  await fireEvent.press(screen.getByText("Cancel"));

  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(0);
});
