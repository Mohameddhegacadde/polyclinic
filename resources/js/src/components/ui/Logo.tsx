import { Link } from "react-router-dom";

interface LogoProps {
    className?: string;
    to?: string;
}

/** Text logo used instead of the template's DreamPOS images. */
const Logo = ({ className = "", to = "/dashboard" }: LogoProps) => (
    <Link to={to} className={`pc-logo ${className}`}>
        <span className="pc-logo-mark">
            <i className="icon-hospital" />
        </span>
        <span className="pc-logo-text">
            Poly<span>Clinic</span>
        </span>
    </Link>
);

export default Logo;
