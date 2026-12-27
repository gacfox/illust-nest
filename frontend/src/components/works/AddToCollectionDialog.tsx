import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { collectionService } from "@/services";
import type { Collection } from "@/types/api";

interface AddToCollectionDialogProps {
  open: boolean;
  selectedCount: number;
  submitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (collectionId: number) => void;
}

interface CollectionOption {
  id: number;
  label: string;
}

function flattenCollections(collections: Collection[]): CollectionOption[] {
  return collections.map((collection) => ({ id: collection.id, label: collection.name }));
}

export function AddToCollectionDialog({
  open,
  selectedCount,
  submitting,
  onOpenChange,
  onSubmit,
}: AddToCollectionDialogProps) {
  const { t } = useTranslation();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(false);
  const [targetId, setTargetId] = useState("");
  const options = useMemo(() => flattenCollections(collections), [collections]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setTargetId("");
    setLoading(true);

    collectionService
      .getTree()
      .then((response) => {
        if (!active) return;
        if (response.data.code === 0) {
          const data = response.data.data as
            | Collection[]
            | { items?: Collection[] };
          setCollections(Array.isArray(data) ? data : (data.items ?? []));
        } else {
          setCollections([]);
        }
      })
      .catch((error) => {
        if (!active) return;
        console.error("Failed to load collections", error);
        setCollections([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("preview.addToCollections")}</DialogTitle>
          <DialogDescription>
            {t("works.workspace.addToCollectionDescription", {
              count: selectedCount,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="collection-target">
            {t("collections.title")}
          </label>
          <Select value={targetId} onValueChange={setTargetId}>
            <SelectTrigger id="collection-target" className="w-full">
              <SelectValue placeholder={t("collections.title")} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.id} value={String(option.id)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!loading && options.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("preview.noCollections")}
            </p>
          )}
          {loading && (
            <p className="text-sm text-muted-foreground">{t("app.loading")}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!targetId || submitting || selectedCount === 0}
            onClick={() => onSubmit(Number(targetId))}
          >
            {submitting ? t("common.saving") : t("common.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
