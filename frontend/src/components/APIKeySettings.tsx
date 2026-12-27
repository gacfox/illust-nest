import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  BookOpen,
  Copy,
  Plus,
  Trash2,
} from "lucide-react";

import { apiKeyService } from "@/services";
import type { APIKey, CreateAPIKeyResponse } from "@/types/api";
import { useSystemStore } from "@/stores";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
  }
}

export function APIKeySettings() {
  const { t, i18n } = useTranslation();
  const apiDocsEnabled = useSystemStore(
    (state) => state.settings?.api_docs_enabled ?? true,
  );
  const [items, setItems] = useState<APIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<CreateAPIKeyResponse | null>(
    null,
  );
  const [revokeTarget, setRevokeTarget] = useState<APIKey | null>(null);
  const [revoking, setRevoking] = useState(false);

  const loadKeys = async () => {
    setLoading(true);
    try {
      const res = await apiKeyService.list();
      if (res.data.code === 0) {
        setItems(res.data.data.items ?? []);
      } else {
        toast.error(res.data.message || t("apiKeys.loadFailed"));
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || t("apiKeys.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKeys();
  }, []);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const res = await apiKeyService.create({ name: name.trim() });
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("apiKeys.createFailed"));
        return;
      }
      setCreatedKey(res.data.data);
      setCreateOpen(false);
      setName("");
      await loadKeys();
    } catch (error: any) {
      toast.error(error.response?.data?.message || t("apiKeys.createFailed"));
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const res = await apiKeyService.revoke(revokeTarget.id);
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("apiKeys.revokeFailed"));
        return;
      }
      toast.success(t("apiKeys.revokeSuccess"));
      setRevokeTarget(null);
      await loadKeys();
    } catch (error: any) {
      toast.error(error.response?.data?.message || t("apiKeys.revokeFailed"));
    } finally {
      setRevoking(false);
    }
  };

  const handleCopyKey = async () => {
    if (!createdKey) return;
    await copyText(createdKey.key);
    toast.success(t("apiKeys.copied"));
  };

  const handleCopyCurl = async () => {
    if (!createdKey) return;
    await copyText(
      `curl -H "Authorization: Bearer ${createdKey.key}" ${window.location.origin}/api/works`,
    );
    toast.success(t("common.copied"));
  };

  const formatDate = (value?: string | null) => {
    if (!value) return t("apiKeys.never");
    return new Date(value).toLocaleString(i18n.language);
  };

  return (
    <section id="api-keys" className="scroll-mt-24 border-b border-border py-6">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">
            {t("apiKeys.title")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            {t("apiKeys.description")}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {apiDocsEnabled && (
            <Button variant="outline" asChild>
              <Link to="/api-docs">
                <BookOpen className="mr-2 h-4 w-4" />
                {t("apiKeys.docs")}
              </Link>
            </Button>
          )}
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {t("apiKeys.create")}
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto border-y border-border">
        <Table className="min-w-[650px]">
          <TableHeader>
            <TableRow>
              <TableHead>{t("apiKeys.name")}</TableHead>
              <TableHead>{t("apiKeys.createdAt")}</TableHead>
              <TableHead>{t("apiKeys.lastUsed")}</TableHead>
              <TableHead>{t("apiKeys.status")}</TableHead>
              <TableHead className="text-right">
                {t("apiKeys.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {t("app.loading")}
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {t("apiKeys.empty")}
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="font-medium text-foreground">
                      {item.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.key_prefix}…
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(item.created_at)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(item.last_used_at)}
                  </TableCell>
                  <TableCell>
                    <span
                      className={
                        item.status === "active"
                          ? "text-sm text-green-600 dark:text-green-400"
                          : "text-sm text-muted-foreground"
                      }
                    >
                      {t(`apiKeys.${item.status}`)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    {item.status === "active" ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        aria-label={t("apiKeys.revoke")}
                        title={t("apiKeys.revoke")}
                        onClick={() => setRevokeTarget(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setName("");
        }}
      >
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreate();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("apiKeys.createDialogTitle")}</DialogTitle>
              <DialogDescription>
                {t("apiKeys.createDialogDescription")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4">
              <Label htmlFor="api-key-name">{t("apiKeys.name")}</Label>
              <Input
                id="api-key-name"
                value={name}
                maxLength={100}
                placeholder={t("apiKeys.namePlaceholder")}
                onChange={(event) => setName(event.target.value)}
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={creating || !name.trim()}>
                {creating ? t("apiKeys.creating") : t("apiKeys.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={createdKey !== null}
        onOpenChange={(open) => {
          if (!open) setCreatedKey(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("apiKeys.createdTitle")}</DialogTitle>
            <DialogDescription>
              {t("apiKeys.createdDescription")}
            </DialogDescription>
          </DialogHeader>
          {createdKey && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={createdKey.key}
                  className="min-w-0 flex-1 font-mono text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  aria-label={t("apiKeys.copy")}
                  title={t("apiKeys.copy")}
                  onClick={() => void handleCopyKey()}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-sm font-medium text-destructive">
                {t("apiKeys.createdWarning")}
              </p>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>{t("apiKeys.curlExample")}</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopyCurl()}
                  >
                    <Copy className="mr-2 h-3.5 w-3.5" />
                    {t("common.copy")}
                  </Button>
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs text-muted-foreground">
{`curl -H "Authorization: Bearer ${createdKey.key}" ${window.location.origin}/api/works`}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !revoking) setRevokeTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("apiKeys.revokeTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("apiKeys.revokeDescription", { name: revokeTarget?.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={revoking}
              onClick={(event) => {
                event.preventDefault();
                void handleRevoke();
              }}
            >
              {revoking ? t("apiKeys.revoking") : t("apiKeys.revoke")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
