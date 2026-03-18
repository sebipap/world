/**
 * BlenderNumberInput
 *
 * A number input that mimics Blender's drag-to-change input:
 * - Click to enter a value via keyboard
 * - Drag left/right to adjust value (like a slider)
 * - Hold Shift while dragging for 10x slower (fine) adjustment
 * - Hold Ctrl while dragging for 10x faster adjustment
 * - Shows current value; shows unit suffix if provided
 * - Double-click also enters edit mode
 */

import { useCallback, useEffect, useRef, useState } from "react";

interface BlenderNumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Multiplier per pixel of drag distance (default 0.5) */
  dragSpeed?: number;
  /** Displayed after the value, e.g. "m", "°", "%" */
  suffix?: string;
  /** Number of decimal places to display (default 2) */
  decimals?: number;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export function BlenderNumberInput({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 0.1,
  dragSpeed = 0.5,
  suffix = "",
  decimals = 2,
  label,
  className = "",
  disabled = false,
}: BlenderNumberInputProps) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Drag state stored in refs to avoid stale closure issues
  const dragStartX = useRef(0);
  const dragStartValue = useRef(0);
  const dragging = useRef(false);
  const hasDragged = useRef(false);

  const clamp = useCallback(
    (v: number) => Math.min(max, Math.max(min, v)),
    [min, max],
  );

  const formatValue = (v: number) => {
    const formatted =
      Number.isInteger(v) && decimals === 0
        ? v.toString()
        : v.toFixed(decimals);
    return suffix ? `${formatted} ${suffix}` : formatted;
  };

  // ── Drag handling ──────────────────────────────────────────────────────────

  const onMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!dragging.current) return;

      const dx = e.clientX - dragStartX.current;

      // Only start "has dragged" after 2px movement to distinguish from click
      if (Math.abs(dx) > 2) {
        hasDragged.current = true;
        setIsDragging(true);
      }

      if (!hasDragged.current) return;

      // Shift = slow (÷10), no modifier = normal
      const modifier = e.shiftKey ? 0.1 : e.ctrlKey || e.metaKey ? 5 : 1;
      const delta = dx * dragSpeed * modifier * step;
      const newValue = clamp(
        Math.round((dragStartValue.current + delta) / step) * step,
      );
      onChange(newValue);
    },
    [clamp, dragSpeed, step, onChange],
  );

  const onMouseUp = useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;

    if (!hasDragged.current) {
      // It was a click, not a drag — enter edit mode
      setEditing(true);
      setEditText(String(dragStartValue.current));
    }

    setIsDragging(false);
    document.body.style.cursor = "";
    document.body.style.userSelect = "";

    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  }, [onMouseMove]);

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (disabled || editing) return;
      e.preventDefault();

      dragging.current = true;
      hasDragged.current = false;
      dragStartX.current = e.clientX;
      dragStartValue.current = value;

      document.body.style.cursor = "ew-resize";
      document.body.style.userSelect = "none";

      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    },
    [disabled, editing, value, onMouseMove, onMouseUp],
  );

  // ── Edit mode ──────────────────────────────────────────────────────────────

  const commitEdit = useCallback(() => {
    const parsed = parseFloat(editText);
    if (!isNaN(parsed)) {
      onChange(clamp(parsed));
    }
    setEditing(false);
  }, [editText, onChange, clamp]);

  const cancelEdit = useCallback(() => {
    setEditing(false);
  }, []);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  // ── Click outside to cancel ─────────────────────────────────────────────────

  useEffect(() => {
    if (!editing) return;
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        commitEdit();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [editing, commitEdit]);

  // ── Render ─────────────────────────────────────────────────────────────────

  const containerBase =
    "relative flex h-[26px] items-center rounded-[3px] overflow-hidden select-none";
  const containerStyle: React.CSSProperties = {
    background: editing ? "#1a1a1a" : "#404040",
    border: editing
      ? "1px solid rgba(255,255,255,0.5)"
      : isDragging
        ? "1px solid rgba(255,255,255,0.25)"
        : "1px solid rgba(0,0,0,0.0)",
    boxShadow: editing ? "none" : "inset 0 1px 0 0 rgba(0,0,0,0.35)",
    cursor: disabled ? "default" : editing ? "text" : "ew-resize",
    minWidth: 60,
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {label && (
        <span
          className="text-[11px] shrink-0 w-16 text-right"
          style={{ color: "#9a9a9a" }}
        >
          {label}
        </span>
      )}
      <div
        ref={containerRef}
        className={`${containerBase} flex-1`}
        style={containerStyle}
        onMouseDown={onMouseDown}
        onDoubleClick={() => {
          if (disabled) return;
          setEditing(true);
          setEditText(String(value));
        }}
        title={
          disabled
            ? undefined
            : "Drag to adjust · Click to type · Shift+drag for fine control"
        }
      >
        {/* Drag fill bar — shows relative position between min/max */}
        {!editing && isFinite(min) && isFinite(max) && (
          <div
            className="absolute left-0 top-0 h-full pointer-events-none"
            style={{
              width: `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%`,
              background: isDragging
                ? "rgba(217,122,42,0.50)"
                : "rgba(217,122,42,0.30)",
            }}
          />
        )}

        {editing ? (
          <input
            ref={inputRef}
            type="text"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdit();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
              // Tab confirms
              if (e.key === "Tab") {
                commitEdit();
              }
            }}
            onBlur={commitEdit}
            className="absolute inset-0 w-full h-full bg-transparent px-2 text-[11px] text-white outline-none text-center font-mono tabular-nums"
          />
        ) : (
          <span
            className="relative z-10 w-full text-center text-[11px] font-mono tabular-nums px-1.5"
            style={{ color: disabled ? "#666666" : "#e0e0e0" }}
          >
            {formatValue(value)}
          </span>
        )}
      </div>
    </div>
  );
}
