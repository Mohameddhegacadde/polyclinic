import { Link } from "react-router-dom";
import EmptyState from "../components/ui/EmptyState";

const NotFound = () => (
    <div className="card">
        <EmptyState
            icon="icon-map-pin-off"
            title="Page not found"
            message="The page you requested does not exist or has not been built yet."
            action={
                <Link className="btn btn-primary" to="/dashboard">
                    Back to dashboard
                </Link>
            }
        />
    </div>
);

export default NotFound;
