import { useNavigate } from "react-router-dom";

import { useWorkspace } from "@/components/workspace/useWorkspace";
import { WorksBrowser } from "@/components/works/WorksBrowser";

export function HomePage() {
  const navigate = useNavigate();
  const { openWork, closeWork } = useWorkspace();

  return (
    <WorksBrowser
      onPreview={(work) => openWork(work.id, work.title)}
      onEdit={(work) => navigate(`/works/${work.id}`)}
      onCreate={() => navigate("/works/create")}
      onWorksDeleted={(ids) => {
        for (const id of ids) closeWork(id);
      }}
    />
  );
}
