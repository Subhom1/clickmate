import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider, createStore, useAtomValue } from "jotai";
import { Alert, Text } from "react-native";
import io from "socket.io-client";
import ExploreSearch from "../../../app/screens/ExploreSearch";
import { userState } from "../../../app/state/atoms/UserState";
import { matchState } from "../../../app/state/atoms/MatchState";
import { createSocketMock } from "../../mocks/socket";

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

const renderSearch = async ({ user = { _id: "me-1" }, searchRoute = route } = {}) => {
  const store = createStore();
  store.set(userState, user);
  const view = await render(
    <Provider store={store}>
      <ExploreSearch route={searchRoute} />
      <MatchProbe />
    </Provider>
  );
  return { ...view, store };
};

afterEach(() => jest.restoreAllMocks());

describe("ExploreSearch", () => {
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

    expect(screen.getByText(/No Users found/)).toBeOnTheScreen();
    expect(screen.getByText("Coastal walk")).toBeOnTheScreen();
    expect(screen.queryByText("Looking for someone to join you.")).toBeNull();
    await fireEvent.press(screen.getByText("Try again"));
    expect(mockSocket.emit).toHaveBeenCalledWith("submit_keyword", { userId: "me-1", query: "hikes" });

    await fireEvent.press(screen.getByText("Cancel"));
    expect(mockSocket.emit).toHaveBeenCalledWith("cancel_search", { userId: "me-1" });
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("returns to Explore through the labeled back control", async () => {
    await renderSearch();

    await fireEvent.press(screen.getByRole("button", { name: "Back to Explore" }));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    expect(mockSocket.emit).toHaveBeenCalledWith("cancel_search", { userId: "me-1" });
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
  expect(screen.getByText(/No Users found/)).toBeOnTheScreen();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

it("keeps the no-result state when retrying a disconnected socket", async () => {
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await renderSearch();
  await act(async () => mockSocket.serverEmit("search_update", { matches: null }));
  mockSocket.connected = false;
  await fireEvent.press(screen.getByText("Try again"));

  expect(Alert.alert).toHaveBeenCalledWith("Connection unavailable", "Please try again in a moment");
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(1);
  expect(screen.getByText(/No Users found/)).toBeOnTheScreen();
});

it("returns from a disconnected search without sending cancellation", async () => {
  await renderSearch();
  mockSocket.connected = false;
  await fireEvent.press(screen.getByText("Cancel"));

  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(0);
});
