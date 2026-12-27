import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Sparkles, Trash2 } from "lucide-react";

import { AuthImage } from "@/components/AuthImage";
import { useUploadText } from "@/components/upload/i18n";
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
import { Button } from "@/components/ui/button";
import type { Image } from "@/types/api";

type ExistingImageGridProps = {
  images: Image[];
  workTitle: string;
  disabled?: boolean;
  onMove: (id: number, direction: -1 | 1) => void;
  onEditMetadata: (image: Image) => void;
  onDelete: (image: Image) => Promise<void>;
};

export function ExistingImageGrid({
  images,
  workTitle,
  disabled = false,
  onMove,
  onEditMetadata,
  onDelete,
}: ExistingImageGridProps) {
  const { t } = useTranslation();
  const uploadText = useUploadText();
  const [deleteTarget, setDeleteTarget] = useState<Image | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const isLastImage = images.length <= 1;

  if (images.length === 0) return null;

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await onDelete(deleteTarget);
      setDeleteTarget(null);
    } catch {
      setDeleteError(t("works.deleteFailed"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-label={t("works.fields.existingImages")}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          {t("works.fields.existingImages")}
        </h2>
        <span className="text-xs text-muted-foreground">{images.length}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {images.map((image, index) => (
          <article
            key={image.id}
            className="min-w-0 overflow-hidden rounded-md border border-border bg-background"
          >
            <AuthImage
              path={image.thumbnail_path}
              alt={`${workTitle} #${index + 1}`}
              lazy
              className="aspect-square w-full bg-muted object-cover"
            />
            <div className="flex items-center justify-between gap-1 p-1.5">
              <div className="flex min-w-0 items-center">
                <span className="mr-1 text-xs font-medium text-muted-foreground">
                  #{index + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={disabled || index === 0}
                  onClick={() => onMove(image.id, -1)}
                  aria-label={t("works.fields.moveUp")}
                  title={t("works.fields.moveUp")}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={disabled || index === images.length - 1}
                  onClick={() => onMove(image.id, 1)}
                  aria-label={t("works.fields.moveDown")}
                  title={t("works.fields.moveDown")}
                >
                  <ArrowDown />
                </Button>
                <Button
                  type="button"
                  variant={image.ai_metadata ? "secondary" : "ghost"}
                  size="icon-xs"
                  disabled={disabled}
                  onClick={() => onEditMetadata(image)}
                  aria-label={t("aiMetadata.editTitle")}
                  title={t("aiMetadata.editTitle")}
                >
                  <Sparkles />
                </Button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={disabled || isLastImage}
                onClick={() => {
                  setDeleteError("");
                  setDeleteTarget(image);
                }}
                aria-label={t("common.delete")}
                title={
                  isLastImage
                    ? uploadText("lastImageLocked")
                    : t("common.delete")
                }
                className="text-destructive hover:text-destructive"
              >
                <Trash2 />
              </Button>
            </div>
          </article>
        ))}
      </div>
      {isLastImage && (
        <p className="mt-2 text-xs text-muted-foreground">
          {uploadText("lastImageLocked")}
        </p>
      )}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("common.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {uploadText("deleteImageDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p className="text-sm text-destructive" role="alert">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? t("common.deleting") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
