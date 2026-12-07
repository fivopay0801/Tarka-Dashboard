"use client";

import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepItem {
  id: string;
  title: string;
  description?: string;
}

export interface StepperProps {
  steps: StepItem[];
  currentStep: number;
  onStepClick?: (index: number) => void;
}

export function Stepper({ steps, currentStep, onStepClick }: StepperProps) {
  return (
    <nav aria-label="Progress" className="w-full overflow-x-auto pb-2">
      <ol className="flex items-center justify-between gap-2 min-w-max">
        {steps.map((step, index) => {
          const isCompleted = index < currentStep;
          const isCurrent = index === currentStep;
          return (
            <li key={step.id} className="flex items-center flex-1 gap-3">
              <button
                type="button"
                onClick={() => onStepClick?.(index)}
                disabled={!onStepClick}
                className={cn(
                  "flex items-center gap-2.5 text-left rounded-stripe px-2 py-1 transition-colors",
                  onStepClick && "cursor-pointer hover:bg-neutral-100"
                )}
              >
                <span
                  className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border shrink-0",
                    isCompleted && "bg-success-600 border-success-600 text-white",
                    isCurrent && "bg-primary-600 border-primary-600 text-white",
                    !isCompleted && !isCurrent && "bg-white border-border text-neutral-500"
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
                </span>
                <div>
                  <p
                    className={cn(
                      "text-xs font-bold",
                      isCurrent ? "text-primary-700" : isCompleted ? "text-neutral-900" : "text-neutral-500"
                    )}
                  >
                    {step.title}
                  </p>
                  {step.description && <p className="text-[11px] text-neutral-400">{step.description}</p>}
                </div>
              </button>
              {index < steps.length - 1 && (
                <div
                  className={cn(
                    "h-0.5 flex-1 min-w-6",
                    isCompleted ? "bg-success-500" : "bg-neutral-200"
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default Stepper;
