import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

const App = lazy(() => import("./App.jsx"));
const MobileApp = lazy(() => import("./mobile/MobileApp.jsx"));

const isMobileRoute =
  typeof window !== "undefined" &&
  window.location.pathname.toLowerCase().startsWith("/mobile");

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Suspense
      fallback={
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "#050814",
            color: "#cbd5e1",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontSize: 15,
          }}
        >
          Загрузка…
        </div>
      }
    >
      {isMobileRoute ? <MobileApp /> : <App />}
    </Suspense>
  </StrictMode>
);
