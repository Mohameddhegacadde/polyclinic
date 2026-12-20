import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useOrganization } from "../contexts/OrganizationContext";
import Header from "./layout/Header";
import Sidebar from "./layout/Sidebar";

interface AppShellProps {
    children: React.ReactNode;
    title?: string;
}

const COLLAPSE_KEY = "pc.sidebar.collapsed";

/**
 * Main authenticated layout (DreamPOS structure). Replaces the template's jQuery
 * script.js: collapse (`body.mini-sidebar`), hover expand (`body.expand-menu`) and
 * the mobile slide-in menu (`.main-wrapper.slide-nav`) are React state.
 */
const AppShell: React.FC<AppShellProps> = ({ children, title = "" }) => {
    const location = useLocation();
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
    const [hovering, setHovering] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        document.body.classList.toggle("mini-sidebar", collapsed);
        document.body.classList.toggle("expand-menu", collapsed && hovering);
        localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    }, [collapsed, hovering]);

    useEffect(() => {
        document.documentElement.classList.toggle("menu-opened", mobileOpen);
    }, [mobileOpen]);

    // Close the mobile menu after navigating.
    useEffect(() => setMobileOpen(false), [location.pathname]);

    // Clean up body classes when leaving the layout (e.g. on logout).
    useEffect(
        () => () => {
            document.body.classList.remove("mini-sidebar", "expand-menu");
            document.documentElement.classList.remove("menu-opened");
        },
        []
    );

    const { organization } = useOrganization();
    const clinicName = organization?.name || "PolyClinic";
    useEffect(() => {
        document.title = title ? `${title} · ${clinicName}` : clinicName;
    }, [title, clinicName]);

    return (
        <>
            <div className={`sidebar-overlay${mobileOpen ? " opened" : ""}`} onClick={() => setMobileOpen(false)} />
            <div className={`main-wrapper${mobileOpen ? " slide-nav" : ""}`}>
                <Header title={title} onToggleCollapse={() => setCollapsed((c) => !c)} onOpenMobile={() => setMobileOpen(true)} />
                <Sidebar
                    onToggleCollapse={() => setCollapsed((c) => !c)}
                    onCloseMobile={() => setMobileOpen(false)}
                    onHoverChange={setHovering}
                />
                <div className="page-wrapper">
                    <div className="content">{children}</div>
                </div>
            </div>
        </>
    );
};

export default AppShell;
