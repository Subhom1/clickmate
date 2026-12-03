import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import SearchSchedulePicker from "../../app/components/SearchSchedulePicker";

jest.mock("@expo/vector-icons/Feather", () => "Icon");

it("announces the saved date and the selected calendar day", async () => {
  const onChange = jest.fn();
  await render(<SearchSchedulePicker mode="date" value="2026-11-30" onChange={onChange} />);

  const picker = screen.getByLabelText("Choose a date");
  expect(picker.props.accessibilityValue).toEqual({ text: "Nov 30, 2026" });

  await fireEvent.press(picker);
  expect(screen.getByLabelText("30 November 2026").props.accessibilityState).toEqual({ selected: true });
  await fireEvent.press(screen.getByLabelText("29 November 2026"));
  expect(screen.getByLabelText("29 November 2026").props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByLabelText("30 November 2026").props.accessibilityState).toEqual({ selected: false });
  await fireEvent.press(screen.getByText("Apply date"));
  expect(onChange).toHaveBeenCalledWith("2026-11-29");
});

it("announces the saved time and selected time choices", async () => {
  await render(<SearchSchedulePicker mode="time" value="14:30" onChange={jest.fn()} />);

  const picker = screen.getByLabelText("Choose a time");
  expect(picker.props.accessibilityValue).toEqual({ text: "2:30 PM" });

  await fireEvent.press(picker);
  expect(screen.getByLabelText("2 o'clock").props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByLabelText("30 minutes").props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByLabelText("PM").props.accessibilityState).toEqual({ selected: true });
});
