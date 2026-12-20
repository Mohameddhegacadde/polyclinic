import { useSelector } from "react-redux";
import { useLogout } from "../../hooks/useAuth";
import { IRootState } from "../../store";
import Dropdown from "../ui/Dropdown";
import Logo from "../ui/Logo";

interface HeaderProps {
    title: string;
    onToggleCollapse: () => void;
    onOpenMobile: () => void;
}

const initials = (name?: string) =>
    (name || "?")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join("");

const roleLabel = (role?: string) => (role ? role.charAt(0).toUpperCase() + role.slice(1) : "Staff");

/** DreamPOS topbar. */
const Header = ({ title, onToggleCollapse, onOpenMobile }: HeaderProps) => {
    const user = useSelector((state: IRootState) => state.auth.user);
    const logout = useLogout();
    const role = user?.roles?.[0]?.name;

    const avatar = (size: number) =>
        user?.profile_image ? (
            <img src={user.profile_image} width={size} height={size} className="rounded-circle d-flex" alt={user.name} />
        ) : (
            <span
                className="avatar avatar-rounded bg-primary text-white fw-semibold d-flex align-items-center justify-content-center"
                style={{ width: size, height: size, fontSize: size / 2.6 }}
            >
                {initials(user?.name)}
            </span>
        );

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

                <div className="d-flex align-items-center gap-2">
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
