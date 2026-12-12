import { startTransition, type FormEvent } from "react";

/**
 * Submits a form to a useActionState action without React's automatic reset, so a refused key
 * leaves what the user typed in place to correct (a form `action` clears its fields afterwards).
 */
export function keepTyped(run: (form: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(() => run(form));
  };
}
