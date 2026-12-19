import { SafeAreaView } from "react-native-safe-area-context";
import {
  View,
  Text,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import React, { useState, useEffect } from "react";
import { useNavigation } from "@react-navigation/native";
import ActivityImage from "../components/ActivityImage";
import { getCategoryTitle } from "../utils/explore";
import Icon from "@expo/vector-icons/MaterialIcons";
import { userState } from "../state/atoms/UserState";
import { matchState } from "../state/atoms/MatchState";
import { useAtomValue, useSetAtom } from "jotai";
import { acquireAuthenticatedSocket, releaseAuthenticatedSocket } from "../network/socket";
import colors from "../theme/colors";

export default function ExploreSearch({ route }) {
  const [socket, setSocket] = useState(null);
  const setMatchResult = useSetAtom(matchState);
  const userData = useAtomValue(userState);
  const [noResult, setNoResult] = useState(false);
  const navigation = useNavigation();
  const { platform, item, itemTitle } = route.params ?? {};
  const query = `${itemTitle || ""}`.trim();

  useEffect(() => {
    if (!userData?._id || !query) {
      return;
    }

    const newSocket = acquireAuthenticatedSocket(userData._id);
    setSocket(newSocket);
    let submittedOnConnection = false;
    const submitSearch = () => {
      setNoResult(false);
      newSocket.emit("submit_keyword", {
        userId: userData._id,
        query,
      });
    };

    const onConnect = () => {
      console.log("Client Connected to WebSocket server");
      if (!submittedOnConnection) {
        submittedOnConnection = true;
        submitSearch();
      }
    };
    const onDisconnect = () => { submittedOnConnection = false; };
    const onSearchUpdate = (data) => {
      const match = data?.matches;

      if (match?.user?._id) {
        setMatchResult(match);
        navigation.navigate("Result", { platform });
      } else {
        setMatchResult(null);
        setNoResult(true);
      }
    };
    const onError = (error) => {
      console.error("Error from server:", error.message);
      Alert.alert("Error", error.message || "Something went wrong");
    };
    newSocket.on("connect", onConnect);
    newSocket.on("disconnect", onDisconnect);
    newSocket.on("search_update", onSearchUpdate);
    newSocket.on("error", onError);
    // Another screen may have opened the connection already.
    if (newSocket.connected) onConnect();

    return () => {
      newSocket.off("connect", onConnect);
      newSocket.off("disconnect", onDisconnect);
      newSocket.off("search_update", onSearchUpdate);
      newSocket.off("error", onError);
      releaseAuthenticatedSocket(userData._id, newSocket);
    };
  }, [navigation, query, setMatchResult, userData?._id]);

  const handleCancelSearch = () => {
    if (socket?.connected && userData?._id) {
      socket.emit("cancel_search", { userId: userData._id });
    }
    navigation.goBack();
  };
  const tryAgain = () => {
    if (!socket?.connected || !userData?._id) {
      Alert.alert("Connection unavailable", "Please try again in a moment");
      return;
    }

    setNoResult(false);
    socket.emit("submit_keyword", {
      userId: userData._id,
      query,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable
            onPress={handleCancelSearch}
            accessibilityRole="button"
            accessibilityLabel="Back to Explore"
            style={styles.backButton}
          >
            <Icon name="arrow-back-ios-new" size={20} color={colors.text_strong} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.heading}>
            {getCategoryTitle(itemTitle)}
          </Text>
        </View>
        <Text style={styles.description}>Find someone to enjoy this activity with.</Text>

        <Text style={styles.sectionLabel}>SELECTED ACTIVITY</Text>
        <View style={styles.carouselItemContainer}>
          <ActivityImage item={item} testID="selected-activity-image" />
        </View>

        <View accessibilityLiveRegion="polite" style={styles.status}>
          {noResult ? (
            <Text style={styles.errorText}>No Users found, Try again or Try different.</Text>
          ) : (
            <>
              <ActivityIndicator size="small" color={colors.primary_green} />
              <Text style={styles.statusText}>Looking for someone to join you.</Text>
            </>
          )}
        </View>
        {noResult ? (
          <TouchableOpacity accessibilityRole="button" style={styles.primaryAction} onPress={tryAgain}>
            <Text style={styles.primaryActionText}>Try again</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity accessibilityRole="button" style={styles.secondaryAction} onPress={handleCancelSearch}>
            <Text style={styles.secondaryActionText}>Cancel</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 8, paddingBottom: 32 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  backButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  heading: { flex: 1, fontSize: 24, lineHeight: 30, fontWeight: "800", color: colors.text_strong },
  description: { marginTop: 8, fontSize: 14, lineHeight: 20, color: colors.text_muted },
  sectionLabel: { marginTop: 36, marginBottom: 12, fontSize: 12, letterSpacing: 1.5, fontWeight: "700", color: colors.text_muted },
  carouselItemContainer: {
    backgroundColor: "white",
    width: "100%",
    maxWidth: 380,
    aspectRatio: 1.75,
    alignSelf: "center",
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
  status: { minHeight: 58, marginTop: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  statusText: { fontSize: 14, fontWeight: "600", color: colors.text_muted, textAlign: "center" },
  errorText: { fontSize: 14, fontWeight: "600", color: colors.primary_red, textAlign: "center" },
  primaryAction: { alignSelf: "center", width: 180, minHeight: 48, borderRadius: 24, backgroundColor: colors.secondary_green_deep, alignItems: "center", justifyContent: "center", marginTop: 16 },
  primaryActionText: { color: colors.surface, fontWeight: "700", fontSize: 14 },
  secondaryAction: { alignSelf: "center", width: 180, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.border_green, alignItems: "center", justifyContent: "center", marginTop: 16 },
  secondaryActionText: { color: colors.secondary_green_deep, fontWeight: "700", fontSize: 14 },
});
