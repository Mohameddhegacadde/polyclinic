import { Navigate, NavLink } from "react-router-dom";
import { usePermission } from "../../hooks/usePermission";

/** The Settings area: one sidebar item, one tab per administration page. */
export const SETTINGS_TABS = [
    { path: "/settings/users", label: "Users", icon: "icon-users", permission: "view users" },
    { path: "/settings/roles", label: "Roles & Permissions", icon: "icon-shield-check", permission: "view roles" },
    { path: "/settings/logs", label: "Activity Logs", icon: "icon-history", permission: "view logs" },
    { path: "/settings/trash", label: "Trash", icon: "icon-trash-2", permission: "view trash items" },
    { path: "/settings/clinic", label: "Clinic Profile", icon: "icon-building-2", permission: "manage settings" },
] as const;

export const SETTINGS_PERMISSIONS = [...new Set(SETTINGS_TABS.map((t) => t.permission))];

const SettingsTabs = () => {
    const { hasPermission } = usePermission();
    const tabs = SETTINGS_TABS.filter((t) => hasPermission(t.permission));
    if (tabs.length < 2) return null;

    return (
        <nav className="pc-tabs pc-tabs-wrap mb-4" aria-label="Settings sections">
            {tabs.map((t) => (
                <NavLink key={t.path} to={t.path} className={({ isActive }) => `pc-tab${isActive ? " active" : ""}`}>
                    <i className={t.icon} />
                    {t.label}
                </NavLink>
            ))}
        </nav>
    );
};

/** `/settings` opens the first tab the user may see. */
export const SettingsHome = () => {
    const { hasPermission } = usePermission();
    const first = SETTINGS_TABS.find((t) => hasPermission(t.permission));
    return <Navigate to={first?.path ?? "/unauthorized"} replace />;
};

export default SettingsTabs;
