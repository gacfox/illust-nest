interface ApiErrorShape {
  response?: {
    data?: {
      code?: unknown;
      message?: unknown;
    };
  };
}

export function getApiErrorCode(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as ApiErrorShape).response?.data?.code;
  return typeof code === "number" ? code : null;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    const message = (error as ApiErrorShape).response?.data?.message;
    if (typeof message === "string" && message) return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
