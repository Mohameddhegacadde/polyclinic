interface PaginationProps {
    page: number;
    lastPage: number;
    total: number;
    from: number | null;
    to: number | null;
    onChange: (page: number) => void;
}

/** Numbered pagination for Laravel paginator responses. */
const Pagination = ({ page, lastPage, total, from, to, onChange }: PaginationProps) => {
    if (total === 0) return null;

    const pages: (number | "…")[] = [];
    for (let p = 1; p <= lastPage; p++) {
        if (p === 1 || p === lastPage || Math.abs(p - page) <= 1) pages.push(p);
        else if (pages[pages.length - 1] !== "…") pages.push("…");
    }

    return (
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 px-3 py-3 border-top">
            <p className="mb-0 fs-13">
                Showing {from ?? 0}–{to ?? 0} of {total}
            </p>
            <ul className="pagination mb-0">
                <li className={`page-item${page <= 1 ? " disabled" : ""}`}>
                    <button type="button" className="page-link" onClick={() => onChange(page - 1)} aria-label="Previous">
                        <i className="icon-chevron-left" />
                    </button>
                </li>
                {pages.map((p, i) =>
                    p === "…" ? (
                        <li key={`gap-${i}`} className="page-item disabled">
                            <span className="page-link">…</span>
                        </li>
                    ) : (
                        <li key={p} className={`page-item${p === page ? " active" : ""}`}>
                            <button type="button" className="page-link" onClick={() => onChange(p)}>
                                {p}
                            </button>
                        </li>
                    )
                )}
                <li className={`page-item${page >= lastPage ? " disabled" : ""}`}>
                    <button type="button" className="page-link" onClick={() => onChange(page + 1)} aria-label="Next">
                        <i className="icon-chevron-right" />
                    </button>
                </li>
            </ul>
        </div>
    );
};

export default Pagination;
