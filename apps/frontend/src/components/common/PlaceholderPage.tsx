import { Link } from "react-router-dom";
import { ROUTES } from "../../utils/navigation";
import PageHeader from "./PageHeader/PageHeader";
import css from "./PlaceholderPage.module.css";

/** Vista temporal para rutas que aun no tienen pagina propia. */
export default function PlaceholderPage({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className={css.empty}>
        <p>Esta sección todavía no está disponible.</p>
        <Link to={ROUTES.pets}>Ir a Mascotas</Link>
      </div>
    </>
  );
}
