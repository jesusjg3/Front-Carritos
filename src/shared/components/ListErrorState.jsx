import React from "react";
import { View, StyleSheet } from "react-native";
import { Text, Button, useTheme } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";

/**
 * Failure placeholder for lists: distinguishes "could not load" from "empty".
 */
export default function ListErrorState({ message, onRetry }) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <MaterialCommunityIcons name="alert-circle-outline" size={48} color={theme.colors.error} />
      <Text style={[styles.message, { color: theme.colors.onSurfaceVariant }]}>{message}</Text>
      <Button mode="outlined" onPress={onRetry} style={styles.retryButton}>
        Reintentar
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24 },
  message: { marginTop: 12, textAlign: "center" },
  retryButton: { marginTop: 16 },
});
