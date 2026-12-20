import { ReactNode } from "react";
import EmptyState from "./EmptyState";

export interface Column<T> {
    key: string;
    header: string;
    render: (row: T) => ReactNode;
    className?: string;
}

interface DataTableProps<T> {
    columns: Column<T>[];
    rows: T[];
    rowKey: (row: T) => string | number;
    loading?: boolean;
    error?: string | null;
    emptyTitle?: string;
    emptyMessage?: string;
    onRowClick?: (row: T) => void;
    footer?: ReactNode;
}

/**
 * Reusable table using the template's table classes. Data loading, search and
 * pagination stay server-side (the parent passes rows and a footer).
 */
function DataTable<T>({ columns, rows, rowKey, loading, error, emptyTitle = "No records found", emptyMessage, onRowClick, footer }: DataTableProps<T>) {
    return (
        <>
            <div className="table-responsive">
                <table className="table mb-0">
                    <thead className="table-light">
                        <tr>
                            {columns.map((c) => (
                                <th key={c.key} className={c.className}>
                                    {c.header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan={columns.length} className="text-center py-5">
                                    <div className="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true" />
                                    <span className="text-muted">Loading...</span>
                                </td>
                            </tr>
                        ) : error ? (
                            <tr>
                                <td colSpan={columns.length}>
                                    <EmptyState icon="icon-circle-alert" title="Could not load data" message={error} />
                                </td>
                            </tr>
                        ) : rows.length === 0 ? (
                            <tr>
                                <td colSpan={columns.length}>
                                    <EmptyState title={emptyTitle} message={emptyMessage} />
                                </td>
                            </tr>
                        ) : (
                            rows.map((row) => (
                                <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined} style={onRowClick ? { cursor: "pointer" } : undefined}>
                                    {columns.map((c) => (
                                        <td key={c.key} className={c.className}>
                                            {c.render(row)}
                                        </td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
            {footer}
        </>
    );
}

export default DataTable;
