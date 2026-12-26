import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";

export default function ApiDocsPage() {
  return (
    <div className="min-h-screen w-full bg-background">
      <ApiReferenceReact configuration={{ url: "/openapi.yaml" }} />
    </div>
  );
}
