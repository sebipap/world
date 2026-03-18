import { useCallback, useRef, useState } from "react";
import type { Dispatch, SetStateAction, MutableRefObject } from "react";

export function useStateRef<T>(
  initial: T,
): readonly [T, Dispatch<SetStateAction<T>>, MutableRefObject<T>] {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);

  const set = useCallback<Dispatch<SetStateAction<T>>>((nextValue) => {
    const resolved =
      typeof nextValue === "function"
        ? (nextValue as (current: T) => T)(ref.current)
        : nextValue;

    ref.current = resolved;
    setValue(resolved);
  }, []);

  return [value, set, ref] as const;
}
