import { useState, useRef, type ReactNode } from "react";
import { ScanLine, Menu, X } from "lucide-react";
import type { Member } from "./work";
export default function Nav({
  member,
  children,
}: {
  member?: Member | null;
  children?: ReactNode;
}) {
  const [open, toggle] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = location.pathname === "/dashboard" ? "/" : location.pathname;
  const links = member
    ? [
        ["/", "Overview"],
        ["/inspect", "Inspection desk"],
        ["/inspect#assistant", "Assistant"],
        ["/account", "Workspace"],
      ]
    : [["/account", "Sign in"]];
  if (member?.role === "admin") links.push(["/admin", "Admin"]);
  return (
    <header
      className="product-nav"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          toggle(false);
          trigger.current?.focus();
        }
      }}
    >
      <a href="/" aria-label="Venturo Tech home">
        <ScanLine aria-hidden="true" size={34} />
        Venturo<span>Tech</span>
      </a>
      <button
        className="nav-trigger"
        ref={trigger}
        aria-expanded={open}
        aria-controls="routes"
        onClick={() => toggle(!open)}
      >
        {open ? <X size={18} /> : <Menu size={18} />}Menu
      </button>
      <nav id="routes" aria-label="Main" data-open={open}>
        {links.map(([href, label]) => (
          <a
            key={href}
            aria-current={current === href ? "page" : undefined}
            href={
              current === "/inspect" && href.includes("#") ? "#assistant" : href
            }
            onClick={() => toggle(false)}
          >
            {label}
          </a>
        ))}
        {member && <span className="role-badge">{member.role}</span>}
      </nav>
      {children}
    </header>
  );
}
