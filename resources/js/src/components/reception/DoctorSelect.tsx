import { useQuery } from "@tanstack/react-query";
import { doctorsApi } from "../../services/reception";
import { DoctorOption } from "../../types/reception";
import { invalid } from "./Field";
import SearchSelect from "../ui/SearchSelect";

interface DoctorSelectProps {
    value: number | "";
    onChange: (id: number | "") => void;
    error?: string;
    id?: string;
    placeholder?: string;
    exclude?: number;
}

export const useDoctorOptions = () =>
    useQuery<DoctorOption[]>({ queryKey: ["doctors", "options"], queryFn: doctorsApi.options, staleTime: 30_000 });

/** Available doctors (active account + marked available). */
const DoctorSelect = ({ value, onChange, error, id, placeholder = "Select a doctor", exclude }: DoctorSelectProps) => {
    const { data = [], isLoading, isError } = useDoctorOptions();

    return (
        <SearchSelect
            id={id}
            className={`form-select${invalid(error)}`}
            value={value}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : "")}
            disabled={isLoading}
        >
            <option value="">{isLoading ? "Loading doctors..." : isError ? "Could not load doctors" : data.length ? placeholder : "No doctors available"}</option>
            {data
                .filter((d) => d.id !== exclude)
                .map((d) => (
                    <option key={d.id} value={d.id}>
                        {d.name}
                        {d.specialization ? ` — ${d.specialization}` : ""}
                    </option>
                ))}
        </SearchSelect>
    );
};

export default DoctorSelect;
