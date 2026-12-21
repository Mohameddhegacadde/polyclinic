import { FormEvent, useState } from "react";
import { useSelector } from "react-redux";
import { Navigate, useNavigate } from "react-router-dom";
import AuthLayout from "../components/layout/AuthLayout";
import { useLogout, useUnlock } from "../hooks/useAuth";
import { IRootState } from "../store";

/** Unlock a session locked through POST /auth/lock (existing backend feature). */
const LockScreen = () => {
    const navigate = useNavigate();
    const { user, isAuthenticated, isLocked } = useSelector((state: IRootState) => state.auth);
    const unlock = useUnlock();
    const logout = useLogout();
    const [password, setPassword] = useState("");

    if (!isAuthenticated) return <Navigate to="/auth/login" replace />;
    if (!isLocked) return <Navigate to="/" replace />;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await unlock.mutateAsync(password);
            navigate("/", { replace: true });
        } catch {
            /* toast shown by useUnlock */
        }
    };

    return (
        <AuthLayout title="Session Locked" subtitle={`Enter your password to continue as ${user?.name ?? "this user"}.`}>
            <form onSubmit={handleSubmit}>
                <div className="mb-3 text-start">
                    <label className="form-label" htmlFor="unlock-password">
                        Password
                    </label>
                    <input id="unlock-password" placeholder="Enter your password" type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required />
                </div>
                <button type="submit" className="btn btn-primary-gradient w-100 mb-3" disabled={unlock.isPending || !password}>
                    {unlock.isPending ? "Unlocking..." : "Unlock"}
                </button>
                <button type="button" className="btn btn-link" onClick={() => logout.mutate()}>
                    Sign in as a different user
                </button>
            </form>
        </AuthLayout>
    );
};

export default LockScreen;
