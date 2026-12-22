import {
  StyleSheet,
  FlatList,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import React, { useState } from "react";
import ActivityImage from "./ActivityImage";

const CARD_GAP = 12;

const CarouselComp = ({ dataArr, onPress, itemMain, disabled = false }) => {
  const { width: windowWidth } = useWindowDimensions();
  const [layout, setLayout] = useState({ windowWidth: null, width: null });
  // Explore has 22 px page gutters until the carousel reports its actual width.
  const viewportWidth = layout.windowWidth === windowWidth && layout.width
    ? layout.width : Math.max(0, windowWidth - 44);
  const cardWidth = Math.min(320, Math.round(viewportWidth * 0.76));
  const cardHeight = Math.round(cardWidth * 0.68);

  return (
    <View
      testID="activity-carousel-viewport"
      style={styles.viewport}
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width;
        if (width > 0) {
          setLayout((current) => {
            if (current.windowWidth === windowWidth && current.width === width) return current;
            return { windowWidth, width };
          });
        }
      }}
    >
      <FlatList
        testID="activity-carousel"
        horizontal
        data={dataArr}
        style={{ height: cardHeight }}
        snapToInterval={cardWidth + CARD_GAP}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, index) => `${item.imgUrl}-${index}`}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.text}
            accessibilityState={{ disabled }}
            disabled={disabled}
            accessibilityHint={disabled ? "Finish or cancel your current search first" : undefined}
            style={[styles.carouselItemContainer, { width: cardWidth, height: cardHeight, marginRight: CARD_GAP }, disabled && styles.disabledCard]}
            onPress={() => onPress(item, itemMain)}
          >
            <ActivityImage item={item} testID="activity-image" />
          </Pressable>
        )}
      />
    </View>
  );
};
const styles = StyleSheet.create({
  viewport: { width: "100%" },
  disabledCard: { opacity: 0.6 },
  carouselItemContainer: {
    backgroundColor: "white",
    justifyContent: "center",
    borderRadius: 22,
    shadowColor: "#000", // Shadow for iOS
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 3.84,
    elevation: 5, // Box shadow for Android
  },
});

export default CarouselComp;
