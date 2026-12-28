"use client";

import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  label: string;
  value: string;
}

export const ModalSelectSearchContext = createContext(false);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
  searchable?: boolean;
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      error,
      helperText,
      options,
      className,
      id,
      value,
      defaultValue,
      onChange,
      searchable,
      placeholder = "Select an option",
      disabled,
      required,
      name,
      ...selectProps
    },
    forwardedRef
  ) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const searchContextEnabled = useContext(ModalSelectSearchContext);
    const useSearch = searchable ?? searchContextEnabled;
    const nativeSelectRef = useRef<HTMLSelectElement | null>(null);
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const searchRef = useRef<HTMLInputElement | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);

    const selectedValue = String(value ?? defaultValue ?? "");
    const selectedOption = options.find((option) => option.value === selectedValue);
    const filteredOptions = useMemo(() => {
      const normalizedQuery = query.trim().toLocaleLowerCase();
      if (!normalizedQuery) return options;
      return options.filter(
        (option) =>
          option.label.toLocaleLowerCase().includes(normalizedQuery) ||
          option.value.toLocaleLowerCase().includes(normalizedQuery)
      );
    }, [options, query]);

    useEffect(() => {
      if (!isOpen) return;
      searchRef.current?.focus();
      const selectedIndex = filteredOptions.findIndex(
        (option) => option.value === selectedValue
      );
      setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    }, [filteredOptions, isOpen, selectedValue]);

    useEffect(() => {
      if (!isOpen) return;
      const handlePointerDown = (event: PointerEvent) => {
        if (!(event.target instanceof Node)) return;
        if (!wrapperRef.current?.contains(event.target)) {
          setIsOpen(false);
          setQuery("");
        }
      };
      document.addEventListener("pointerdown", handlePointerDown);
      return () => document.removeEventListener("pointerdown", handlePointerDown);
    }, [isOpen]);

    const setNativeRef = (node: HTMLSelectElement | null) => {
      nativeSelectRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    };

    const chooseOption = (nextValue: string) => {
      const select = nativeSelectRef.current;
      if (!select) return;

      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value"
      )?.set;
      if (valueSetter) valueSetter.call(select, nextValue);
      else select.value = nextValue;
      select.dispatchEvent(new Event("change", { bubbles: true }));

      setIsOpen(false);
      setQuery("");
      triggerRef.current?.focus();
    };

    const openMenu = () => {
      if (disabled) return;
      setQuery("");
      setIsOpen(true);
    };

    const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        setQuery("");
        triggerRef.current?.focus();
      } else if (event.key === "ArrowDown" && filteredOptions.length > 0) {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % filteredOptions.length);
      } else if (event.key === "ArrowUp" && filteredOptions.length > 0) {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + filteredOptions.length) % filteredOptions.length);
      } else if (event.key === "Enter" && filteredOptions[activeIndex]) {
        event.preventDefault();
        chooseOption(filteredOptions[activeIndex].value);
      }
    };

    const labelId = `${selectId}-label`;
    const valueId = `${selectId}-value`;
    const listboxId = `${selectId}-options`;

    return (
      <div ref={wrapperRef} className="w-full space-y-1.5">
        {label && (
          <label
            id={labelId}
            htmlFor={useSearch ? undefined : selectId}
            className="block text-xs font-semibold text-neutral-700"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {useSearch ? (
            <>
              <select
                ref={setNativeRef}
                id={`${selectId}-native`}
                name={name}
                value={selectedValue}
                onChange={onChange}
                required={required}
                disabled={disabled}
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
                {...selectProps}
              >
                {!options.some((option) => option.value === "") && (
                  <option value="">{placeholder}</option>
                )}
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                ref={triggerRef}
                id={selectId}
                type="button"
                disabled={disabled}
                role="combobox"
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                aria-controls={listboxId}
                aria-labelledby={`${label ? `${labelId} ` : ""}${valueId}`}
                aria-invalid={Boolean(error)}
                onKeyDown={(event) => {
                  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen) {
                    event.preventDefault();
                    openMenu();
                  }
                }}
                onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
                className={cn(
                  "h-10 w-full appearance-none rounded-xl border bg-white pl-3.5 pr-9 text-left text-sm text-neutral-900 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 disabled:bg-neutral-50 disabled:text-neutral-500 disabled:cursor-not-allowed",
                  error ? "border-error-500" : "border-border",
                  className
                )}
              >
                <span
                  id={valueId}
                  className={cn("block truncate", !selectedOption && "text-neutral-400")}
                >
                  {selectedOption?.label || placeholder}
                </span>
                <ChevronDown
                  className={cn(
                    "absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-transform",
                    isOpen && "rotate-180"
                  )}
                />
              </button>
            </>
          ) : (
            <div className="relative">
              <select
                ref={setNativeRef}
                id={selectId}
                name={name}
                value={value}
                defaultValue={value === undefined ? defaultValue : undefined}
                onChange={onChange}
                disabled={disabled}
                required={required}
                className={cn(
                  "h-10 w-full appearance-none rounded-xl border bg-white pl-3.5 pr-9 text-sm text-neutral-900 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 disabled:bg-neutral-50 cursor-pointer",
                  error ? "border-error-500" : "border-border",
                  className
                )}
                {...selectProps}
              >
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            </div>
          )}

          {useSearch && isOpen && (
            <div className="absolute left-0 right-0 top-full z-[70] mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl">
              <div className="border-b border-neutral-100 p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    ref={searchRef}
                    type="search"
                    role="searchbox"
                    aria-label={`Search ${label || "options"}`}
                    aria-controls={listboxId}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setActiveIndex(0);
                    }}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={`Search ${label || "options"}...`}
                    autoComplete="off"
                    className="h-9 w-full rounded-lg border border-neutral-200 bg-neutral-50 pl-9 pr-3 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-primary-500 focus:bg-white focus:ring-2 focus:ring-primary-500/15"
                  />
                </div>
              </div>
              <div
                id={listboxId}
                role="listbox"
                aria-label={label || "Options"}
                className="max-h-60 overflow-y-auto p-1"
              >
                {filteredOptions.length > 0 ? (
                  filteredOptions.map((option, index) => {
                    const selected = option.value === selectedValue;
                    const active = index === activeIndex;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => chooseOption(option.value)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm",
                          active ? "bg-primary-50 text-primary-900" : "text-neutral-800",
                          selected && "font-semibold"
                        )}
                      >
                        <span className="whitespace-normal leading-snug">{option.label}</span>
                        {selected && <Check className="h-4 w-4 shrink-0 text-primary-700" />}
                      </button>
                    );
                  })
                ) : (
                  <p className="px-3 py-6 text-center text-sm text-neutral-500">
                    No matching options
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        {error && <p className="text-xs font-medium text-error-600">{error}</p>}
        {!error && helperText && <p className="text-xs text-neutral-500">{helperText}</p>}
      </div>
    );
  }
);

Select.displayName = "Select";
export default Select;
