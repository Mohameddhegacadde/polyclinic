import { Navigate } from "react-router-dom";
import { usePermission } from "../hooks/usePermission";
import { sidebarMenu } from "../lib/sidebar";
import Unauthorized from "../pages/Unauthorized";

/** First page in the menu the signed-in user is allowed to open (null if none). */
export const useHomePath = (): string | null => {
    const { hasAnyPermission } = usePermission();
    const first = sidebarMenu.find((m) => m.path && !m.soon && (!m.permissions || hasAnyPermission(m.permissions)));
    return first?.path ?? null;
};

/** "/" → the user's own landing page (dashboard for staff who may see it, else their first allowed page). */
const HomeRedirect = () => {
    const home = useHomePath();
    return home ? <Navigate to={home} replace /> : <Unauthorized />;
};

export default HomeRedirect;
