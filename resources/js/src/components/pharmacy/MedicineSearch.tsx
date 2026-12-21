import { useQuery } from "@tanstack/react-query";
import { invalid } from "../reception/Field";
import { medicineLabel, stockOf } from "../clinical/labels";
import { medicinesApi } from "../../services/clinical";
import { MedicineOption } from "../../types/clinical";
import { formatNumber } from "../../utils/format";
import SearchSelect from "../ui/SearchSelect";

interface Props {
    onPick: (m: MedicineOption) => void;
    placeholder?: string;
    error?: string;
    id?: string;
    /** Medicines already chosen elsewhere on the form. */
    excludeIds?: number[];
    /** Selling: medicines with no stock cannot be chosen. */
    disableOutOfStock?: boolean;
    size?: "sm";
}

/** Dropdown of every active medicine with its stock; picking one calls onPick. */
const MedicineSearch = ({ onPick, placeholder = "Select a medicine…", error, id, excludeIds = [], disableOutOfStock, size }: Props) => {
    const { data = [], isLoading, isError } = useQuery({ queryKey: ["medicines", "options"], queryFn: medicinesApi.all, staleTime: 30_000 });
    const options = data.filter((m) => !excludeIds.includes(m.id));

    return (
        <SearchSelect
            id={id}
            className={`form-select${size === "sm" ? " form-select-sm" : ""}${invalid(error)}`}
            value=""
            disabled={isLoading}
            onChange={(e) => {
                const m = data.find((x) => x.id === Number(e.target.value));
                if (m) onPick(m);
            }}
        >
            <option value="">{isLoading ? "Loading medicines…" : isError ? "Could not load medicines" : options.length ? placeholder : "No medicines available"}</option>
            {options.map((m) => {
                const stock = stockOf(m);
                return (
                    <option key={m.id} value={m.id} disabled={disableOutOfStock && stock <= 0}>
                        {medicineLabel(m)} — {stock > 0 ? `${formatNumber(stock)} ${m.unit?.abbreviation ?? ""} in stock` : "out of stock"}
                    </option>
                );
            })}
        </SearchSelect>
    );
};

export default MedicineSearch;
