import { ReactNode } from "react";

export interface RowAction {
    label: string;
    icon: string;
    onClick: () => void;
    tone?: "edit" | "danger" | "warning" | "success";
    hidden?: boolean;
    disabled?: boolean;
}

/** Icon buttons for the last column of a table (view / edit / delete ...). Clicks do not open the row. */
const RowActions = ({ actions, extra }: { actions: RowAction[]; extra?: ReactNode }) => (
    <div className="pc-row-actions" onClick={(e) => e.stopPropagation()}>
        {extra}
        {actions
            .filter((a) => !a.hidden)
            .map((a) => (
                <button key={a.label} type="button" className={`pc-act ${a.tone ?? ""}`} title={a.label} aria-label={a.label} disabled={a.disabled} onClick={a.onClick}>
                    <i className={a.icon} />
                </button>
            ))}
    </div>
);

export default RowActions;
