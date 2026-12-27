import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Plus, RefreshCw, Search, Tag as TagIcon, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { tagService } from "@/services";
import type { Tag } from "@/types/api";

type ModalMode = "create" | "edit";

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

export function TagsPage() {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [tags, setTags] = useState<Tag[]>([]);
  const [modalMode, setModalMode] = useState<ModalMode | null>(null);
  const [modalName, setModalName] = useState("");
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTag, setDeleteTag] = useState<Tag | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTags = useCallback(
    async (search = keyword) => {
      setLoading(true);
      try {
        const res = await tagService.list({
          keyword: search.trim() || undefined,
          include_count: true,
        });
        if (res.data.code === 0) {
          setTags(res.data.data?.items ?? []);
        } else {
          toast.error(res.data.message || t("tags.loadFailed"));
        }
      } catch (err) {
        console.error(t("tags.loadFailed"), err);
        toast.error(errorMessage(err, t("tags.loadFailed")));
      } finally {
        setLoading(false);
      }
    },
    [keyword, t],
  );

  useEffect(() => {
    void loadTags("");
    // The initial list is intentionally unfiltered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEditor = (mode: ModalMode, tag?: Tag) => {
    setModalMode(mode);
    setModalName(tag?.name ?? "");
    setEditingTag(tag ?? null);
    setError("");
  };

  const handleSave = async () => {
    if (!modalName.trim()) {
      setError(t("tags.nameRequired"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res =
        modalMode === "create"
          ? await tagService.create({ name: modalName.trim() })
          : editingTag
            ? await tagService.update(editingTag.id, { name: modalName.trim() })
            : null;
      if (!res) return;
      if (res.data.code !== 0) {
        setError(res.data.message || t("tags.saveFailed"));
        return;
      }
      toast.success(
        t(modalMode === "create" ? "tags.createSuccess" : "tags.updateSuccess"),
      );
      setModalMode(null);
      await loadTags();
    } catch (err) {
      setError(errorMessage(err, t("tags.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTag) return;
    setDeleting(true);
    try {
      const res = await tagService.delete(deleteTag.id);
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("tags.deleteFailed"));
        return;
      }
      toast.success(t("tags.deleteSuccess"));
      setDeleteTag(null);
      await loadTags();
    } catch (err) {
      toast.error(errorMessage(err, t("tags.deleteFailed")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-full space-y-5 p-6">
      <div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <form
          className="flex min-w-0 flex-1 items-center gap-2 lg:max-w-xl"
          onSubmit={(event) => {
            event.preventDefault();
            void loadTags();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={t("tags.searchPlaceholder")}
              className="pl-9 pr-9"
            />
            {keyword && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setKeyword("");
                  void loadTags("");
                }}
                className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                aria-label={t("ariaLabels.clearInput")}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          <Button type="submit" variant="outline" disabled={loading}>
            {t("common.search")}
          </Button>
        </form>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void loadTags()}
            disabled={loading}
            aria-label={t("common.refresh")}
            title={t("common.refresh")}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button onClick={() => openEditor("create")}>
            <Plus className="mr-2 h-4 w-4" />
            {t("tags.create")}
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table className="min-w-[620px]">
          <TableHeader>
            <TableRow>
              <TableHead>{t("tags.fields.name")}</TableHead>
              <TableHead className="w-40">{t("tags.type")}</TableHead>
              <TableHead className="w-40">{t("tags.workCount")}</TableHead>
              <TableHead className="w-36 text-right">{t("tags.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && tags.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
                  {t("app.loading")}
                </TableCell>
              </TableRow>
            ) : tags.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
                  {t("tags.noTags")}
                </TableCell>
              </TableRow>
            ) : (
              tags.map((tag) => (
                <TableRow key={tag.id}>
                  <TableCell>
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <TagIcon className="h-4 w-4 text-muted-foreground" />
                      {tag.name}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={tag.is_system ? "secondary" : "outline"}>
                      {tag.is_system ? t("tags.systemTag") : t("tags.normalTag")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {t("preview.workCount", { count: tag.work_count ?? 0 })}
                  </TableCell>
                  <TableCell>
                    {tag.is_system ? (
                      <div className="text-right text-xs text-muted-foreground">
                        {t("tags.notEditable")}
                      </div>
                    ) : (
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={t("common.edit")}
                          title={t("common.edit")}
                          onClick={() => openEditor("edit", tag)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          aria-label={t("common.delete")}
                          title={t("common.delete")}
                          onClick={() => setDeleteTag(tag)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={modalMode !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setModalMode(null);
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
                {modalMode === "create" ? t("tags.create") : t("common.edit")}
              </DialogTitle>
              <DialogDescription>{t("tags.fields.namePlaceholder")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="space-y-2">
                <Label htmlFor="tag-name">{t("tags.fields.name")}</Label>
                <Input
                  id="tag-name"
                  value={modalName}
                  onChange={(event) => setModalName(event.target.value)}
                  placeholder={t("tags.fields.namePlaceholder")}
                  autoFocus
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalMode(null)}
                disabled={saving}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving || !modalName.trim()}>
                {saving ? t("common.saving") : t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTag !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTag(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("tags.confirmDelete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("tags.confirmDeleteDescription", { name: deleteTag?.name ?? "" })}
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
              {deleting ? t("common.deleting") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
