import { FormEvent, useState } from "react";
import { useSelector } from "react-redux";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/layout/AuthLayout";
import { useLogin } from "../hooks/useAuth";
import { IRootState } from "../store";

const Login = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const login = useLogin();
    const isAuthenticated = useSelector((state: IRootState) => state.auth.isAuthenticated);

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [remember, setRemember] = useState(true);
    const [showPassword, setShowPassword] = useState(false);
    const [errors, setErrors] = useState<Record<string, string[]>>({});

    // Only allow in-app redirects (prevents open redirects via ?redirect=).
    const redirectParam = decodeURIComponent(searchParams.get("redirect") || "");
    const redirect = redirectParam.startsWith("/") && !redirectParam.startsWith("//") ? redirectParam : "/";

    if (isAuthenticated && !login.isPending) {
        return <Navigate to={redirect} replace />;
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setErrors({});
        try {
            await login.mutateAsync({ email, password, rememberMe: remember });
            navigate(redirect, { replace: true });
        } catch (error: any) {
            // Show the problem on the inputs themselves (no alert / toast).
            const { email: emailErr, password: passwordErr, auth: authErr } = error?.errors ?? {};
            const message = error?.message || "Sign in failed. Please try again.";
            if (emailErr || passwordErr) {
                setErrors({ ...(emailErr && { email: emailErr }), ...(passwordErr && { password: passwordErr }) });
            } else {
                // Wrong credentials / disabled account: mark both fields, explain under the password.
                const text = authErr?.[0] || message;
                setErrors({ email: [""], password: [text] });
            }
        }
    };

    return (
        <AuthLayout title="Sign In To Your Account" subtitle="Staff access for reception, doctors, pharmacy and administration.">
            <form onSubmit={handleSubmit} noValidate>
                <div className="mb-2 text-start">
                    <label className="form-label" htmlFor="email">
                        Email Address<span className="text-danger"> *</span>
                    </label>
                    <div className={`input-group input-group-flat w-100${errors.email ? " pc-invalid" : ""}`}>
                        <input
                            id="email"
                            type="email"
                            className="form-control"
                            aria-invalid={!!errors.email}
                            placeholder="Enter email address"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                if (errors.email) setErrors({});
                            }}
                            autoComplete="email"
                            autoFocus
                            required
                        />
                        <span className="input-group-text">
                            <i className="icon-mail" />
                        </span>
                    </div>
                    {errors.email?.[0] && (
                        <div className="pc-field-error" role="alert">
                            <i className="icon-circle-alert" />
                            {errors.email[0]}
                        </div>
                    )}
                </div>

                <div className="mb-3 text-start">
                    <label className="form-label" htmlFor="password">
                        Password<span className="text-danger"> *</span>
                    </label>
                    <div className={`input-group input-group-flat pass-group w-100${errors.password ? " pc-invalid" : ""}`}>
                        <input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            className="form-control pass-input"
                            aria-invalid={!!errors.password}
                            placeholder="Enter password"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                if (errors.password) setErrors({});
                            }}
                            autoComplete="current-password"
                            required
                        />
                        <span
                            className="input-group-text toggle-password"
                            role="button"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowPassword((s) => !s)}
                        >
                            <i className={showPassword ? "icon-eye" : "icon-eye-off"} />
                        </span>
                    </div>
                    {errors.password?.[0] && (
                        <div className="pc-field-error" role="alert">
                            <i className="icon-circle-alert" />
                            {errors.password[0]}
                        </div>
                    )}
                </div>

                <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                    <div className="form-check form-check-md text-start">
                        <input className="form-check-input" id="remember_me" type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                        <label htmlFor="remember_me" className="form-check-label text-dark mt-0">
                            Keep me signed in
                        </label>
                    </div>
                </div>

                <div className="mb-4">
                    <button type="submit" className="btn btn-primary-gradient w-100" disabled={login.isPending || !email || !password}>
                        {login.isPending ? (
                            <>
                                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                                Signing in...
                            </>
                        ) : (
                            <>
                                Sign In <i className="icon-arrow-right ms-2" />
                            </>
                        )}
                    </button>
                </div>

                <p className="fs-13 text-muted mb-0">Accounts are created by the clinic administrator.</p>
            </form>
        </AuthLayout>
    );
};

export default Login;
