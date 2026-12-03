import { LogOut } from "lucide-react";
import { useAuth } from "../../../hooks/auth/useAuth";
import { formatRole, getInitials } from "../../../utils/formatters";
import IconButton from "../IconButton";

import './Header.css'

// Lee correo y rol de la sesión activa (AuthContext)
export default function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="vc-header">
      <div className="vc-header-actions">
        {user && (
          <>
            <div className="vc-avatar">{getInitials(user.email)}</div>
            <div className="vc-user-meta">
              <span>{user.email}</span>
              <span>{formatRole(user.role)}</span>
            </div>
            <IconButton label="Cerrar sesión" onClick={logout}>
              <LogOut size={18} />
            </IconButton>
          </>
        )}
      </div>
    </header>
  );
}
