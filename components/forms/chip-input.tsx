"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { fieldClasses } from "@/components/ui/input";
import { RequiredMark } from "@/components/ui/required-mark";
import { parseList } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * A list typed one item at a time: Enter, a comma or leaving the field adds
 * the text, × or Backspace in the empty field removes. Submits one hidden
 * field with commas, which is what `parseList` reads.
 */
export function ChipInput({
  id,
  name,
  label,
  defaultItems = [],
  max,
  itemMax,
  placeholder,
  error,
  requiredMark = false,
}: {
  id: string;
  name: string;
  label: string;
  defaultItems?: readonly string[];
  max: number;
  /** Longest item, in characters. */
  itemMax: number;
  placeholder?: string;
  error?: string;
  requiredMark?: boolean;
}) {
  const t = ADMIN_TEXT.chips;
  const [items, setItems] = useState<readonly string[]>(defaultItems);
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const full = items.length >= max;
  const errorId = error ? `${id}-error` : undefined;

  function add(raw: string) {
    setText("");
    const typed = parseList(raw).map((item) => item.slice(0, itemMax).trim());
    if (typed.length === 0) return;
    // parseList drops duplicates in any case, old and new together.
    const next = parseList([...items, ...typed].join(",")).slice(0, max);
    setItems(next);
    if (next.length > items.length) setSaid(t.added(next.slice(items.length).join(", ")));
  }

  function remove(item: string) {
    setItems(items.filter((i) => i !== item));
    setSaid(t.removed(item));
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter while composing (Amharic keyboards) belongs to the keyboard.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(text);
    } else if (event.key === "Backspace" && text === "" && items.length > 0) {
      remove(items[items.length - 1]);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small font-medium text-text">
        {label}
        {requiredMark && <RequiredMark />}
      </label>
      <input type="hidden" name={name} value={items.join(", ")} />
      <div
        className={cn(
          fieldClasses,
          "flex h-auto min-h-12 flex-wrap items-center gap-2 px-3 py-1.5 focus-within:border-green focus-within:shadow-focus",
          error && "border-error-bright",
        )}
        // A press on the empty part of the box goes to the text field.
        onPointerDown={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex min-h-8 items-center gap-1 rounded-full bg-navy-100 pl-3.5 text-small font-medium break-all text-navy"
          >
            {item}
            <button
              type="button"
              onClick={() => remove(item)}
              aria-label={t.remove(item)}
              className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-full before:absolute before:-inset-1.5 before:content-[''] hover:bg-surface"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={text}
          disabled={full}
          autoComplete="off"
          maxLength={itemMax * 4}
          placeholder={full ? t.limit(max) : items.length === 0 ? placeholder : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(text)}
          className="h-9 min-w-20 flex-1 bg-transparent px-1 text-body text-text outline-none placeholder:text-muted disabled:cursor-not-allowed pointer-coarse:h-11"
        />
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
      {error && (
        <p id={errorId} className="text-small font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}
