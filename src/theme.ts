import { Platform } from "react-native";

// Memes couleurs que le theme sombre de la PWA.
export const C = {
  brume: "#0f1613",
  papier: "#182320",
  encre: "#e7ede9",
  encreDouce: "#92a19b",
  filet: "#2a3733",
  credit: "#4dbf90",
  debit: "#e8735f",
  accent: "#5fc0a2",
  accentClair: "#1f322b",
  hero: "#1b2925",
};

export const MONO = Platform.select({ ios: "Menlo", default: "monospace" });
