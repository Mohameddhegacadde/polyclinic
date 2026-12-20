/**
 * Interface for sidebar menu items
 */
export interface MenuItem {
    title: string;
    icon?: string;
    path?: string;
    children?: MenuItem[];
    isSection?: boolean;
    target?: string;
    /** Item is shown when the user has ANY of these permissions. */
    permissions?: string[];
    /** Module not built yet: shown greyed out with a "Soon" badge, not clickable. */
    soon?: boolean;
}
