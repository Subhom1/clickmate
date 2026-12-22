import { SafeAreaView } from "react-native-safe-area-context";
import {
  View,
  Text,
  StatusBar,
  FlatList,
  ActivityIndicator,
  Pressable,
  StyleSheet,
} from "react-native";
import React, { useState, useEffect } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { exploreState } from "../state/atoms/ExploreState";
import axios from "axios";
import { API_BASE_URL } from "../../constant";
import { getCategoryTitle } from "../utils/explore";
import CarouselComp from "../components/CarouselComp";
import { useNavigation } from "@react-navigation/native";
import colors from "../theme/colors";
import { getSearchOwner, useSearchOwner } from "../network/searchOwner";
import { userState } from "../state/atoms/UserState";

export default function Explore({ route }) {
  const [explores] = useAtom(exploreState);
  const setExploreState = useSetAtom(exploreState);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const navigation = useNavigation();
  const userId = useAtomValue(userState)?._id;
  const searchInProgress = useSearchOwner(userId) !== null;

  const getExplores = async () => {
    setIsLoading(true);
    setHasError(false);

    try {
      const res = await axios.get(`${API_BASE_URL}/explore`);
      if (!Array.isArray(res.data) || !res.data.every(
        (category) => typeof category?.category === "string" &&
          category.category.trim().length > 0 && Array.isArray(category.list)
      )) {
        throw new Error("Invalid Explore response");
      }
      setExploreState(res.data);
    } catch (e) {
      console.error(e, "Error loading explore activities");
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    getExplores();
  }, []);
  const platform = route.params?.platform;
  const availableExplores = explores?.filter(
    (category) => Array.isArray(category?.list) && category.list.length > 0
  ) ?? [];
  const onPressTiles = (item, itemMain) => {
    if (getSearchOwner(userId)) return;
    navigation.navigate("ExploreSearch", {
      item,
      itemTitle: itemMain.category,
      platform,
    });
  };
  const renderItem = ({ item }) => (
    <View style={{ marginBottom: 25 }}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.categoryTitle}>
          {getCategoryTitle(item.category)}
        </Text>
        <Text style={styles.categoryCount}>
          {item.list.length} {item.list.length === 1 ? "activity" : "activities"}
        </Text>
      </View>
      <CarouselComp
        dataArr={item?.list}
        onPress={onPressTiles}
        itemMain={item}
        disabled={searchInProgress}
      />
    </View>
  );
  return (
    <SafeAreaView className="flex-1 bg-white">
      <StatusBar style="auto" />
      <View style={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.heading}>Explore</Text>
          <Text style={styles.description}>Find things to do together.</Text>
          {searchInProgress && <Text accessibilityLiveRegion="polite" style={styles.searchNotice}>Finish or cancel your current search to choose an activity.</Text>}
        </View>
        {isLoading ? (
          <View className="flex-1 justify-center items-center">
            <ActivityIndicator size="large" color="#67AB0F" />
            <Text className="text-primary_gray mt-3">
              Loading activities...
            </Text>
          </View>
        ) : hasError ? (
          <View className="flex-1 justify-center items-center px-8">
            <Text className="text-primary_gray text-center mb-4">
              We couldn&apos;t load activities right now.
            </Text>
            <Pressable
              onPress={getExplores}
              className="bg-primary_green rounded-3xl px-6 py-3"
            >
              <Text className="text-white font-medium">Try again</Text>
            </Pressable>
          </View>
        ) : availableExplores.length === 0 ? (
          <View className="flex-1 justify-center items-center px-8">
            <Text className="text-lg font-bold text-secondary_green_deep text-center">
              No activities yet
            </Text>
            <Text className="text-primary_gray text-center mt-2 mb-5">
              Check back soon for things to do together.
            </Text>
            <Pressable
              onPress={getExplores}
              accessibilityRole="button"
              accessibilityLabel="Refresh activities"
              className="bg-primary_green rounded-3xl px-6 py-3"
            >
              <Text className="text-white font-medium">Refresh</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={availableExplores}
            renderItem={renderItem}
            keyExtractor={(item, index) => index.toString()}
            contentContainerStyle={{ paddingBottom: platform === "ios" ? 102 : 87 }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 22, paddingTop: 8 },
  header: { marginBottom: 8 },
  heading: { fontSize: 28, fontWeight: "800", lineHeight: 34, color: colors.text_strong, letterSpacing: -0.8 },
  description: { color: colors.text_muted, fontSize: 13, marginTop: 3 },
  searchNotice: { color: colors.text_muted, fontSize: 13, marginTop: 8 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 20, marginBottom: 12 },
  categoryTitle: { flexShrink: 1, fontSize: 18, fontWeight: "700", color: colors.text_strong },
  categoryCount: { fontSize: 12, fontWeight: "600", color: colors.secondary_green_deep, backgroundColor: colors.surface_green, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, overflow: "hidden" },
});
