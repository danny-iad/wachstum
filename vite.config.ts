import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./": relative Pfade, damit der Build im Android-WebView und auf jedem Unterpfad läuft.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
