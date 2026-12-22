import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Provider, createStore } from "jotai";
import axios from "axios";
import Explore from "../../../app/screens/Explore";
import { exploreState } from "../../../app/state/atoms/ExploreState";
import { userState } from "../../../app/state/atoms/UserState";
import { claimSearch, releaseSearch } from "../../../app/network/searchOwner";

const mockNavigate = jest.fn();
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock("axios", () => ({ get: jest.fn() }));
jest.mock("../../../constant", () => ({ API_BASE_URL: "https://api.clickmate.test" }));
jest.mock("../../../app/components/CarouselComp", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return function MockCarousel({ dataArr, onPress, itemMain, disabled }) {
    return dataArr?.map((item) => (
      <Pressable key={item.text} onPress={() => onPress(item, itemMain)} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}>
        <Text>{item.text}</Text>
      </Pressable>
    ));
  };
});

beforeEach(() => {
  jest.clearAllMocks();
});

const renderExplore = async (initialData = null, platform = "ios") => {
  const store = createStore();
  store.set(userState, { _id: "me-1" });
  if (initialData) store.set(exploreState, initialData);
  const view = await render(
    <Provider store={store}>
      <Explore route={{ params: { platform } }} />
    </Provider>
  );
  return { ...view, store };
};

afterEach(() => jest.restoreAllMocks());

describe("Explore", () => {
  it.each(["ios", "android"])("keeps the page introduction visible on %s", async (platform) => {
    axios.get.mockResolvedValue({ data: [] });
    await renderExplore(null, platform);

    expect(await screen.findByText("No activities yet")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Explore" })).toBeOnTheScreen();
    expect(screen.getByText("Find things to do together.")).toBeOnTheScreen();
  });

  it("shows a loading state while fetching activities", async () => {
    axios.get.mockReturnValue(new Promise(() => {}));
    await renderExplore();

    expect(screen.getByText("Loading activities...")).toBeOnTheScreen();
    expect(axios.get).toHaveBeenCalledWith("https://api.clickmate.test/explore");
  });

  it("loads activities and opens a selected category", async () => {
    axios.get.mockResolvedValue({
      data: [{ category: "hikes", list: [{ text: "Coastal walk", imgUrl: "/walk.jpg" }] }],
    });
    await renderExplore();

    expect(await screen.findByText("Hikes to do together")).toBeOnTheScreen();
    expect(screen.getByText("1 activity")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Coastal walk"));
    expect(mockNavigate).toHaveBeenCalledWith("ExploreSearch", {
      item: { text: "Coastal walk", imgUrl: "/walk.jpg" },
      itemTitle: "hikes",
      platform: "ios",
    });
  });

  it("disables activity selection while Home owns the search", async () => {
    const home = {};
    claimSearch("me-1", home);
    try {
      axios.get.mockResolvedValue({ data: [{ category: "hikes", list: [{ text: "Coastal walk" }] }] });
      await renderExplore();
      const card = await screen.findByRole("button", { name: "Coastal walk" });
      expect(card.props.accessibilityState).toEqual({ disabled: true });
      expect(screen.getByText("Finish or cancel your current search to choose an activity.")).toBeOnTheScreen();
      await fireEvent.press(card);
      expect(mockNavigate).not.toHaveBeenCalled();

      await act(async () => releaseSearch("me-1", home));
      expect(screen.getByRole("button", { name: "Coastal walk" }).props.accessibilityState).toEqual({ disabled: false });
      await fireEvent.press(screen.getByRole("button", { name: "Coastal walk" }));
      expect(mockNavigate).toHaveBeenCalledWith("ExploreSearch", expect.any(Object));
    } finally {
      releaseSearch("me-1", home);
    }
  });

  it("labels new categories and counts only their visible activities", async () => {
    axios.get.mockResolvedValue({ data: [
      { category: "hikes", list: [{ text: "Cliff walk" }, { text: "Forest trail" }] },
      { category: "live_music", list: [{ text: "Jazz night" }] },
      { category: "empty_category", list: [] },
    ] });
    await renderExplore();

    expect(await screen.findByRole("header", { name: "Hikes to do together" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Live music" })).toBeOnTheScreen();
    expect(screen.getByText("2 activities")).toBeOnTheScreen();
    expect(screen.getByText("1 activity")).toBeOnTheScreen();
    expect(screen.queryByText("Empty category")).toBeNull();

    await fireEvent.press(screen.getByText("Jazz night"));
    expect(mockNavigate).toHaveBeenCalledWith("ExploreSearch", expect.objectContaining({ itemTitle: "live_music" }));
  });

  it("shows a retry action after a failed request", async () => {
    const error = new Error("offline");
    jest.spyOn(console, "error").mockImplementation(() => {});
    axios.get.mockRejectedValueOnce(error).mockResolvedValueOnce({ data: [] });
    await renderExplore();

    expect(await screen.findByText("We couldn't load activities right now.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Try again"));
    await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("Try again")).toBeNull());
  });

  it("explains an empty response and refreshes when activities appear", async () => {
    axios.get.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({
      data: [{ category: "hikes", list: [{ text: "Coastal walk", imgUrl: "/walk.jpg" }] }],
    });
    await renderExplore();

    expect(await screen.findByText("No activities yet")).toBeOnTheScreen();
    expect(screen.getByText("Check back soon for things to do together.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Refresh activities" }));
    expect(await screen.findByText("Coastal walk")).toBeOnTheScreen();
    expect(screen.queryByText("No activities yet")).toBeNull();
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it("does not show empty categories as activity sections", async () => {
    axios.get.mockResolvedValue({ data: [{ category: "hikes", list: [] }] });
    await renderExplore();

    expect(await screen.findByText("No activities yet")).toBeOnTheScreen();
    expect(screen.queryByText("Hikes to do together")).toBeNull();
  });

  it.each([
    { category: "hikes" },
    [{ category: "   ", list: [{ text: "Unsearchable activity" }] }],
  ])("treats malformed or unsearchable categories as a load error", async (data) => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    axios.get.mockResolvedValue({ data });
    await renderExplore();

    expect(await screen.findByText("We couldn't load activities right now.")).toBeOnTheScreen();
    expect(screen.queryByText("No activities yet")).toBeNull();
  });
});


it("replaces cached categories after a fresh response", async () => {
  axios.get.mockResolvedValue({ data: [{ category: "movies", list: [{ text: "New movie" }] }] });
  const { store } = await renderExplore([{ category: "hikes", list: [{ text: "Old hike" }] }]);

  expect(await screen.findByText("New movie")).toBeOnTheScreen();
  expect(screen.queryByText("Old hike")).toBeNull();
  expect(store.get(exploreState)).toEqual([{ category: "movies", list: [{ text: "New movie" }] }]);
});
