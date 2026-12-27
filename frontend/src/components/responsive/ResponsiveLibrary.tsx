import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useWorkspace } from "@/components/workspace/useWorkspace";
import { MobileWorksBrowser } from "@/components/mobile/MobileWorksBrowser";
import { MobileDesktopAction } from "@/components/mobile/MobileDesktopAction";

export function ResponsiveLibrary({ publicMode = false }: { publicMode?: boolean }) {
  const navigate = useNavigate();
  const { openWork } = useWorkspace();
  return <MobileWorksBrowser
    publicMode={publicMode}
    onPreview={(work) => publicMode
      ? navigate(`/public/works/${work.id}/preview`)
      : openWork(work.id, work.title)}
  />;
}

export function MobileEditRedirect() {
  const { id } = useParams();
  return <Navigate to={`/works/${id}/preview`} replace />;
}

export function MobileCreateNotice() {
  return <MobileDesktopAction />;
}
