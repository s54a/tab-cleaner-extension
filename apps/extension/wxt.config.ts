import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "wxt";

export default defineConfig({
  zip: {
    name: "tab-cleaner",
  },
  manifest: ({ browser }) => {
    const isFirefox = browser === "firefox";
    return {
      name: "Tab Cleaner",
      version: "2.1.0",
      homepage_url: "https://github.com/s54a/tab-cleaner-extension",
      description:
        "Closes tabs matching your rules on a schedule or startup, with exclude lists, presets, and restore by session or website.",
      permissions: isFirefox
        ? ["tabs", "storage", "alarms"]
        : ["tabs", "storage", "alarms", "tabGroups"],
      icons: {
        16: "icons/icon-16.png",
        32: "icons/icon-32.png",
        48: "icons/icon-48.png",
        128: "icons/icon-128.png",
      },
      action: {
        default_title: "Open Tab Cleaner",
        default_icon: {
          16: "icons/icon-16.png",
          32: "icons/icon-32.png",
          48: "icons/icon-48.png",
          128: "icons/icon-128.png",
        },
      },
      options_ui: {
        page: "dashboard.html",
        open_in_tab: true,
      },
      commands: {
        "clean-now": {
          suggested_key: {
            default: "Alt+Shift+C",
          },
          description: "Close all tabs matching your rules right now",
        },
        "open-dashboard": {
          suggested_key: {
            default: "Alt+Shift+O",
          },
          description: "Open the Tab Cleaner archive tab",
        },
      },
      ...(isFirefox
        ? {
            browser_specific_settings: {
              gecko: {
                id: "tab-cleaner@local.extension",
                strict_min_version: "109.0",
                data_collection_permissions: {
                  required: ["none"],
                },
              },
            },
          }
        : {
            // Public DER key locks unpacked Chromium extension ID to:
            // kldfoeangmcleiigffomblapkeocglba
            key: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAosIdY6b5dYCUOn2u1KYQ290NTpRdprDhUjSVETmR+ldoqZ89tXySqtr21P6SwfYt8mhhLWvOgtE26kdLVusCc9tcT6qOufJ34DM+gm4m+IQp8kEruG8oFUxgErPl9y1y3fpHW8mm4Ka3sf7I14rTBoaZ2PmAbNySaZ5Lw4shtgZSRzMTv7vrwZiHx50H7bWA0PLjfYhFvTttlaBD63v4fcq1nLi3FXR53wTyfzJjcEOy3bl4MRXyNBkBMxP5RPWvVpeJBUUBSZq0Nc5mAwA00XB3gRaYyTXyeUwXIBhfHKc71d2WzBoR+ESA3vM1Vd95FSVK81ayvAJtAeKPUgW0QwIDAQAB",
          }),
    };
  },
  vite: () => ({
    plugins: [
      tailwindcss(),
      react({
        babel: {
          plugins: ["babel-plugin-react-compiler"],
        },
      }),
    ],
  }),
});
