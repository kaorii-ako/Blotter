import { defineConfig } from "astro/config";
import react from "@astrojs/react";

export default defineConfig({
  site: "https://kaorii-ako.github.io",
  base: "/Blotter",
  trailingSlash: "always",
  integrations: [react()],
});
