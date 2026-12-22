import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { usePermission } from "../../hooks/usePermission";
import { sidebarMenu } from "../../lib/sidebar";
import { useLock, useLogout } from "../../hooks/useAuth";
import { IRootState } from "../../store";
import Dropdown from "../ui/Dropdown";
import Logo from "../ui/Logo";
import UserAvatar from "../ui/UserAvatar";

interface HeaderProps {
    title: string;
    onToggleCollapse: () => void;
    onOpenMobile: () => void;
}

const roleLabel = (role?: string) => (role ? role.charAt(0).toUpperCase() + role.slice(1) : "Staff");

/** Jump-to-page search over the menu items the user may open. */
const QuickSearch = () => {
    const navigate = useNavigate();
    const { hasPermission } = usePermission();
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const box = useRef<HTMLDivElement>(null);

    const pages = useMemo(
        () => sidebarMenu.filter((m) => m.path && !m.soon && (!m.permissions || m.permissions.some((p) => hasPermission(p)))),
        [hasPermission]
    );
    const results = q.trim() ? pages.filter((m) => m.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 7) : pages.slice(0, 7);

    useEffect(() => {
        const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                box.current?.querySelector("input")?.focus();
            }
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, []);

    const go = (path: string) => {
        navigate(path);
        setQ("");
        setOpen(false);
    };

    return (
        <div ref={box} className="pc-quick d-none d-md-block">
            <i className="icon-search" />
            <input
                type="text"
                placeholder="Jump to a page…"
                aria-label="Jump to a page"
                value={q}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                    setQ(e.target.value);
                    setActive(0);
                    setOpen(true);
                }}
                onKeyDown={(e) => {
                    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                    else if (e.key === "Enter" && results[active]?.path) go(results[active].path!);
                    else if (e.key === "Escape") setOpen(false);
                }}
            />
            <kbd>Ctrl K</kbd>
            {open && (
                <div className="pc-quick-menu">
                    {results.length === 0 ? (
                        <div className="pc-quick-empty">No page matches “{q}”</div>
                    ) : (
                        results.map((m, i) => (
                            <button key={m.path} type="button" className={i === active ? "active" : ""} onMouseEnter={() => setActive(i)} onClick={() => go(m.path!)}>
                                <i className={m.icon} />
                                {m.title}
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

const Clock = () => {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 30000);
        return () => clearInterval(t);
    }, []);
    return (
        <div className="pc-clock d-none d-xl-flex">
            <i className="icon-calendar-days" />
            <span>{now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
            <b>{now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</b>
        </div>
    );
};

/** DreamPOS topbar. */
const Header = ({ title, onToggleCollapse, onOpenMobile }: HeaderProps) => {
    const user = useSelector((state: IRootState) => state.auth.user);
    const logout = useLogout();
    const lock = useLock();
    const role = user?.roles?.[0]?.name;

    const avatar = (size: number) => <UserAvatar name={user?.name} image={user?.profile_image} size={size} />;

    return (
        <header className="navbar-header">
            <div className="page-container topbar-menu">
                <div className="d-flex align-items-center gap-2">
                    <a
                        id="mobile_btn"
                        className="mobile-btn"
                        href="#sidebar"
                        onClick={(e) => {
                            e.preventDefault();
                            onOpenMobile();
                        }}
                        aria-label="Open menu"
                    >
                        <i className="icon-menu fs-24" />
                    </a>

                    <span className="logo">
                        <span className="logo-light">
                            <span className="logo-lg">
                                <Logo />
                            </span>
                        </span>
                        <span className="logo-small">
                            <span className="logo-lg">
                                <Logo />
                            </span>
                        </span>
                    </span>

                    <button type="button" className="sidenav-toggle-btn btn border-0 p-0 active" id="toggle_btn2" onClick={onToggleCollapse} aria-label="Toggle sidebar">
                        <i className="icon-panel-left" />
                    </button>

                    <div className="d-none d-lg-flex">
                        <h4 className="mb-0">{title}</h4>
                    </div>
                </div>

                <div className="d-flex align-items-center gap-3">
                    <QuickSearch />
                    <Clock />
                    <button
                        type="button"
                        className="pc-top-btn d-none d-md-inline-flex"
                        aria-label="Toggle full screen"
                        title="Full screen"
                        onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
                    >
                        <i className="icon-maximize" />
                    </button>
                    <Dropdown
                        className="profile-dropdown d-flex align-items-center justify-content-center"
                        menuClassName="dropdown-menu-end dropdown-menu-md p-3"
                        toggle={() => (
                            <a href="#" onClick={(e) => e.preventDefault()} className="topbar-link dropdown-toggle drop-arrow-none position-relative" aria-label="Account menu">
                                {avatar(36)}
                            </a>
                        )}
                    >
                        {(close) => (
                            <>
                                <div className="d-flex align-items-center bg-light rounded p-3 mb-2">
                                    <div className="flex-shrink-0">{avatar(40)}</div>
                                    <div className="ms-2 overflow-hidden">
                                        <p className="fw-medium text-dark mb-0 text-truncate">{user?.name}</p>
                                        <span className="d-block fs-13">{roleLabel(role)}</span>
                                        <span className="d-block fs-12 text-muted text-truncate">{user?.email}</span>
                                    </div>
                                </div>
                                <Link to="/profile" className="dropdown-item d-flex align-items-center" onClick={close}>
                                    <i className="icon-circle-user me-2" />
                                    My Profile
                                </Link>
                                <button
                                    type="button"
                                    className="dropdown-item d-flex align-items-center"
                                    disabled={lock.isPending}
                                    onClick={() => {
                                        close();
                                        lock.mutate("");
                                    }}
                                >
                                    <i className="icon-lock me-2" />
                                    {lock.isPending ? "Locking..." : "Lock Screen"}
                                </button>
                                <div className="pt-2 mt-2 border-top">
                                    <button
                                        type="button"
                                        className="dropdown-item d-flex align-items-center text-danger"
                                        disabled={logout.isPending}
                                        onClick={() => {
                                            close();
                                            logout.mutate();
                                        }}
                                    >
                                        <i className="icon-log-out me-2" />
                                        {logout.isPending ? "Signing out..." : "Sign Out"}
                                    </button>
                                </div>
                            </>
                        )}
                    </Dropdown>
                </div>
            </div>
        </header>
    );
};

export default Header;
