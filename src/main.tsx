import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { pingAppwrite } from "@/integrations/appwrite/client";
import "./index.css";

const fonts = document.createElement("link");
fonts.rel = "stylesheet";
fonts.href = "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Work+Sans:wght@400;500;600;700&display=swap";
document.head.appendChild(fonts);

void pingAppwrite().catch(() => {
  // The client logs a sanitized failure; allow the rest of the app to render offline.
});

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
