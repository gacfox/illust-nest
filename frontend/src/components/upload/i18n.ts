import { useCallback } from "react";
import { useTranslation } from "react-i18next";

const messages = {
  "en-US": {
    imageLoading: "Loading image",
    imagePending: "Image will load when visible",
    imageLoadError: "Image failed to load",
    unsavedChanges:
      "You have unsaved changes. Leave this page and discard them?",
    dirty: "Unsaved changes",
    saved: "All changes saved",
    stepDuplicates: "Check duplicate images",
    stepCreate: "Create work and upload images",
    stepDetails: "Save work details",
    stepOrder: "Save image order",
    stepUpload: "Append new images",
    saveRequestNote:
      "Editing is saved in separate requests: details, image order, then new images. These requests are not one transaction.",
    partialSaveWarning:
      "A later step failed. Earlier steps may already have been saved; review the work before retrying.",
    hashing: "Calculating SHA-256 ({{count}} remaining)",
    hashFailed: "SHA-256 calculation failed",
    retryHash: "Retry hash",
    deleteImageDescription:
      "Delete this image from the work? This cannot be undone.",
    lastImageLocked: "The last image in a work cannot be deleted.",
    addValue: "Add value",
    valuePlaceholder: "Value {{index}}",
    metadataKeyRequired: "Enter a key for every metadata row that has values.",
  },
  "zh-CN": {
    imageLoading: "图片加载中",
    imagePending: "图片将在可见时加载",
    imageLoadError: "图片加载失败",
    unsavedChanges: "有尚未保存的更改，确定离开并放弃这些更改吗？",
    dirty: "有未保存更改",
    saved: "所有更改已保存",
    stepDuplicates: "检查重复图片",
    stepCreate: "创建作品并上传图片",
    stepDetails: "保存作品字段",
    stepOrder: "保存图片顺序",
    stepUpload: "追加新图片",
    saveRequestNote:
      "编辑保存分为作品字段、图片顺序、新图片三个独立请求，不是一个跨请求事务。",
    partialSaveWarning:
      "后续步骤失败，此前步骤可能已经保存。请检查作品状态后再重试。",
    hashing: "正在计算 SHA-256（剩余 {{count}} 个）",
    hashFailed: "SHA-256 计算失败",
    retryHash: "重试哈希",
    deleteImageDescription: "确定从作品中删除这张图片吗？此操作无法撤销。",
    lastImageLocked: "作品的最后一张图片不能删除。",
    addValue: "添加值",
    valuePlaceholder: "值 {{index}}",
    metadataKeyRequired: "包含值的元数据行必须填写键名。",
  },
  "zh-TW": {
    imageLoading: "圖片載入中",
    imagePending: "圖片將在可見時載入",
    imageLoadError: "圖片載入失敗",
    unsavedChanges: "有尚未儲存的更改，確定離開並放棄這些更改嗎？",
    dirty: "有未儲存更改",
    saved: "所有更改已儲存",
    stepDuplicates: "檢查重複圖片",
    stepCreate: "建立作品並上傳圖片",
    stepDetails: "儲存作品欄位",
    stepOrder: "儲存圖片順序",
    stepUpload: "追加新圖片",
    saveRequestNote:
      "編輯儲存分為作品欄位、圖片順序、新圖片三個獨立請求，不是一個跨請求交易。",
    partialSaveWarning:
      "後續步驟失敗，先前步驟可能已經儲存。請檢查作品狀態後再重試。",
    hashing: "正在計算 SHA-256（剩餘 {{count}} 個）",
    hashFailed: "SHA-256 計算失敗",
    retryHash: "重試雜湊",
    deleteImageDescription: "確定從作品中刪除這張圖片嗎？此操作無法復原。",
    lastImageLocked: "作品的最後一張圖片不能刪除。",
    addValue: "新增值",
    valuePlaceholder: "值 {{index}}",
    metadataKeyRequired: "包含值的元資料列必須填寫鍵名。",
  },
  "ja-JP": {
    imageLoading: "画像を読み込み中",
    imagePending: "表示されると画像を読み込みます",
    imageLoadError: "画像の読み込みに失敗しました",
    unsavedChanges: "未保存の変更があります。破棄して移動しますか？",
    dirty: "未保存の変更",
    saved: "すべての変更を保存済み",
    stepDuplicates: "重複画像を確認",
    stepCreate: "作品を作成して画像をアップロード",
    stepDetails: "作品情報を保存",
    stepOrder: "画像の順序を保存",
    stepUpload: "新しい画像を追加",
    saveRequestNote:
      "編集保存は作品情報・画像順序・新規画像の独立したリクエストで、複数リクエストをまたぐトランザクションではありません。",
    partialSaveWarning:
      "後の手順が失敗しました。前の手順は保存済みの可能性があります。状態を確認してから再試行してください。",
    hashing: "SHA-256 を計算中（残り {{count}} 件）",
    hashFailed: "SHA-256 の計算に失敗しました",
    retryHash: "ハッシュを再計算",
    deleteImageDescription:
      "この画像を作品から削除しますか？この操作は元に戻せません。",
    lastImageLocked: "作品の最後の画像は削除できません。",
    addValue: "値を追加",
    valuePlaceholder: "値 {{index}}",
    metadataKeyRequired: "値を持つメタデータ行にはキーを入力してください。",
  },
} as const;

export type UploadTextKey = keyof (typeof messages)["en-US"];
type UploadTextOptions = Record<string, unknown>;

export function useUploadText() {
  const { i18n } = useTranslation();

  return useCallback(
    (key: UploadTextKey, options?: UploadTextOptions): string => {
      const language = i18n.resolvedLanguage ?? i18n.language;
      const localizedLanguage = language.startsWith("zh-TW")
        ? "zh-TW"
        : language.startsWith("zh")
          ? "zh-CN"
          : language.startsWith("ja")
            ? "ja-JP"
            : "en-US";
      const defaultValue: string = messages[localizedLanguage][key];
      return i18n.t(`upload.workspace.${key}`, {
        ...options,
        defaultValue,
      });
    },
    [i18n],
  );
}
