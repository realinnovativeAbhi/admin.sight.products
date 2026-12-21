import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function getApiOrigin(value, mode) {
  const configuredUrl = value.trim();
  if (!configuredUrl) {
    if (mode === "development") return "http://localhost:3000";
    throw new Error(
      "VIGORVISION_API_BASE_URL is required for production builds. Set it to the public Express API origin."
    );
  }

  try {
    const url = new URL(configuredUrl);
    const isLocalHttp =
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname);

    if (
      (url.protocol !== "https:" && !isLocalHttp) ||
      (mode !== "development" && isLocalHttp) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error();
    }

    return url.origin;
  } catch {
    throw new Error(
      "VIGORVISION_API_BASE_URL must be an HTTPS API origin; HTTP is allowed only for localhost during development."
    );
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiOrigin = getApiOrigin(env.VIGORVISION_API_BASE_URL || "", mode);

  return {
    plugins: [react()],
    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(apiOrigin),
    },
  };
});
