import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./inspection/desk.css";
import "./inspection/account.css";
import "./inspection/product.css";
const path = location.pathname.replace(/\/+$/, "") || "/";
const Page = React.lazy(() =>
  path === "/inspect"
    ? import("./inspection/Desk")
    : ["/account", "/admin"].includes(path)
      ? import("./inspection/Account")
      : import("./inspection/Overview"),
);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense fallback={<p role="status">Opening Venturo Tech…</p>}>
      <Page />
    </React.Suspense>
  </React.StrictMode>,
);
