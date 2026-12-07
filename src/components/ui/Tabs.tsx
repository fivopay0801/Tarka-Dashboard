"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  content: React.ReactNode;
}

export interface TabsProps {
  tabs: TabItem[];
  defaultTab?: string;
  activeTab?: string;
  onChange?: (id: string) => void;
  className?: string;
}

export function Tabs({ tabs, defaultTab, activeTab: controlledTab, onChange, className }: TabsProps) {
  const [internalTab, setInternalTab] = useState(defaultTab || tabs[0]?.id || "");
  const currentTab = controlledTab ?? internalTab;

  const handleSelect = (id: string) => {
    if (controlledTab === undefined) {
      setInternalTab(id);
    }
    onChange?.(id);
  };

  const activeItem = tabs.find((t) => t.id === currentTab) || tabs[0];

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap gap-1.5 border-b border-border-light pb-2" role="tablist">
        {tabs.map((tab) => {
          const isActive = tab.id === currentTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelect(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 px-3.5 py-2 rounded-stripe text-sm font-semibold transition-colors cursor-pointer",
                isActive
                  ? "bg-primary-600 text-white shadow-xs"
                  : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded-full text-[11px] font-bold",
                    isActive ? "bg-white/20 text-white" : "bg-neutral-200 text-neutral-700"
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div>{activeItem?.content}</div>
    </div>
  );
}

export default Tabs;
