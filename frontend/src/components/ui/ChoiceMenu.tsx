"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { LineIcon } from "../common/LineIcon";

type Choice = { value: string; label?: string; group?: string };

interface Props {
  label: string;
  value: string;
  options: Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export function ChoiceMenu({ label, value, options, onChange, disabled, className = "" }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const selected = options.findIndex((item) => item.value === value);
  const open = active !== null && !disabled;
  const search = useRef({ text: "", time: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const button = trigger.current!;
    const panel = menu.current!;
    panel.showPopover?.();
    function place() {
      const rect = button.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width, 190), window.innerWidth - 24);
      const below = window.innerHeight - rect.bottom;
      const above = below < Math.min(panel.scrollHeight, 320) + 20 && rect.top > below;
      Object.assign(panel.style, {
        width: width + "px",
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + "px",
        top: above ? "auto" : rect.bottom + 6 + "px",
        bottom: above ? window.innerHeight - rect.top + 6 + "px" : "auto",
        maxHeight: Math.min(320, (above ? rect.top : below) - 18) + "px",
      });
    }
    function dismiss(event: Event) {
      if (!panel.contains(event.target as Node) && !button.contains(event.target as Node)) setActive(null);
    }
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", dismiss, true);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      if (panel.isConnected) panel.hidePopover?.();
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", dismiss, true);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open) document.getElementById(id + "-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, id, open]);

  function choose(index: number) {
    setActive(null);
    trigger.current?.focus();
    if (index !== selected) onChange(options[index].value);
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    const key = event.key;
    if (key === "Escape" || key === "Tab") {
      setActive(null);
      return;
    }
    if (key === "Enter" || key === " ") {
      if (active === null) return;
      choose(active);
    } else if (key === "Home") setActive(0);
    else if (key === "End") setActive(options.length - 1);
    else if (key === "ArrowDown" || key === "ArrowUp") {
      const next = (active ?? selected) + (key === "ArrowDown" ? 1 : -1);
      setActive(Math.max(0, Math.min(next, options.length - 1)));
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const prefix = now - search.current.time < 600 ? search.current.text : "";
      search.current = { text: prefix + key.toLowerCase(), time: now };
      const match = options.findIndex((item) => (item.label ?? item.value).toLowerCase().startsWith(search.current.text));
      if (match >= 0) setActive(match);
    } else return;
    event.preventDefault();
  }

  return <>
    <button ref={trigger} type="button" role="combobox" aria-label={label} aria-expanded={open}
      aria-controls={open ? id : undefined} aria-activedescendant={open ? id + "-" + active : undefined}
      className={"choice-trigger " + className} disabled={disabled} onKeyDown={handleKey}
      onBlur={() => setActive(null)} onClick={() => setActive(open ? null : Math.max(0, selected))}>
      <span className="truncate">{options[selected]?.label || value || label}</span>
      <LineIcon name="chevron-down" className="shrink-0" />
    </button>
    {open && createPortal(
      <div ref={menu} popover="manual" id={id} role="listbox" aria-label={label} className="choice-panel"
        onMouseDown={(event) => event.preventDefault()}>
        {options.map((item, index) => (
          <div key={index} role="presentation">
            {item.group && item.group !== options[index - 1]?.group && <div className="choice-group">{item.group}</div>}
            <div id={id + "-" + index} role="option" aria-selected={selected === index}
              data-active={active === index} onClick={() => choose(index)}>
              {item.label ?? item.value}
              {selected === index && <LineIcon name="check" className="shrink-0" />}
            </div>
          </div>
        ))}
      </div>, document.body)}
  </>;
}
