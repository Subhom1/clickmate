const categoryTitles = {
  hikes: "Hikes to do together",
  movies: "Movies to watch together",
};

// Use one label for each activity category across the list and search screens.
export function getCategoryTitle(category) {
  const key = typeof category === "string" ? category.trim() : "";
  const knownTitle = categoryTitles[key.toLowerCase()];
  if (knownTitle) return knownTitle;

  const label = key
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return label ? `${label[0].toUpperCase()}${label.slice(1)}` : "Activities";
}
