import { CheckCircle2, X } from "lucide-react";
import IconButton from "../common/IconButton";
import css from "./Notice.module.css";

interface NoticeProps {
  message: string;
  onDismiss: () => void;
  /** `success` (por defecto) confirma una acción; `error` avisa que algo no se pudo hacer. */
  tone?: "success" | "error";
}

/** Notice that the user can close. */
export default function Notice({ message, onDismiss, tone = "success" }: NoticeProps) {
  const isError = tone === "error";
  return (
    <div className={isError ? `${css.notice} ${css.error}` : css.notice} role={isError ? "alert" : "status"}>
      {!isError && <CheckCircle2 size={18} aria-hidden="true" />}
      <span className={css.message}>{message}</span>
      <IconButton label="Cerrar aviso" onClick={onDismiss}>
        <X size={16} />
      </IconButton>
    </div>
  );
}
