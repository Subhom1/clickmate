import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Provider, createStore } from "jotai";
import axios from "axios";
import io from "socket.io-client";
import Home from "../../app/screens/Home";
import Explore from "../../app/screens/Explore";
import ExploreSearch from "../../app/screens/ExploreSearch";
import { userState } from "../../app/state/atoms/UserState";
import { createSocketMock } from "../mocks/socket";

let mockNavigate;
let mockGoBack;
let mockSocket;
const mockNavigation = { navigate: (...args) => mockNavigate(...args), goBack: () => mockGoBack() };
jest.mock("@react-navigation/native", () => ({ useNavigation: () => mockNavigation }));
jest.mock("socket.io-client", () => jest.fn());
jest.mock("axios", () => ({ get: jest.fn() }));
jest.mock("../../FirebaseConfig", () => ({ Auth: { currentUser: { getIdToken: jest.fn().mockResolvedValue("test-token") } } }));
jest.mock("../../constant", () => ({ API_BASE_URL: "https://api.clickmate.test" }));
jest.mock("../../app/components/ToggleSwitch", () => () => null);
jest.mock("@expo/vector-icons/Feather", () => "Icon");
jest.mock("@expo/vector-icons/MaterialIcons", () => "Icon");

function Flow() {
  const [selected, setSelected] = useState(null);
  mockNavigate = (name, params) => {
    if (name === "ExploreSearch") setSelected(params);
  };
  mockGoBack = () => setSelected(null);
  return (
    <>
      <Home route={{ params: { platform: "ios" } }} />
      {selected
        ? <ExploreSearch route={{ params: selected }} />
        : <Explore route={{ params: { platform: "ios" } }} />}
    </>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  mockSocket = createSocketMock();
  mockSocket.connected = true;
  io.mockReturnValue(mockSocket);
  axios.get.mockResolvedValue({ data: [{ category: "hikes", list: [{ text: "Coastal walk", imgUrl: "/walk.jpg" }] }] });
});
afterEach(() => jest.restoreAllMocks());

it("keeps Home and Explore from submitting concurrent searches and releases on cancellation", async () => {
  const store = createStore();
  store.set(userState, { _id: "me-1" });
  await render(<Provider store={store}><Flow /></Provider>);
  expect(io).toHaveBeenCalledTimes(1);
  const card = await screen.findByRole("button", { name: "Coastal walk" });

  await fireEvent.changeText(screen.getByLabelText("Search notes"), "coffee");
  await fireEvent.press(screen.getByText("Search"));
  expect(card.props.accessibilityState).toEqual({ disabled: true });
  await fireEvent.press(card);
  expect(screen.queryByText("SELECTED ACTIVITY")).toBeNull();
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(1);

  await fireEvent.press(screen.getByText("Cancel"));
  expect(screen.getByRole("button", { name: "Coastal walk" }).props.accessibilityState).toEqual({ disabled: false });
  await fireEvent.press(screen.getByRole("button", { name: "Coastal walk" }));
  expect(screen.getByText("SELECTED ACTIVITY")).toBeOnTheScreen();
  expect(screen.getByText("Find a match")).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("Find a match"));
  expect(screen.getByRole("button", { name: "Search in progress" })).toBeOnTheScreen();
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "submit_keyword")).toHaveLength(2);

  await fireEvent.press(screen.getByText("Cancel"));
  expect(screen.getByText("Search")).toBeOnTheScreen();
  expect(mockSocket.emit.mock.calls.filter(([event]) => event === "cancel_search")).toHaveLength(2);
});
