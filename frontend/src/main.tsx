import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./inspection/desk.css";
import "./inspection/account.css";
import "./inspection/product.css";
import { identity, type Member } from "./inspection/work";

const path = location.pathname.replace(/\/+$/, "") || "/";
const Account = React.lazy(() => import("./inspection/Account"));
const Desk = React.lazy(() => import("./inspection/Desk"));
const Overview = React.lazy(() => import("./inspection/Overview"));

function ProtectedPage() {
  const [member, setMember] = React.useState<Member>();
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    identity()
      .then((me) => {
        if (!active) return;
        if (!me) location.replace("/account");
        else if (path === "/admin" && me.role !== "admin")
          location.replace("/account");
        else setMember(me);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (failed)
    return (
      <p role="alert">
        Could not verify your session.{" "}
        <button onClick={() => location.reload()}>Retry</button>
      </p>
    );
  if (!member) return <p role="status">Checking your session…</p>;
  if (path === "/admin") return <Account />;
  return path === "/inspect" ? (
    <Desk member={member} />
  ) : (
    <Overview me={member} />
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense fallback={<p role="status">Opening Venturo Tech…</p>}>
      {path === "/account" ? <Account /> : <ProtectedPage />}
    </React.Suspense>
  </React.StrictMode>,
);
