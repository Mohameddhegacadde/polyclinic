import { MouseEvent, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink, useLocation } from "react-router-dom";
import { usePermission } from "../../hooks/usePermission";
import { cleanEmptySections, filterMenuByPermissions, sidebarMenu } from "../../lib/sidebar";
import { MenuItem } from "../../types/sidebar";
import Logo from "../ui/Logo";

interface SidebarProps {
    onToggleCollapse: () => void;
    onCloseMobile: () => void;
    collapsed: boolean;
}

/** DreamPOS sidebar markup, rendered from lib/sidebar.ts and filtered by permission. */
const Sidebar = ({ onToggleCollapse, onCloseMobile, collapsed }: SidebarProps) => {
    const { hasAnyPermission } = usePermission();
    const location = useLocation();
    const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
    const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);

    // Collapsed sidebar: show the item name in a floating tooltip on hover (the sidebar never expands).
    const showTip = (e: MouseEvent<HTMLElement>) => {
        if (!collapsed) return;
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
        if (!el) return setTip(null);
        const r = el.getBoundingClientRect();
        setTip({ text: el.dataset.tip || "", top: r.top + r.height / 2, left: r.right + 12 });
    };

    const items = cleanEmptySections(filterMenuByPermissions(sidebarMenu, hasAnyPermission));

    const isChildActive = (item: MenuItem) =>
        !!item.children?.some((c) => c.path && location.pathname.startsWith(c.path));

    const renderLink = (item: MenuItem) => {
        const content = (
            <>
                {item.icon && (
                    <span className="menu-icon">
                        <i className={item.icon} />
                    </span>
                )}
                <span>{item.title}</span>
                {item.soon && <span className="pc-soon">Soon</span>}
            </>
        );

        if (item.soon || !item.path) {
            return (
                <a className="pc-disabled" aria-disabled="true" data-tip={`${item.title} · Coming soon`}>
                    {content}
                </a>
            );
        }

        return (
            <NavLink to={item.path} data-tip={item.title} onClick={onCloseMobile} className={({ isActive }) => (isActive ? "active" : "")}>
                {content}
            </NavLink>
        );
    };

    return (
        <div
            className="sidebar"
            id="sidebar"
            onMouseOver={showTip}
            onMouseLeave={() => setTip(null)}
        >
            <div className="sidebar-logo">
                <div>
                    <Logo className="logo-normal" />
                </div>
                <button type="button" className="sidenav-toggle-btn btn border-0 p-0 active" id="toggle_btn" onClick={onToggleCollapse} aria-label="Collapse sidebar">
                    <i className="icon-chevron-left" />
                </button>
                <button type="button" className="sidebar-close" onClick={onCloseMobile} aria-label="Close menu">
                    <i className="icon-x align-middle" />
                </button>
            </div>

            <div className="sidebar-inner pc-scroll" style={{ overflowY: "auto" }} onScroll={() => setTip(null)}>
                <div id="sidebar-menu" className="sidebar-menu">
                    <ul role="menu" aria-label="Main navigation menu">
                        {items.map((item) => {
                            if (item.isSection) {
                                return (
                                    <li key={`section-${item.title}`} className="menu-title" aria-disabled="true">
                                        <span>{item.title}</span>
                                    </li>
                                );
                            }

                            if (item.children && item.children.length > 0) {
                                const open = openSubmenu === item.title || (openSubmenu === null && isChildActive(item));
                                return (
                                    <li key={item.title} className="submenu">
                                        <a
                                            href="#"
                                            data-tip={item.title}
                                            className={`${open ? "subdrop" : ""} ${isChildActive(item) ? "active" : ""}`}
                                            onClick={(e) => {
                                                e.preventDefault();
                                                setOpenSubmenu(open ? "" : item.title);
                                            }}
                                        >
                                            {item.icon && (
                                                <span className="menu-icon">
                                                    <i className={item.icon} />
                                                </span>
                                            )}
                                            <span>{item.title}</span>
                                            <span className="menu-arrow" />
                                        </a>
                                        <ul style={{ display: open ? "block" : "none" }}>
                                            {item.children.map((child) => (
                                                <li key={child.title}>{renderLink(child)}</li>
                                            ))}
                                        </ul>
                                    </li>
                                );
                            }

                            return <li key={item.title}>{renderLink(item)}</li>;
                        })}
                    </ul>
                </div>
            </div>

            {collapsed &&
                tip &&
                createPortal(
                    <div className="pc-side-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>
                        {tip.text}
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default Sidebar;
