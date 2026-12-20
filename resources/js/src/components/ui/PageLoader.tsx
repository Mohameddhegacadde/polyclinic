interface PageLoaderProps {
    full?: boolean;
    label?: string;
}

const PageLoader = ({ full = false, label = "Loading..." }: PageLoaderProps) => (
    <div className={`pc-page-loader${full ? " full" : ""}`} role="status">
        <div className="spinner-border text-primary me-2" aria-hidden="true" />
        <span className="text-muted">{label}</span>
    </div>
);

export default PageLoader;
