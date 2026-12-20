import { useQuery } from "@tanstack/react-query";
import { ReactNode, useState } from "react";
import { useDebounce } from "../../hooks/useDebounce";
import { invalid } from "../reception/Field";

interface LookupInputProps<T> {
    queryKey: string;
    fetcher: (q: string) => Promise<T[]>;
    renderItem: (item: T) => ReactNode;
    itemKey: (item: T) => number;
    onPick: (item: T) => void;
    placeholder: string;
    minLength?: number;
    error?: string;
    id?: string;
    /** Extra row at the end of the results (e.g. "Add new ..."). */
    footer?: (term: string) => ReactNode;
}

/** Search box with a results list underneath; picking clears the box. */
function LookupInput<T>({ queryKey, fetcher, renderItem, itemKey, onPick, placeholder, minLength = 2, error, id, footer }: LookupInputProps<T>) {
    const [term, setTerm] = useState("");
    const q = useDebounce(term.trim(), 250);
    const enabled = q.length >= minLength;

    const { data = [], isFetching } = useQuery({
        queryKey: [queryKey, "lookup", q],
        queryFn: () => fetcher(q),
        enabled,
        staleTime: 30_000,
    });

    return (
        <div className="position-relative">
            <div className="input-icon input-icon-start position-relative">
                <span className="input-icon-addon">
                    <i className={isFetching ? "icon-loader spin" : "icon-search"} />
                </span>
                <input id={id} type="search" className={`form-control${invalid(error)}`} placeholder={placeholder} value={term} onChange={(e) => setTerm(e.target.value)} autoComplete="off" />
            </div>
            {enabled && term.trim() && (
                <div className="list-group mt-1 shadow-sm pc-picker-results">
                    {data.length === 0 && !isFetching && <div className="list-group-item text-muted fs-13">No match for “{q}”.</div>}
                    {data.map((item) => (
                        <button
                            key={itemKey(item)}
                            type="button"
                            className="list-group-item list-group-item-action"
                            onClick={() => {
                                onPick(item);
                                setTerm("");
                            }}
                        >
                            {renderItem(item)}
                        </button>
                    ))}
                    {/* Wait for the results, so "add new" is not offered for something that already exists. */}
                    {!isFetching && footer?.(q)}
                </div>
            )}
        </div>
    );
}

export default LookupInput;
