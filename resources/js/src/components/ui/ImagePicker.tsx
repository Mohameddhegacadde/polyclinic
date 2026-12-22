import { useEffect, useMemo, useRef, useState } from "react";
import UserAvatar from "./UserAvatar";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Props {
    name?: string | null;
    /** Picture already saved on the server. */
    current?: string | null;
    /** Newly chosen file, not uploaded yet. */
    file: File | null;
    onFile: (file: File | null) => void;
    /** Shown when a saved picture exists; omit to hide the Remove button. */
    onRemove?: () => void;
    busy?: boolean;
    size?: number;
}

/** Avatar preview with Choose / Remove buttons. JPG, PNG or WebP up to 10 MB. */
const ImagePicker = ({ name, current, file, onFile, onRemove, busy, size = 72 }: Props) => {
    const input = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string>();
    const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
    useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

    const pick = (f?: File) => {
        setError(undefined);
        if (!f) return;
        if (!TYPES.includes(f.type)) return setError("Choose a JPG, PNG or WebP image.");
        if (f.size > MAX_BYTES) return setError("The image must be 10 MB or smaller.");
        onFile(f);
    };

    return (
        <div className="d-flex align-items-center gap-3">
            <UserAvatar name={name} image={preview ?? current} size={size} />
            <div>
                <div className="d-flex flex-wrap gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => input.current?.click()} disabled={busy}>
                        <i className="icon-upload me-1" />
                        {preview || current ? "Change picture" : "Upload picture"}
                    </button>
                    {file && (
                        <button type="button" className="btn btn-sm btn-white" onClick={() => onFile(null)} disabled={busy}>
                            Undo
                        </button>
                    )}
                    {!file && current && onRemove && (
                        <button type="button" className="btn btn-sm btn-white text-danger" onClick={onRemove} disabled={busy}>
                            Remove
                        </button>
                    )}
                </div>
                <span className={`d-block fs-12 mt-1 ${error ? "text-danger" : "text-muted"}`}>{error ?? "JPG, PNG or WebP, up to 10 MB."}</span>
                <input
                    ref={input}
                    type="file"
                    accept={TYPES.join(",")}
                    className="d-none"
                    onChange={(e) => {
                        pick(e.target.files?.[0]);
                        e.target.value = "";
                    }}
                />
            </div>
        </div>
    );
};

export default ImagePicker;
