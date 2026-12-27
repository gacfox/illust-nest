import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { DuplicateImageInfo } from "@/types/api";

type DuplicateDialogProps = {
  open: boolean;
  duplicates: DuplicateImageInfo[];
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
};

export function DuplicateDialog({
  open,
  duplicates,
  onOpenChange,
  onContinue,
}: DuplicateDialogProps) {
  const { t } = useTranslation();
  const workIds = useMemo(
    () => Array.from(new Set(duplicates.map((item) => item.work_id))),
    [duplicates],
  );

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("duplicateImages.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("duplicateImages.description", {
              count: duplicates.length,
              workIds: workIds.join(", "),
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {duplicates.length > 0 && (
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-md bg-muted/50 p-3 font-mono text-xs text-muted-foreground">
            {duplicates.map((duplicate) => (
              <p
                key={`${duplicate.image_hash}-${duplicate.work_id}-${duplicate.image_id}`}
                className="break-all"
              >
                #{duplicate.image_id} · {duplicate.image_hash}
              </p>
            ))}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>
            {t("duplicateImages.backToCheck")}
          </AlertDialogCancel>
          <AlertDialogAction onClick={onContinue}>
            {t("duplicateImages.continueSave")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
