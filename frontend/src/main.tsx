import React from "react";
import { createRoot } from "react-dom/client";
const Site = React.lazy(() =>
  location.pathname === "/inspect"
    ? import("./inspection/Desk")
    : ["/account", "/admin"].includes(location.pathname)
      ? import("./inspection/Account")
      : import("./Site"),
);
import "./base.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense
      fallback={<div className="demo-loading">Opening Venturo Tech…</div>}
    >
      <Site />
    </React.Suspense>
  </React.StrictMode>,
);
