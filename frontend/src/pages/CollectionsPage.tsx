import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Eye,
  FolderOpen,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { collectionService } from "@/services";
import type { Collection } from "@/types/api";

type CollectionTreeData = Collection[] | { items?: Collection[] };
type EditorMode = "create" | "edit";

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

export function CollectionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [collections, setCollections] = React.useState<Collection[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editorMode, setEditorMode] = React.useState<EditorMode | null>(null);
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [formError, setFormError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<Collection | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const loadCollections = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await collectionService.getTree();
      if (res.data.code !== 0) {
        setCollections([]);
        toast.error(res.data.message || t("collections.loadFailed"));
        return;
      }
      const payload = res.data.data as CollectionTreeData;
      setCollections(Array.isArray(payload) ? payload : (payload.items ?? []));
    } catch (error) {
      console.error(t("collections.loadFailed"), error);
      setCollections([]);
      toast.error(errorMessage(error, t("collections.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  React.useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  const openEditor = (mode: EditorMode, collection?: Collection) => {
    setEditorMode(mode);
    setEditingId(collection?.id ?? null);
    setName(collection?.name ?? "");
    setDescription(collection?.description ?? "");
    setFormError("");
  };

  const closeEditor = () => {
    if (!saving) setEditorMode(null);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setFormError(t("collections.fields.name") + t("common.required"));
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const request = {
        name: name.trim(),
        description: description.trim(),
      };
      const res =
        editorMode === "edit" && editingId !== null
          ? await collectionService.update(editingId, request)
          : await collectionService.create(request);
      if (res.data.code !== 0) {
        setFormError(
          res.data.message ||
            t(
              editorMode === "edit"
                ? "collections.updateFailed"
                : "collections.createFailed",
            ),
        );
        return;
      }

      toast.success(
        t(
          editorMode === "edit"
            ? "collections.updateSuccess"
            : "collections.createSuccess",
        ),
      );
      setEditorMode(null);
      await loadCollections();
    } catch (error) {
      setFormError(
        errorMessage(
          error,
          t(
            editorMode === "edit"
              ? "collections.updateFailed"
              : "collections.createFailed",
          ),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await collectionService.delete(deleteTarget.id);
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("collections.deleteFailed"));
        return;
      }
      toast.success(t("collections.deleteSuccess"));
      setDeleteTarget(null);
      await loadCollections();
    } catch (error) {
      toast.error(errorMessage(error, t("collections.deleteFailed")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-full space-y-5 p-6">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <FolderOpen className="h-4 w-4" />
          <span>{t("collections.title")}</span>
          <span className="text-foreground">{collections.length}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadCollections()}
            disabled={loading}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </Button>
          <Button size="sm" onClick={() => openEditor("create")}>
            <Plus className="mr-2 h-4 w-4" />
            {t("collections.create")}
          </Button>
        </div>
      </div>

      {loading && collections.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          {t("app.loading")}
        </div>
      ) : collections.length === 0 ? (
        <div className="flex flex-col items-center gap-3 border-b border-border py-16 text-center">
          <FolderOpen className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {t("collections.noCollections")}
          </p>
          <Button variant="outline" size="sm" onClick={() => openEditor("create")}>
            <Plus className="mr-2 h-4 w-4" />
            {t("collections.create")}
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[28%]">{t("collections.fields.name")}</TableHead>
                <TableHead>{t("collections.fields.description")}</TableHead>
                <TableHead className="w-32">{t("tags.workCount")}</TableHead>
                <TableHead className="w-40 text-right">{t("tags.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {collections.map((collection) => (
                <TableRow key={collection.id}>
                  <TableCell>
                    <button
                      type="button"
                      className="flex max-w-full items-center gap-2 text-left font-medium text-foreground hover:text-primary"
                      onClick={() => navigate(`/collections/${collection.id}/works`)}
                    >
                      <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{collection.name}</span>
                    </button>
                  </TableCell>
                  <TableCell className="max-w-md whitespace-normal">
                    <p className="line-clamp-2 text-sm leading-5 text-muted-foreground">
                      {collection.description || t("common.noDescription")}
                    </p>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                      <ImageIcon className="h-3.5 w-3.5" />
                      {t("collections.workCount", { count: collection.work_count })}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={t("collections.viewWorks")}
                        title={t("collections.viewWorks")}
                        onClick={() => navigate(`/collections/${collection.id}/works`)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={t("collections.editCollection")}
                        title={t("collections.editCollection")}
                        onClick={() => openEditor("edit", collection)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        aria-label={t("collections.deleteCollection")}
                        title={t("collections.deleteCollection")}
                        onClick={() => setDeleteTarget(collection)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog
        open={editorMode !== null}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSave();
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {t(editorMode === "edit" ? "collections.edit" : "collections.create")}
              </DialogTitle>
              <DialogDescription>
                {t("collections.fields.descriptionPlaceholder")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {formError && <p className="text-sm text-destructive">{formError}</p>}
              <div className="space-y-2">
                <Label htmlFor="collection-name">{t("collections.fields.name")}</Label>
                <Input
                  id="collection-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  placeholder={t("collections.fields.namePlaceholder")}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="collection-description">
                  {t("collections.fields.description")}
                </Label>
                <Textarea
                  id="collection-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={4}
                  placeholder={t("collections.fields.descriptionPlaceholder")}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? t(editorMode === "edit" ? "common.saving" : "common.creating")
                  : t(editorMode === "edit" ? "common.save" : "common.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("collections.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("collections.deleteDescription", { name: deleteTarget?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {deleting ? t("common.deleting") : t("common.confirmDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
