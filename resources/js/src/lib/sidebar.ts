import { MenuItem } from "../types/sidebar";

/**
 * Main navigation. Items are filtered by the user's permissions (backend still
 * enforces every permission). Items marked `soon` are modules not built yet:
 * they render disabled and have no path, so nothing links to an empty page.
 * When a module is built: add its `path`, remove `soon`, and register the route.
 */
export const sidebarMenu: MenuItem[] = [
    { title: "Main", isSection: true },
    {
        title: "Dashboard",
        icon: "icon-layout-dashboard",
        path: "/dashboard",
        permissions: ["view dashboard"],
    },

    { title: "Reception", isSection: true, permissions: ["view patients", "view visits", "view appointments"] },
    { title: "Patients", icon: "icon-users", path: "/patients", permissions: ["view patients"] },
    { title: "Waiting Queue", icon: "icon-list-ordered", path: "/queue", permissions: ["view visits"] },
    { title: "Patient Visits", icon: "icon-clipboard-list", path: "/visits", permissions: ["view visits"] },
    { title: "Appointments", icon: "icon-calendar-days", path: "/appointments", permissions: ["view appointments"] },

    { title: "Clinical", isSection: true, permissions: ["view consultations", "view doctors", "view prescriptions", "manage consultations"] },
    { title: "My Queue", icon: "icon-heart-pulse", path: "/my-queue", permissions: ["manage consultations"] },
    { title: "Consultations", icon: "icon-notebook-pen", path: "/consultations", permissions: ["view consultations"] },
    { title: "Prescriptions", icon: "icon-file-text", path: "/prescriptions", permissions: ["view prescriptions"] },
    { title: "Doctors", icon: "icon-stethoscope", path: "/doctors", permissions: ["view doctors"] },

    { title: "Pharmacy", isSection: true, permissions: ["view medicines", "dispense prescriptions", "view inventory"] },
    { title: "Prescription Queue", icon: "icon-pill", path: "/pharmacy/queue", permissions: ["dispense prescriptions"] },
    { title: "Medicines", icon: "icon-pill-bottle", path: "/medicines", permissions: ["view medicines"] },
    { title: "Categories & Units", icon: "icon-layout-grid", path: "/medicine-setup", permissions: ["manage medicines"] },
    { title: "Suppliers", icon: "icon-truck", path: "/suppliers", permissions: ["manage suppliers"] },
    { title: "Purchases", icon: "icon-shopping-cart", path: "/purchases", permissions: ["manage purchases"] },
    { title: "Inventory", icon: "icon-boxes", path: "/inventory", permissions: ["view inventory"] },
    { title: "Stock Movements", icon: "icon-list-end", path: "/stock-movements", permissions: ["view inventory"] },
    { title: "Pharmacy Sales", icon: "icon-shopping-bag", path: "/pharmacy-sales", permissions: ["manage pharmacy sales"] },

    { title: "Finance", isSection: true, permissions: ["view invoices", "view expenses"] },
    { title: "Invoices", icon: "icon-receipt", path: "/invoices", permissions: ["view invoices"] },
    { title: "Payments", icon: "icon-wallet", path: "/payments", permissions: ["record payments", "view invoices"] },
    { title: "Expenses", icon: "icon-hand-coins", path: "/expenses", permissions: ["view expenses"] },
    { title: "Reports", icon: "icon-chart-column", path: "/reports", permissions: ["view reports"] },

    {
        title: "Administration",
        isSection: true,
        permissions: ["view users", "view roles", "manage settings", "view logs", "view trash items"],
    },
    { title: "Users", icon: "icon-user-cog", path: "/users", permissions: ["view users"] },
    { title: "Roles & Permissions", icon: "icon-shield-check", path: "/roles", permissions: ["view roles"] },
    { title: "Settings", icon: "icon-settings", path: "/settings", permissions: ["manage settings"] },
    {
        title: "Activity Logs",
        icon: "icon-history",
        path: "/logs",
        permissions: ["view logs"],
    },
    { title: "Trash", icon: "icon-trash-2", path: "/trash", permissions: ["view trash items"] },
];

export const filterMenuByPermissions = (
    menuItems: MenuItem[],
    hasAnyPermission: (permissions: string[]) => boolean
): MenuItem[] => {
    return menuItems
        .map((item) => {
            if (item.permissions && item.permissions.length > 0 && !hasAnyPermission(item.permissions)) {
                return null;
            }

            if (item.children) {
                return { ...item, children: filterMenuByPermissions(item.children, hasAnyPermission) };
            }

            return item;
        })
        .filter((item): item is MenuItem => item !== null);
};

/** Removes section titles that have no visible item under them. */
export const cleanEmptySections = (menuItems: MenuItem[]): MenuItem[] =>
    menuItems.filter((item, index) => {
        if (!item.isSection) return true;
        const next = menuItems[index + 1];
        return !!next && !next.isSection;
    });

export const getFilteredMenuForUser = (userPermissions: string[]): MenuItem[] => {
    const hasAny = (required: string[]) => required.some((p) => userPermissions.includes(p));
    return cleanEmptySections(filterMenuByPermissions(sidebarMenu, hasAny));
};
