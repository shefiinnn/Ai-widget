import toast from "react-hot-toast";

export function notifyError(message: string, id: string) {
  toast.error(message, {
    id,
    ariaProps: { role: "alert", "aria-live": "assertive" },
  });
}
