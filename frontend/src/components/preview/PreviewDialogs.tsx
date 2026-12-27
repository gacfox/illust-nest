import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";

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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import type { useWorkCollections } from "./useWorkCollections";

interface CollectionDialogProps {
  controller: ReturnType<typeof useWorkCollections>;
}

export function CollectionDialog({ controller }: CollectionDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={controller.open} onOpenChange={controller.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("preview.addToCollections")}</DialogTitle>
          <DialogDescription>
            {t("preview.addToCollectionsDescription")}
          </DialogDescription>
        </DialogHeader>
        {controller.error && (
          <div className="text-sm text-destructive">{controller.error}</div>
        )}
        <div className="max-h-72 overflow-y-auto rounded-md border border-border">
          {controller.loading ? (
            <div className="p-4 text-sm text-muted-foreground">
              {t("app.loading")}
            </div>
          ) : controller.collections.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground">
              {t("preview.noCollections")}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {controller.collections.map((collection) => {
                const selected = controller.selectedIds.includes(collection.id);
                return (
                  <button
                    key={collection.id}
                    type="button"
                    onClick={() => controller.toggle(collection.id)}
                    className={cn(
                      "flex w-full items-center justify-between px-3 py-2 text-left text-foreground",
                      selected ? "bg-accent" : "hover:bg-accent/60",
                    )}
                  >
                    <div>
                      <div className="text-sm font-medium">
                        {collection.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t("preview.workCount", {
                          count: collection.work_count,
                        })}
                      </div>
                    </div>
                    {selected && <Check className="h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => controller.onOpenChange(false)}
            disabled={controller.saving}
          >
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => void controller.save()}
            disabled={
              controller.saving ||
              controller.loading ||
              controller.collections.length === 0 ||
              !controller.changed
            }
          >
            {controller.saving ? t("common.saving") : t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteWorkDialogProps {
  open: boolean;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function DeleteWorkDialog({
  open,
  deleting,
  onOpenChange,
  onConfirm,
}: DeleteWorkDialogProps) {
  const { t } = useTranslation();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!deleting) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("preview.confirmDelete")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("preview.confirmDeleteDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>
            {t("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={onConfirm}
            disabled={deleting}
          >
            {deleting ? t("common.deleting") : t("common.confirmDelete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
