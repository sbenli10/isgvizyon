import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404: Kullanıcı mevcut olmayan bir rotaya gitti:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">Aradığınız sayfa bulunamadı</p>
        <Link to="/" className="text-primary underline hover:text-primary/90">
          Ana sayfaya dön
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
