import { ReactNode } from "react";

interface EmptyStateProps {
    icon?: string;
    title: string;
    message?: string;
    action?: ReactNode;
}

const EmptyState = ({ icon = "icon-inbox", title, message, action }: EmptyStateProps) => (
    <div className="text-center py-5 px-3">
        <div className="avatar avatar-xl bg-soft-primary text-primary rounded-circle mb-3 mx-auto">
            <i className={`${icon} fs-24`} />
        </div>
        <h5 className="mb-1">{title}</h5>
        {message && <p className="text-muted mb-0">{message}</p>}
        {action && <div className="mt-3">{action}</div>}
    </div>
);

export default EmptyState;
