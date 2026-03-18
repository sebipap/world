/**
 * BlenderSidebar
 *
 * Reusable Blender-style left sidebar shell.
 * Renders an icon rail + a collapsible content panel.
 *
 * Usage:
 *   <BlenderSidebar items={[...]} activeId={id} onSelect={setId} collapsed={...} onCollapsedChange={...}>
 *     {panelContent}
 *   </BlenderSidebar>
 */
import type { ReactNode } from "react";
import { AltArrowLeft, AltArrowRight } from "@solar-icons/react";

export interface SidebarItem {
  id: string;
  label: string;
  icon: ReactNode;
  /** Optional badge/dot shown on the icon (e.g. to indicate active model) */
  badge?: boolean;
  /** Render the item at reduced opacity (not yet reachable in the workflow) */
  dim?: boolean;
}

interface Props {
  items: SidebarItem[];
  activeId: string;
  onSelect: (id: string) => void;
  collapsed: boolean;
  onCollapsedChange: (v: boolean) => void;
  /** Content rendered inside the sidebar panel */
  children: ReactNode;
  /** Width of the panel in px (default 260) */
  panelWidth?: number;
}

// ── Colours ───────────────────────────────────────────────────────────────────
const C = {
  rail: "#161616",
  panel: "#2d2d2d",
  border: "#3a3a3a",
  muted: "#8a8a8a",
  text: "#e0e0e0",
  accent: "#d97a2a",
  accentBg: "rgba(217,122,42,0.12)",
};

export function BlenderSidebar({
  items,
  activeId,
  onSelect,
  collapsed,
  onCollapsedChange,
  children,
  panelWidth = 260,
}: Props) {
  const railWidth = 44;
  const buttonSize = 34;
  const panelViewportOffset = railWidth + 8;

  return (
    <div
      className="flex h-full max-w-full"
      style={{ pointerEvents: "auto" }}
    >
      {/* ── Icon rail ──────────────────────────────────────────────────────── */}
      <div
        className="flex shrink-0 flex-col items-center py-2"
        style={{ width: railWidth, background: C.rail, gap: 2 }}
      >
        {/* Collapse toggle */}
        <button
          type="button"
          onClick={() => onCollapsedChange(!collapsed)}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex items-center justify-center rounded transition size-8"
          style={{ color: C.muted, marginBottom: 4 }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLElement).style.color = C.text)
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLElement).style.color = C.muted)
          }
        >
          {collapsed ? (
            <AltArrowRight className="h-3 w-3" />
          ) : (
            <AltArrowLeft className="h-3 w-3" />
          )}
        </button>

        <div
          className="border-t"
          style={{ width: 24, borderColor: C.border, marginBottom: 4 }}
        />

        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => {
                onSelect(item.id);
                if (collapsed) onCollapsedChange(false);
              }}
              className="relative flex items-center justify-center transition"
              style={{
                width: railWidth,
                height: buttonSize,
                color: isActive ? C.text : C.muted,
                background: isActive ? C.panel : "transparent",
                borderRadius: isActive ? "6px 0 0 6px" : "6px",
                opacity: item.dim ? 0.45 : 1,
                marginLeft: 0,
                marginRight: 0,
                alignSelf: "stretch",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.color = C.text;
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.color = isActive
                  ? C.text
                  : C.muted;
              }}
            >
              <span
                className="flex items-center justify-center rounded-[6px]"
                style={{ width: buttonSize, height: buttonSize }}
              >
                {item.icon}
              </span>
              {/* Badge dot */}
              {item.badge && !isActive && (
                <span
                  className="absolute top-1 right-1 rounded-full"
                  style={{ width: 8, height: 8, background: C.accent }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* ── Collapsible panel ─────────────────────────────────────────────── */}
      {!collapsed && (
        <div
          className="flex min-w-0 shrink flex-col overflow-hidden"
          style={{
            width: `min(${panelWidth}px, calc(100vw - ${panelViewportOffset}px))`,
            background: C.panel,
          }}
        >
          {/* Panel header */}
          <div
            className="flex items-center gap-2 border-b px-3 py-2 shrink-0"
            style={{ borderColor: C.border }}
          >
            <span
              className="truncate text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: C.muted, letterSpacing: "0.15em" }}
            >
              {items.find((i) => i.id === activeId)?.label ?? ""}
            </span>
          </div>

          {/* Scrollable content */}
          <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components used inside panels ─────────────────────────────────────────

/** A horizontal rule / section separator */
export function SidebarDivider() {
  return <div className="border-t mx-0" style={{ borderColor: "#4a4a4a" }} />;
}

/** A collapsible section header within a panel */
export function SidebarSection({
  label,
  open,
  onToggle,
  children,
  action,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-3 py-2 transition"
        style={{ background: "transparent" }}
        onMouseEnter={(e) =>
          ((e.currentTarget as HTMLElement).style.background =
            "rgba(255,255,255,0.03)")
        }
        onMouseLeave={(e) =>
          ((e.currentTarget as HTMLElement).style.background = "transparent")
        }
      >
        <div className="flex items-center gap-1.5">
          <AltArrowRight
            className="h-2.5 w-2.5 shrink-0 transition-transform"
            style={{
              color: "#9a9a9a",
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
            }}
          />
          <span
            className="text-[10px] font-semibold uppercase tracking-widest"
            style={{ color: "#9a9a9a", letterSpacing: "0.13em" }}
          >
            {label}
          </span>
        </div>
        {action}
      </button>
      {open && <div className="pb-2 flex flex-col gap-2 px-3">{children}</div>}
    </div>
  );
}

/** A simple labelled row (label left, value right) */
export function SidebarRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span
        className="min-w-0 text-[11px] leading-tight"
        style={{ color: "#9a9a9a" }}
      >
        {label}
      </span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

/** Toggle switch styled for the Blender sidebar */
export function SidebarToggle({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span
        className="min-w-0 flex-1 text-[11px] leading-tight"
        style={{ color: "#9a9a9a" }}
      >
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className="relative shrink-0 rounded-full transition-colors"
        style={{
          width: 32,
          height: 18,
          background: checked ? "#d97a2a" : "#404040",
          border: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <span
          className="absolute top-0.5 rounded-full transition-transform"
          style={{
            width: 14,
            height: 14,
            left: 2,
            background: "#ffffff",
            transform: checked ? "translateX(13px)" : "translateX(0)",
          }}
        />
      </button>
    </div>
  );
}
