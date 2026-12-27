import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2, X } from "lucide-react";

import { useUploadText } from "@/components/upload/i18n";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  AIImageMetadata,
  AIImageMetadataKeyValue,
} from "@/types/api";

type EditableMetadataItem = {
  id: number;
  key: string;
  values: string[];
};

let metadataItemSequence = 0;

function nextMetadataItemId(): number {
  metadataItemSequence += 1;
  return metadataItemSequence;
}

function toEditableItems(
  items: AIImageMetadataKeyValue[] | undefined,
): EditableMetadataItem[] {
  return (items ?? []).map((item) => ({
    id: nextMetadataItemId(),
    key: item.key,
    values: [...item.values],
  }));
}

type MetadataFormProps = {
  open: boolean;
  targetKey: string | number | null;
  metadata?: AIImageMetadata;
  onOpenChange: (open: boolean) => void;
  onSave: (metadata: AIImageMetadata | null) => void | Promise<void>;
};

export function MetadataForm({
  open,
  targetKey,
  metadata,
  onOpenChange,
  onSave,
}: MetadataFormProps) {
  const { t } = useTranslation();
  const uploadText = useUploadText();
  const [enabled, setEnabled] = useState(false);
  const [checkpoint, setCheckpoint] = useState("");
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [otherMetadata, setOtherMetadata] = useState<EditableMetadataItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;
    setEnabled(metadata !== undefined);
    setCheckpoint(metadata?.checkpoint ?? "");
    setPrompt(metadata?.prompt ?? "");
    setNegativePrompt(metadata?.negative_prompt ?? "");
    setOtherMetadata(toEditableItems(metadata?.other_metadata));
    setFormError("");
  }, [open, targetKey, metadata]);

  const updateItem = (
    id: number,
    update: (item: EditableMetadataItem) => EditableMetadataItem,
  ) => {
    setOtherMetadata((previous) =>
      previous.map((item) => (item.id === id ? update(item) : item)),
    );
  };

  const submit = async (value: AIImageMetadata | null) => {
    if (saving) return;
    setSaving(true);
    setFormError("");
    try {
      await onSave(value);
      onOpenChange(false);
    } catch {
      setFormError(t("aiMetadata.updateFailed"));
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!enabled) {
      await submit(null);
      return;
    }
    if (!checkpoint.trim() || !prompt.trim()) {
      setFormError(t("aiMetadata.checkpointAndPromptRequired"));
      return;
    }
    if (
      otherMetadata.some(
        (item) =>
          !item.key.trim() && item.values.some((value) => value.trim() !== ""),
      )
    ) {
      setFormError(uploadText("metadataKeyRequired"));
      return;
    }

    const normalizedOtherMetadata = otherMetadata
      .filter((item) => item.key.trim())
      .map((item) => ({
        key: item.key.trim(),
        values: item.values.map((value) => value.trim()),
      }));
    await submit({
      checkpoint: checkpoint.trim(),
      prompt: prompt.trim(),
      negative_prompt: negativePrompt.trim(),
      other_metadata: normalizedOtherMetadata,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!saving) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t("aiMetadata.editTitle")}</DialogTitle>
          <DialogDescription>
            {t("aiMetadata.editDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id="workspace-ai-metadata-enabled"
              checked={enabled}
              disabled={saving}
              onCheckedChange={(checked) => setEnabled(checked === true)}
            />
            <label
              htmlFor="workspace-ai-metadata-enabled"
              className="text-sm text-foreground"
            >
              {t("aiMetadata.enabled")}
            </label>
          </div>

          {enabled && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">
                    {t("aiMetadata.checkpoint")}
                  </label>
                  <Input
                    value={checkpoint}
                    disabled={saving}
                    onChange={(event) => setCheckpoint(event.target.value)}
                    placeholder={t("aiMetadata.checkpointPlaceholder")}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-foreground">
                    {t("aiMetadata.negativePrompt")}
                  </label>
                  <Input
                    value={negativePrompt}
                    disabled={saving}
                    onChange={(event) => setNegativePrompt(event.target.value)}
                    placeholder={t("aiMetadata.negativePromptPlaceholder")}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  {t("aiMetadata.prompt")}
                </label>
                <Textarea
                  value={prompt}
                  disabled={saving}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={5}
                  placeholder={t("aiMetadata.promptPlaceholder")}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground">
                    {t("aiMetadata.otherMetadata")}
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      setOtherMetadata((previous) => [
                        ...previous,
                        {
                          id: nextMetadataItemId(),
                          key: "",
                          values: [""],
                        },
                      ])
                    }
                  >
                    <Plus />
                    {t("aiMetadata.addField")}
                  </Button>
                </div>
                {otherMetadata.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("aiMetadata.noCustomFields")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {otherMetadata.map((item) => (
                      <div
                        key={item.id}
                        className="space-y-2 rounded-md border border-border p-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <Input
                            aria-label={t("aiMetadata.keyPlaceholder")}
                            placeholder={t("aiMetadata.keyPlaceholder")}
                            value={item.key}
                            disabled={saving}
                            onChange={(event) =>
                              updateItem(item.id, (current) => ({
                                ...current,
                                key: event.target.value,
                              }))
                            }
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={saving}
                            onClick={() =>
                              setOtherMetadata((previous) =>
                                previous.filter(
                                  (current) => current.id !== item.id,
                                ),
                              )
                            }
                            aria-label={t("common.delete")}
                            className="shrink-0 text-destructive hover:text-destructive"
                          >
                            <Trash2 />
                          </Button>
                        </div>
                        <div className="space-y-1.5">
                          {item.values.map((value, valueIndex) => (
                            <div
                              key={valueIndex}
                              className="flex items-center gap-2"
                            >
                              <Input
                                aria-label={uploadText("valuePlaceholder", {
                                  index: valueIndex + 1,
                                })}
                                placeholder={uploadText("valuePlaceholder", {
                                  index: valueIndex + 1,
                                })}
                                value={value}
                                disabled={saving}
                                onChange={(event) =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    values: current.values.map(
                                      (currentValue, index) =>
                                        index === valueIndex
                                          ? event.target.value
                                          : currentValue,
                                    ),
                                  }))
                                }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                disabled={saving}
                                onClick={() =>
                                  updateItem(item.id, (current) => ({
                                    ...current,
                                    values: current.values.filter(
                                      (_, index) => index !== valueIndex,
                                    ),
                                  }))
                                }
                                aria-label={t("common.delete")}
                              >
                                <X />
                              </Button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={saving}
                            onClick={() =>
                              updateItem(item.id, (current) => ({
                                ...current,
                                values: [...current.values, ""],
                              }))
                            }
                          >
                            <Plus />
                            {uploadText("addValue")}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {formError && (
          <p className="text-sm text-destructive" role="alert">
            {formError}
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={saving || (!enabled && metadata === undefined)}
            onClick={() => void submit(null)}
            className="text-destructive hover:text-destructive"
          >
            {t("common.clear")}
          </Button>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
