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
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigation } from "@react-navigation/native";
import ActivityImage from "../components/ActivityImage";
import SearchSchedulePicker, { formatSearchDate, formatSearchTime } from "../components/SearchSchedulePicker";
import { getCategoryTitle } from "../utils/explore";
import Icon from "@expo/vector-icons/MaterialIcons";
import { userState } from "../state/atoms/UserState";
import { matchState } from "../state/atoms/MatchState";
import { useAtomValue, useSetAtom } from "jotai";
import { acquireAuthenticatedSocket, releaseAuthenticatedSocket } from "../network/socket";
import { claimSearch, getSearchOwner, releaseSearch } from "../network/searchOwner";
import colors from "../theme/colors";
import { buildExploreSearchPayload } from "../utils/exploreSearchPayload";

const failureMessages = {
  no_match: ["No match for this activity yet.", "Try again or choose another activity."],
  connection_error: ["Can't connect to search.", "Check your connection, then try again."],
  error: ["Search couldn't be completed.", "Please try again."],
  busy: ["Another search is in progress.", "Finish or cancel it before choosing this activity."],
};

export default function ExploreSearch({ route }) {
  const [socket, setSocket] = useState(null);
  const socketRef = useRef(null);
  const activeSearchRef = useRef(false);
  const searchOwnerRef = useRef({});
  const pendingSubmissionRef = useRef(false);
  const searchDateRef = useRef(null);
  const searchTimeRef = useRef(null);
  const pendingPayloadRef = useRef(null);
  const [searchDate, setSearchDate] = useState(null);
  const [searchTime, setSearchTime] = useState(null);
  const setMatchResult = useSetAtom(matchState);
  const userData = useAtomValue(userState);
  const [searchState, setSearchState] = useState("ready");
  const navigation = useNavigation();
  const { platform, item, itemTitle } = route.params ?? {};
  const query = `${itemTitle || ""}`.trim();
  const failureMessage = failureMessages[searchState];
  const userId = userData?._id;
  const searchPending = searchState === "connecting" || searchState === "searching";
  const activityIdea = typeof item?.text === "string" && item.text.trim() ? item.text.trim() : getCategoryTitle(itemTitle);
  const availability = `${searchDate ? formatSearchDate(searchDate) : "Any day"} · ${searchTime ? formatSearchTime(searchTime) : "Any time"}`;

  const updateSearchDate = (value) => {
    if (pendingSubmissionRef.current || activeSearchRef.current) return;
    searchDateRef.current = value;
    setSearchDate(value);
  };
  const updateSearchTime = (value) => {
    if (pendingSubmissionRef.current || activeSearchRef.current) return;
    searchTimeRef.current = value;
    setSearchTime(value);
  };

  const cancelSearch = useCallback(() => {
    pendingSubmissionRef.current = false;
    pendingPayloadRef.current = null;
    const wasActive = activeSearchRef.current;
    activeSearchRef.current = false;
    if (wasActive && socketRef.current?.connected && userId) {
      socketRef.current.emit("cancel_search", { userId });
    }
    releaseSearch(userId, searchOwnerRef.current);
  }, [userId]);

  useEffect(() => {
    if (!userId || !query) {
      setSearchState("error");
      return;
    }

    setSearchState("ready");
    pendingSubmissionRef.current = false;
    activeSearchRef.current = false;
    const newSocket = acquireAuthenticatedSocket(userId);
    socketRef.current = newSocket;
    setSocket(newSocket);
    const submitSearch = () => {
      if (getSearchOwner(userId) !== searchOwnerRef.current) {
        pendingSubmissionRef.current = false;
        pendingPayloadRef.current = null;
        setSearchState("busy");
        return;
      }
      pendingSubmissionRef.current = false;
      activeSearchRef.current = true;
      setSearchState("searching");
      newSocket.emit("submit_keyword", pendingPayloadRef.current);
    };

    const onConnect = () => {
      if (pendingSubmissionRef.current) submitSearch();
    };
    const onDisconnect = () => {
      if (activeSearchRef.current || pendingSubmissionRef.current) {
        activeSearchRef.current = false;
        pendingSubmissionRef.current = false;
        pendingPayloadRef.current = null;
        releaseSearch(userId, searchOwnerRef.current);
        setSearchState("connection_error");
      }
    };
    const onSearchUpdate = (data) => {
      if (!activeSearchRef.current || getSearchOwner(userId) !== searchOwnerRef.current) return;
      activeSearchRef.current = false;
      pendingPayloadRef.current = null;
      releaseSearch(userId, searchOwnerRef.current);
      const match = data?.matches;

      if (match?.user?._id) {
        setMatchResult(match);
        navigation.navigate("Result", { platform });
      } else {
        setMatchResult(null);
        setSearchState("no_match");
      }
    };
    const onError = () => {
      if (!activeSearchRef.current) return;
      cancelSearch();
      setSearchState("error");
    };
    const onConnectError = () => {
      if (activeSearchRef.current || pendingSubmissionRef.current) {
        activeSearchRef.current = false;
        pendingSubmissionRef.current = false;
        pendingPayloadRef.current = null;
        releaseSearch(userId, searchOwnerRef.current);
        setSearchState("connection_error");
      }
    };
    newSocket.on("connect", onConnect);
    newSocket.on("disconnect", onDisconnect);
    newSocket.on("search_update", onSearchUpdate);
    newSocket.on("error", onError);
    newSocket.on("connect_error", onConnectError);
    return () => {
      cancelSearch();
      newSocket.off("connect", onConnect);
      newSocket.off("disconnect", onDisconnect);
      newSocket.off("search_update", onSearchUpdate);
      newSocket.off("error", onError);
      newSocket.off("connect_error", onConnectError);
      releaseAuthenticatedSocket(userId, newSocket);
      if (socketRef.current === newSocket) socketRef.current = null;
    };
  }, [cancelSearch, navigation, query, setMatchResult, userId]);

  const handleCancelSearch = () => {
    cancelSearch();
    navigation.goBack();
  };
  const startSearch = () => {
    if (!socket || !userId || !query) {
      setSearchState("error");
      return;
    }
    if (activeSearchRef.current || pendingSubmissionRef.current) return;
    let payload;
    try {
      payload = buildExploreSearchPayload(userId, query, searchDateRef.current, searchTimeRef.current);
    } catch (error) {
      Alert.alert("Choose another time", error.message);
      return;
    }
    if (!claimSearch(userId, searchOwnerRef.current)) {
      setSearchState("busy");
      return;
    }
    pendingPayloadRef.current = payload;
    if (!socket.connected) {
      pendingSubmissionRef.current = true;
      setSearchState("connecting");
      socket.connect();
      return;
    }

    pendingSubmissionRef.current = false;
    activeSearchRef.current = true;
    setSearchState("searching");
    socket.emit("submit_keyword", pendingPayloadRef.current);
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

        <View style={styles.scheduleSection}>
          <View style={styles.scheduleHeader}>
            <Text style={styles.scheduleLabel}>WHEN ARE YOU FREE?</Text>
            <Text style={styles.optional}>OPTIONAL</Text>
          </View>
          <View style={styles.pickerRow}>
            <SearchSchedulePicker mode="date" value={searchDate} onChange={updateSearchDate} disabled={searchPending} />
            <SearchSchedulePicker mode="time" value={searchTime} onChange={updateSearchTime} disabled={searchPending} />
          </View>
          {searchDate && searchTime ? <Text style={styles.scheduleHint}>Your device time zone is used for this date and time.</Text> :
            searchTime ? <Text style={styles.scheduleHint}>Time only means any day near that clock time.</Text> : null}
        </View>

        <View style={styles.planSummary} accessibilityLiveRegion="polite">
          <Text style={styles.planSummaryText}>Activity idea: {activityIdea}</Text>
          <Text style={styles.planSummaryText}>Availability: {availability}</Text>
          <Text style={styles.planSummaryNote}>Matching uses the activity category.</Text>
        </View>

        {searchState !== "ready" ? <View accessibilityLiveRegion="polite" style={styles.status}>
          {!failureMessage ? (
            <>
              <ActivityIndicator size="small" color={colors.primary_green} />
              <Text style={styles.statusText}>
                {searchState === "connecting" ? "Connecting to search…" : "Looking for someone to join you."}
              </Text>
            </>
          ) : (
            <View style={styles.statusMessage}>
              <Text style={styles.errorText}>
                {failureMessage[0]}
              </Text>
              <Text style={styles.statusText}>
                {failureMessage[1]}
              </Text>
            </View>
          )}
        </View> : null}
        {searchState === "ready" ? (
          <TouchableOpacity accessibilityRole="button" style={styles.primaryAction} onPress={startSearch}>
            <Text style={styles.primaryActionText}>Find a match</Text>
          </TouchableOpacity>
        ) : failureMessage ? (
          <TouchableOpacity accessibilityRole="button" style={styles.primaryAction} onPress={searchState === "busy" ? handleCancelSearch : startSearch}>
            <Text style={styles.primaryActionText}>{searchState === "busy" ? "Back to Explore" : "Try again"}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity accessibilityRole="button" style={styles.secondaryAction} onPress={handleCancelSearch}>
            <Text style={styles.secondaryActionText}>Cancel</Text>
          </TouchableOpacity>
        )}
        {failureMessage && searchState !== "busy" ? (
          <TouchableOpacity accessibilityRole="button" style={styles.backAction} onPress={handleCancelSearch}>
            <Text style={styles.secondaryActionText}>Choose another activity</Text>
          </TouchableOpacity>
        ) : null}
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
  sectionLabel: { marginTop: 20, marginBottom: 10, fontSize: 12, letterSpacing: 1.5, fontWeight: "700", color: colors.text_muted },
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
  scheduleSection: { marginTop: 13 },
  scheduleHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  scheduleLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 1.2, color: colors.text_muted },
  optional: { fontSize: 9, fontWeight: "700", color: colors.text_muted },
  pickerRow: { flexDirection: "row", gap: 9, marginTop: 10 },
  scheduleHint: { fontSize: 11, lineHeight: 15, color: colors.text_muted, marginTop: 6 },
  planSummary: { borderTopWidth: 1, borderTopColor: colors.border_soft, marginTop: 8, paddingTop: 8, gap: 2 },
  planSummaryText: { fontSize: 12, lineHeight: 16, color: colors.text_strong },
  planSummaryNote: { fontSize: 11, lineHeight: 15, color: colors.text_muted },
  status: { minHeight: 42, marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  statusMessage: { alignItems: "center", gap: 6 },
  statusText: { fontSize: 14, fontWeight: "600", color: colors.text_muted, textAlign: "center" },
  errorText: { fontSize: 14, fontWeight: "600", color: colors.primary_red, textAlign: "center" },
  primaryAction: { alignSelf: "center", width: 180, minHeight: 48, borderRadius: 24, backgroundColor: colors.secondary_green_deep, alignItems: "center", justifyContent: "center", marginTop: 6 },
  primaryActionText: { color: colors.surface, fontWeight: "700", fontSize: 14 },
  secondaryAction: { alignSelf: "center", width: 180, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.border_green, alignItems: "center", justifyContent: "center", marginTop: 8 },
  secondaryActionText: { color: colors.secondary_green_deep, fontWeight: "700", fontSize: 14 },
  backAction: { alignSelf: "center", minHeight: 48, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", marginTop: 8 },
});
