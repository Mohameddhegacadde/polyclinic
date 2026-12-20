import { ReactNode } from "react";
import { Link } from "react-router-dom";

interface PageHeaderProps {
    title: string;
    /** Breadcrumb trail after "Dashboard". */
    crumbs?: string[];
    actions?: ReactNode;
}

/** Breadcrumb row used at the top of every page (DreamPOS markup). */
const PageHeader = ({ title, crumbs, actions }: PageHeaderProps) => (
    <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
        <div>
            <h4 className="mb-1 d-lg-none">{title}</h4>
            <nav aria-label="breadcrumb">
                <ol className="breadcrumb mb-0 p-0">
                    <li className="breadcrumb-item">
                        <Link to="/dashboard">
                            <span>
                                <i className="icon-house" />
                            </span>{" "}
                            Dashboard
                        </Link>
                    </li>
                    {(crumbs ?? [title]).map((c, i, arr) => (
                        <li key={c} className={`breadcrumb-item${i === arr.length - 1 ? " active" : ""}`} aria-current={i === arr.length - 1 ? "page" : undefined}>
                            {c}
                        </li>
                    ))}
                </ol>
            </nav>
        </div>
        {actions && <div className="d-flex align-items-center justify-content-end gap-2">{actions}</div>}
    </div>
);

export default PageHeader;
