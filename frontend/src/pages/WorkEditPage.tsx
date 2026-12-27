import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CircleHelp, Eye, Loader2, Save } from "lucide-react";

import { useWorkspace } from "@/components/workspace/useWorkspace";
import { useImportText } from "@/components/imports/i18n";
import { DuplicateDialog } from "@/components/upload/DuplicateDialog";
import { ExistingImageGrid } from "@/components/upload/ExistingImageGrid";
import { ImportItemPicker } from "@/components/upload/ImportItemPicker";
import { MetadataForm } from "@/components/upload/MetadataForm";
import { UploadQueue } from "@/components/upload/UploadQueue";
import { useUploadText } from "@/components/upload/i18n";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useUploadQueue, type UploadItem } from "@/hooks/useUploadQueue";
import { importService, tagService, workService } from "@/services";
import type { ImportItem } from "@/types/import";
import type {
  AIImageMetadata,
  DuplicateImageInfo,
  Image,
  Tag,
  UpdateWorkRequest,
  Work,
} from "@/types/api";

type WorkDetail = Work & {
  images?: Image[];
  tags?: Tag[];
};

type MetadataTarget =
  | { kind: "new"; uploadId: string }
  | { kind: "existing"; imageId: number };

type SaveStage =
  | "idle"
  | "duplicates"
  | "create"
  | "details"
  | "order"
  | "upload";

type EditSource = {
  from?: string;
  collectionId?: number;
};

type CreateSource = "local" | "import";

function parseImportItemIds(value: string | null): number[] {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(",")
        .map((part) => part.trim())
        .filter((part) => /^[1-9]\d*$/.test(part))
        .map(Number)
        .filter((itemId) => Number.isSafeInteger(itemId)),
    ),
  );
}

function sameNumberSet(left: number[], right: number[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((value) => rightSet.has(value));
}

function sameOrder(left: number[], right: number[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (
      error as { response?: { data?: { message?: unknown } } }
    ).response?.data?.message;
    if (typeof message === "string" && message) return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function appendUploads(formData: FormData, uploads: UploadItem[]) {
  uploads.forEach((item) => {
    formData.append("images", item.file);
    formData.append("image_hashes", item.imageHash);
    formData.append(
      "image_ai_metadata",
      item.aiMetadata ? JSON.stringify(item.aiMetadata) : "",
    );
  });
}

export function WorkEditPage() {
  const { t } = useTranslation();
  const uploadText = useUploadText();
  const importText = useImportText();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const workId = Number(id);
  const isNew = !id;
  const { ensureWork, openWork } = useWorkspace();
  const uploadQueue = useUploadQueue();
  const {
    items: newUploads,
    ready: uploadsReady,
    clear: clearNewUploads,
  } = uploadQueue;
  const preselectedImportItemIds = useMemo(
    () =>
      isNew
        ? parseImportItemIds(new URLSearchParams(location.search).get("items"))
        : [],
    [isNew, location.search],
  );

  const [createSource, setCreateSource] = useState<CreateSource>(() =>
    preselectedImportItemIds.length > 0 ? "import" : "local",
  );
  const [selectedImportItemIds, setSelectedImportItemIds] = useState<number[]>(
    preselectedImportItemIds,
  );
  const [selectedImportItems, setSelectedImportItems] = useState<ImportItem[]>(
    [],
  );
  const [importRefreshToken, setImportRefreshToken] = useState(0);
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState("");
  const [work, setWork] = useState<WorkDetail | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rating, setRating] = useState(0);
  const [isPublic, setIsPublic] = useState(false);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [imageOrder, setImageOrder] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveStage, setSaveStage] = useState<SaveStage>("idle");
  const [failedStage, setFailedStage] = useState<SaveStage>("idle");
  const [saveError, setSaveError] = useState("");
  const [partialSaveWarning, setPartialSaveWarning] = useState(false);
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [duplicateImages, setDuplicateImages] = useState<DuplicateImageInfo[]>(
    [],
  );
  const [metadataTarget, setMetadataTarget] =
    useState<MetadataTarget | null>(null);
  const savingRef = useRef(false);
  const loadSequence = useRef(0);
  const translationRef = useRef(t);
  translationRef.current = t;

  const editSource = location.state as EditSource | undefined;
  const isFromCollection = editSource?.from === "collections";
  const collectionWorksHref =
    typeof editSource?.collectionId === "number" && editSource.collectionId > 0
      ? `/collections/${editSource.collectionId}/works`
      : "/collections";

  const syncEnsuredWork = useCallback(
    (idToSync: number, titleToSync: string) => {
      void Promise.resolve(ensureWork(idToSync, titleToSync)).catch((error) => {
        console.error("Failed to synchronize workspace work", error);
      });
    },
    [ensureWork],
  );

  const loadData = useCallback(
    async (showLoading: boolean) => {
      const sequence = ++loadSequence.current;
      if (showLoading) setLoading(true);
      setLoadError("");
      try {
        const workRequest = isNew
          ? Promise.resolve(null)
          : workService.get(workId);
        const [workResult, tagResult] = await Promise.allSettled([
          workRequest,
          tagService.list(),
        ]);
        if (sequence !== loadSequence.current) return;

        if (workResult.status === "rejected") throw workResult.reason;
        if (!isNew) {
          const workResponse = workResult.value;
          if (!workResponse || workResponse.data.code !== 0) {
            throw new Error(
              workResponse?.data.message || translationRef.current("works.loadFailed"),
            );
          }
          const detail = workResponse.data.data as WorkDetail;
          setWork(detail);
          setTitle(detail.title);
          setDescription(detail.description || "");
          setRating(detail.rating || 0);
          setIsPublic(detail.is_public || false);
          setSelectedTagIds(detail.tags?.map((tag) => tag.id) ?? []);
          setImageOrder(
            [...(detail.images ?? [])]
              .sort((left, right) => left.sort_order - right.sort_order)
              .map((image) => image.id),
          );
          syncEnsuredWork(workId, detail.title);
        } else if (showLoading) {
          setWork(null);
          setTitle("");
          setDescription("");
          setRating(0);
          setIsPublic(false);
          setSelectedTagIds([]);
          setImageOrder([]);
        }

        if (tagResult.status === "fulfilled") {
          if (tagResult.value.data.code === 0) {
            const data = tagResult.value.data.data as Tag[] | { items?: Tag[] };
            setTags(Array.isArray(data) ? data : (data.items ?? []));
          }
        } else {
          console.error("Failed to load tags", tagResult.reason);
          setTags([]);
        }
      } catch (error) {
        if (sequence !== loadSequence.current) return;
        console.error("Failed to load work editor", error);
        setWork(null);
        setLoadError(
          getErrorMessage(error, translationRef.current("works.loadFailed")),
        );
      } finally {
        if (sequence === loadSequence.current) setLoading(false);
      }
    },
    [isNew, syncEnsuredWork, workId],
  );

  useEffect(() => {
    clearNewUploads();
    setMetadataTarget(null);
    setSaveError("");
    setFailedStage("idle");
    void loadData(true);
  }, [clearNewUploads, workId, isNew, loadData]);

  useEffect(() => {
    if (!isNew || preselectedImportItemIds.length === 0) return;
    setCreateSource("import");
    setSelectedImportItemIds(preselectedImportItemIds);
  }, [isNew, preselectedImportItemIds]);

  const originalImageOrder = useMemo(
    () =>
      [...(work?.images ?? [])]
        .sort((left, right) => left.sort_order - right.sort_order)
        .map((image) => image.id),
    [work?.images],
  );
  const originalTagIds = useMemo(
    () => work?.tags?.map((tag) => tag.id) ?? [],
    [work?.tags],
  );
  const fieldsDirty = isNew
    ? title.trim() !== "" ||
      description !== "" ||
      rating !== 0 ||
      isPublic ||
      selectedTagIds.length > 0
    : Boolean(work) &&
      (title.trim() !== work?.title ||
        description !== (work?.description || "") ||
        rating !== (work?.rating || 0) ||
        isPublic !== (work?.is_public || false) ||
        !sameNumberSet(selectedTagIds, originalTagIds));
  const orderDirty =
    !isNew && !sameOrder(imageOrder, originalImageOrder);
  const isDirty =
    fieldsDirty ||
    orderDirty ||
    newUploads.length > 0 ||
    (isNew && selectedImportItemIds.length > 0);

  useEffect(() => {
    if (!isDirty && !saving) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, saving]);

  useEffect(() => {
    if (!isDirty && !saving) return;
    const handleInternalLink = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }
      const anchor = event.target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) {
        return;
      }
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      const current = new URL(window.location.href);
      if (
        destination.pathname === current.pathname &&
        destination.search === current.search
      ) {
        return;
      }
      if (!window.confirm(uploadText("unsavedChanges"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", handleInternalLink, true);
    return () => document.removeEventListener("click", handleInternalLink, true);
  }, [isDirty, saving, uploadText]);

  const guardedNavigate = useCallback(
    (destination: string) => {
      if (
        (isDirty || saving) &&
        !window.confirm(uploadText("unsavedChanges"))
      ) {
        return;
      }
      navigate(destination);
    },
    [isDirty, navigate, saving, uploadText],
  );

  const orderedImages = useMemo(() => {
    if (!work?.images) return [];
    const imageMap = new Map(work.images.map((image) => [image.id, image]));
    const ordered = imageOrder
      .map((imageId) => imageMap.get(imageId))
      .filter((image): image is Image => Boolean(image));
    const included = new Set(imageOrder);
    return [
      ...ordered,
      ...work.images.filter((image) => !included.has(image.id)),
    ];
  }, [imageOrder, work?.images]);

  const allUploadsReady =
    newUploads.length === 0 || (uploadsReady && !uploadQueue.hasHashErrors);
  const activeImagesReady = isNew
    ? createSource === "local"
      ? newUploads.length > 0 && allUploadsReady
      : selectedImportItemIds.length > 0
    : allUploadsReady;
  const canSave =
    title.trim().length > 0 &&
    !saving &&
    !loading &&
    isDirty &&
    activeImagesReady &&
    (isNew || Boolean(work) && Number.isFinite(workId));

  const stageLabel = useCallback(
    (stage: SaveStage): string => {
      if (stage === "duplicates") return uploadText("stepDuplicates");
      if (stage === "create") {
        return isNew && createSource === "import"
          ? importText("createWork")
          : uploadText("stepCreate");
      }
      if (stage === "details") return uploadText("stepDetails");
      if (stage === "order") return uploadText("stepOrder");
      if (stage === "upload") return uploadText("stepUpload");
      return "";
    },
    [createSource, importText, isNew, uploadText],
  );

  const executeSave = async (skipDuplicateCheck = false) => {
    if (!canSave || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    setFailedStage("idle");
    setPartialSaveWarning(false);
    const isImportCreate = isNew && createSource === "import";
    const duplicateHashes = Array.from(
      new Set(
        isImportCreate
          ? selectedImportItems.map((item) => item.image_hash).filter(Boolean)
          : newUploads.map((item) => item.imageHash).filter(Boolean),
      ),
    );
    const shouldCheckDuplicates =
      duplicateHashes.length > 0 && !skipDuplicateCheck;
    let currentStage: SaveStage = shouldCheckDuplicates
      ? "duplicates"
      : isNew
        ? "create"
        : "details";
    let completedMutation = false;

    try {
      if (shouldCheckDuplicates) {
        setSaveStage("duplicates");
        const duplicateResponse = await workService.checkDuplicateImages({
          image_hashes: duplicateHashes,
          ...(isNew ? {} : { exclude_work_id: workId }),
        });
        if (duplicateResponse.data.code !== 0) {
          throw new Error(duplicateResponse.data.message || t("works.uploadFailed"));
        }
        const duplicates = duplicateResponse.data.data?.duplicates ?? [];
        if (duplicates.length > 0) {
          setDuplicateImages(duplicates);
          setDuplicateDialogOpen(true);
          setSaveStage("idle");
          return;
        }
      }

      if (isNew) {
        currentStage = "create";
        setSaveStage("create");
        let createdId: number | undefined;
        if (createSource === "import") {
          const createResponse = await importService.createWork({
            title: title.trim(),
            description,
            rating,
            is_public: isPublic,
            tag_ids: selectedTagIds,
            item_ids: selectedImportItemIds,
          });
          if (createResponse.data.code !== 0) {
            throw new Error(
              createResponse.data.message ||
                t("works.importSource.createFailed", {
                  defaultValue:
                    "Failed to create from pending images. They may already have been used; refresh the list and select them again.",
                }),
            );
          }
          createdId = createResponse.data.data?.id;
        } else {
          const formData = new FormData();
          formData.append("title", title.trim());
          if (description) formData.append("description", description);
          formData.append("rating", String(rating));
          formData.append("is_public", String(isPublic));
          if (selectedTagIds.length > 0) {
            formData.append("tag_ids", selectedTagIds.join(","));
          }
          appendUploads(formData, newUploads);
          const createResponse = await workService.create(formData);
          if (createResponse.data.code !== 0) {
            throw new Error(
              createResponse.data.message || t("works.createFailed"),
            );
          }
          createdId = createResponse.data.data?.id;
        }
        if (!createdId) throw new Error(t("works.createFailed"));

        clearNewUploads();
        setSelectedImportItemIds([]);
        setSelectedImportItems([]);
        void Promise.resolve(openWork(createdId, title.trim())).catch((error) => {
          console.error("Failed to open created work in workspace", error);
        });
        toast.success(t("works.createSuccess"));
        return;
      }

      currentStage = "details";
      const updateRequest: UpdateWorkRequest = {};
      if (title.trim() !== work?.title) updateRequest.title = title.trim();
      if (description !== (work?.description || "")) {
        updateRequest.description = description;
      }
      if (rating !== (work?.rating || 0)) updateRequest.rating = rating;
      if (isPublic !== (work?.is_public || false)) {
        updateRequest.is_public = isPublic;
      }
      if (!sameNumberSet(selectedTagIds, originalTagIds)) {
        updateRequest.tag_ids = selectedTagIds;
      }
      // Omitted PUT fields retain their server values; explicit empty values clear them.
      if (Object.keys(updateRequest).length > 0) {
        setSaveStage("details");
        const updateResponse = await workService.update(workId, updateRequest);
        if (updateResponse.data.code !== 0) {
          throw new Error(updateResponse.data.message || t("works.saveFailed"));
        }
        completedMutation = true;
      }

      currentStage = "order";
      if (imageOrder.length > 0 && orderDirty) {
        setSaveStage("order");
        const orderResponse = await workService.updateImageOrder(
          workId,
          imageOrder,
        );
        if (orderResponse.data.code !== 0) {
          throw new Error(orderResponse.data.message || t("works.saveFailed"));
        }
        completedMutation = true;
      }

      currentStage = "upload";
      if (newUploads.length > 0) {
        setSaveStage("upload");
        const formData = new FormData();
        appendUploads(formData, newUploads);
        const uploadResponse = await workService.addImages(workId, formData);
        if (uploadResponse.data.code !== 0) {
          throw new Error(uploadResponse.data.message || t("works.uploadFailed"));
        }
        completedMutation = true;
      }

      clearNewUploads();
      syncEnsuredWork(workId, title.trim());
      await loadData(false);
      setSaveStage("idle");
      toast.success(t("works.saveSuccess"));
    } catch (error) {
      console.error("Failed to save work", error);
      const importCreateFailed =
        isNew && createSource === "import" && currentStage === "create";
      const message = getErrorMessage(
        error,
        importCreateFailed
          ? t("works.importSource.createFailed", {
              defaultValue:
                "Failed to create from pending images. They may already have been used; refresh the list and select them again.",
            })
          : t("works.saveFailed"),
      );
      setFailedStage(currentStage);
      setSaveError(message);
      setPartialSaveWarning(!isNew && completedMutation);
      if (importCreateFailed) {
        setImportRefreshToken((previous) => previous + 1);
        toast.error(message);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const moveImage = (imageId: number, direction: -1 | 1) => {
    setImageOrder((previous) => {
      const from = previous.indexOf(imageId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= previous.length) return previous;
      const next = [...previous];
      const [image] = next.splice(from, 1);
      next.splice(to, 0, image);
      return next;
    });
  };

  const deleteImage = async (image: Image) => {
    if (!workId || orderedImages.length <= 1) {
      const error = new Error(uploadText("lastImageLocked"));
      toast.error(error.message);
      throw error;
    }
    try {
      const response = await workService.deleteImage(workId, image.id);
      if (response.data.code !== 0) {
        throw new Error(response.data.message || t("works.deleteFailed"));
      }
      setWork((previous) =>
        previous
          ? {
              ...previous,
              images: previous.images?.filter(
                (current) => current.id !== image.id,
              ),
            }
          : previous,
      );
      setImageOrder((previous) => previous.filter((idValue) => idValue !== image.id));
      toast.success(t("works.deleteSuccess"));
    } catch (error) {
      toast.error(getErrorMessage(error, t("works.deleteFailed")));
      throw error;
    }
  };

  const activeMetadata = metadataTarget
    ? metadataTarget.kind === "new"
      ? newUploads.find((item) => item.id === metadataTarget.uploadId)?.aiMetadata
      : work?.images?.find((image) => image.id === metadataTarget.imageId)
          ?.ai_metadata
    : undefined;

  const saveMetadata = async (metadata: AIImageMetadata | null) => {
    if (!metadataTarget) return;
    if (metadataTarget.kind === "new") {
      uploadQueue.setMetadata(metadataTarget.uploadId, metadata);
      toast.success(t("aiMetadata.updateSuccess"));
      return;
    }
    if (!workId) {
      toast.error(t("aiMetadata.invalidWorkId"));
      throw new Error(t("aiMetadata.invalidWorkId"));
    }
    try {
      const response = await workService.updateImageAIMetadata(
        workId,
        metadataTarget.imageId,
        metadata,
      );
      if (response.data.code !== 0) {
        throw new Error(response.data.message || t("aiMetadata.updateFailed"));
      }
      const imageId = metadataTarget.imageId;
      setWork((previous) =>
        previous
          ? {
              ...previous,
              images: previous.images?.map((image) =>
                image.id === imageId
                  ? { ...image, ai_metadata: metadata ?? undefined }
                  : image,
              ),
            }
          : previous,
      );
      toast.success(t("aiMetadata.updateSuccess"));
    } catch (error) {
      toast.error(getErrorMessage(error, t("aiMetadata.updateFailed")));
      throw error;
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        {t("app.loading")}
      </div>
    );
  }

  if (!isNew && !work) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-6 text-center">
        <p className="text-sm text-destructive" role="alert">
          {loadError || t("works.workNotFound")}
        </p>
        <Button variant="outline" onClick={() => navigate("/")}>
          {t("common.back")}
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] p-4 lg:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold text-foreground">
            {isNew ? t("works.newWork") : title || t("works.editWork")}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground" aria-live="polite">
            {isDirty
              ? uploadText("dirty")
              : !isNew
                ? uploadText("saved")
                : t("works.editWork")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isNew && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => guardedNavigate(`/works/${workId}/preview`)}
            >
              <Eye />
              {t("common.preview")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={() =>
              guardedNavigate(isFromCollection && !isNew ? collectionWorksHref : "/")
            }
          >
            {isNew ? t("common.cancel") : t("common.back")}
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="min-w-0 space-y-5">
          {!isNew && (
            <ExistingImageGrid
              images={orderedImages}
              workTitle={title || work?.title || ""}
              disabled={saving}
              onMove={moveImage}
              onEditMetadata={(image) =>
                setMetadataTarget({ kind: "existing", imageId: image.id })
              }
              onDelete={deleteImage}
            />
          )}
          {isNew && (
            <div
              className="inline-flex max-w-full rounded-md bg-muted p-1"
              role="group"
              aria-label={t("works.fields.images")}
            >
              <Button
                type="button"
                variant={createSource === "local" ? "default" : "ghost"}
                size="sm"
                disabled={saving}
                aria-pressed={createSource === "local"}
                onClick={() => setCreateSource("local")}
              >
                {t("works.importSource.localUpload", {
                  defaultValue: "Local upload",
                })}
              </Button>
              <Button
                type="button"
                variant={createSource === "import" ? "default" : "ghost"}
                size="sm"
                disabled={saving}
                aria-pressed={createSource === "import"}
                onClick={() => setCreateSource("import")}
              >
                {t("works.importSource.fromPending", {
                  defaultValue: "Select from pending",
                })}
              </Button>
            </div>
          )}
          {!isNew || createSource === "local" ? (
            <UploadQueue
              items={newUploads}
              isNew={isNew}
              disabled={saving}
              hashingCount={uploadQueue.hashingCount}
              onAddFiles={uploadQueue.addFiles}
              onRemove={uploadQueue.remove}
              onMove={uploadQueue.move}
              onEditMetadata={(uploadId) =>
                setMetadataTarget({ kind: "new", uploadId })
              }
              onRetryHash={uploadQueue.retryHash}
            />
          ) : (
            <ImportItemPicker
              selectedIds={selectedImportItemIds}
              onSelectionChange={setSelectedImportItemIds}
              onSelectedItemsChange={setSelectedImportItems}
              disabled={saving}
              refreshToken={importRefreshToken}
            />
          )}
        </main>

        <aside className="space-y-4 border-t border-border pt-4 lg:sticky lg:top-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div>
            <label
              htmlFor="workspace-work-title"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              {t("works.fields.title")}
            </label>
            <Input
              id="workspace-work-title"
              value={title}
              disabled={saving}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t("works.fields.titlePlaceholder")}
            />
          </div>
          <div>
            <label
              htmlFor="workspace-work-description"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              {t("works.fields.description")}
            </label>
            <Textarea
              id="workspace-work-description"
              value={description}
              disabled={saving}
              onChange={(event) => setDescription(event.target.value)}
              rows={5}
              placeholder={t("works.fields.descriptionPlaceholder")}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              {t("works.fields.rating")}
            </label>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((value) => (
                <Button
                  type="button"
                  key={value}
                  variant={value === rating ? "default" : "outline"}
                  size="sm"
                  className="w-9 px-0"
                  disabled={saving}
                  onClick={() => setRating(value)}
                >
                  {value}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              {t("works.fields.tags")}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tags.length === 0 && (
                <span className="text-xs text-muted-foreground">
                  {t("common.noTags")}
                </span>
              )}
              {tags.map((tag) => {
                const selected = selectedTagIds.includes(tag.id);
                return (
                  <Button
                    type="button"
                    key={tag.id}
                    variant={selected ? "default" : "outline"}
                    size="xs"
                    disabled={saving}
                    onClick={() =>
                      setSelectedTagIds((previous) =>
                        selected
                          ? previous.filter((tagId) => tagId !== tag.id)
                          : [...previous, tag.id],
                      )
                    }
                  >
                    {tag.name}
                  </Button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="workspace-work-public"
              checked={isPublic}
              disabled={saving}
              onCheckedChange={(checked) => setIsPublic(checked === true)}
            />
            <label
              htmlFor="workspace-work-public"
              className="text-sm text-foreground"
            >
              {t("works.fields.publicDisplay")}
            </label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="rounded-full text-muted-foreground"
                    aria-label={t("ariaLabels.publicDisplayHelp")}
                  >
                    <CircleHelp />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  {t("works.fields.publicDisplayHelp")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            {!isNew && (
              <p className="text-xs leading-5 text-muted-foreground">
                {uploadText("saveRequestNote")}
              </p>
            )}
            {saving && saveStage !== "idle" && (
              <div
                className="flex items-center gap-2 text-xs text-muted-foreground"
                role="status"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {stageLabel(saveStage)}
              </div>
            )}
            {saveError && (
              <div
                className="space-y-1 rounded-md bg-destructive/10 p-2.5 text-xs text-destructive"
                role="alert"
              >
                {failedStage !== "idle" && (
                  <p className="font-medium">{stageLabel(failedStage)}</p>
                )}
                <p>{saveError}</p>
                {partialSaveWarning && <p>{uploadText("partialSaveWarning")}</p>}
              </div>
            )}
            <Button
              type="button"
              onClick={() => void executeSave()}
              disabled={!canSave}
              className="w-full"
            >
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </aside>
      </div>

      <DuplicateDialog
        open={duplicateDialogOpen}
        duplicates={duplicateImages}
        onOpenChange={setDuplicateDialogOpen}
        onContinue={() => {
          setDuplicateDialogOpen(false);
          setDuplicateImages([]);
          void executeSave(true);
        }}
      />
      <MetadataForm
        open={metadataTarget !== null}
        targetKey={
          metadataTarget?.kind === "new"
            ? metadataTarget.uploadId
            : metadataTarget?.imageId ?? null
        }
        metadata={activeMetadata}
        onOpenChange={(open) => {
          if (!open) setMetadataTarget(null);
        }}
        onSave={saveMetadata}
      />
    </div>
  );
}
