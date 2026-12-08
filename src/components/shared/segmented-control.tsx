"use client"

import * as React from "react"
import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"

import { cn } from "cn"

export type SegmentedOption<T extends string> = {
  value: T
  label: React.ReactNode
  icon?: React.ReactNode
  disabled?: boolean
}

export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T
  onValueChange: (value: T) => void
  options: SegmentedOption<T>[]
  label: string
  className?: string
}) {
  return (
    <SegmentedControlPrimitive
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next as T)
      }}
      className={cn("nocs-segmented", className)}
    >
      <SegmentedControlIndicator />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className="nocs-segmented-item"
        >
          {option.icon ? (
            <span aria-hidden="true" className="nocs-segmented-icon">
              {option.icon}
            </span>
          ) : null}
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControlPrimitive>
  )
}
