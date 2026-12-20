import { Link } from "react-router-dom";
import EmptyState from "../components/ui/EmptyState";

const Unauthorized = () => (
    <div className="card">
        <EmptyState
            icon="icon-shield-alert"
            title="Access denied"
            message="Your role does not have permission to view this page. Contact the administrator if you need access."
            action={
                <Link className="btn btn-primary" to="/dashboard">
                    Back to dashboard
                </Link>
            }
        />
    </div>
);

export default Unauthorized;
