import { useState } from "react";

export const userInitials = (name?: string | null) =>
    (name || "?")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join("");

/** Round user picture; falls back to initials when there is no picture or it fails to load. */
const UserAvatar = ({ name, image, size = 36 }: { name?: string | null; image?: string | null; size?: number }) => {
    const [broken, setBroken] = useState<string | null>(null);

    if (image && broken !== image) {
        return <img src={image} width={size} height={size} className="rounded-circle d-block flex-shrink-0 pc-avatar-img" style={{ width: size, height: size }} alt={name ?? ""} onError={() => setBroken(image)} />;
    }
    return (
        <span
            className="avatar avatar-rounded bg-primary text-white fw-semibold d-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: size, height: size, fontSize: size / 2.7 }}
            aria-hidden="true"
        >
            {userInitials(name)}
        </span>
    );
};

export default UserAvatar;
