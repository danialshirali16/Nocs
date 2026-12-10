"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, ImageIcon, SmileIcon, Trash2Icon } from "lucide-react"

import { updatePresentationAction } from "@/app/actions/workspace-ux"
import { CuratedLucideIcon } from "@/components/shared/item-icon-badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import {
  COVER_PRESETS,
  CURATED_ICON_IDS,
  ICON_COLOR_IDS,
  ICON_COLOR_STYLES,
  type CoverPresetId,
  type CuratedIconId,
  type IconColorId,
  type ItemPresentation,
} from "@/lib/presentation"
import { cn } from "cn"

export function PresentationPickerDialog({
  open,
  onOpenChange,
  itemId,
  initialTab = "cover",
  value,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  itemId: string
  initialTab?: "cover" | "icon"
  value: ItemPresentation | null
  onUpdated: (next: ItemPresentation | null) => void
}) {
  const router = useRouter()
  const [tabOverride, setTabOverride] = React.useState<"cover" | "icon" | null>(null)
  const [emojiDraft, setEmojiDraft] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const tab = tabOverride ?? initialTab
  const emojiInput =
    emojiDraft !== null
      ? emojiDraft
      : value?.iconKind === "emoji"
        ? (value.iconValue ?? "")
        : ""

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTabOverride(null)
      setEmojiDraft(null)
      setError(null)
    }
    onOpenChange(next)
  }

  async function savePatch(next: ItemPresentation | null) {
    setPending(true)
    setError(null)
    const previous = value
    onUpdated(next)
    const result = await updatePresentationAction({
      itemId,
      coverPreset: next?.coverPreset ?? null,
      iconKind: next?.iconKind ?? null,
      iconValue: next?.iconValue ?? null,
      iconColor: next?.iconColor ?? null,
    })
    setPending(false)
    if (!result.ok) {
      onUpdated(previous)
      setError(result.error.message)
      return
    }
    onUpdated(result.presentation)
    router.refresh()
  }

  function selectCover(preset: CoverPresetId | null) {
    const next: ItemPresentation | null =
      preset || value?.iconValue
        ? {
            coverPreset: preset,
            iconKind: value?.iconKind ?? null,
            iconValue: value?.iconValue ?? null,
            iconColor: value?.iconColor ?? null,
          }
        : null
    void savePatch(next)
  }

  function selectLucideIcon(iconId: CuratedIconId) {
    const color: IconColorId = value?.iconColor ?? "emerald"
    void savePatch({
      coverPreset: value?.coverPreset ?? null,
      iconKind: "lucide",
      iconValue: iconId,
      iconColor: color,
    })
  }

  function selectIconColor(color: IconColorId) {
    const iconId =
      value?.iconKind === "lucide" && value.iconValue ? value.iconValue : "file-text"
    void savePatch({
      coverPreset: value?.coverPreset ?? null,
      iconKind: "lucide",
      iconValue: iconId,
      iconColor: color,
    })
  }

  function clearIcon() {
    const next: ItemPresentation | null = value?.coverPreset
      ? {
          coverPreset: value.coverPreset,
          iconKind: null,
          iconValue: null,
          iconColor: null,
        }
      : null
    setEmojiDraft("")
    void savePatch(next)
  }

  async function applyEmoji(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = emojiInput.trim()
    if (!trimmed) {
      clearIcon()
      return
    }
    await savePatch({
      coverPreset: value?.coverPreset ?? null,
      iconKind: "emoji",
      iconValue: trimmed,
      iconColor: null,
    })
    setEmojiDraft(null)
  }

  const activeColor: IconColorId = value?.iconColor ?? "emerald"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bg-panel sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Customize appearance</DialogTitle>
          <DialogDescription>
            Optional cover strip and page icon stored in workspace metadata. Your Markdown file on
            disk stays untouched.
          </DialogDescription>
        </DialogHeader>

        <div
          role="tablist"
          aria-label="Appearance section"
          className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cover"}
            onClick={() => {
              setTabOverride("cover")
              setError(null)
            }}
            className={cn(
              "flex h-8 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors",
              tab === "cover"
                ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ImageIcon className="size-3.5" aria-hidden="true" />
            Cover strip
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "icon"}
            onClick={() => {
              setTabOverride("icon")
              setError(null)
            }}
            className={cn(
              "flex h-8 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors",
              tab === "icon"
                ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <SmileIcon className="size-3.5" aria-hidden="true" />
            Page icon
          </button>
        </div>

        {tab === "cover" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {COVER_PRESETS.map((preset) => {
                const selected = value?.coverPreset === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={pending}
                    onClick={() => selectCover(preset.id)}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-lg border text-left transition-all",
                      selected
                        ? "border-primary ring-2 ring-primary/25"
                        : "border-border hover:border-foreground/30"
                    )}
                  >
                    <span className={cn("block h-11 w-full", preset.className)} />
                    <span className="flex items-center justify-between px-2.5 py-1.5 text-[12px] font-medium text-foreground">
                      <span>{preset.label}</span>
                      {selected ? <CheckIcon className="size-3.5 text-primary" /> : null}
                    </span>
                  </button>
                )
              })}
            </div>

            {value?.coverPreset ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => selectCover(null)}
                className="w-full justify-center text-muted-foreground hover:text-destructive"
              >
                <Trash2Icon className="size-3.5" /> Remove cover strip
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-[12px] font-medium text-muted-foreground">Badge color</p>
              <div className="flex items-center gap-2">
                {ICON_COLOR_IDS.map((colorId) => {
                  const selected = value?.iconKind === "lucide" && activeColor === colorId
                  return (
                    <button
                      key={colorId}
                      type="button"
                      disabled={pending}
                      aria-label={ICON_COLOR_STYLES[colorId].label}
                      aria-pressed={selected}
                      onClick={() => selectIconColor(colorId)}
                      className={cn(
                        "flex size-7 items-center justify-center rounded-full transition-transform hover:scale-105",
                        ICON_COLOR_STYLES[colorId].swatchClass,
                        selected && "ring-2 ring-ring ring-offset-2 ring-offset-background"
                      )}
                    >
                      {selected ? (
                        <CheckIcon className="size-3.5 text-white" aria-hidden="true" />
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[12px] font-medium text-muted-foreground">Icons</p>
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                {CURATED_ICON_IDS.map((iconId) => {
                  const selected = value?.iconKind === "lucide" && value.iconValue === iconId
                  return (
                    <button
                      key={iconId}
                      type="button"
                      disabled={pending}
                      aria-label={`Icon ${iconId}`}
                      aria-pressed={selected}
                      onClick={() => selectLucideIcon(iconId)}
                      className={cn(
                        "flex size-9 items-center justify-center rounded-lg border transition-colors",
                        selected
                          ? "border-primary bg-accent-subtle text-accent-subtle-foreground"
                          : "border-transparent bg-muted/60 text-foreground/80 hover:border-border hover:bg-accent"
                      )}
                    >
                      <CuratedLucideIcon id={iconId} className="size-4" />
                    </button>
                  )
                })}
              </div>
            </div>

            <form onSubmit={applyEmoji} className="space-y-1.5">
              <label
                htmlFor="nocs-emoji-input"
                className="block text-[12px] font-medium text-muted-foreground"
              >
                Or use a single emoji
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="nocs-emoji-input"
                  value={emojiInput}
                  onValueChange={setEmojiDraft}
                  placeholder="📘"
                  className="h-8 w-24 text-center text-base"
                />
                <Button type="submit" variant="outline" size="sm" disabled={pending}>
                  Use emoji
                </Button>
                {value?.iconValue ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={clearIcon}
                    className="ml-auto text-muted-foreground hover:text-destructive"
                  >
                    Remove icon
                  </Button>
                ) : null}
              </div>
            </form>
          </div>
        )}

        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between border-t border-border/80 pt-3">
          {value ? (
            <button
              type="button"
              disabled={pending}
              onClick={async () => {
                await savePatch(null)
                toast.success("Appearance reset")
              }}
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Reset all
            </button>
          ) : (
            <span className="text-xs text-muted-foreground">Off by default</span>
          )}
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
