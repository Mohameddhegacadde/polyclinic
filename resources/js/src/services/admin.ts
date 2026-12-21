import axiosInstance from "../utils/axios";

export interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

export interface AdminUser {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    profile_image: string | null;
    status: "active" | "inactive";
    created_at: string;
    roles: { id: number; name: string }[];
}

export interface AdminRole {
    id: number;
    name: string;
    users_count: number;
    permissions: { id: number; name: string }[];
}

export interface TrashSummary {
    type: string;
    label: string;
    count: number;
}

export interface TrashRow {
    id: number;
    title: string;
    subtitle: string | null;
    deleted_at: string;
}

export interface UserInput {
    name: string;
    email: string;
    phone?: string;
    status?: string;
    role_id: number | "";
    password?: string;
    password_confirmation?: string;
}

const unwrap = <T,>(r: { data: { data?: T } & T }) => (r.data.data ?? r.data) as T;

export const usersAdminApi = {
    list: async (params: Record<string, unknown>) => (await axiosInstance.get("/users", { params })).data as Paginated<AdminUser>,
    create: async (body: UserInput) => unwrap<AdminUser>(await axiosInstance.post("/users", body)),
    update: async (id: number, body: Partial<UserInput>) => unwrap<AdminUser>(await axiosInstance.patch(`/users/${id}`, body)),
    remove: async (id: number) => axiosInstance.delete(`/users/${id}`),
    uploadImage: async (id: number, file: File) => {
        const form = new FormData();
        form.append("image", file);
        return unwrap<AdminUser>(await axiosInstance.post(`/users/${id}/image`, form, { headers: { "Content-Type": "multipart/form-data" } }));
    },
    resetPassword: async (id: number, password: string, password_confirmation: string) => axiosInstance.post(`/users/${id}/reset-password`, { password, password_confirmation }),
    removeImage: async (id: number) => unwrap<AdminUser>(await axiosInstance.delete(`/users/${id}/image`)),
};

export const rolesAdminApi = {
    list: async (params: Record<string, unknown> = {}) => (await axiosInstance.get("/roles", { params: { per_page: 100, ...params } })).data as Paginated<AdminRole>,
    permissions: async () => unwrap<{ id: number; name: string }[]>(await axiosInstance.get("/roles/permissions/available")),
    create: async (name: string) => unwrap<AdminRole>(await axiosInstance.post("/roles", { name, guard_name: "web" })),
    rename: async (id: number, name: string) => unwrap<AdminRole>(await axiosInstance.patch(`/roles/${id}`, { name })),
    remove: async (id: number) => axiosInstance.delete(`/roles/${id}`),
    setPermissions: async (id: number, permissions: string[]) => axiosInstance.post(`/roles/${id}/assign-permissions`, { permissions }),
};

export const trashApi = {
    summary: async () => unwrap<TrashSummary[]>(await axiosInstance.get("/trash")),
    list: async (type: string, page: number) => (await axiosInstance.get(`/trash/${type}`, { params: { page, per_page: 15 } })).data as Paginated<TrashRow>,
    restore: async (type: string, id: number) => axiosInstance.post(`/trash/${type}/${id}/restore`),
    remove: async (type: string, id: number) => axiosInstance.delete(`/trash/${type}/${id}`),
};
