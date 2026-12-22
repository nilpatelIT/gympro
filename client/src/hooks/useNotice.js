import { useCallback } from "react";
import { useToast } from "../context/ToastContext";

// Same [notice, show] shape as before so existing pages need no edits. Messages now appear as toasts,
// and the inline notice stays empty. show(message, type?) accepts "success" | "error" | "info".
export default function useNotice() {
  const toast = useToast();
  const show = useCallback((msg, type) => toast(msg, type), [toast]);
  return ["", show];
}