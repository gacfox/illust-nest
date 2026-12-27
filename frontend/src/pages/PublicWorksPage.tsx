import { useNavigate } from "react-router-dom";

import { WorksBrowser } from "@/components/works/WorksBrowser";

export function PublicWorksPage() {
  const navigate = useNavigate();

  return (
    <WorksBrowser
      publicMode
      onPreview={(work) => navigate(`/public/works/${work.id}/preview`)}
    />
  );
}
