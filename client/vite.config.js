import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173 }, // host:true espone in LAN per giocare tra dispositivi
  // data della build e commit (su Render): il profilo li mostra per capire se l'app si è aggiornata
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __BUILD_COMMIT__: JSON.stringify((process.env.RENDER_GIT_COMMIT || "").slice(0, 7)),
  },
});
