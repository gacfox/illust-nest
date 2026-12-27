import { useEffect } from "react";
import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";
import { useSystemStatus } from "@/hooks/useSystemStatus";

export default function ApiDocsPage() {
  const { status } = useSystemStatus();
  useEffect(() => {
    document.title = `API · ${status?.site_title || "Illust Nest"}`;
  }, [status?.site_title]);
  return (
    <div className="min-h-screen w-full bg-background">
      <ApiReferenceReact configuration={{ url: "/openapi.yaml" }} />
    </div>
  );
}
