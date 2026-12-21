import { Link } from "react-router-dom";
import { useHomePath } from "../components/HomeRedirect";
import EmptyState from "../components/ui/EmptyState";

const Unauthorized = () => {
    const home = useHomePath();
    return (
    <div className="card">
        <EmptyState
            icon="icon-shield-alert"
            title="Access denied"
            message="Your role does not have permission to view this page. Contact the administrator if you need access."
            action={
                home ? (
                    <Link className="btn btn-primary" to={home}>
                        Go to my page
                    </Link>
                ) : undefined
            }
        />
    </div>
    );
};

export default Unauthorized;
