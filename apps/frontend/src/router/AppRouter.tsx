import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import DashboardLayout from "../layouts/DashboardLayout";
import PlaceholderPage from "../components/common/PlaceholderPage";
import DashboardHome from "../pages/dashboard/DashboardHome";
import ClientsPage from "../pages/clients/ClientsPage";
import ClinicalEventPage from "../pages/clinical/ClinicalEventPage";
import ClinicalHistoryPage from "../pages/clinical/ClinicalHistoryPage";
import PetDetailPage from "../pages/pets/PetDetailPage";
import PetFormPage from "../pages/pets/PetFormPage";
import PetsPage from "../pages/pets/PetsPage";
import { rolesFor } from "../utils/permissions";
import Login from "../pages/auth/Login";
import { useAuth } from "../hooks/auth/useAuth";
import ProtectedRoute from "./ProtectedRoute";
import { AgendPage } from "../pages/scheduling/AgendPage";
import AgendaConfigPage from "../pages/scheduling/config/AgendaConfigPage";
import { ROUTES } from "../utils/navigation";
import StatusText from "../components/feedback/StatusText";

// [L2] Se carga aparte: solo admin entra y es la única pantalla que usa Recharts.
const ReportsPage = lazy(() => import("../pages/reports/ReportsPage"));

/**
 * Pantalla de login: con sesión activa redirige al panel; al iniciar sesión
 * vuelve a la ruta protegida que se intentó abrir (o al inicio).
 */
function LoginRoute() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from: string = location.state?.from?.pathname ?? "/";

  if (isAuthenticated) return <Navigate to={from} replace />;
  return <Login onLoginSuccess={() => navigate(from, { replace: true })} />;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Ruta pública */}
        <Route path="/login" element={<LoginRoute />} />

        {/* Rutas protegidas */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route index element={<DashboardHome />} />
            {/* Restringir por rol con <ProtectedRoute allowedRoles={["reception", "admin"]}/> */}
            {/* Clientes */}
            <Route path={ROUTES.clients} element={<ClientsPage />} />
            
            {/* Mascotas y sub-rutas protegidas */}
            <Route path={ROUTES.pets} element={<PetsPage />} />
            
            <Route element={<ProtectedRoute allowedRoles={rolesFor("createPet")} />}>
              <Route path={ROUTES.petNew} element={<PetFormPage />} />
            </Route>
            
            <Route element={<ProtectedRoute allowedRoles={rolesFor("editPet")} />}>
              <Route path={ROUTES.petEdit} element={<PetFormPage />} />
            </Route>
            
            <Route path={ROUTES.petDetail} element={<PetDetailPage />} />
            
            <Route element={<ProtectedRoute allowedRoles={rolesFor("registerClinicalEvent")} />}>
              <Route path={ROUTES.petClinicalEvent} element={<ClinicalEventPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={rolesFor("viewClinicalHistory")} />}>
              <Route path={ROUTES.petClinicalHistory} element={<ClinicalHistoryPage />} />
            </Route>
            
            {/* Módulos Principales */}
            <Route path={ROUTES.agend} element={<AgendPage />} />
            <Route element={<ProtectedRoute allowedRoles={rolesFor("manageAgenda")} />}>
              <Route path={ROUTES.agendaConfig} element={<AgendaConfigPage />} />
            </Route>
            <Route element={<ProtectedRoute allowedRoles={rolesFor("viewReports")} />}>
              <Route
                path={ROUTES.reports}
                element={
                  <Suspense fallback={<StatusText>Cargando...</StatusText>}>
                    <ReportsPage />
                  </Suspense>
                }
              />
            </Route>
            <Route path={ROUTES.history} element={<PlaceholderPage title="Historial Clínico" />} />
            <Route path={ROUTES.config} element={<PlaceholderPage title="Configuración" />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
