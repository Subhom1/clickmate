import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import CarouselComp from "../../app/components/CarouselComp";

jest.mock("../../constant", () => ({ API_BASE_URL: "https://api.clickmate.test" }));
describe("CarouselComp", () => {
  it("renders activity cards and reports the selected item and category", async () => {
    const onPress = jest.fn();
    const item = { text: "Coastal walk", imgUrl: "/walk.jpg" };
    const category = { category: "hikes" };
    await render(
      <CarouselComp dataArr={[item]} itemMain={category} onPress={onPress} />
    );

    await fireEvent(screen.getByTestId("activity-carousel-viewport"), "layout", {
      nativeEvent: { layout: { width: 276 } },
    });
    expect(screen.getByTestId("activity-carousel").props.snapToInterval).toBe(222);
    expect(screen.getByRole("button", { name: "Coastal walk" })).toHaveStyle({ width: 210, height: 143 });
    expect(screen.getByTestId("activity-image").props.source).toEqual({
      uri: "https://api.clickmate.test/walk.jpg",
    });
    expect(screen.getByTestId("activity-image").props.style).toEqual(
      expect.objectContaining({ position: "absolute", width: "100%", height: "100%" })
    );
    await fireEvent.press(screen.getByRole("button", { name: "Coastal walk" }));
    expect(onPress).toHaveBeenCalledWith(item, category);
  });

  it("resizes cards with their container while keeping selection available", async () => {
    const onPress = jest.fn();
    const item = { text: "Coastal walk", imgUrl: "/walk.jpg" };
    const category = { category: "hikes" };
    await render(<CarouselComp dataArr={[item]} itemMain={category} onPress={onPress} />);

    const viewport = screen.getByTestId("activity-carousel-viewport");
    await fireEvent(viewport, "layout", { nativeEvent: { layout: { width: 400 } } });
    expect(screen.getByTestId("activity-carousel").props.snapToInterval).toBe(316);
    expect(screen.getByRole("button", { name: "Coastal walk" })).toHaveStyle({ width: 304, height: 207 });

    await fireEvent(viewport, "layout", { nativeEvent: { layout: { width: 900 } } });
    expect(screen.getByTestId("activity-carousel").props.snapToInterval).toBe(332);
    expect(screen.getByRole("button", { name: "Coastal walk" })).toHaveStyle({ width: 320, height: 218 });

    await fireEvent(viewport, "layout", { nativeEvent: { layout: { width: 276 } } });
    expect(screen.getByTestId("activity-carousel").props.snapToInterval).toBe(222);
    await fireEvent.press(screen.getByRole("button", { name: "Coastal walk" }));
    expect(onPress).toHaveBeenCalledWith(item, category);
  });
});


it("replaces old carousel cards and selects from the new category", async () => {
  const onPress = jest.fn();
  const previous = { text: "Old activity", imgUrl: "/old.jpg" };
  const current = { text: "New activity", imgUrl: "/new.jpg" };
  const category = { category: "new-category" };
  const view = await render(<CarouselComp dataArr={[previous]} itemMain={{ category: "old" }} onPress={onPress} />);
  await view.rerender(<CarouselComp dataArr={[current]} itemMain={category} onPress={onPress} />);
  expect(screen.queryByText("Old activity")).toBeNull();
  await fireEvent.press(screen.getByText("New activity"));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onPress).toHaveBeenCalledWith(current, category);
  await view.rerender(<CarouselComp dataArr={[]} itemMain={category} onPress={onPress} />);
  expect(screen.queryByText("New activity")).toBeNull();
  expect(onPress).toHaveBeenCalledTimes(1);
});
